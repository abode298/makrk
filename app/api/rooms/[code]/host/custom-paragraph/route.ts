import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { recordParagraphResult } from "../match-results";

export const runtime = "nodejs";
type AnyState = Record<string, any>;
const CONTENT_PREFIX = "__MAKRK_CUSTOM_PARAGRAPH_V1__";

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("إعدادات قاعدة البيانات غير مكتملة.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function matches(token: string, hash: string) {
  const actual = createHash("sha256").update(token).digest();
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
async function hostRoom(request: Request, param: string) {
  const token = request.headers.get("x-host-token") || "";
  if (!token) return { error: NextResponse.json({ error: "صلاحية المضيف مطلوبة." }, { status: 401 }) };
  const supabase = db();
  const code = decodeURIComponent(param).trim().toUpperCase();
  const { data: room, error } = await supabase.from("rooms")
    .select("id,code,status,settings,host_token_hash").eq("code", code).maybeSingle();
  if (error || !room) return { error: NextResponse.json({ error: "الجلسة غير موجودة." }, { status: 404 }) };
  if (!room.host_token_hash || !matches(token, room.host_token_hash))
    return { error: NextResponse.json({ error: "رمز المضيف غير صحيح." }, { status: 403 }) };
  return { supabase, room };
}
function unpackContent(value: unknown, legacyRules?: unknown) {
  const current = value && typeof value === "object" && Array.isArray((value as any).categories) ? value as AnyState : null;
  const hasCurrentItems = Boolean(current?.categories.some((category: any) => Array.isArray(category?.items) && category.items.length));
  if (hasCurrentItems) return current!;
  const raw = typeof legacyRules === "string" ? legacyRules : "";
  if (raw.startsWith(CONTENT_PREFIX)) {
    try {
      const saved = JSON.parse(raw.slice(CONTENT_PREFIX.length));
      if (saved.content && Array.isArray(saved.content.categories)) return saved.content;
    } catch {}
  }
  return current || { categories: [] as AnyState[] };
}
function publicGame(game: AnyState | null) {
  if (!game) return null;
  const item = game.items?.[game.itemIndex] || null;
  return {
    status: String(game.status || "playing"),
    paragraphId: String(game.paragraphId || ""),
    paragraphNumber: Number(game.paragraphNumber || 13),
    durationSeconds: Number(game.durationSeconds || 0), deadlineAt: game.deadlineAt || null, pointsPerWin: Number(game.pointsPerWin || 1),
    title: String(game.title || "فقرة إضافية"),
    categoryName: String(game.categoryName || ""),
    itemIndex: Number(game.itemIndex || 0),
    itemCount: Array.isArray(game.items) ? game.items.length : 0,
    item: item ? {
      text: String(item.text || ""),
      imageUrl: String(item.imageUrl || ""),
      mediaUrl: String(item.mediaUrl || ""),
      type: String(item.type || "question"),
      answer: game.answerRevealed ? String(item.answer || "") : "",
      answerRevealed: Boolean(game.answerRevealed)
    } : null,
    scores: game.scores && typeof game.scores === "object" ? game.scores : {},
    history: Array.isArray(game.history) ? game.history : [],
    message: String(game.message || ""),
    winnerTeamId: game.winnerTeamId || null
  };
}

export async function GET(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const { supabase, room } = auth;
    const params = new URL(request.url).searchParams;
    const paragraphId = params.get("id") || "";
    const [{ data: rows, error: rowsError }, { data: teams, error: teamsError }] = await Promise.all([
      supabase.from("game_paragraphs").select("id,title,position,rules,content,is_active").order("position", { ascending: true }),
      supabase.from("teams").select("id,name").eq("room_id", room.id).order("name")
    ]);
    if (rowsError) throw rowsError;
    if (teamsError) throw teamsError;
    const gameState = room.settings?.gameState || {};
    const snapshot = Array.isArray(gameState.customParagraphs) ? gameState.customParagraphs : [];
    const snapshotIds = new Set(snapshot.map((p: any) => String(p.id)));
    const visibleRows = (rows || []).filter((row: any) => snapshotIds.has(String(row.id)));
    const paragraphs = visibleRows.map((row: any) => {
      const index = snapshot.findIndex((p: any) => String(p.id) === String(row.id));
      return {
        id: String(row.id), title: String(snapshot[index]?.title || row.title || "فقرة إضافية"),
        position: Number(row.position || 13 + Math.max(index, 0)),
        paragraphNumber: index >= 0 ? 13 + index : Number(row.position || 13)
      };
    });
    const selected = visibleRows.find((row: any) => row.id === paragraphId) || null;
    const selectedContent = selected ? unpackContent(selected.content, selected.rules) : { categories: [] };
    const game = gameState.customParagraph || null;
    return NextResponse.json({
      paragraphs,
      categories: (selectedContent.categories || []).map((category: any) => ({
        id: String(category.id || ""), name: String(category.name || ""),
        itemCount: Array.isArray(category.items) ? category.items.length : 0
      })).filter((category: any) => category.id && category.name),
      game: game && (!paragraphId || game.paragraphId === paragraphId) ? game : null,
      teams: teams || [],
      currentParagraph: Number(gameState.currentParagraph || 1),
      matchComplete: Boolean(gameState.matchComplete)
    });
  } catch (error) {
    console.error("Custom paragraph host GET:", error);
    return NextResponse.json({ error: "تعذر تحميل الفقرة الإضافية." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const { supabase, room } = auth;
    if (room.status !== "playing") return NextResponse.json({ error: "ابدأ المباراة أولاً." }, { status: 409 });
    const body = await request.json();
    const settings: AnyState = { ...(room.settings || {}) };
    const state: AnyState = { ...(settings.gameState || {}) };
    if (state.matchComplete) return NextResponse.json({ error: "انتهت المباراة بالفعل." }, { status: 409 });

    if (body.action === "start") {
      const activeCustomGame = state.customParagraph;
      if (activeCustomGame?.status === "playing") {
        return NextResponse.json({
          error: "الفقرة الإضافية الحالية ما زالت قيد اللعب. أكملها أولاً قبل بدء فقرة إضافية أخرى."
        }, { status: 409 });
      }
      const paragraphId = String(body.paragraphId || "");
      const categoryId = String(body.categoryId || "");
      const { data: row, error } = await supabase.from("game_paragraphs")
        .select("id,title,position,rules,content,duration_seconds,rounds,points").eq("id", paragraphId).maybeSingle();
      if (error) throw error;
      if (!row) return NextResponse.json({ error: "الفقرة غير موجودة." }, { status: 404 });
      const snapshot = Array.isArray(state.customParagraphs) ? state.customParagraphs : [];
      const index = snapshot.findIndex((p: any) => p.id === paragraphId);
      if (index < 0) return NextResponse.json({ error: "هذه الفقرة لم تكن ضمن فقرات المباراة عند بدايتها." }, { status: 409 });
      const content = unpackContent(row.content, row.rules);
      const category = (content.categories || []).find((c: any) => c.id === categoryId);
      const items = Array.isArray(category?.items) ? category.items.filter((item: any) => String(item.text || "").trim()) : [];
      if (!category || !items.length) return NextResponse.json({ error: "اختر فئة تحتوي على عنصر واحد على الأقل." }, { status: 409 });
      const selectedItems = Number(row.rounds) > 0 ? items.slice(0, Number(row.rounds)) : items;
      const durationSeconds = Number(row.duration_seconds) > 0 ? Number(row.duration_seconds) : 0;
      const pointsPerWin = Number(row.points) > 0 ? Number(row.points) : 1;
      const { data: teams, error: teamsError } = await supabase.from("teams")
        .select("id,name").eq("room_id", room.id).order("name");
      if (teamsError) throw teamsError;
      if (!teams || teams.length !== 2) return NextResponse.json({ error: "يجب وجود فريقين في الجلسة." }, { status: 409 });
      const paragraphNumber = 13 + index;
      const key = String(paragraphNumber);
      if ((Array.isArray(state.countedParagraphs) ? state.countedParagraphs.map(String) : []).includes(key))
        return NextResponse.json({ error: "تم لعب هذه الفقرة بالفعل." }, { status: 409 });
      const game = {
        status: "ready", paragraphId, paragraphNumber, title: String(row.title || "فقرة إضافية"),
        categoryId, categoryName: String(category.name || ""),
        items: selectedItems.map((item: any) => ({
          id: String(item.id), text: String(item.text), answer: String(item.answer || ""),
          imageUrl: String(item.imageUrl || ""), mediaUrl: String(item.mediaUrl || ""), type: String(item.type || "question")
        })),
        itemIndex: 0, answerRevealed: false, durationSeconds, pointsPerWin, deadlineAt: null,
        scores: Object.fromEntries(teams.map((team: any) => [team.id, 0])),
        history: [], winnerTeamId: null, message: "بدأت الفقرة الإضافية."
      };
      state.currentParagraph = paragraphNumber;
      state.currentRound = 1;
      state.phase = "custom_paragraph";
      state.customParagraph = game;
      const introSequence = Number(state.paragraphIntro?.sequence || 0) + 1;
      state.paragraphIntro = { paragraphNumber, title: game.title, sequence: introSequence, status: "waiting", startedAt: new Date().toISOString(), resumePhase: "custom_paragraph" };
      state.phase = "paragraph_intro";
    } else {
      const game: AnyState = { ...(state.customParagraph || {}) };
      if (!game.paragraphId || !["playing", "ready"].includes(game.status) || Number(state.currentParagraph) !== Number(game.paragraphNumber))
        return NextResponse.json({ error: "لا توجد فقرة إضافية قيد اللعب." }, { status: 409 });
      if (state.paragraphIntro?.status === "waiting") return NextResponse.json({ error: "تخطَّ شاشة الشرح أولاً." }, { status: 409 });
      const currentItem = game.items?.[game.itemIndex];
      if (!currentItem) return NextResponse.json({ error: "تعذر العثور على العنصر الحالي." }, { status: 409 });

      if (body.action === "start_timer") {
        if (game.status !== "ready" || !Number(game.durationSeconds)) return NextResponse.json({ error: "لا يوجد مؤقت جاهز للبدء." }, { status: 409 });
        game.status = "playing"; game.deadlineAt = new Date(Date.now() + Number(game.durationSeconds) * 1000).toISOString();
        game.message = "بدأ المؤقت.";
      } else if (body.action === "reveal") {
        game.answerRevealed = true;
        game.message = currentItem.answer ? "تم كشف الإجابة." : "لا توجد إجابة مسجلة لهذا العنصر.";
      } else if (body.action === "award") {
        if (!game.answerRevealed) return NextResponse.json({ error: "اكشف الإجابة أولاً قبل تسجيل نتيجة العنصر." }, { status: 409 });
        if (game.history.some((entry: any) => entry.itemId === currentItem.id))
          return NextResponse.json({ error: "تم احتساب نتيجة هذا العنصر بالفعل." }, { status: 409 });
        const teamIds = Object.keys(game.scores || {});
        const winner = String(body.winner || "");
        let winners: string[] = [];
        if (teamIds.includes(winner)) winners = [winner];
        else if (winner === "tie") winners = teamIds;
        else if (winner !== "none") return NextResponse.json({ error: "اختر الفريق الفائز أو التعادل أو بدون نقطة." }, { status: 400 });
        const scores = { ...(game.scores || {}) };
        const points = Math.max(1, Number(game.pointsPerWin) || 1);
        winners.forEach(id => { scores[id] = Number(scores[id] || 0) + points; });
        game.scores = scores;
        game.history = [...(game.history || []), { itemId: currentItem.id, itemText: currentItem.text, winnerTeamIds: winners }];
        game.answerRevealed = true;
        game.message = winners.length === 2 ? `تعادل الفريقان وحصل كل فريق على ${points} نقطة.` : winners.length === 1 ? `تم احتساب ${points} نقطة للفريق الفائز.` : "لم يحصل أي فريق على نقطة.";
      } else if (body.action === "next") {
        if (!game.history.some((entry: any) => entry.itemId === currentItem.id))
          return NextResponse.json({ error: "حدد نتيجة العنصر الحالي أولاً." }, { status: 409 });
        if (game.itemIndex + 1 < game.items.length) {
          game.itemIndex += 1;
          game.answerRevealed = false;
          game.status = "ready"; game.deadlineAt = null;
          game.message = "العنصر التالي جاهز. المضيف يبدأ المؤقت عند الاستعداد.";
        } else {
          const values = Object.values(game.scores || {}).map((value: any) => Number(value) || 0);
          const high = values.length ? Math.max(...values) : 0;
          const winners = high > 0 ? Object.entries(game.scores || {}).filter(([, value]: any) => (Number(value) || 0) === high).map(([id]) => id) : [];
          game.winnerTeamIds = winners;
          game.winnerTeamId = winners.length === 1 ? winners[0] : null;
          game.status = "paragraph_complete";
          game.message = winners.length === 1 ? "انتهت الفقرة وفاز الفريق صاحب النقاط الأعلى." : winners.length === 2 ? "انتهت الفقرة بالتعادل." : "انتهت الفقرة دون أن يحصل أي فريق على نقطة.";
          state.customParagraph = game;
          state.phase = "paragraph_complete";
          settings.gameState = recordParagraphResult(state, Number(game.paragraphNumber), game);
          const { data: updated, error: updateError } = await supabase.rpc("save_room_settings_if_unchanged", { p_room_id: room.id, p_expected_settings: room.settings || {}, p_new_settings: settings });
          if (updateError) throw updateError;
          if (!updated) return NextResponse.json({ error: "تغيرت حالة اللعبة. حدّث الصفحة وحاول مجدداً." }, { status: 409 });
          return NextResponse.json({ success: true, game: publicGame(game) });
        }
      } else {
        return NextResponse.json({ error: "الأمر غير معروف." }, { status: 400 });
      }
      state.customParagraph = game;
    }

    settings.gameState = state;
    const { data: updated, error: updateError } = await supabase.rpc("save_room_settings_if_unchanged", { p_room_id: room.id, p_expected_settings: room.settings || {}, p_new_settings: settings });
    if (updateError) throw updateError;
    if (!updated) return NextResponse.json({ error: "تغيرت حالة اللعبة. حدّث الصفحة وحاول مجدداً." }, { status: 409 });
    return NextResponse.json({ success: true, game: publicGame(state.customParagraph) });
  } catch (error) {
    console.error("Custom paragraph host PATCH:", error);
    return NextResponse.json({ error: "تعذر تحديث الفقرة الإضافية." }, { status: 500 });
  }
}
