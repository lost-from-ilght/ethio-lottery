import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import { extendLocksForReview, acquireNumberLocks } from "@/lib/redis";
import { verifyPaymentScreenshot } from "@/lib/verifier";
import {
  PaymentProvider,
  PaymentStatus,
  PoolStatus,
  TicketStatus,
} from "@prisma/client";

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const poolId = String(formData.get("poolId") || "");
    const providerStr = String(formData.get("provider") || "CBE").toUpperCase();
    const numbersRaw = String(formData.get("numbers") || "[]");
    const txRefInput = String(formData.get("txRef") || "").trim();
    const file = formData.get("screenshot") as File | null;

    if (!poolId || (!file && !txRefInput)) {
      return NextResponse.json(
        { error: "Please upload a receipt screenshot or enter a Transaction ID" },
        { status: 400 }
      );
    }

    const provider =
      providerStr === "TELEBIRR"
        ? PaymentProvider.TELEBIRR
        : PaymentProvider.CBE;

    let numbers: number[] = [];
    try {
      numbers = JSON.parse(numbersRaw)
        .map(Number)
        .filter(Number.isInteger);
    } catch {
      return NextResponse.json(
        { error: "Invalid numbers format" },
        { status: 400 }
      );
    }

    if (numbers.length === 0) {
      return NextResponse.json(
        { error: "At least one number must be selected" },
        { status: 400 }
      );
    }

    const pool = await prisma.pool.findUnique({ where: { id: poolId } });
    if (!pool || pool.status !== PoolStatus.OPEN) {
      return NextResponse.json(
        { error: "Pool is not open" },
        { status: 400 }
      );
    }

    // Ensure user holds locks on all requested numbers
    const lockResult = await acquireNumberLocks(poolId, numbers, user.id);
    if (!lockResult.ok) {
      return NextResponse.json(
        {
          error: "One or more numbers are no longer available",
          conflictNumbers: lockResult.conflictNumbers,
        },
        { status: 409 }
      );
    }

    // Save screenshot locally if provided (fallback to /tmp on read-only serverless)
    let buffer: Buffer | null = null;
    let screenshotPath = "";
    if (file) {
      const arrayBuffer = await file.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
      const ext = path.extname(file.name || "") || ".png";
      const filename = `${crypto.randomUUID()}${ext}`;
      screenshotPath = `/uploads/receipts/${filename}`;
      try {
        const uploadsDir = path.join(
          process.cwd(),
          "public",
          "uploads",
          "receipts"
        );
        await mkdir(uploadsDir, { recursive: true });
        await writeFile(path.join(uploadsDir, filename), buffer);
      } catch {
        const tmpDir = path.join("/tmp", "uploads", "receipts");
        await mkdir(tmpDir, { recursive: true });
        await writeFile(path.join(tmpDir, filename), buffer);
      }
    }

    const amountExpected = numbers.length * pool.ticketPrice;
    const reviewUntil = await extendLocksForReview(poolId, numbers, user.id);

    // Create Payment record & update Ticket(s) to PENDING_REVIEW
    const payment = await prisma.$transaction(async (tx) => {
      const createdPayment = await tx.payment.create({
        data: {
          userId: user.id,
          poolId,
          provider,
          amountExpected,
          screenshotPath,
          status: PaymentStatus.MANUAL_PENDING,
        },
      });

      await tx.ticket.updateMany({
        where: {
          poolId,
          number: { in: numbers },
          userId: user.id,
        },
        data: {
          status: TicketStatus.PENDING_REVIEW,
          lockedUntil: reviewUntil,
          paymentId: createdPayment.id,
        },
      });

      return createdPayment;
    });

    // Run 4-stage semi-automated verification pipeline
    const verification = await verifyPaymentScreenshot(
      payment.id,
      buffer,
      txRefInput || null
    );

    return NextResponse.json({
      ok: true,
      paymentId: payment.id,
      status: verification.status,
      txRef: verification.txRef ?? null,
      failReason: verification.failReason ?? null,
      numbers,
      amountExpected,
    });
  } catch (err) {
    console.error("POST /api/payments/upload error:", err);
    return NextResponse.json(
      { error: "Failed to process payment upload" },
      { status: 500 }
    );
  }
}
