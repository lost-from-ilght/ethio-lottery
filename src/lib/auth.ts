import crypto from "crypto";
import { NextRequest } from "next/server";
import { prisma } from "./prisma";
import { User } from "@prisma/client";

export interface TelegramInitUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

/**
 * Validates Telegram Mini App initData using HMAC-SHA256 per Telegram WebApp spec.
 */
export function verifyTelegramInitData(
  rawInitData: string,
  botToken: string
): { valid: boolean; user?: TelegramInitUser; error?: string } {
  try {
    const params = new URLSearchParams(rawInitData);
    const hash = params.get("hash");
    if (!hash) {
      return { valid: false, error: "Missing hash in initData" };
    }

    params.delete("hash");
    const entries = Array.from(params.entries()).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join("\n");

    const secretKey = crypto
      .createHmac("sha256", "WebAppData")
      .update(botToken)
      .digest();

    const calculatedHash = crypto
      .createHmac("sha256", secretKey)
      .update(dataCheckString)
      .digest("hex");

    const hashBuf = Buffer.from(hash, "hex");
    const calcBuf = Buffer.from(calculatedHash, "hex");

    if (
      hashBuf.length !== calcBuf.length ||
      !crypto.timingSafeEqual(hashBuf, calcBuf)
    ) {
      return { valid: false, error: "Invalid initData signature" };
    }

    // Optional freshness check (24 hours)
    const authDateStr = params.get("auth_date");
    if (authDateStr) {
      const authDate = parseInt(authDateStr, 10);
      const nowSec = Math.floor(Date.now() / 1000);
      if (nowSec - authDate > 86400) {
        return { valid: false, error: "initData expired" };
      }
    }

    const userJson = params.get("user");
    if (!userJson) {
      return { valid: false, error: "Missing user in initData" };
    }

    const user = JSON.parse(userJson) as TelegramInitUser;
    return { valid: true, user };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Failed to parse initData",
    };
  }
}

/**
 * Extracts and verifies the Telegram user from the Authorization header
 * (`tma <rawInitData>` or raw initData), with DEV_MOCK_USER fallback for local browser testing.
 */
export async function getAuthenticatedUser(
  req: NextRequest
): Promise<User | null> {
  const authHeader = req.headers.get("authorization") || "";
  const rawInitData = authHeader.startsWith("tma ")
    ? authHeader.slice(4).trim()
    : authHeader.trim();

  const botToken = process.env.TELEGRAM_BOT_TOKEN || "";

  if (rawInitData && rawInitData !== "dev_mock" && botToken) {
    const verification = verifyTelegramInitData(rawInitData, botToken);
    if (verification.valid && verification.user) {
      const tgUser = verification.user;
      return prisma.user.upsert({
        where: { telegramId: BigInt(tgUser.id) },
        update: {
          username: tgUser.username ?? null,
          firstName: tgUser.first_name,
        },
        create: {
          telegramId: BigInt(tgUser.id),
          username: tgUser.username ?? null,
          firstName: tgUser.first_name,
        },
      });
    }
    return null;
  }

  // Local browser development fallback
  if (process.env.DEV_MOCK_USER === "true") {
    const mockId = BigInt(process.env.DEV_MOCK_TELEGRAM_ID || "999888777");
    const mockUsername = process.env.DEV_MOCK_USERNAME || "demo_player";
    const mockFirstName = process.env.DEV_MOCK_FIRST_NAME || "Abebe";

    return prisma.user.upsert({
      where: { telegramId: mockId },
      update: {
        username: mockUsername,
        firstName: mockFirstName,
      },
      create: {
        telegramId: mockId,
        username: mockUsername,
        firstName: mockFirstName,
      },
    });
  }

  return null;
}

export function serializeUser(user: User) {
  return {
    id: user.id,
    telegramId: user.telegramId.toString(),
    username: user.username,
    firstName: user.firstName,
    phone: user.phone,
    createdAt: user.createdAt.toISOString(),
  };
}
