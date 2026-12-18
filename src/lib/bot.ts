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

/**
 * Formats available vs taken numbers in a monospace table and posts
 * the pool announcement + inline link to the configured Telegram group.
 */
export async function postPoolBoardToTelegram(poolId: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const bot = getBot();
  const targetChatId =
    process.env.TELEGRAM_GROUP_CHAT_ID || process.env.TELEGRAM_ADMIN_CHAT_ID;

  if (!bot || !targetChatId) {
    return {
      ok: false,
      error: "Bot token or TELEGRAM_GROUP_CHAT_ID / TELEGRAM_ADMIN_CHAT_ID not configured",
    };
  }

  const pool = await prisma.pool.findUnique({
    where: { id: poolId },
    include: {
      prizes: { orderBy: { rank: "asc" } },
      tickets: {
        select: { number: true, status: true },
      },
    },
  });

  if (!pool) {
    return { ok: false, error: "Pool not found" };
  }

  const takenSet = new Set(pool.tickets.map((t) => t.number));
  const availableCount = pool.totalSlots - takenSet.size;

  // Build monospace table of available numbers (cap at 300 cells for Telegram 4096-char limit)
  const displayLimit = Math.min(pool.totalSlots, 300);
  const padWidth = pool.totalSlots >= 100 ? 3 : 2;
  const cols = 10;
  const rows: string[] = [];

  for (let start = 1; start <= displayLimit; start += cols) {
    const cells: string[] = [];
    for (let n = start; n < start + cols && n <= displayLimit; n++) {
      if (takenSet.has(n)) {
        cells.push("×".padStart(padWidth, " "));
      } else {
        cells.push(String(n).padStart(padWidth, "0"));
      }
    }
    rows.push(cells.join(" "));
  }

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const prizesText = pool.prizes
    .map((pr) => {
      const badge =
        pr.rank === 1 ? "🥇" : pr.rank === 2 ? "🥈" : pr.rank === 3 ? "🥉" : `#${pr.rank}`;
      return `${badge} ${escapeHtml(pr.title)}`;
    })
    .join("\n");

  const tableText = rows.join("\n");
  const truncatedNote =
    pool.totalSlots > displayLimit
      ? `\n... እና ሌሎች ${pool.totalSlots - displayLimit} ቁጥሮች`
      : "";

  const text =
    `🎉 <b>አዲስ ሎተሪ! — ${escapeHtml(pool.title)}</b>\n` +
    (pool.description ? `${escapeHtml(pool.description)}\n` : "") +
    `\n💰 የትኬት ዋጋ: <b>${pool.ticketPrice} ብር</b>\n` +
    `🎟️ ክፍት ቁጥሮች: <b>${availableCount} / ${pool.totalSlots}</b>\n` +
    (prizesText ? `\n🏆 <b>ሽልማቶች:</b>\n${prizesText}\n` : "") +
    `\n📋 <b>ያልተያዙ ቁጥሮች (Available):</b>\n` +
    `<pre>${tableText}${truncatedNote}</pre>`;

  const appUrl = (
    process.env.MINI_APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://ethio-lottery.vercel.app"
  ).replace(/\/+$/, "");

  // Use t.me/<bot>?startapp=pool_<id> so tapping in a Telegram group launches inside the Telegram Mini App
  const botUsername = (process.env.TELEGRAM_BOT_USERNAME || "")
    .replace(/^@/, "")
    .trim();
  const launchUrl = botUsername
    ? `https://t.me/${botUsername}?startapp=pool_${pool.id}`
    : `${appUrl}/pool/${pool.id}`;

  const keyboard = new InlineKeyboard().url(
    "🎟️ ቁጥር ይምረጡ (Open Mini App)",
    launchUrl
  );

  // Resolve banner image buffer if pool.bannerUrl is set (supports base64 data URLs & local files/SVGs)
  let bannerFile: InputFile | string | null = null;
  if (pool.bannerUrl) {
    if (pool.bannerUrl.startsWith("data:image/")) {
      const base64Part = pool.bannerUrl.split(",")[1];
      if (base64Part) {
        bannerFile = new InputFile(
          Buffer.from(base64Part, "base64"),
          "banner.webp"
        );
      }
    } else if (pool.bannerUrl.startsWith("http")) {
      bannerFile = pool.bannerUrl;
    } else if (pool.bannerUrl.startsWith("/")) {
      const absBanner = path.join(
        process.cwd(),
        "public",
        pool.bannerUrl.replace(/^\/+/, "")
      );
      if (fs.existsSync(absBanner)) {
        if (absBanner.toLowerCase().endsWith(".svg")) {
          try {
            const sharpMod = (await import("sharp")).default;
            const pngBuf = await sharpMod(absBanner).png().toBuffer();
            bannerFile = new InputFile(pngBuf, "banner.png");
          } catch {
            bannerFile = null;
          }
        } else {
          bannerFile = new InputFile(absBanner);
        }
      }
    }
  }

  try {
    if (bannerFile) {
      if (text.length <= 1024) {
        await bot.api.sendPhoto(targetChatId, bannerFile, {
          caption: text,
          parse_mode: "HTML",
          reply_markup: keyboard,
        });
      } else {
        // Caption exceeds Telegram's 1024-char photo caption limit: send banner first, then table
        const shortCaption =
          `🎉 <b>አዲስ ሎተሪ! — ${escapeHtml(pool.title)}</b>\n` +
          `💰 የትኬት ዋጋ: <b>${pool.ticketPrice} ብር</b> • ክፍት: <b>${availableCount}/${pool.totalSlots}</b>`;
        await bot.api.sendPhoto(targetChatId, bannerFile, {
          caption: shortCaption,
          parse_mode: "HTML",
        });
        await bot.api.sendMessage(targetChatId, text, {
          parse_mode: "HTML",
          reply_markup: keyboard,
        });
      }
    } else {
      await bot.api.sendMessage(targetChatId, text, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
    }
    return { ok: true };
  } catch (err) {
    console.error("Failed to post pool board to Telegram:", err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Telegram sendMessage failed",
    };
  }
}
