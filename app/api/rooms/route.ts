import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";

    if (!name) {
      return NextResponse.json({ error: "اكتب اسم الجلسة أولاً." }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!url || !secretKey) {
      return NextResponse.json({ error: "إعدادات قاعدة البيانات غير مكتملة في الخادم." }, { status: 500 });
    }

    const supabase = createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = "MK-" + crypto.randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase();
      const { data, error } = await supabase
        .from("rooms")
        .insert({ code, name, status: "waiting" })
        .select("id, code, name, status, created_at")
        .single();

      if (!error && data) {
        return NextResponse.json({ room: data }, { status: 201 });
      }

      if (error?.code !== "23505") {
        console.error("Room creation failed:", error);
        return NextResponse.json({ error: "تعذر إنشاء الجلسة. تأكد من إعداد قاعدة البيانات." }, { status: 500 });
      }
    }

    return NextResponse.json({ error: "تعذر إنشاء رمز فريد الآن. حاول مرة أخرى." }, { status: 503 });
  } catch {
    return NextResponse.json({ error: "حدث خطأ غير متوقع أثناء إنشاء الجلسة." }, { status: 400 });
  }
}
