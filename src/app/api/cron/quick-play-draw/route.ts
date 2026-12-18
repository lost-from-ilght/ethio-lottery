import { NextRequest, NextResponse } from "next/server";
import { runQuickPlayDraws } from "@/lib/quick-play-draw";

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}

async function handleCron(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") || "";
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const drawn = await runQuickPlayDraws();
    return NextResponse.json({ ok: true, drawn });
  } catch (err) {
    console.error("Quick Play draw error:", err);
    return NextResponse.json(
      { error: "Failed to run Quick Play draw" },
      { status: 500 }
    );
  }
}
