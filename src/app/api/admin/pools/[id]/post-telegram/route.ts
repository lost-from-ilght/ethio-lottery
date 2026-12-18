import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { postPoolBoardToTelegram } from "@/lib/bot";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await postPoolBoardToTelegram(id);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || "Failed to post to Telegram" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
