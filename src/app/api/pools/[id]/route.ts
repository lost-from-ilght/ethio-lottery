import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cleanupExpiredLocks } from "@/lib/redis";
import { getAuthenticatedUser } from "@/lib/auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await cleanupExpiredLocks(id);

    const user = await getAuthenticatedUser(req);

    const pool = await prisma.pool.findUnique({
      where: { id },
      include: {
        prizes: {
          orderBy: { rank: "asc" },
        },
        tickets: {
          select: {
            number: true,
            status: true,
            userId: true,
            lockedUntil: true,
          },
        },
      },
    });

    if (!pool) {
      return NextResponse.json({ error: "Pool not found" }, { status: 404 });
    }

    const tickets = pool.tickets.map((t) => ({
      number: t.number,
      status: t.status,
      lockedUntil: t.lockedUntil?.toISOString() ?? null,
      isMine: user ? t.userId === user.id : false,
    }));

    return NextResponse.json({
      pool: {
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
        tickets,
      },
    });
  } catch (err) {
    console.error("GET /api/pools/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load pool details" },
      { status: 500 }
    );
  }
}
