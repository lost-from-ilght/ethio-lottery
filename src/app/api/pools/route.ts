import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cleanupExpiredLocks } from "@/lib/redis";
import { PoolStatus, TicketStatus } from "@prisma/client";

export async function GET(req: NextRequest) {
  try {
    await cleanupExpiredLocks();

    const statusParam = req.nextUrl.searchParams.get("status");
    const where = statusParam
      ? { status: statusParam as PoolStatus }
      : undefined;

    const pools = await prisma.pool.findMany({
      where,
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      include: {
        prizes: {
          orderBy: { rank: "asc" },
        },
        tickets: {
          select: {
            status: true,
          },
        },
      },
    });

    const formatted = pools.map((pool) => {
      const paidCount = pool.tickets.filter(
        (t) => t.status === TicketStatus.PAID
      ).length;
      const pendingCount = pool.tickets.filter(
        (t) => t.status === TicketStatus.PENDING_REVIEW
      ).length;
      const lockedCount = pool.tickets.filter(
        (t) => t.status === TicketStatus.LOCKED
      ).length;

      return {
        id: pool.id,
        title: pool.title,
        description: pool.description,
        type: pool.type,
        totalSlots: pool.totalSlots,
        ticketPrice: pool.ticketPrice,
        status: pool.status,
        drawVideoUrl: pool.drawVideoUrl,
        bannerUrl: pool.bannerUrl,
        featured: pool.featured,
        createdAt: pool.createdAt.toISOString(),
        prizes: pool.prizes,
        soldCount: paidCount + pendingCount,
        paidCount,
        pendingCount,
        lockedCount,
      };
    });

    return NextResponse.json({ pools: formatted });
  } catch (err) {
    console.error("GET /api/pools error:", err);
    return NextResponse.json(
      { error: "Failed to load pools" },
      { status: 500 }
    );
  }
}
