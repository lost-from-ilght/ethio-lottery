import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser, serializeUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    user: serializeUser(user),
    paymentConfig: {
      cbeAccount: process.env.RECEIVER_CBE_ACCOUNT || "1000123456789",
      cbeName: process.env.RECEIVER_CBE_NAME || "Ethio Lottery Platform",
      telebirrPhone: process.env.RECEIVER_TELEBIRR_PHONE || "0911223344",
      telebirrName:
        process.env.RECEIVER_TELEBIRR_NAME || "Ethio Lottery Platform",
    },
  });
}
