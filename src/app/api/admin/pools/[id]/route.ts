import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/admin-auth";
import { PoolStatus, PoolType } from "@prisma/client";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();

    const data: Record<string, unknown> = {};
    if (body.title !== undefined) data.title = String(body.title);
    if (body.description !== undefined)
      data.description = body.description ? String(body.description) : null;
    if (body.type !== undefined)
      data.type =
        body.type === PoolType.QUICK_PLAY
          ? PoolType.QUICK_PLAY
          : PoolType.MANUAL_VIDEO;
    if (body.totalSlots !== undefined)
      data.totalSlots = Number(body.totalSlots);
    if (body.ticketPrice !== undefined)
      data.ticketPrice = Number(body.ticketPrice);
    if (body.status !== undefined) data.status = body.status as PoolStatus;
    if (body.featured !== undefined) data.featured = Boolean(body.featured);
    if (body.bannerUrl !== undefined)
      data.bannerUrl = body.bannerUrl ? String(body.bannerUrl) : null;
    if (body.drawVideoUrl !== undefined)
      data.drawVideoUrl = body.drawVideoUrl ? String(body.drawVideoUrl) : null;

    const pool = await prisma.$transaction(async (tx) => {
      const updated = await tx.pool.update({
        where: { id },
        data,
      });

      if (Array.isArray(body.prizes)) {
        await tx.poolPrize.deleteMany({ where: { poolId: id } });
        await tx.poolPrize.createMany({
          data: (
            body.prizes as Array<{
              rank: number;
              title: string;
              imageUrl?: string;
            }>
          ).map((pr, idx) => ({
            poolId: id,
            rank: Number(pr.rank || idx + 1),
            title: String(pr.title),
            imageUrl: pr.imageUrl || "/images/prizes/cash.svg",
          })),
        });
      }

      return tx.pool.findUnique({
        where: { id: updated.id },
        include: { prizes: { orderBy: { rank: "asc" } } },
      });
    });

    return NextResponse.json({ pool });
  } catch (err) {
    console.error("PATCH /api/admin/pools/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update pool" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    await prisma.pool.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/pools/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete pool" },
      { status: 500 }
    );
  }
}
