import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireOwner } from "@/lib/supabase/require-owner";

export const runtime = "nodejs";
const CONTENT_PREFIX = "__MAKRK_CUSTOM_PARAGRAPH_V1__";

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("إعدادات قاعدة البيانات غير مكتملة.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function unpackParagraph(rulesValue: unknown, contentValue: unknown): { rules: string; content: any } {
  const rules = typeof rulesValue === "string" ? rulesValue : "";
  const content: { categories: any[] } = contentValue && typeof contentValue === "object" && Array.isArray((contentValue as any).categories)
    ? contentValue as { categories: any[] }
    : { categories: [] };
  // Backward compatibility for content saved in the rules field by earlier builds.
  if (rules.startsWith(CONTENT_PREFIX)) {
    try {
      const legacy = JSON.parse(rules.slice(CONTENT_PREFIX.length));
      const legacyContent = legacy.content && Array.isArray(legacy.content.categories) ? legacy.content : null;
      const hasCurrentItems = content.categories.some((category: any) => Array.isArray(category?.items) && category.items.length);
      return {
        rules: typeof legacy.rules === "string" ? legacy.rules : "",
        content: hasCurrentItems || !legacyContent ? content : legacyContent
      };
    } catch { return { rules, content }; }
  }
  return { rules, content };
}

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

function validContent(content: any) {
  return !!content && typeof content === "object" && Array.isArray(content.categories) &&
    content.categories.length <= 500 && content.categories.every((category: any) =>
      typeof category.id === "string" && category.id.trim().length > 0 &&
      typeof category.name === "string" && category.name.trim().length > 0 && category.name.length <= 80 &&
      Array.isArray(category.items) && category.items.length <= 500 &&
      category.items.every((item: any) =>
        typeof item.id === "string" && item.id.trim().length > 0 &&
        typeof item.text === "string" && item.text.trim().length > 0 && item.text.length <= 1000 &&
        (item.answer === undefined || (typeof item.answer === "string" && item.answer.length <= 1000)) &&
        (item.imageUrl === undefined || (typeof item.imageUrl === "string" && item.imageUrl.length <= 2000)) &&
        (item.mediaUrl === undefined || (typeof item.mediaUrl === "string" && item.mediaUrl.length <= 2000)) &&
        (item.type === undefined || ["text", "question", "word", "image", "video"].includes(item.type))
      )
    );
}

export async function GET(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;
  try {
    const supabase = db();
    const params = new URL(request.url).searchParams;
    const id = params.get("id");
    if (id) {
      if (!validId(id)) return NextResponse.json({ error: "معرّف الفقرة غير صحيح." }, { status: 400 });
      const { data, error } = await supabase.from("game_paragraphs")
        .select("id,title,description,position,game_mode,duration_seconds,rounds,points,rules,content,is_active,created_at")
        .eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: "لم يتم العثور على الفقرة." }, { status: 404 });
      const saved = unpackParagraph(data.rules, data.content);
      return NextResponse.json({ paragraph: { ...data, rules: saved.rules, content: saved.content } });
    }
    const { data, error } = await supabase.from("game_paragraphs")
      .select("id,title,description,position,game_mode,duration_seconds,rounds,points,rules,content,is_active,created_at")
      .eq("is_active", params.get("trash") === "1" ? false : true)
      .order("position", { ascending: true }).order("created_at", { ascending: true });
    if (error) throw error;
    const paragraphs = (data || []).map(row => {
      const saved = unpackParagraph(row.rules, row.content);
      return { ...row, rules: saved.rules, contentCount: saved.content.categories.reduce((sum: number, category: any) => sum + category.items.length, 0) };
    });
    return NextResponse.json({ paragraphs });
  } catch (error) {
    console.error("Admin paragraphs GET:", error);
    return NextResponse.json({ error: "تعذر تحميل الفقرات المضافة. تأكد من تشغيل تحديث قاعدة البيانات." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;
  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 500) : "";
    const rules = typeof body.rules === "string" ? body.rules.trim().slice(0, 10000) : "";
    const gameMode = ["teams", "individual", "both"].includes(body.gameMode) ? body.gameMode : "teams";
    const duration = body.duration === "" || body.duration == null ? null : Number(body.duration);
    const rounds = body.rounds === "" || body.rounds == null ? null : Number(body.rounds);
    const points = body.points === "" || body.points == null ? null : Number(body.points);
    if (!title) return NextResponse.json({ error: "اكتب اسم الفقرة." }, { status: 400 });
    if ([duration, rounds, points].some(value => value !== null && (!Number.isInteger(value) || value < 0 || value > 10000)))
      return NextResponse.json({ error: "تأكد من صحة الوقت والجولات والنقاط." }, { status: 400 });

    const supabase = db();
    const { data: last } = await supabase.from("game_paragraphs").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await supabase.from("game_paragraphs").insert({
      title, description, rules, game_mode: gameMode,
      duration_seconds: duration, rounds, points,
      position: Math.max(12, (last?.position || 11) + 1)
    }).select("id,title,position").single();
    if (error) throw error;
    return NextResponse.json({ paragraph: data }, { status: 201 });
  } catch (error) {
    console.error("Admin paragraphs POST:", error);
    return NextResponse.json({ error: "تعذر حفظ الفقرة. تأكد من إعداد قاعدة البيانات." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;
  try {
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    if (!validId(id)) return NextResponse.json({ error: "معرّف الفقرة غير صحيح." }, { status: 400 });
    const supabase = db();

    if (body.action === "archive" || body.action === "restore") {
      const { data, error } = await supabase.from("game_paragraphs")
        .update({ is_active: body.action === "restore", updated_at: new Date().toISOString() })
        .eq("id", id).select("id,title,position,is_active").single();
      if (error) throw error;
      return NextResponse.json({ paragraph: data });
    }

    const { data: existing, error: readError } = await supabase.from("game_paragraphs")
      .select("rules,content").eq("id", id).maybeSingle();
    if (readError) throw readError;
    if (!existing) return NextResponse.json({ error: "لم يتم العثور على الفقرة." }, { status: 404 });
    const saved = unpackParagraph(existing.rules, existing.content);

    if (body.content !== undefined) {
      if (!validContent(body.content))
        return NextResponse.json({ error: "تحقق من الفئات والعناصر: أضف نصاً أو سؤالاً أو كلمة أو وسائط صحيحة." }, { status: 400 });
      const { error } = await supabase.from("game_paragraphs")
        .update({ content: body.content, rules: saved.rules, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 500) : "";
    const rules = typeof body.rules === "string" ? body.rules.trim().slice(0, 10000) : saved.rules;
    const gameMode = ["teams", "individual", "both"].includes(body.gameMode) ? body.gameMode : "teams";
    const duration = body.duration === "" || body.duration == null ? null : Number(body.duration);
    const rounds = body.rounds === "" || body.rounds == null ? null : Number(body.rounds);
    const points = body.points === "" || body.points == null ? null : Number(body.points);
    if (!title) return NextResponse.json({ error: "اكتب اسم الفقرة." }, { status: 400 });
    if ([duration, rounds, points].some(value => value !== null && (!Number.isInteger(value) || value < 0 || value > 10000)))
      return NextResponse.json({ error: "تأكد من صحة الوقت والجولات والنقاط." }, { status: 400 });
    const { data, error } = await supabase.from("game_paragraphs").update({
      title, description, rules, content: saved.content, game_mode: gameMode,
      duration_seconds: duration, rounds, points, updated_at: new Date().toISOString()
    }).eq("id", id).select("id,title,position").single();
    if (error) throw error;
    return NextResponse.json({ paragraph: data });
  } catch (error) {
    console.error("Admin paragraphs PATCH:", error);
    return NextResponse.json({ error: "تعذر تحديث الفقرة أو محتواها." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;
  try {
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!validId(id)) return NextResponse.json({ error: "معرّف الفقرة غير صحيح." }, { status: 400 });
    const { data, error } = await db().from("game_paragraphs")
      .delete().eq("id", id).eq("is_active", false).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "لم يتم العثور على الفقرة في سلة المحذوفات." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin paragraphs DELETE:", error);
    return NextResponse.json({ error: "تعذر حذف الفقرة نهائياً." }, { status: 500 });
  }
}
