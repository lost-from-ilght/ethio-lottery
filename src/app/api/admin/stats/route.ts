import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/admin-auth";
import { PaymentStatus } from "@prisma/client";

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [pools, payments, uniquePlayers] = await Promise.all([
    prisma.pool.findMany({
      include: {
        payments: {
          where: {
            status: {
              in: [PaymentStatus.AUTO_APPROVED, PaymentStatus.MANUAL_APPROVED],
            },
          },
          select: { amountExpected: true, amountVerified: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.payment.findMany({
      select: { status: true, amountExpected: true, amountVerified: true },
    }),
    prisma.user.count(),
  ]);

  const pendingReviewsCount = payments.filter(
    (p) => p.status === PaymentStatus.MANUAL_PENDING
  ).length;
  const autoApprovedCount = payments.filter(
    (p) => p.status === PaymentStatus.AUTO_APPROVED
  ).length;
  const totalProcessed = payments.filter(
    (p) => p.status !== PaymentStatus.MANUAL_PENDING
  ).length;

  const autoVerificationRate =
    totalProcessed > 0
      ? Math.round((autoApprovedCount / totalProcessed) * 100)
      : 0;

  const revenueByPool = pools.map((pool) => {
    const collectedEtb = pool.payments.reduce(
      (sum, p) => sum + (p.amountVerified ?? p.amountExpected),
      0
    );
    return {
      id: pool.id,
      title: pool.title,
      status: pool.status,
      collectedEtb,
      approvedPayments: pool.payments.length,
    };
  });

  const totalRevenueEtb = revenueByPool.reduce(
    (sum, p) => sum + p.collectedEtb,
    0
  );

  return NextResponse.json({
    totalRevenueEtb,
    autoVerificationRate,
    pendingReviewsCount,
    uniquePlayers,
    autoApprovedCount,
    totalPayments: payments.length,
    revenueByPool,
  });
}
