import { NextResponse } from "next/server";
import { recordParagraphResult } from "../match-results";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
type AnyState = Record<string, any>;
type Puzzle = { id: string; prompt: string; answer: string; categoryName: string; imageUrl?: string; hints: string[] };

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
function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function publicGame(game: AnyState) {
  if (!game) return null;
  const team = game.teams?.[game.activeTeamIndex];
  const question = team?.questions?.[team.questionIndex];
  return {
    status: game.status,
    teams: (game.teams || []).map((t: AnyState) => ({
      id: t.id, name: t.name, total: Number(t.total || 0),
      completed: Number(t.questionIndex || 0)
    })),
    activeTeamId: team?.id || null,
    activeTeamName: team?.name || null,
    questionNumber: Number(team?.questionIndex || 0) + 1,
    prompt: question?.prompt || "",
    imageUrl: question?.imageUrl || "",
    currentPoints: Number(team?.currentPoints ?? 70),
    attemptsLeft: Number(team?.attemptsLeft ?? 3),
    revealedHints: Array.isArray(team?.revealedHints) ? team.revealedHints : [],
    message: game.message || "",
    winnerTeamId: game.winnerTeamId || null,
    finalScores: game.finalScores || null
  };
}
function advance(game: AnyState) {
  const team = game.teams[game.activeTeamIndex];
  team.questionIndex += 1;
  if (team.questionIndex >= 3) {
    team.status = "complete";
    const next = game.teams.findIndex((t: AnyState, i: number) => i > game.activeTeamIndex && t.questionIndex < 3);
    const wrapped = game.teams.findIndex((t: AnyState) => t.questionIndex < 3);
    const nextIndex = next >= 0 ? next : wrapped;
    if (nextIndex < 0) {
      game.status = "paragraph_complete";
      const high = Math.max(...game.teams.map((t: AnyState) => Number(t.total || 0)));
      const leaders = game.teams.filter((t: AnyState) => Number(t.total || 0) === high);
      game.winnerTeamId = leaders.length === 1 ? leaders[0].id : null;
      game.finalScores = game.teams.map((t: AnyState) => ({ teamId: t.id, teamName: t.name, total: Number(t.total || 0) }));
      game.message = leaders.length === 1 ? `فاز فريق ${leaders[0].name}` : "تعادل في مجموع النقاط";
      return;
    }
    game.activeTeamIndex = nextIndex;
  }
  const active = game.teams[game.activeTeamIndex];
  active.attemptsLeft = Number(game.attemptsPerQuestion) || 3;
  active.currentPoints = Number(game.startedPoints) || 70;
  active.revealedHints = [];
  game.message = "";
}
export async function GET(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    return NextResponse.json({ gameState: auth.room.settings?.gameState || null });
  } catch (error) {
    console.error("Paragraph two host GET:", error);
    return NextResponse.json({ error: "تعذر تحميل حالة اكشط وأخسر." }, { status: 500 });
  }
}
export async function PATCH(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const { supabase, room } = auth;
    const body = await request.json();
    const settings: AnyState = { ...(room.settings || {}) };
    let state: AnyState = { ...(settings.gameState || {}) };
    if (body.action === "start" && state.matchComplete) return NextResponse.json({ error: "انتهت المباراة بالفعل." }, { status: 409 });
    let game: AnyState = { ...(state.paragraphTwo || {}) };

    if (body.action === "start") {
      if (room.status !== "playing") return NextResponse.json({ error: "ابدأ الجلسة أولاً." }, { status: 409 });
      const [{ data: row, error: contentError }, { data: teams, error: teamsError }] = await Promise.all([
        supabase.from("paragraph_content").select("content").eq("paragraph_number", 2).maybeSingle(),
        supabase.from("teams").select("id,name").eq("room_id", room.id).order("name")
      ]);
      if (contentError) throw contentError;
      if (teamsError) throw teamsError;
      const paragraphSettings = row?.content?.settings || {};
      const startingPoints = Math.min(1000, Math.max(1, Number(paragraphSettings.startingPoints) || 70));
      const hintRaw = Number(paragraphSettings.hintCost ?? paragraphSettings.revealCost);
      const hintCost = Math.min(1000, Math.max(0, Number.isFinite(hintRaw) ? hintRaw : 10));
      const attempts = Math.min(10, Math.max(1, Number(paragraphSettings.attempts ?? paragraphSettings.maxAnswers) || 3));
      if (!teams || teams.length < 2) return NextResponse.json({ error: "تحتاج الفقرة إلى فريقين على الأقل." }, { status: 409 });
      const categories = Array.isArray(row?.content?.categories) ? row.content.categories : [];
      const eligible = categories.filter((category: any) => Array.isArray(category.questions) &&
        category.questions.filter((q: any) => q?.id && q?.prompt?.trim() && q?.answer?.trim() && Array.isArray(q.hints) && q.hints.length === 6 && q.hints.every((h: any) => String(h || "").trim())).length === teams.length * 3);
      const category = eligible.length ? eligible[Math.floor(Math.random() * eligible.length)] : null;
      const pool: Puzzle[] = (category?.questions || []).map((q: any) => ({
        id: String(q.id || ""), prompt: String(q.prompt || "").trim(),
        answer: String(q.answer || "").trim(), categoryName: String(category?.name || ""), imageUrl: typeof q.imageUrl === "string" ? q.imageUrl : "",
        hints: Array.isArray(q.hints) ? q.hints.slice(0, 6).map((h: any) => String(h || "").trim()) : []
      })).filter((q: Puzzle) => q.id && q.prompt && q.answer && q.hints.length === 6 && q.hints.every(Boolean));
      const needed = teams.length * 3;
      if (!category || pool.length !== needed) return NextResponse.json({ error: `كل فئة في هذه الفقرة يجب أن تحتوي على ${needed} أسئلة بالضبط لجميع الفرق.` }, { status: 409 });
      const shuffled = shuffle(pool);
      const startingTeamIndex = Math.floor(Math.random() * teams.length);
      game = {
        status: "playing",
        categoryId: String(category.id), categoryName: String(category.name || ""),
        activeTeamIndex: startingTeamIndex,
        startingTeamIndex, selectionCycle: Date.now(),
        teams: teams.map((team: any, i: number) => ({
          id: team.id, name: team.name, questions: shuffled.slice(i * 3, i * 3 + 3),
          questionIndex: 0, attemptsLeft: attempts, currentPoints: startingPoints, revealedHints: [],
          total: 0, status: "playing"
        })),
        message: "", winnerTeamId: null, finalScores: null, wrongCount: 0, lastWrongAt: 0, hintCost, startedPoints: startingPoints, attemptsPerQuestion: attempts, startedAt: new Date().toISOString()
      };
      state = { ...state, phase: "paragraph2", currentParagraph: 2, currentRound: 1, paragraphTwo: game };
    } else {
      if (state.currentParagraph !== 2 || !game.teams || game.status !== "playing")
        return NextResponse.json({ error: "فقرة اكشط وأخسر لم تبدأ أو انتهت." }, { status: 409 });
      const team = game.teams[game.activeTeamIndex];
      const question = team?.questions?.[team.questionIndex];
      if (!team || !question) return NextResponse.json({ error: "لا يوجد سؤال نشط." }, { status: 409 });
      if (body.action === "reveal_hint") {
        if (team.revealedHints.length >= 6) return NextResponse.json({ error: "تم كشف التلميحات الستة." }, { status: 409 });
        const nextIndex = team.revealedHints.length;
        team.revealedHints = [...team.revealedHints, nextIndex];
        team.currentPoints = Math.max(0, Number(team.currentPoints || 0) - Number(game.hintCost ?? 10));
        game.message = `تم كشف التلميح ${nextIndex + 1}`;
      } else if (body.action === "correct") {
        team.total = Number(team.total || 0) + Number(team.currentPoints || 0);
        team.lastResult = "correct";
        advance(game);
      } else if (body.action === "wrong") {
        team.attemptsLeft = Math.max(0, Number(team.attemptsLeft || 0) - 1);
        team.lastResult = "wrong";
        game.wrongCount = Number(game.wrongCount || 0) + 1;
        game.lastWrongAt = Date.now();
        if (team.attemptsLeft === 0) {
          game.message = "انتهت محاولات الفريق وخسر السؤال.";
          advance(game);
          if (game.status !== "paragraph_complete") game.message = "انتهت محاولات الفريق وخسر السؤال.";
        } else {
          game.message = "إجابة خطأ";
        }
      } else {
        return NextResponse.json({ error: "الأمر غير معروف." }, { status: 400 });
      }
    }
    state = { ...state, phase: game.status === "paragraph_complete" ? "paragraph_complete" : "paragraph2", currentParagraph: 2, paragraphTwo: game };
if(body.action==="start"){const introSequence=Number(state.paragraphIntro?.sequence||0)+1;const resumePhase=state.phase||"paragraph2";state.paragraphIntro={paragraphNumber:2,title:"اكشط وأخسر",sequence:introSequence,status:"waiting",startedAt:new Date().toISOString(),resumePhase};state.phase="paragraph_intro";}if(state.paragraphIntro?.status==="waiting"&&body.action!=="start")return NextResponse.json({error:"تخطَّ شاشة الشرح أولاً."},{status:409});    const resultState = recordParagraphResult(state, 2, game, Number(settings.winTarget) || 5);
    settings.gameState = resultState;
    const { data: saved, error: saveError } = await supabase.rpc("save_room_settings_if_unchanged", {
      p_room_id: room.id,
      p_expected_settings: room.settings || {},
      p_new_settings: settings
    });
    if (saveError) throw saveError;
    if (!saved) return NextResponse.json({ error: "وصل تحديث آخر في نفس اللحظة. لم نفقد أي تغيير؛ حدّث الحالة وحاول مجدداً." }, { status: 409 });
    return NextResponse.json({ success: true, gameState: state });
  } catch (error) {
    console.error("Paragraph two host PATCH:", error);
    return NextResponse.json({ error: "تعذر تحديث فقرة اكشط وأخسر." }, { status: 500 });
  }
}
