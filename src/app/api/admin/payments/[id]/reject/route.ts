import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { rejectPaymentById } from "@/lib/payment-actions";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const reason =
    typeof body.reason === "string" && body.reason.trim()
      ? body.reason.trim()
      : "Receipt could not be verified by admin";

  const result = await rejectPaymentById(id, reason);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || "Rejection failed" },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
