import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/admin-auth";
import { PaymentStatus } from "@prisma/client";

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const filter = req.nextUrl.searchParams.get("filter") || "pending";

  const where =
    filter === "pending"
      ? { status: PaymentStatus.MANUAL_PENDING }
      : filter === "auto"
      ? { status: PaymentStatus.AUTO_APPROVED }
      : undefined;

  const payments = await prisma.payment.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      user: true,
      pool: { select: { id: true, title: true } },
      tickets: {
        select: { number: true, status: true },
        orderBy: { number: "asc" },
      },
    },
  });

  return NextResponse.json({
    payments: payments.map((p) => ({
      id: p.id,
      provider: p.provider,
      txRef: p.txRef,
      amountExpected: p.amountExpected,
      amountVerified: p.amountVerified,
      screenshotPath: p.screenshotPath,
      status: p.status,
      failReason: p.failReason,
      createdAt: p.createdAt.toISOString(),
      pool: p.pool,
      user: {
        id: p.user.id,
        telegramId: p.user.telegramId.toString(),
        username: p.user.username,
        firstName: p.user.firstName,
      },
      numbers: p.tickets.map((t) => t.number),
    })),
  });
}
