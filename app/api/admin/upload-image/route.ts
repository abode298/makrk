import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireOwner } from "@/lib/supabase/require-owner";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;

  try {
    const form = await request.formData();
    const file = form.get("file");
    const paragraphNumber = Number(form.get("paragraphNumber") || 1);
    if (!Number.isInteger(paragraphNumber) || paragraphNumber < 1 || paragraphNumber > 11) return NextResponse.json({ error: "رقم الفقرة غير صحيح." }, { status: 400 });
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "اختر صورة أولاً." }, { status: 400 });
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: "الصيغ المدعومة: JPG وPNG وWEBP وGIF." }, { status: 400 });
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "حجم الصورة يجب ألا يتجاوز 5 ميجابايت." }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) {
      return NextResponse.json({ error: "إعدادات رفع الصور غير مكتملة في الخادم." }, { status: 500 });
    }

    const storage = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    }).storage;
    const bucket = "makrk-images";
    const { data: existingBucket, error: bucketLookupError } = await storage.getBucket(bucket);
    if (!existingBucket) {
      const { error: createError } = await storage.createBucket(bucket, {
        public: true,
        fileSizeLimit: "5MB",
        allowedMimeTypes: allowedTypes
      });
      if (createError) {
        const message = createError.message.toLowerCase();
        if (!message.includes("already exists") && !message.includes("duplicate")) {
          console.error("Image bucket creation:", createError);
          return NextResponse.json({ error: "تعذر تجهيز مساحة تخزين الصور." }, { status: 500 });
        }
      }
    }

    const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const objectPath = `paragraph-${paragraphNumber}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await storage.from(bucket).upload(objectPath, new Uint8Array(await file.arrayBuffer()), {
      contentType: file.type,
      upsert: false
    });
    if (uploadError) {
      console.error("Image upload:", uploadError, bucketLookupError);
      return NextResponse.json({ error: "فشل رفع الصورة. حاول مرة أخرى." }, { status: 500 });
    }

    const { data } = storage.from(bucket).getPublicUrl(objectPath);
    return NextResponse.json({ success: true, url: data.publicUrl });
  } catch (error) {
    console.error("Admin image upload:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء رفع الصورة." }, { status: 500 });
  }
}
