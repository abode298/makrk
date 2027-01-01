import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { recordParagraphResult } from "../match-results";

export const runtime = "nodejs";
type State = Record<string, any>;
const PREFIX = "__MAKRK_CUSTOM_PARAGRAPH_V1__";
function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("إعدادات قاعدة البيانات غير مكتملة.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function matches(token: string, hash: string) {
  const a = createHash("sha256").update(token).digest();
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
async function auth(request: Request, param: string) {
  const token = request.headers.get("x-host-token") || "";
  if (!token) return { error: NextResponse.json({ error: "صلاحية المضيف مطلوبة." }, { status: 401 }) };
  const supabase = db();
  const code = decodeURIComponent(param).trim().toUpperCase();
  const { data: room, error } = await supabase.from("rooms").select("id,code,status,settings,host_token_hash").eq("code", code).maybeSingle();
  if (error || !room) return { error: NextResponse.json({ error: "الجلسة غير موجودة." }, { status: 404 }) };
  if (!room.host_token_hash || !matches(token, room.host_token_hash)) return { error: NextResponse.json({ error: "رمز المضيف غير صحيح." }, { status: 403 }) };
  return { supabase, room };
}
function contentOf(row: any) {
  if (row?.content && Array.isArray(row.content.categories)) return row.content;
  if (typeof row?.rules === "string" && row.rules.startsWith(PREFIX)) {
    try { return JSON.parse(row.rules.slice(PREFIX.length)).content || { categories: [] }; } catch {}
  }
  return { categories: [] };
}
function shuffle<T>(values: T[]) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}
export async function GET(request: Request, context: { params: { code: string } }) {
  try {
    const a = await auth(request, context.params.code);
    if ("error" in a) return a.error;
    const { supabase, room } = a;
    const id = new URL(request.url).searchParams.get("id") || "";
    const state = room.settings?.gameState || {};
    const [{ data: teams, error: teamError }, { data: players, error: playersError }] = await Promise.all([
      supabase.from("teams").select("id,name").eq("room_id", room.id).order("name"),
      supabase.from("players").select("id,display_name,team_id").eq("room_id", room.id)
    ]);
    if (teamError) throw teamError;
    if (playersError) throw playersError;
    if (!id) {
      const { data, error } = await supabase.from("paragraph_content").select("content").eq("paragraph_number", 12).maybeSingle();
      if (error) throw error;
      const words = Array.isArray(data?.content?.words) ? data.content.words : [];
      return NextResponse.json({ title: "كود نيمز", words, teams: teams || [], players: players || [], game: Number(state.codenames?.paragraphNumber) === 12 ? state.codenames : null });
    }
    const snapshot = Array.isArray(state.customParagraphs) ? state.customParagraphs : [];
    const idx = snapshot.findIndex((p: any) => String(p.id) === id);
    if (idx < 0) return NextResponse.json({ error: "هذه الفقرة ليست ضمن المباراة الحالية." }, { status: 404 });
    const { data: row, error } = await supabase.from("game_paragraphs").select("id,title,content,rules").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!row) return NextResponse.json({ error: "الفقرة غير موجودة." }, { status: 404 });
    return NextResponse.json({ title: row.title, categories: (contentOf(row).categories || []).map((c: any) => ({ id: String(c.id), name: String(c.name), itemCount: Array.isArray(c.items) ? c.items.length : 0 })), teams: teams || [], players: players || [], game: state.codenames?.paragraphId === id ? state.codenames : null });
  } catch (e) {
    console.error("Codenames GET", e);
    return NextResponse.json({ error: "تعذر تحميل كود نيمز." }, { status: 500 });
  }
}
export async function PATCH(request: Request, context: { params: { code: string } }) {
  try {
    const a = await auth(request, context.params.code);
    if ("error" in a) return a.error;
    const { supabase, room } = a;
    if (room.status !== "playing") return NextResponse.json({ error: "ابدأ المباراة أولاً." }, { status: 409 });
    const body = await request.json();
    if (body.action !== "start") return NextResponse.json({ error: "المضيف لا يكتب التلميحات ولا يختار الكلمات. أكملوا اللعب من جوالات اللاعبين." }, { status: 403 });
    const settings: State = { ...(room.settings || {}) };
    const state: State = { ...(settings.gameState || {}) };
    if (state.matchComplete) return NextResponse.json({ error: "انتهت المباراة." }, { status: 409 });
    let g: State = { ...(state.codenames || {}) };

    if (body.action === "start") {
      const builtin = body.builtin === true || !String(body.paragraphId || "");
      let words: string[] = [];
      let title = "كود نيمز";
      let categoryName = "الكلمات";
      let paragraphNumber = 12;
      let paragraphId = "";
      if (builtin) {
        const { data, error } = await supabase.from("paragraph_content").select("content").eq("paragraph_number", 12).maybeSingle();
        if (error) throw error;
        words = Array.isArray(data?.content?.words) ? data.content.words.map((w: any) => String(w).trim()).filter(Boolean) : [];
        if (words.length < 25) return NextResponse.json({ error: "أضف 25 كلمة فريدة على الأقل في إدارة الفقرة 12 قبل بدء كود نيمز." }, { status: 409 });
        if (new Set(words).size !== words.length) return NextResponse.json({ error: "توجد كلمات مكررة. احفظ القائمة من جديد بعد حذف التكرار." }, { status: 409 });
      } else {
        paragraphId = String(body.paragraphId || "");
        const snap = Array.isArray(state.customParagraphs) ? state.customParagraphs : [];
        const index = snap.findIndex((p: any) => String(p.id) === paragraphId);
        if (index < 0) return NextResponse.json({ error: "الفقرة ليست ضمن هذه المباراة." }, { status: 409 });
        paragraphNumber = 13 + index;
        if ((Array.isArray(state.countedParagraphs) ? state.countedParagraphs.map(String) : []).includes(String(paragraphNumber))) return NextResponse.json({ error: "تم لعب هذه الفقرة بالفعل." }, { status: 409 });
        const { data: row, error } = await supabase.from("game_paragraphs").select("id,title,content,rules").eq("id", paragraphId).maybeSingle();
        if (error) throw error;
        if (!row) return NextResponse.json({ error: "الفقرة غير موجودة." }, { status: 404 });
        const cat = (contentOf(row).categories || []).find((c: any) => String(c.id) === String(body.categoryId || ""));
        words = (Array.isArray(cat?.items) ? cat.items : []).map((item: any) => String(item.text || "").trim()).filter(Boolean);
        if (words.length < 25) return NextResponse.json({ error: "أضف 25 كلمة على الأقل في الفئة المختارة." }, { status: 409 });
        title = String(row.title || "كود نيمز");
        categoryName = String(cat.name || "");
      }
      if (builtin && (Array.isArray(state.countedParagraphs) ? state.countedParagraphs.map(String) : []).includes("12")) return NextResponse.json({ error: "تم لعب فقرة كود نيمز بالفعل في هذه المباراة." }, { status: 409 });
      if (Number(state.matchParagraphTotal || 12) < 12) state.matchParagraphTotal = 12;
      if (g.status === "playing") return NextResponse.json({ error: "أكمل لعبة كود نيمز الحالية أولاً." }, { status: 409 });
      const { data: teams, error: te } = await supabase.from("teams").select("id,name").eq("room_id", room.id).order("name");
      if (te) throw te;
      if (!teams || teams.length !== 2) return NextResponse.json({ error: "يجب وجود فريقين." }, { status: 409 });
      const first = teams[Math.floor(Math.random() * 2)];
      const second = teams.find((t: any) => t.id !== first.id)!;
      const { data: roomPlayers, error: playersError } = await supabase.from("players").select("id,display_name,team_id").eq("room_id", room.id);
      if (playersError) throw playersError;
      const firstPlayers = (roomPlayers || []).filter((p: any) => p.team_id === first.id);
      const secondPlayers = (roomPlayers || []).filter((p: any) => p.team_id === second.id);
      if (firstPlayers.length < 2 || secondPlayers.length < 2) return NextResponse.json({ error: "يلزم وجود لاعبين على الأقل في كل فريق: قائد تلميح ولاعب للتخمين." }, { status: 409 });
      const clueGiver = firstPlayers[Math.floor(Math.random() * firstPlayers.length)];
      const roles = shuffle([...Array(9).fill(first.id), ...Array(8).fill(second.id), ...Array(7).fill("neutral"), "assassin"]);
      g = { status: "playing", ...(paragraphId ? { paragraphId } : {}), paragraphNumber, title, categoryName, teams, startingTeamId: first.id, currentTeamId: first.id, clueGiverId: clueGiver.id, clueGiverName: clueGiver.display_name, selectionCycle: 1, words: shuffle(words).slice(0, 25).map((word: string, i: number) => ({ id: String(i), text: word, role: roles[i], revealed: false })), clue: "", clueNumber: 0, guessesLeft: 0, winnerTeamId: null, message: "بدأت كود نيمز. شاهدوا شاشة العرض لاختيار قائد التلميح عشوائيًا." };
      state.currentParagraph = paragraphNumber;
      state.currentRound = 1;
      state.phase = "codenames";
      state.codenames = g;
    } else {
      if (!g.paragraphNumber || g.status !== "playing" || Number(state.currentParagraph) !== Number(g.paragraphNumber)) return NextResponse.json({ error: "لا توجد لعبة كود نيمز قيد اللعب." }, { status: 409 });
      const finish = (winnerId: string, reason: string) => {
        g.status = "paragraph_complete"; g.winnerTeamId = winnerId; g.winnerTeamIds = [winnerId]; g.message = reason;
        state.codenames = g;
        Object.assign(state, recordParagraphResult(state, Number(g.paragraphNumber), { status: "paragraph_complete", winnerTeamIds: [winnerId] }));
      };
      if (body.action === "clue") {
        const clue = String(body.clue || "").trim(), count = Number(body.count);
        if (!clue || clue.length > 60 || !Number.isInteger(count) || count < 1 || count > 9) return NextResponse.json({ error: "اكتب تلميحاً وحدد عدداً من 1 إلى 9." }, { status: 400 });
        g.clue = clue; g.clueNumber = count; g.guessesLeft = count + 1; g.message = "بدأ التخمين. للفريق محاولة إضافية واحدة.";
      } else if (body.action === "select") {
        const i = Number(body.index);
        if (!Number.isInteger(i) || i < 0 || i >= 25 || g.words[i]?.revealed) return NextResponse.json({ error: "هذه الكلمة غير متاحة." }, { status: 409 });
        if (!g.clue) return NextResponse.json({ error: "أدخل تلميح الفريق وعدد الكلمات أولاً." }, { status: 409 });
        const w = g.words[i]; w.revealed = true; g.guessesLeft = Math.max(0, Number(g.guessesLeft || 0) - 1);
        if (w.role === "assassin") {
          const other = g.teams.find((t: any) => t.id !== g.currentTeamId); finish(other.id, "اختار الفريق الكلمة القاتلة، فاز الفريق الآخر فوراً.");
        } else if (w.role !== "neutral" && g.words.filter((x: any) => x.role === w.role && !x.revealed).length === 0) {
          finish(w.role, "كشف الفريق جميع كلماته وفاز بالفقرة!");
        } else if (w.role !== g.currentTeamId) {
          const other = w.role === "neutral" ? "كلمة محايدة" : "كلمة الفريق المنافس";
          g.currentTeamId = g.teams.find((t: any) => t.id !== g.currentTeamId).id; g.clue = ""; g.clueNumber = 0; g.guessesLeft = 0; g.message = other + " — انتهى الدور وانتقل اللعب للفريق الآخر.";
        } else {
          const remaining = g.words.filter((x: any) => x.role === g.currentTeamId && !x.revealed).length;
          if (remaining === 0) finish(g.currentTeamId, "كشف الفريق جميع كلماته وفاز بالفقرة!");
          else if (g.guessesLeft === 0) { g.currentTeamId = g.teams.find((t: any) => t.id !== g.currentTeamId).id; g.clue = ""; g.clueNumber = 0; g.message = "انتهت محاولات الفريق. الدور للفريق الآخر."; }
          else g.message = "إجابة صحيحة! يمكن للفريق مواصلة التخمين أو إنهاء دوره.";
        }
      } else if (body.action === "end_turn") {
        g.currentTeamId = g.teams.find((t: any) => t.id !== g.currentTeamId).id; g.clue = ""; g.clueNumber = 0; g.guessesLeft = 0; g.message = "أنهى الفريق دوره. يبدأ الفريق الآخر.";
      } else return NextResponse.json({ error: "الأمر غير معروف." }, { status: 400 });
      if (g.status === "playing") state.codenames = g;
    }
if(body.action==="start"){const introSequence=Number(state.paragraphIntro?.sequence||0)+1;const resumePhase=state.phase||"paragraph12";state.paragraphIntro={paragraphNumber:12,title:"كود نيمز",sequence:introSequence,status:"waiting",startedAt:new Date().toISOString(),resumePhase};state.phase="paragraph_intro";}if(state.paragraphIntro?.status==="waiting"&&body.action!=="start")return NextResponse.json({error:"تخطَّ شاشة الشرح أولاً."},{status:409});    settings.gameState = state;
    const { data: updated, error: ue } = await supabase.rpc("save_room_settings_if_unchanged", { p_room_id: room.id, p_expected_settings: room.settings || {}, p_new_settings: settings });
    if (ue) throw ue;
    if (!updated) return NextResponse.json({ error: "تغيرت حالة اللعبة، حدّث الصفحة وحاول مجدداً." }, { status: 409 });
    return NextResponse.json({ success: true, game: g });
  } catch (e) {
    console.error("Codenames PATCH", e);
    return NextResponse.json({ error: "تعذر تحديث كود نيمز." }, { status: 500 });
  }
}
