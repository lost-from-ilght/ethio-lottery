import sharp from "sharp";
import jsQR from "jsqr";
import { createWorker } from "tesseract.js";
import { PaymentProvider, PaymentStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { approvePaymentById, rejectPaymentById } from "./payment-actions";
import { sendAdminVerificationRequest } from "./bot";

export interface ReceiptLookupResult {
  success: boolean;
  receiverAccount?: string;
  amount?: number;
  transactionDate?: Date;
  error?: string;
}

export interface VerifierAdapter {
  name: string;
  lookup(provider: PaymentProvider, txRef: string): Promise<ReceiptLookupResult>;
}

const CBE_REGEX = /\b(FT[A-Z0-9]{10})\b/;
// Require uppercase + at least one digit so English words like "Successful" never match
const TELEBIRR_REGEX = /\b([A-Z]{2,3}(?=[A-Z0-9]*\d)[A-Z0-9]{7,8})\b/;

/**
 * Stage 1: Decode QR code from image buffer using sharp + jsQR.
 * Always converts to 4-channel sRGB+Alpha (RGBA) so jsQR never receives 1/2-channel buffers.
 */
async function scanQrCode(imageBuffer: Buffer): Promise<string | null> {
  try {
    const { data, info } = await sharp(imageBuffer)
      .toColorspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    if (info.channels === 4) {
      const qr = jsQR(new Uint8ClampedArray(data), info.width, info.height);
      if (qr?.data) {
        return qr.data.trim();
      }
    }

    // Try normalized high-contrast pass (still forced to 4-channel sRGB RGBA)
    const contrast = await sharp(imageBuffer)
      .normalize()
      .toColorspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    if (contrast.info.channels === 4) {
      const qr2 = jsQR(
        new Uint8ClampedArray(contrast.data),
        contrast.info.width,
        contrast.info.height
      );
      return qr2?.data ? qr2.data.trim() : null;
    }

    return null;
  } catch (err) {
    console.error("QR scan error:", err);
    return null;
  }
}

/**
 * Extract transaction reference from QR payload or OCR text.
 */
export function extractTxRef(
  text: string,
  provider: PaymentProvider
): string | null {
  if (!text) return null;

  // If QR is a CBE URL like https://apps.cbe.com.et:100/?id=FT25091ABC123456
  try {
    if (text.startsWith("http")) {
      const url = new URL(text);
      const idParam = url.searchParams.get("id") || url.searchParams.get("ref");
      if (idParam) {
        const cbeMatch = idParam.match(CBE_REGEX);
        if (cbeMatch) return cbeMatch[1].toUpperCase();
        const tbMatch = idParam.match(TELEBIRR_REGEX);
        if (tbMatch) return tbMatch[1].toUpperCase();
        return idParam.trim().toUpperCase();
      }
    }
  } catch {
    // Not a URL, fall through to regex
  }

  if (provider === PaymentProvider.CBE) {
    const match = text.match(CBE_REGEX);
    return match ? match[1].toUpperCase() : null;
  }

  // Telebirr
  const tbMatch = text.match(TELEBIRR_REGEX);
  if (tbMatch) return tbMatch[1].toUpperCase();

  // Also check CBE pattern just in case
  const fallback = text.match(CBE_REGEX);
  return fallback ? fallback[1].toUpperCase() : null;
}

/**
 * Stage 2: OCR Fallback using tesseract.js.
 */
async function runOcrFallback(imageBuffer: Buffer): Promise<string> {
  const worker = await createWorker("eng");
  try {
    const {
      data: { text },
    } = await worker.recognize(imageBuffer);
    return text || "";
  } finally {
    await worker.terminate();
  }
}

/**
 * Adapter A: Optional third-party verification API (e.g. Verify.ET / Check.et).
 */
const thirdPartyAdapter: VerifierAdapter = {
  name: "ThirdPartyVerifyAPI",
  async lookup(provider, txRef) {
    const apiUrl = process.env.VERIFY_API_URL;
    const apiKey = process.env.VERIFY_API_KEY;
    if (!apiUrl || !apiKey) {
      return { success: false, error: "Third-party verify API not configured" };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "x-api-key": apiKey,
        },
        body: JSON.stringify({ provider, reference: txRef }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return {
          success: false,
          error: `Verify API responded with HTTP ${res.status}`,
        };
      }

      const data = await res.json();
      return {
        success: Boolean(data.valid || data.success),
        receiverAccount: data.receiverAccount || data.receiver,
        amount: data.amount ? Number(data.amount) : undefined,
        transactionDate: data.date ? new Date(data.date) : undefined,
        error: data.error || data.message,
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Third-party lookup timeout",
      };
    } finally {
      clearTimeout(timeout);
    }
  },
};

/**
 * Adapter B: Direct CBE & Telebirr receipt lookup fallback.
 */
const directBankAdapter: VerifierAdapter = {
  name: "DirectBankReceipt",
  async lookup(provider, txRef) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);

    try {
      if (provider === PaymentProvider.TELEBIRR) {
        const url = `https://transactioninfo.ethiotelecom.et/receipt/${encodeURIComponent(txRef)}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; EthioLottery/1.0)",
          },
        });
        if (!res.ok) {
          return {
            success: false,
            error: `Telebirr receipt portal returned HTTP ${res.status}`,
          };
        }

        const html = await res.text();
        const plainText = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

        // Extract settled/transferred amount (e.g. "2.00 Birr" or "150.00 ETB")
        const amountMatch = plainText.match(
          /([\d,]+(?:\.\d{1,2})?)\s*(?:Birr|ETB)/i
        );
        const amount = amountMatch
          ? parseFloat(amountMatch[1].replace(/,/g, ""))
          : undefined;

        const receiverPhone = (process.env.RECEIVER_TELEBIRR_PHONE || "").trim();
        const receiverName = (process.env.RECEIVER_TELEBIRR_NAME || "").trim();

        // Telebirr receipts may show full phone, last 2-4 digits (0911****44), or receiver name
        const phoneTail = receiverPhone.slice(-4);
        const matchesPhone =
          Boolean(receiverPhone && plainText.includes(receiverPhone)) ||
          Boolean(phoneTail && plainText.includes(phoneTail));
        const matchesName = Boolean(
          receiverName &&
            plainText.toLowerCase().includes(receiverName.toLowerCase())
        );

        if (!amount) {
          return {
            success: false,
            error: "Could not parse amount from Telebirr receipt page",
          };
        }

        if ((receiverPhone || receiverName) && !matchesPhone && !matchesName) {
          return {
            success: false,
            receiverAccount: "unknown",
            amount,
            error: "Telebirr receipt receiver does not match configured account",
          };
        }

        return {
          success: true,
          receiverAccount: receiverPhone || receiverName,
          amount,
          transactionDate: new Date(),
        };
      }

      // CBE Direct Lookup
      const url = `https://apps.cbe.com.et:100/?id=${encodeURIComponent(txRef)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        return {
          success: false,
          error: `CBE receipt portal returned HTTP ${res.status}`,
        };
      }
      const html = await res.text();

      const amountMatch = html.match(/([\d,]+(?:\.\d{2})?)\s*ETB/i);
      const amount = amountMatch
        ? parseFloat(amountMatch[1].replace(/,/g, ""))
        : undefined;

      const receiverAccount = process.env.RECEIVER_CBE_ACCOUNT || "";
      const hasReceiver = receiverAccount
        ? html.includes(receiverAccount)
        : false;

      if (!amount || !hasReceiver) {
        return {
          success: false,
          error: "Could not conclusively parse CBE receipt details",
        };
      }

      return {
        success: true,
        receiverAccount,
        amount,
        transactionDate: new Date(),
      };
    } catch (err) {
      return {
        success: false,
        error:
          err instanceof Error
            ? `Bank receipt lookup failed: ${err.message}`
            : "Bank receipt lookup timed out",
      };
    } finally {
      clearTimeout(timeout);
    }
  },
};

/**
 * Stage 3 & 4: Full 4-stage verification pipeline.
 */
export async function verifyPaymentScreenshot(
  paymentId: string,
  imageBuffer: Buffer | null,
  manualTxRef?: string | null
): Promise<{
  status: PaymentStatus;
  txRef?: string | null;
  failReason?: string;
}> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      user: true,
      pool: true,
      tickets: true,
    },
  });

  if (!payment) {
    throw new Error(`Payment ${paymentId} not found`);
  }

  let txRef: string | null = null;
  let stageError = "";

  if (manualTxRef && manualTxRef.trim()) {
    txRef =
      extractTxRef(manualTxRef, payment.provider) ||
      manualTxRef.trim().toUpperCase();
  }

  // Stage 1: QR Code Scan
  if (!txRef && imageBuffer) {
    const qrPayload = await scanQrCode(imageBuffer);
    if (qrPayload) {
      txRef = extractTxRef(qrPayload, payment.provider);
    }
  }

  // Stage 2: OCR Fallback
  if (!txRef && imageBuffer) {
    try {
      const ocrText = await runOcrFallback(imageBuffer);
      txRef = extractTxRef(ocrText, payment.provider);
      if (!txRef) {
        stageError = "Could not extract transaction reference via QR or OCR";
      }
    } catch (err) {
      stageError =
        err instanceof Error ? `OCR error: ${err.message}` : "OCR failed";
    }
  }

  if (!txRef && !imageBuffer) {
    stageError = "No transaction reference or screenshot provided";
  }

  // Stage 3a: Duplicate txRef check in PostgreSQL
  if (txRef) {
    const duplicate = await prisma.payment.findFirst({
      where: {
        txRef,
        id: { not: payment.id },
      },
    });

    if (duplicate) {
      const reason = `Duplicate receipt reference (${txRef}) already used.`;
      await rejectPaymentById(payment.id, reason);
      return { status: PaymentStatus.REJECTED, txRef, failReason: reason };
    }

    await prisma.payment.update({
      where: { id: payment.id },
      data: { txRef },
    });
  }

  // Stage 3b: Receipt Lookup & Validation
  if (txRef) {
    const adapter =
      process.env.VERIFY_API_URL && process.env.VERIFY_API_KEY
        ? thirdPartyAdapter
        : directBankAdapter;

    const lookup = await adapter.lookup(payment.provider, txRef);

    if (lookup.success) {
      const expectedReceiver =
        payment.provider === PaymentProvider.CBE
          ? process.env.RECEIVER_CBE_ACCOUNT
          : process.env.RECEIVER_TELEBIRR_PHONE;

      const receiverMatches =
        !expectedReceiver ||
        (lookup.receiverAccount &&
          lookup.receiverAccount.includes(expectedReceiver));

      const amountValid =
        typeof lookup.amount === "number" &&
        lookup.amount >= payment.amountExpected;

      const dateValid =
        !lookup.transactionDate ||
        lookup.transactionDate >= payment.pool.createdAt;

      if (receiverMatches && amountValid && dateValid) {
        await approvePaymentById(
          payment.id,
          "AUTO_APPROVED",
          lookup.amount
        );
        return { status: PaymentStatus.AUTO_APPROVED, txRef };
      }

      const mismatchReasons: string[] = [];
      if (!receiverMatches) mismatchReasons.push("Receiver account mismatch");
      if (!amountValid)
        mismatchReasons.push(
          `Amount ${lookup.amount ?? 0} ETB < expected ${payment.amountExpected} ETB`
        );
      if (!dateValid) mismatchReasons.push("Receipt predates pool creation");
      stageError = mismatchReasons.join("; ");
    } else {
      stageError = lookup.error || "Bank receipt lookup inconclusive";
    }
  }

  // Stage 4: Manual Admin Fallback
  const failReason = stageError || "Manual verification required";
  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: PaymentStatus.MANUAL_PENDING,
      failReason,
      ...(txRef ? { txRef } : {}),
    },
  });

  await sendAdminVerificationRequest({
    paymentId: payment.id,
    username: payment.user.username,
    firstName: payment.user.firstName,
    telegramId: payment.user.telegramId,
    poolTitle: payment.pool.title,
    numbers: payment.tickets.map((t) => t.number),
    provider: payment.provider,
    amountExpected: payment.amountExpected,
    txRef,
    failReason,
    screenshotPath: payment.screenshotPath,
    imageBuffer: imageBuffer ?? undefined,
  });

  return {
    status: PaymentStatus.MANUAL_PENDING,
    txRef,
    failReason,
  };
}
