import { Bot, InlineKeyboard, InputFile } from "grammy";
import path from "path";
import fs from "fs";
import { prisma } from "./prisma";
import { approvePaymentById, rejectPaymentById } from "./payment-actions";

const globalForBot = globalThis as unknown as {
  grammyBot: Bot | undefined;
};

function isConfiguredToken(token?: string): token is string {
  return Boolean(
    token &&
      token.trim().length > 10 &&
      !token.includes("your_telegram_bot_token")
  );
}

export function getBot(): Bot | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!isConfiguredToken(token)) {
    return null;
  }

  if (globalForBot.grammyBot) {
    return globalForBot.grammyBot;
  }

  const bot = new Bot(token);

  // /start command: save/update user and send Web App button
  bot.command("start", async (ctx) => {
    const from = ctx.from;
    if (!from) return;

    await prisma.user.upsert({
      where: { telegramId: BigInt(from.id) },
      update: {
        username: from.username ?? null,
        firstName: from.first_name,
      },
      create: {
        telegramId: BigInt(from.id),
        username: from.username ?? null,
        firstName: from.first_name,
      },
    });

    const miniAppUrl =
      process.env.MINI_APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://example.com";

    const keyboard = new InlineKeyboard().webApp(
      "🎟️ ኢትዮ ሎተሪን ይክፈቱ (Open Lottery)",
      miniAppUrl
    );

    await ctx.reply(
      `👋 እንኳን ደህና መጡ፣ *${escapeMarkdown(from.first_name)}*!\n\n` +
        `በሲቢኢ (CBE) እና በቴሌብር (Telebirr) ፈጣን ማረጋገጫ የሚሰጥ ግልጽ የኢትዮጵያ ሎተሪ።\n\n` +
        `ዕድለኛ ቁጥሮችዎን ለመምረጥ ከታች ያለውን ቁልፍ ይጫኑ!`,
      {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      }
    );
  });

  // Inline callbacks for admin group quick-approval
  bot.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery.data;
    const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
    const chatId = ctx.chat?.id ? String(ctx.chat.id) : "";

    if (adminChatId && chatId !== adminChatId) {
      await ctx.answerCallbackQuery({
        text: "Unauthorized chat.",
        show_alert: true,
      });
      return;
    }

    if (data.startsWith("approve_payment:")) {
      const paymentId = data.replace("approve_payment:", "");
      const result = await approvePaymentById(paymentId, "MANUAL_APPROVED");
      if (!result.ok) {
        await ctx.answerCallbackQuery({
          text: result.error || "Could not approve payment",
          show_alert: true,
        });
        return;
      }
      await ctx.answerCallbackQuery({ text: "✅ Payment approved!" });
      try {
        await ctx.editMessageCaption({
          caption:
            (ctx.callbackQuery.message?.caption || "") +
            `\n\n✅ *APPROVED* by @${ctx.from?.username || ctx.from?.first_name}`,
          parse_mode: "Markdown",
        });
      } catch {
        // Ignore if message had no caption
      }
    } else if (data.startsWith("reject_payment:")) {
      const paymentId = data.replace("reject_payment:", "");
      const result = await rejectPaymentById(
        paymentId,
        "Rejected by admin via Telegram"
      );
      if (!result.ok) {
        await ctx.answerCallbackQuery({
          text: result.error || "Could not reject payment",
          show_alert: true,
        });
        return;
      }
      await ctx.answerCallbackQuery({ text: "❌ Payment rejected." });
      try {
        await ctx.editMessageCaption({
          caption:
            (ctx.callbackQuery.message?.caption || "") +
            `\n\n❌ *REJECTED* by @${ctx.from?.username || ctx.from?.first_name}`,
          parse_mode: "Markdown",
        });
      } catch {
        // Ignore if message had no caption
      }
    }
  });

  globalForBot.grammyBot = bot;
  return bot;
}

function escapeMarkdown(text: string): string {
  return text.replace(/([_*`\[])/g, "\\$1");
}

export async function notifyUserTicketApproved(params: {
  telegramId: bigint;
  poolTitle: string;
  numbers: number[];
  amount: number;
  txRef?: string | null;
}) {
  const bot = getBot();
  if (!bot) return;
  try {
    const nums = params.numbers.sort((a, b) => a - b).join(", ");
    await bot.api.sendMessage(
      params.telegramId.toString(),
      `✅ *ትኬትዎ ተረጋግጧል! (Ticket Confirmed)*\n\n` +
        `🏆 ሎተሪ: *${escapeMarkdown(params.poolTitle)}*\n` +
        `🎟️ ቁጥር(ሮች): *${nums}*\n` +
        `💰 የተከፈለ: *${params.amount} ብር*\n` +
        (params.txRef ? `🧾 መለያ: \`${params.txRef}\`\n\n` : "\n") +
        `መልካም ዕድል!`,
      { parse_mode: "Markdown" }
    );
  } catch (err) {
    console.error("Failed to send approval DM:", err);
  }
}

export async function notifyUserTicketRejected(params: {
  telegramId: bigint;
  poolTitle: string;
  numbers: number[];
  reason: string;
}) {
  const bot = getBot();
  if (!bot) return;
  try {
    const nums = params.numbers.sort((a, b) => a - b).join(", ");
    await bot.api.sendMessage(
      params.telegramId.toString(),
      `❌ *ክፍያው ተቀባይነት አላገኘም (Payment Rejected)*\n\n` +
        `🏆 ሎተሪ: *${escapeMarkdown(params.poolTitle)}*\n` +
        `🎟️ ቁጥር(ሮች): *${nums}*\n` +
        `📝 ምክንያት: ${escapeMarkdown(params.reason)}\n\n` +
        `የመረጧቸው ቁጥሮች ተለቀዋል። እባክዎ ደረሰኝዎን አረጋግጠው እንደገና ይሞክሩ።`,
      { parse_mode: "Markdown" }
    );
  } catch (err) {
    console.error("Failed to send rejection DM:", err);
  }
}

export async function notifyUserDrawVideo(params: {
  telegramId: bigint;
  poolTitle: string;
  drawVideoUrl: string;
  winnersText: string;
}) {
  const bot = getBot();
  if (!bot) return;
  try {
    await bot.api.sendMessage(
      params.telegramId.toString(),
      `🎥 *ዕጣው ወጥቷል: ${escapeMarkdown(params.poolTitle)}*\n\n` +
        `${params.winnersText}\n\n` +
        `▶️ የዕጣውን ቪዲዮ ይመልከቱ: ${params.drawVideoUrl}`,
      { parse_mode: "Markdown" }
    );
  } catch (err) {
    console.error("Failed to send draw video DM:", err);
  }
}

export async function sendAdminVerificationRequest(params: {
  paymentId: string;
  username?: string | null;
  firstName: string;
  telegramId: bigint;
  poolTitle: string;
  numbers: number[];
  provider: string;
  amountExpected: number;
  txRef?: string | null;
  failReason: string;
  screenshotPath: string;
  imageBuffer?: Buffer;
}) {
  const bot = getBot();
  const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  if (!bot || !adminChatId) return;

  const nums = params.numbers.sort((a, b) => a - b).join(", ");
  const userLabel = params.username
    ? `@${escapeMarkdown(params.username)}`
    : `${escapeMarkdown(params.firstName)} (${params.telegramId})`;

  const caption =
    `⚠️ *Manual Payment Review Needed*\n\n` +
    `👤 Player: ${userLabel}\n` +
    `🏆 Pool: *${escapeMarkdown(params.poolTitle)}*\n` +
    `🎟️ Numbers: *${nums}*\n` +
    `🏦 Provider: *${params.provider}*\n` +
    `💰 Expected: *${params.amountExpected} ETB*\n` +
    (params.txRef ? `🧾 Extracted Ref: \`${params.txRef}\`\n` : "") +
    `❗ Reason: ${escapeMarkdown(params.failReason)}`;

  const keyboard = new InlineKeyboard()
    .text("✅ Approve", `approve_payment:${params.paymentId}`)
    .text("❌ Reject", `reject_payment:${params.paymentId}`);

  try {
    if (params.imageBuffer) {
      await bot.api.sendPhoto(
        adminChatId,
        new InputFile(params.imageBuffer, "receipt.png"),
        {
          caption,
          parse_mode: "Markdown",
          reply_markup: keyboard,
        }
      );
      return;
    }

    const absPath = path.join(
      process.cwd(),
      "public",
      params.screenshotPath.replace(/^\/+/, "")
    );
    if (fs.existsSync(absPath)) {
      await bot.api.sendPhoto(adminChatId, new InputFile(absPath), {
        caption,
        parse_mode: "Markdown",
        reply_markup: keyboard,
      });
    } else {
      await bot.api.sendMessage(adminChatId, caption, {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      });
    }
  } catch (err) {
    console.error("Failed to forward payment to admin group:", err);
  }
}
