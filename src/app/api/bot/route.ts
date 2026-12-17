import { NextRequest, NextResponse } from "next/server";
import { webhookCallback } from "grammy";
import { getBot } from "@/lib/bot";

export async function POST(req: NextRequest) {
  const bot = getBot();
  if (!bot) {
    return NextResponse.json(
      { error: "TELEGRAM_BOT_TOKEN is not configured" },
      { status: 503 }
    );
  }

  const handler = webhookCallback(bot, "std/http");
  return handler(req);
}

export async function GET() {
  const bot = getBot();
  return NextResponse.json({
    ok: Boolean(bot),
    message: bot ? "Telegram bot webhook ready" : "Bot token not configured",
  });
}
