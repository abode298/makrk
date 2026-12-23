import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireOwner } from "@/lib/supabase/require-owner";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;
  try {
    const body = await request.json();
    const paragraphId = String(body.paragraphId || "");
    const mimeType = String(body.mimeType || "");
    const fileName = String(body.fileName || "media");
    const size = Number(body.size || 0);
    if (!/^[0-9a-f-]{36}$/i.test(paragraphId)) return NextResponse.json({ error: "معرّف الفقرة غير صحيح." }, { status: 400 });
    const isImage = mimeType.startsWith("image/");
    const isVideo = mimeType.startsWith("video/");
    if (!isImage && !isVideo) return NextResponse.json({ error: "يسمح بالصور والفيديو فقط." }, { status: 415 });
    if (size <= 0 || size > (isVideo ? 100 : 15) * 1024 * 1024) return NextResponse.json({ error: isVideo ? "حجم الفيديو يجب ألا يتجاوز 100 ميجابايت." : "حجم الصورة يجب ألا يتجاوز 15 ميجابايت." }, { status: 413 });
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) throw new Error("إعدادات التخزين غير مكتملة.");
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const bucket = "makrk-media";
    const { data: buckets } = await supabase.storage.listBuckets();
    if (!buckets?.some(item => item.name === bucket)) {
      const { error } = await supabase.storage.createBucket(bucket, { public: true, fileSizeLimit: "100MB", allowedMimeTypes: ["image/*", "video/*"] });
      if (error && !/already exists/i.test(error.message)) throw error;
    }
    const extension = fileName.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "bin";
    const objectPath = `${paragraphId}/${crypto.randomUUID()}.${extension}`;
    const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(objectPath);
    if (error || !data) throw error || new Error("تعذر تجهيز رابط الرفع.");
    return NextResponse.json({ path: objectPath, token: data.token, bucket, type: isVideo ? "video" : "image" });
  } catch (error) {
    console.error("Paragraph media signed upload:", error);
    return NextResponse.json({ error: "تعذر تجهيز رفع الملف. حاول مجدداً." }, { status: 500 });
  }
}
