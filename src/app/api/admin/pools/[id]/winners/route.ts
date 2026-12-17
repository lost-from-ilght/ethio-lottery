import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/admin-auth";
import { PoolStatus, TicketStatus } from "@prisma/client";
import { notifyUserDrawVideo } from "@/lib/bot";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const drawVideoUrl = String(body.drawVideoUrl || "").trim();
    const winners = body.winners as Array<{
      prizeId: string;
      winningNumber: number;
    }>;

    if (!drawVideoUrl) {
      return NextResponse.json(
        { error: "Draw video URL is required" },
        { status: 400 }
      );
    }

    if (!Array.isArray(winners) || winners.length === 0) {
      return NextResponse.json(
        { error: "At least one winning number is required" },
        { status: 400 }
      );
    }

    const pool = await prisma.$transaction(async (tx) => {
      for (const w of winners) {
        await tx.poolPrize.update({
          where: { id: w.prizeId },
          data: { winningNumber: Number(w.winningNumber) },
        });
      }

      return tx.pool.update({
        where: { id },
        data: {
          status: PoolStatus.COMPLETED,
          drawVideoUrl,
        },
        include: {
          prizes: { orderBy: { rank: "asc" } },
          tickets: {
            where: { status: TicketStatus.PAID },
            include: { user: true },
          },
        },
      });
    });

    const rankEmoji = (r: number) =>
      r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : `#${r}`;

    const winnersText = pool.prizes
      .map(
        (pr) =>
          `${rankEmoji(pr.rank)} ${pr.title}: *#${pr.winningNumber ?? "—"}*`
      )
      .join("\n");

    const uniqueTelegramIds = new Map<string, bigint>();
    for (const t of pool.tickets) {
      uniqueTelegramIds.set(t.userId, t.user.telegramId);
    }

    for (const tgId of uniqueTelegramIds.values()) {
      await notifyUserDrawVideo({
        telegramId: tgId,
        poolTitle: pool.title,
        drawVideoUrl,
        winnersText,
      });
    }

    return NextResponse.json({ ok: true, pool });
  } catch (err) {
    console.error("POST /api/admin/pools/[id]/winners error:", err);
    return NextResponse.json(
      { error: "Failed to publish winners" },
      { status: 500 }
    );
  }
}
