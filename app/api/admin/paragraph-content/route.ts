import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireOwner } from "@/lib/supabase/require-owner";

export const runtime = "nodejs";

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("إعدادات قاعدة البيانات غير مكتملة.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function validParagraph(value: string | null) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 11 ? number : null;
}

export async function GET(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;
  try {
    const paragraphNumber = validParagraph(new URL(request.url).searchParams.get("paragraph"));
    if (!paragraphNumber) return NextResponse.json({ error: "رقم الفقرة غير صحيح." }, { status: 400 });
    const { data, error } = await db().from("paragraph_content")
      .select("paragraph_number,content,updated_at")
      .eq("paragraph_number", paragraphNumber).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ content: data?.content || { categories: [] }, updatedAt: data?.updated_at || null });
  } catch (error) {
    console.error("Paragraph content GET:", error);
    return NextResponse.json({ error: "تعذر تحميل محتوى الفقرة." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const owner = await requireOwner(request);
  if (owner.error) return owner.error;
  try {
    const body = await request.json();
    const paragraphNumber = validParagraph(String(body.paragraphNumber ?? ""));
    const content = body.content;
    if (!paragraphNumber) return NextResponse.json({ error: "رقم الفقرة غير صحيح." }, { status: 400 });
    if (!content || typeof content !== "object")
      return NextResponse.json({ error: "صيغة محتوى الفقرة غير صحيحة." }, { status: 400 });
    if (content.settings !== undefined) {
      const ranges: Record<number, Record<string, [number, number]>> = {
        1: { teamSeconds: [10, 600] },
        2: { startingPoints: [1, 1000], hintCost: [0, 1000], attempts: [1, 10] },
        4: { clueSeconds: [5, 300], guessSeconds: [5, 300] },
        5: { turnSeconds: [10, 300] },
        7: { answerSeconds: [10, 300], pointsPerQuestion: [0, 100] },
        9: { pointsPerQuestion: [0, 100] },
        11: { normalSeconds: [5, 300], riskSeconds: [5, 120], normalPoints: [0, 100], riskPoints: [0, 100] }
      };
      const allowed = ranges[paragraphNumber] || {};
      if (!content.settings || typeof content.settings !== "object" || Array.isArray(content.settings) ||
          Object.entries(content.settings).some(([key, value]) => {
            const range = allowed[key];
            return !range || !Number.isInteger(Number(value)) || Number(value) < range[0] || Number(value) > range[1];
          }))
        return NextResponse.json({ error: "إحدى قيم إعدادات الفقرة غير صحيحة أو خارج النطاق المسموح." }, { status: 400 });
    }
    if (paragraphNumber === 11) {
      if (!Array.isArray(content.categories) || !content.categories.length ||
          content.categories.some((c: any) => typeof c.id !== "string" || !c.id.trim() || typeof c.name !== "string" || !c.name.trim() ||
            !Array.isArray(c.questions) || c.questions.length !== 10 || c.questions.some((word: any) => typeof word !== "string" || !word.trim() || word.length > 300)))
        return NextResponse.json({ error: "كل فئة تحتاج اسماً وعشر كلمات أو عبارات مكتملة." }, { status: 400 });
    } else if (paragraphNumber === 3) {
      if (!Array.isArray(content.categories) || !content.categories.length ||
          content.categories.some((c: any) => typeof c.id !== "string" || !c.id.trim() || typeof c.name !== "string" || !c.name.trim() ||
            !Array.isArray(c.auctions) || c.auctions.length !== 5 || c.auctions.some((a: any) =>
              typeof a.prompt !== "string" || !a.prompt.trim() || a.prompt.length > 1000 ||
              !Number.isInteger(Number(a.timeLimit)) || Number(a.timeLimit) < 1 || Number(a.timeLimit) > 600 ||
              (a.imageUrl !== undefined && (typeof a.imageUrl !== "string" || a.imageUrl.length > 2000)))))
        return NextResponse.json({ error: "كل فئة تحتاج خمسة تحديات مكتملة، ويمكن إرفاق صورة بكل تحدٍ." }, { status: 400 });
    } else if (paragraphNumber === 6) {
      if (!Array.isArray(content.categories) || !content.categories.length ||
          content.categories.some((c: any) => typeof c.id !== "string" || !c.id.trim() || typeof c.name !== "string" || !c.name.trim() ||
            !Array.isArray(c.rounds) || c.rounds.length !== 3 || c.rounds.some((r: any) =>
              !Array.isArray(r.questions) || !r.questions.length || r.questions.some((q: any) => !q.prompt?.trim() || !q.answer?.trim()) ||
              !r.finalAnswer?.trim() || !Number.isInteger(Number(r.points)) || Number(r.points) < 1)))
        return NextResponse.json({ error: "كل فئة تحتاج ثلاث جولات مكتملة مع القرائن والجواب النهائي والنقاط." }, { status: 400 });
    } else if (paragraphNumber === 7) {
      if (!Array.isArray(content.categories) || !content.categories.length ||
          content.categories.some((c: any) => typeof c.id !== "string" || !c.id.trim() || typeof c.name !== "string" || !c.name.trim() ||
            !Array.isArray(c.questions) || !c.questions.length || c.questions.some((q: any) =>
              typeof q.prompt !== "string" || !q.prompt.trim() || q.prompt.length > 1000 || !["together", "against"].includes(q.type))))
        return NextResponse.json({ error: "كل فئة تحتاج اسماً وسؤالاً واحداً على الأقل مع تحديد نوع التخاطر." }, { status: 400 });
    } else if (paragraphNumber === 8) {
      if (!Array.isArray(content.questions) || content.questions.length < 1 || content.questions.length > 300 ||
          content.questions.some((q: any) => typeof q.id !== "string" || !q.id.trim() || q.id.length > 100 ||
            typeof q.prompt !== "string" || !q.prompt.trim() || q.prompt.length > 1000 ||
            !Array.isArray(q.options) || q.options.length !== 7 ||
            q.options.some((x: any) => typeof x !== "string" || !x.trim() || x.length > 300) ||
            !Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 6))
        return NextResponse.json({ error: "أضف سؤالاً واحداً على الأقل، وأكمل السؤال والخيارات السبعة وحدد الإجابة الصحيحة لكل سؤال." }, { status: 400 });
    } else if (paragraphNumber === 8) {
      const validQuestion = (q: any) => typeof q.id === "string" && Boolean(q.id.trim()) &&
        typeof q.prompt === "string" && Boolean(q.prompt.trim()) && q.prompt.length <= 1000 &&
        Array.isArray(q.options) && q.options.length === 7 &&
        q.options.every((option: any) => typeof option === "string" && Boolean(option.trim()) && option.length <= 300) &&
        Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 6 &&
        (q.imageUrl === undefined || (typeof q.imageUrl === "string" && q.imageUrl.length <= 2000));
      const validCategories = Array.isArray(content.categories) && content.categories.length > 0 &&
        content.categories.every((category: any) => typeof category.id === "string" && Boolean(category.id.trim()) &&
          typeof category.name === "string" && Boolean(category.name.trim()) &&
          Array.isArray(category.questions) && category.questions.length > 0 && category.questions.every(validQuestion));
      const validLegacy = Array.isArray(content.questions) && content.questions.length > 0 && content.questions.length <= 300 && content.questions.every(validQuestion);
      if (!validCategories && !validLegacy)
        return NextResponse.json({ error: "أكمل فئة واحدة على الأقل، ولكل سؤال سبعة خيارات وإجابة صحيحة." }, { status: 400 });
    } else if (paragraphNumber === 10) {
      const validQuestion = (q: any) => typeof q.id === "string" && Boolean(q.id.trim()) &&
        typeof q.prompt === "string" && Boolean(q.prompt.trim()) && q.prompt.length <= 1000 &&
        Array.isArray(q.options) && q.options.length === 5 &&
        q.options.every((option: any) => typeof option === "string" && Boolean(option.trim()) && option.length <= 300);
      const validCategories = Array.isArray(content.categories) && content.categories.length > 0 &&
        content.categories.every((category: any) => typeof category.id === "string" && Boolean(category.id.trim()) &&
          typeof category.name === "string" && Boolean(category.name.trim()) && category.name.length <= 80 &&
          Array.isArray(category.questions) && category.questions.length === 3 && category.questions.every(validQuestion));
      const validLegacyQuestions = Array.isArray(content.questions) && content.questions.length === 3 &&
        content.questions.every(validQuestion);
      if (!validCategories && !validLegacyQuestions)
        return NextResponse.json({ error: "أكمل فئة واحدة على الأقل، وفي كل فئة ثلاثة أسئلة وخمسة خيارات لكل سؤال." }, { status: 400 });
    } else if (paragraphNumber === 9) {
      if (!Array.isArray(content.categories) || content.categories.length < 1 ||
          content.categories.some((category: any) => typeof category.id !== "string" || !category.id.trim() ||
            typeof category.name !== "string" || !category.name.trim() || category.name.length > 80 ||
            !Array.isArray(category.questions) || category.questions.length !== 5 ||
            category.questions.some((q: any) => typeof q.id !== "string" || !q.id.trim() ||
              typeof q.prompt !== "string" || !q.prompt.trim() || q.prompt.length > 1000 ||
              !Number.isSafeInteger(Number(q.answer)) || Math.abs(Number(q.answer)) > 1000000000)))
        return NextResponse.json({ error: "أضف فئة واحدة على الأقل، ولكل فئة خمسة أسئلة مكتملة بإجابات رقمية صحيحة." }, { status: 400 });
    } else if (paragraphNumber === 7) {
      if (!Array.isArray(content.questions) || content.questions.length < 1 || content.questions.length > 100 || content.questions.some((q: any) => typeof q.prompt !== "string" || !q.prompt.trim() || q.prompt.length > 1000 || !["together", "against"].includes(q.type)))
        return NextResponse.json({ error: "أضف أسئلة صحيحة وحدد نوع التخاطر لكل سؤال." }, { status: 400 });
    } else if (paragraphNumber === 6) {
      if (!Array.isArray(content.rounds) || content.rounds.length !== 3)
        return NextResponse.json({ error: "يجب إعداد ثلاث جولات." }, { status: 400 });
      for (const round of content.rounds) {
        if (typeof round.title !== "string" || !round.title.trim() || round.title.length > 80 ||
            !Array.isArray(round.questions) || round.questions.length < 1 || round.questions.length > 100 ||
            typeof round.finalAnswer !== "string" || !round.finalAnswer.trim() || round.finalAnswer.length > 1000 ||
            !Number.isInteger(Number(round.points)) || Number(round.points) < 1 || Number(round.points) > 100000)
          return NextResponse.json({ error: "تأكد من عنوان الجولة وأسئلتها والجواب النهائي ونقاطها." }, { status: 400 });
        for (const question of round.questions) {
          if (typeof question.prompt !== "string" || !question.prompt.trim() || question.prompt.length > 1000 ||
              typeof question.answer !== "string" || !question.answer.trim() || question.answer.length > 1000 ||
              typeof question.imageUrl !== "string" || question.imageUrl.length > 2000)
            return NextResponse.json({ error: "بيانات أحد أسئلة القرائن غير صحيحة." }, { status: 400 });
        }
      }
    } else {
      if (!Array.isArray(content.categories) || content.categories.length > 100)
        return NextResponse.json({ error: "صيغة محتوى الفقرة غير صحيحة." }, { status: 400 });
      for (const category of content.categories) {
        if (typeof category.name !== "string" || !category.name.trim() || category.name.length > 80 || !Array.isArray(category.questions) || category.questions.length > 500)
          return NextResponse.json({ error: "تأكد من أسماء الفئات والأسئلة." }, { status: 400 });
        for (const question of category.questions) {
          if (typeof question.prompt !== "string" || question.prompt.length > 1000 || typeof question.answer !== "string" || question.answer.length > 1000 || typeof question.imageUrl !== "string" || question.imageUrl.length > 2000)
            return NextResponse.json({ error: "بيانات أحد الأسئلة غير صحيحة." }, { status: 400 });
        }
      }
    }
    const { data, error } = await db().from("paragraph_content").upsert({
      paragraph_number: paragraphNumber,
      content,
      updated_at: new Date().toISOString()
    }, { onConflict: "paragraph_number" }).select("paragraph_number,updated_at").single();
    if (error) throw error;
    return NextResponse.json({ success: true, updatedAt: data.updated_at });
  } catch (error) {
    console.error("Paragraph content PUT:", error);
    return NextResponse.json({ error: "تعذر حفظ محتوى الفقرة." }, { status: 500 });
  }
}
