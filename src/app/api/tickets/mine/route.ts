import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import { cleanupExpiredLocks } from "@/lib/redis";

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await cleanupExpiredLocks();

    const tickets = await prisma.ticket.findMany({
      where: { userId: user.id },
      orderBy: [{ createdAt: "desc" }, { number: "asc" }],
      include: {
        pool: {
          include: {
            prizes: {
              orderBy: { rank: "asc" },
            },
          },
        },
        payment: {
          select: {
            id: true,
            provider: true,
            txRef: true,
            amountExpected: true,
            status: true,
            failReason: true,
            createdAt: true,
          },
        },
      },
    });

    return NextResponse.json({
      tickets: tickets.map((t) => ({
        id: t.id,
        poolId: t.poolId,
        poolTitle: t.pool.title,
        poolStatus: t.pool.status,
        poolType: t.pool.type,
        drawVideoUrl: t.pool.drawVideoUrl,
        number: t.number,
        status: t.status,
        lockedUntil: t.lockedUntil?.toISOString() ?? null,
        createdAt: t.createdAt.toISOString(),
        prizes: t.pool.prizes,
        payment: t.payment
          ? {
              ...t.payment,
              createdAt: t.payment.createdAt.toISOString(),
            }
          : null,
      })),
    });
  } catch (err) {
    console.error("GET /api/tickets/mine error:", err);
    return NextResponse.json(
      { error: "Failed to load tickets" },
      { status: 500 }
    );
  }
}
