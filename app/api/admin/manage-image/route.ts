import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireOwner } from "@/lib/supabase/require-owner";

export const runtime = "nodejs";

export async function DELETE(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;

  try {
    const body = await request.json();
    if (typeof body.url !== "string" || body.url.length > 3000) {
      return NextResponse.json({ error: "رابط الصورة غير صحيح." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!supabaseUrl || !secret) {
      return NextResponse.json({ error: "إعدادات التخزين غير مكتملة." }, { status: 500 });
    }

    const supplied = new URL(body.url);
    const expected = new URL(supabaseUrl);
    const prefix = "/storage/v1/object/public/makrk-images/";
    if (supplied.protocol !== "https:" || supplied.host !== expected.host || !supplied.pathname.startsWith(prefix)) {
      return NextResponse.json({ error: "لا يمكن حذف هذا الملف لأنه ليس صورة من مكتبة مكرك." }, { status: 400 });
    }

    const objectPath = decodeURIComponent(supplied.pathname.slice(prefix.length));
    if (!objectPath || objectPath.includes("..") || objectPath.startsWith("/")) {
      return NextResponse.json({ error: "مسار الصورة غير صحيح." }, { status: 400 });
    }

    const storage = createClient(supabaseUrl, secret, {
      auth: { persistSession: false, autoRefreshToken: false }
    }).storage;
    const { error } = await storage.from("makrk-images").remove([objectPath]);
    if (error) {
      console.error("Admin image deletion:", error);
      return NextResponse.json({ error: "تعذر حذف الصورة من التخزين." }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin image deletion request:", error);
    return NextResponse.json({ error: "تعذر معالجة طلب حذف الصورة." }, { status: 400 });
  }
}
