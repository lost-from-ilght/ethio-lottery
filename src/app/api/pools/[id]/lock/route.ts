import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  acquireNumberLocks,
  cleanupExpiredLocks,
  releaseNumberLocks,
} from "@/lib/redis";
import { PoolStatus, PoolType, TicketStatus } from "@prisma/client";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: poolId } = await context.params;
    const body = await req.json();

    const pool = await prisma.pool.findUnique({ where: { id: poolId } });
    if (!pool) {
      return NextResponse.json({ error: "Pool not found" }, { status: 404 });
    }
    if (pool.status !== PoolStatus.OPEN) {
      return NextResponse.json(
        { error: "This pool is no longer open for ticket purchases" },
        { status: 400 }
      );
    }

    await cleanupExpiredLocks(poolId);

    let targetNumbers: number[] = [];

    if (
      pool.type === PoolType.QUICK_PLAY &&
      typeof body.quickPlayCount === "number"
    ) {
      const count = Math.min(Math.max(1, Math.floor(body.quickPlayCount)), 20);
      const taken = await prisma.ticket.findMany({
        where: { poolId },
        select: { number: true },
      });
      const takenSet = new Set(taken.map((t) => t.number));
      const available: number[] = [];
      for (let i = 1; i <= pool.totalSlots; i++) {
        if (!takenSet.has(i)) available.push(i);
      }

      if (available.length < count) {
        return NextResponse.json(
          { error: `Only ${available.length} slots left in this pool` },
          { status: 409 }
        );
      }

      // Shuffle and pick `count` numbers
      for (let i = available.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [available[i], available[j]] = [available[j], available[i]];
      }
      targetNumbers = available.slice(0, count).sort((a, b) => a - b);
    } else if (Array.isArray(body.numbers)) {
      targetNumbers = body.numbers
        .map((n: unknown) => Number(n))
        .filter(
          (n: number) =>
            Number.isInteger(n) && n >= 1 && n <= pool.totalSlots
        );
    }

    if (targetNumbers.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one valid number" },
        { status: 400 }
      );
    }

    const lockResult = await acquireNumberLocks(
      poolId,
      targetNumbers,
      user.id
    );

    if (!lockResult.ok) {
      return NextResponse.json(
        {
          error: "Some selected numbers are no longer available",
          conflictNumbers: lockResult.conflictNumbers,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      ok: true,
      numbers: targetNumbers,
      lockedUntil: lockResult.lockedUntil.toISOString(),
      totalAmount: targetNumbers.length * pool.ticketPrice,
    });
  } catch (err) {
    console.error("POST /api/pools/[id]/lock error:", err);
    return NextResponse.json(
      { error: "Failed to lock numbers" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: poolId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const numbers: number[] = Array.isArray(body.numbers)
      ? body.numbers.map(Number).filter(Number.isInteger)
      : [];

    const where = {
      poolId,
      userId: user.id,
      status: TicketStatus.LOCKED,
      ...(numbers.length > 0 ? { number: { in: numbers } } : {}),
    };

    const userLocked = await prisma.ticket.findMany({
      where,
      select: { number: true },
    });

    await prisma.ticket.deleteMany({ where });
    await releaseNumberLocks(
      poolId,
      userLocked.map((t) => t.number)
    );

    return NextResponse.json({ ok: true, released: userLocked.length });
  } catch (err) {
    console.error("DELETE /api/pools/[id]/lock error:", err);
    return NextResponse.json(
      { error: "Failed to release locks" },
      { status: 500 }
    );
  }
}
