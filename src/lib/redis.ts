import Redis from "ioredis";
import { prisma } from "./prisma";
import { TicketStatus } from "@prisma/client";

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

const redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:16379";

export const redis =
  globalForRedis.redis ??
  new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
    tls: redisUrl.startsWith("rediss://") ? {} : undefined,
  });

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}

const LOCK_TTL_SECONDS = 600; // 10 minutes
const REVIEW_TTL_SECONDS = 1800; // 30 minutes

export function lockKey(poolId: string, num: number): string {
  return `pool:${poolId}:num:${num}`;
}

/**
 * Cleans up expired LOCKED tickets in PostgreSQL so they become available again.
 */
export async function cleanupExpiredLocks(poolId?: string): Promise<number> {
  const now = new Date();
  const where = {
    status: TicketStatus.LOCKED,
    lockedUntil: { lt: now },
    ...(poolId ? { poolId } : {}),
  };

  const result = await prisma.ticket.deleteMany({ where });
  return result.count;
}

/**
 * Atomically acquires Redis locks for a list of numbers in a pool,
 * and creates/updates the corresponding Ticket rows as LOCKED (10 minutes).
 * Rolls back acquired Redis keys if any number fails to lock.
 */
export async function acquireNumberLocks(
  poolId: string,
  numbers: number[],
  userId: string
): Promise<{ ok: true; lockedUntil: Date } | { ok: false; conflictNumbers: number[] }> {
  await cleanupExpiredLocks(poolId);

  const uniqueNumbers = Array.from(new Set(numbers)).sort((a, b) => a - b);
  if (uniqueNumbers.length === 0) {
    return { ok: false, conflictNumbers: [] };
  }

  // Check DB first for PAID or PENDING_REVIEW or active LOCKED by someone else
  const existing = await prisma.ticket.findMany({
    where: {
      poolId,
      number: { in: uniqueNumbers },
    },
    select: {
      number: true,
      status: true,
      userId: true,
      lockedUntil: true,
    },
  });

  const now = new Date();
  const dbConflicts: number[] = [];
  for (const t of existing) {
    if (t.status === TicketStatus.PAID || t.status === TicketStatus.PENDING_REVIEW) {
      dbConflicts.push(t.number);
    } else if (
      t.status === TicketStatus.LOCKED &&
      t.userId !== userId &&
      t.lockedUntil &&
      t.lockedUntil > now
    ) {
      dbConflicts.push(t.number);
    }
  }

  if (dbConflicts.length > 0) {
    return { ok: false, conflictNumbers: dbConflicts };
  }

  // Acquire Redis NX locks
  const acquiredKeys: string[] = [];
  const conflictNumbers: number[] = [];

  for (const num of uniqueNumbers) {
    const key = lockKey(poolId, num);
    const currentHolder = await redis.get(key);
    if (currentHolder === userId) {
      // Refresh own lock
      await redis.expire(key, LOCK_TTL_SECONDS);
      acquiredKeys.push(key);
      continue;
    }

    const res = await redis.set(key, userId, "EX", LOCK_TTL_SECONDS, "NX");
    if (res === "OK") {
      acquiredKeys.push(key);
    } else {
      conflictNumbers.push(num);
    }
  }

  if (conflictNumbers.length > 0) {
    // Rollback newly acquired keys that weren't previously ours
    if (acquiredKeys.length > 0) {
      for (const k of acquiredKeys) {
        const val = await redis.get(k);
        if (val === userId) {
          await redis.del(k);
        }
      }
    }
    return { ok: false, conflictNumbers };
  }

  const lockedUntil = new Date(Date.now() + LOCK_TTL_SECONDS * 1000);

  // Upsert Ticket rows in DB as LOCKED
  await prisma.$transaction(
    uniqueNumbers.map((num) =>
      prisma.ticket.upsert({
        where: {
          poolId_number: { poolId, number: num },
        },
        update: {
          userId,
          status: TicketStatus.LOCKED,
          lockedUntil,
          paymentId: null,
        },
        create: {
          poolId,
          number: num,
          userId,
          status: TicketStatus.LOCKED,
          lockedUntil,
        },
      })
    )
  );

  return { ok: true, lockedUntil };
}

/**
 * Extends Redis locks to 30 minutes when a user submits a payment screenshot.
 */
export async function extendLocksForReview(
  poolId: string,
  numbers: number[],
  userId: string
): Promise<Date> {
  const lockedUntil = new Date(Date.now() + REVIEW_TTL_SECONDS * 1000);
  await Promise.all(
    numbers.map((num) =>
      redis.set(lockKey(poolId, num), userId, "EX", REVIEW_TTL_SECONDS)
    )
  );
  return lockedUntil;
}

/**
 * Releases Redis locks for a list of numbers (e.g., on rejection or cancellation).
 */
export async function releaseNumberLocks(
  poolId: string,
  numbers: number[]
): Promise<void> {
  if (numbers.length === 0) return;
  const keys = numbers.map((n) => lockKey(poolId, n));
  await redis.del(...keys);
}
