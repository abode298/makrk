import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireOwner } from "@/lib/supabase/require-owner";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;
  try {
    const form = await request.formData();
    const file = form.get("file");
    const paragraphId = String(form.get("paragraphId") || "");
    if (!(file instanceof File) || !paragraphId) return NextResponse.json({ error: "اختر ملفاً أولاً." }, { status: 400 });
    const allowed = file.type.startsWith("image/") || file.type.startsWith("video/");
    if (!allowed) return NextResponse.json({ error: "يسمح بالصور والفيديو فقط." }, { status: 415 });
    const limit = file.type.startsWith("video/") ? 100 * 1024 * 1024 : 15 * 1024 * 1024;
    if (file.size > limit) return NextResponse.json({ error: file.type.startsWith("video/") ? "حجم الفيديو يتجاوز 100 ميجابايت." : "حجم الصورة يتجاوز 15 ميجابايت." }, { status: 413 });
    if (!/^[0-9a-f-]{36}$/i.test(paragraphId)) return NextResponse.json({ error: "معرّف الفقرة غير صحيح." }, { status: 400 });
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
    const extension = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "bin";
    const objectPath = `${paragraphId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from(bucket).upload(objectPath, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
    if (uploadError) throw uploadError;
    const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
    return NextResponse.json({ url: data.publicUrl, type: file.type.startsWith("video/") ? "video" : "image" });
  } catch (error) {
    console.error("Paragraph media upload:", error);
    return NextResponse.json({ error: "تعذر رفع الملف. حاول بصورة أصغر أو فيديو أقصر." }, { status: 500 });
  }
}
