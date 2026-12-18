import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/admin-auth";
import { postPoolBoardToTelegram } from "@/lib/bot";
import { PoolStatus, PoolType, TicketStatus } from "@prisma/client";

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const pools = await prisma.pool.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      prizes: { orderBy: { rank: "asc" } },
      tickets: { select: { status: true } },
    },
  });

  return NextResponse.json({
    pools: pools.map((p) => ({
      ...p,
      createdAt: p.createdAt.toISOString(),
      paidCount: p.tickets.filter((t) => t.status === TicketStatus.PAID).length,
      pendingCount: p.tickets.filter(
        (t) => t.status === TicketStatus.PENDING_REVIEW
      ).length,
    })),
  });
}

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      title,
      description,
      type = PoolType.MANUAL_VIDEO,
      totalSlots,
      ticketPrice,
      bannerUrl,
      featured = false,
      prizes = [],
    } = body;

    if (!title || !totalSlots || !ticketPrice) {
      return NextResponse.json(
        { error: "Title, totalSlots, and ticketPrice are required" },
        { status: 400 }
      );
    }

    const pool = await prisma.pool.create({
      data: {
        title: String(title),
        description: description ? String(description) : null,
        type:
          type === PoolType.QUICK_PLAY
            ? PoolType.QUICK_PLAY
            : PoolType.MANUAL_VIDEO,
        totalSlots: Number(totalSlots),
        ticketPrice: Number(ticketPrice),
        status: PoolStatus.OPEN,
        bannerUrl: bannerUrl ? String(bannerUrl) : null,
        featured: Boolean(featured),
        prizes: {
          create: (
            prizes as Array<{ rank: number; title: string; imageUrl?: string }>
          ).map((pr, idx) => ({
            rank: Number(pr.rank || idx + 1),
            title: String(pr.title),
            imageUrl: pr.imageUrl || "/images/prizes/cash.svg",
          })),
        },
      },
      include: { prizes: { orderBy: { rank: "asc" } } },
    });

    // Post the new pool + available numbers table to the Telegram group
    await postPoolBoardToTelegram(pool.id);

    return NextResponse.json({ pool }, { status: 201 });
  } catch (err) {
    console.error("POST /api/admin/pools error:", err);
    return NextResponse.json(
      { error: "Failed to create pool" },
      { status: 500 }
    );
  }
}
