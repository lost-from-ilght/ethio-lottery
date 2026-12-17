import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { verifyTelegramInitData } from "./auth";

export const ADMIN_COOKIE_NAME = "ethio_lottery_admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function getSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    "fallback-dev-admin-secret-change-me"
  );
}

export function createAdminSessionToken(): string {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = `admin:${expiresAt}`;
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "hex");
  const expBuf = Buffer.from(expectedSig, "hex");
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return false;
  }

  const [, expStr] = payload.split(":");
  const expiresAt = parseInt(expStr, 10);
  return !Number.isNaN(expiresAt) && Date.now() < expiresAt;
}

export function isAdminTelegramId(telegramId: string | number | bigint): boolean {
  const whitelist = (process.env.ADMIN_TELEGRAM_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return whitelist.includes(String(telegramId));
}

export async function isAdminRequest(req?: NextRequest): Promise<boolean> {
  // 1. Check session cookie
  if (req) {
    const cookieVal = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
    if (verifyAdminSessionToken(cookieVal)) return true;

    // 2. Also allow Telegram initData from whitelisted ADMIN_TELEGRAM_IDS
    const authHeader = req.headers.get("authorization") || "";
    const rawInitData = authHeader.startsWith("tma ")
      ? authHeader.slice(4).trim()
      : "";
    const botToken = process.env.TELEGRAM_BOT_TOKEN || "";
    if (rawInitData && botToken) {
      const verified = verifyTelegramInitData(rawInitData, botToken);
      if (verified.valid && verified.user && isAdminTelegramId(verified.user.id)) {
        return true;
      }
    }
    return false;
  }

  const cookieStore = await cookies();
  const cookieVal = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(cookieVal);
}
