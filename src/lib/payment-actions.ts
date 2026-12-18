import { PaymentStatus, PoolType, TicketStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { releaseNumberLocks } from "./redis";
import {
  notifyUserTicketApproved,
  notifyUserTicketRejected,
} from "./bot";
import { runQuickPlayDraws } from "./quick-play-draw";

export async function approvePaymentById(
  paymentId: string,
  approvalType: "AUTO_APPROVED" | "MANUAL_APPROVED" = "MANUAL_APPROVED",
  amountVerified?: number
): Promise<{ ok: boolean; error?: string }> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      user: true,
      pool: true,
      tickets: true,
    },
  });

  if (!payment) {
    return { ok: false, error: "Payment not found" };
  }

  if (
    payment.status === PaymentStatus.AUTO_APPROVED ||
    payment.status === PaymentStatus.MANUAL_APPROVED
  ) {
    return { ok: false, error: "Payment is already approved" };
  }

  const ticketNumbers = payment.tickets.map((t) => t.number);

  await prisma.$transaction([
    prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: approvalType,
        amountVerified: amountVerified ?? payment.amountVerified ?? payment.amountExpected,
        failReason: null,
      },
    }),
    prisma.ticket.updateMany({
      where: { paymentId: payment.id },
      data: {
        status: TicketStatus.PAID,
        lockedUntil: null,
      },
    }),
  ]);

  await releaseNumberLocks(payment.poolId, ticketNumbers);

  await notifyUserTicketApproved({
    telegramId: payment.user.telegramId,
    poolTitle: payment.pool.title,
    numbers: ticketNumbers,
    amount: payment.amountExpected,
    txRef: payment.txRef,
  });

  if (payment.pool.type === PoolType.QUICK_PLAY) {
    await runQuickPlayDraws(payment.poolId);
  }

  return { ok: true };
}

export async function rejectPaymentById(
  paymentId: string,
  reason: string
): Promise<{ ok: boolean; error?: string }> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      user: true,
      pool: true,
      tickets: true,
    },
  });

  if (!payment) {
    return { ok: false, error: "Payment not found" };
  }

  if (payment.status === PaymentStatus.REJECTED) {
    return { ok: false, error: "Payment is already rejected" };
  }

  const ticketNumbers = payment.tickets.map((t) => t.number);

  await prisma.$transaction([
    prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.REJECTED,
        failReason: reason,
      },
    }),
    prisma.ticket.deleteMany({
      where: {
        paymentId: payment.id,
        status: { not: TicketStatus.PAID },
      },
    }),
  ]);

  await releaseNumberLocks(payment.poolId, ticketNumbers);

  await notifyUserTicketRejected({
    telegramId: payment.user.telegramId,
    poolTitle: payment.pool.title,
    numbers: ticketNumbers,
    reason,
  });

  return { ok: true };
}
