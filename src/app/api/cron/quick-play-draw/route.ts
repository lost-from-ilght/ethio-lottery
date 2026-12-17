import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PoolStatus, PoolType, TicketStatus } from "@prisma/client";
import { notifyUserDrawVideo } from "@/lib/bot";

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") || "";
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const quickPools = await prisma.pool.findMany({
      where: {
        type: PoolType.QUICK_PLAY,
        status: PoolStatus.OPEN,
      },
      include: {
        prizes: { orderBy: { rank: "asc" } },
        tickets: {
          where: { status: TicketStatus.PAID },
          include: { user: true },
        },
      },
    });

    const drawn: Array<{ poolId: string; winningNumber: number }> = [];

    for (const pool of quickPools) {
      if (pool.tickets.length < pool.totalSlots) continue;

      const idx = crypto.randomInt(0, pool.tickets.length);
      const winningTicket = pool.tickets[idx];

      await prisma.$transaction(async (tx) => {
        if (pool.prizes[0]) {
          await tx.poolPrize.update({
            where: { id: pool.prizes[0].id },
            data: { winningNumber: winningTicket.number },
          });
        }
        await tx.pool.update({
          where: { id: pool.id },
          data: { status: PoolStatus.COMPLETED },
        });
      });

      const uniqueUsers = new Map<string, bigint>();
      for (const t of pool.tickets) {
        uniqueUsers.set(t.userId, t.user.telegramId);
      }

      const winnersText = `🥇 1st Place: #${winningTicket.number} (${pool.prizes[0]?.title || "Grand Prize"})`;
      for (const tgId of uniqueUsers.values()) {
        await notifyUserDrawVideo({
          telegramId: tgId,
          poolTitle: pool.title,
          drawVideoUrl:
            pool.drawVideoUrl ||
            process.env.MINI_APP_URL ||
            "https://t.me",
          winnersText,
        });
      }

      drawn.push({ poolId: pool.id, winningNumber: winningTicket.number });
    }

    return NextResponse.json({ ok: true, drawn });
  } catch (err) {
    console.error("Quick Play draw error:", err);
    return NextResponse.json(
      { error: "Failed to run Quick Play draw" },
      { status: 500 }
    );
  }
}
