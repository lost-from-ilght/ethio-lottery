import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import crypto from "crypto";
import sharp from "sharp";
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

    const rawBuffer = Buffer.from(await file.arrayBuffer());

    // Optimize image with sharp so it is fast to serve and compact for serverless data URLs
    const optimizedBuffer = await sharp(rawBuffer)
      .resize({ width: 1200, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();

    const filename = `${crypto.randomUUID()}.webp`;

    // On local / Render (writable filesystem), save to public/uploads/prizes/
    if (process.env.VERCEL !== "1") {
      try {
        const dir = path.join(process.cwd(), "public", "uploads", "prizes");
        await mkdir(dir, { recursive: true });
        await writeFile(path.join(dir, filename), optimizedBuffer);
        return NextResponse.json({
          ok: true,
          url: `/uploads/prizes/${filename}`,
        });
      } catch {
        // Fall through to inline data URL if filesystem is read-only
      }
    }

    // On Vercel serverless (read-only public/), return an optimized base64 data URL
    // stored directly in PostgreSQL so it never 404s across serverless instances.
    const dataUrl = `data:image/webp;base64,${optimizedBuffer.toString("base64")}`;
    return NextResponse.json({
      ok: true,
      url: dataUrl,
    });
  } catch (err) {
    console.error("Upload prize image error:", err);
    return NextResponse.json(
      { error: "Failed to upload prize image" },
      { status: 500 }
    );
  }
}
