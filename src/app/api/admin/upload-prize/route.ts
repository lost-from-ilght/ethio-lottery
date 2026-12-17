import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { isAdminRequest } from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = path.extname(file.name || "") || ".png";
    const filename = `${crypto.randomUUID()}${ext}`;
    try {
      const dir = path.join(process.cwd(), "public", "uploads", "prizes");
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, filename), buffer);
    } catch {
      const tmpDir = path.join("/tmp", "uploads", "prizes");
      await mkdir(tmpDir, { recursive: true });
      await writeFile(path.join(tmpDir, filename), buffer);
    }

    return NextResponse.json({
      ok: true,
      url: `/uploads/prizes/${filename}`,
    });
  } catch (err) {
    console.error("Upload prize image error:", err);
    return NextResponse.json(
      { error: "Failed to upload prize image" },
      { status: 500 }
    );
  }
}
