import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/admin-auth";
import { TicketStatus } from "@prisma/client";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const pool = await prisma.pool.findUnique({
    where: { id },
    include: {
      tickets: {
        where: { status: TicketStatus.PAID },
        orderBy: { number: "asc" },
        include: {
          user: {
            select: {
              username: true,
              firstName: true,
              telegramId: true,
            },
          },
        },
      },
    },
  });

  if (!pool) {
    return NextResponse.json({ error: "Pool not found" }, { status: 404 });
  }

  const rows = pool.tickets.map((t) => ({
    number: t.number,
    username: t.user.username ? `@${t.user.username}` : "",
    name: t.user.firstName,
  }));

  const csvHeader = "Number,Telegram Username,Name";
  const csvRows = rows.map(
    (r) => `${r.number},"${r.username}","${r.name.replace(/"/g, '""')}"`
  );
  const csv = [csvHeader, ...csvRows].join("\n");

  const telegramLines = rows.map(
    (r) =>
      `#${String(r.number).padStart(3, "0")} — ${r.name}${r.username ? ` (${r.username})` : ""}`
  );
  const telegramMessage =
    `🎟️ *Official Draw Sheet: ${pool.title}*\n` +
    `Total Confirmed Tickets: ${rows.length} / ${pool.totalSlots}\n\n` +
    (telegramLines.length > 0
      ? telegramLines.join("\n")
      : "No confirmed tickets yet.");

  return NextResponse.json({
    poolTitle: pool.title,
    csv,
    telegramMessage,
    count: rows.length,
  });
}
