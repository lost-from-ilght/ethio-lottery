import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { approvePaymentById } from "@/lib/payment-actions";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await approvePaymentById(id, "MANUAL_APPROVED");
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || "Approval failed" },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
