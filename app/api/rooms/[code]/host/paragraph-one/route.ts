import { NextResponse } from "next/server";
import { recordParagraphResult } from "../match-results";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
type AnyState = Record<string, any>;
type PictureQuestion = { id: string; prompt: string; imageUrl: string; answer: string; acceptedAnswers: string[]; categoryId: string; categoryName: string };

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
function choose<T>(items: T[]): T | null {
  return items.length ? items[Math.floor(Math.random() * items.length)] : null;
}
function remaining(game: AnyState) {
  if (game.paused) return Math.max(0, Math.ceil((Number(game.remainingMs) || 0) / 1000));
  if (!game.deadlineAt) return Number(game.teamTimes?.[game.activeTeamId] || 0);
  return Math.max(0, Math.ceil((new Date(game.deadlineAt).getTime() - Date.now()) / 1000));
}
function questionsFrom(content: any): PictureQuestion[] {
  return (content?.categories || []).flatMap((category: any) =>
    (Array.isArray(category.questions) ? category.questions : []).map((question: any) => ({
      id: String(question.id || ""),
      categoryId: String(category.id || ""),
      prompt: String(question.prompt || ""),
      imageUrl: String(question.imageUrl || ""),
      answer: String(question.answer || "").trim(),
      acceptedAnswers: Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers.map(String) : [],
      categoryName: String(category.name || "")
    })).filter((question: PictureQuestion) => question.id && question.imageUrl)
  );
}
function nextQuestion(questions: PictureQuestion[], usedIds: string[], currentId?: string) {
  let candidates = questions.filter(question => !usedIds.includes(question.id));
  if (!candidates.length) candidates = questions.filter(question => question.id !== currentId);
  if (!candidates.length) candidates = questions;
  return choose(candidates);
}
function activateTeam(game: AnyState, teamId: string) {
  game.activeTeamId = teamId;
  const seconds = Number(game.teamTimes?.[teamId] ?? 40);
  game.paused = false;
  game.remainingMs = null;
  game.deadlineAt = new Date(Date.now() + seconds * 1000).toISOString();
}
function finishIfOneLeft(game: AnyState) {
  const alive = game.teams.filter((team: any) => !(game.eliminatedTeamIds || []).includes(team.id));
  if (alive.length <= 1) {
    game.status = "paragraph_complete";
    game.winnerTeamId = alive[0]?.id || null;
    game.deadlineAt = null;
    return true;
  }
  return false;
}
function moveToNextTeam(game: AnyState, fromTeamId: string) {
  const eliminated = new Set(game.eliminatedTeamIds || []);
  const index = game.teams.findIndex((team: any) => team.id === fromTeamId);
  for (let offset = 1; offset <= game.teams.length; offset++) {
    const team = game.teams[(index + offset) % game.teams.length];
    if (!eliminated.has(team.id)) {
      activateTeam(game, team.id);
      return;
    }
  }
  finishIfOneLeft(game);
}

export async function GET(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const { data: contentRow, error } = await auth.supabase.from("paragraph_content").select("content").eq("paragraph_number", 1).maybeSingle();
    if (error) throw error;
    const categories = (contentRow?.content?.categories || []).map((category: any) => ({
      id: String(category.id || ""), name: String(category.name || ""),
      imageCount: (Array.isArray(category.questions) ? category.questions : []).filter((q: any) => Boolean(q?.imageUrl)).length
    })).filter((category: any) => category.id && category.name);
    return NextResponse.json({ game: auth.room.settings?.gameState?.paragraphOne || null, categories });
  } catch (error) {
    console.error("Paragraph one host GET:", error);
    return NextResponse.json({ error: "تعذر تحميل فقرة الصور." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const { supabase, room } = auth;
    if (room.status !== "playing") return NextResponse.json({ error: "ابدأ اللعبة أولاً." }, { status: 409 });
    const body = await request.json();
    const settings: AnyState = { ...(room.settings || {}) };
    const gameState: AnyState = { ...(settings.gameState || {}) };
    if (body.action === "start" && gameState.matchComplete) return NextResponse.json({ error: "انتهت المباراة بالفعل." }, { status: 409 });
    let game: AnyState = { ...(gameState.paragraphOne || {}) };

    if (body.action === "start") {
      const [{ data: contentRow, error: contentError }, { data: teams, error: teamsError }] = await Promise.all([
        supabase.from("paragraph_content").select("content").eq("paragraph_number", 1).maybeSingle(),
        supabase.from("teams").select("id,name").eq("room_id", room.id).order("name")
      ]);
      if (contentError) throw contentError;
      if (teamsError) throw teamsError;
      if (!teams || teams.length < 2) return NextResponse.json({ error: "تحتاج الفقرة إلى فريقين على الأقل." }, { status: 409 });
      const categories = Array.isArray(contentRow?.content?.categories) ? contentRow.content.categories.filter((category: any) => Array.isArray(category.questions) && category.questions.some((q: any) => q?.imageUrl)) : [];
      const category = categories.length ? categories[Math.floor(Math.random() * categories.length)] : null;
      const categoryId = String(category?.id || "");
      const questions = questionsFrom(contentRow?.content).filter(question => question.categoryId === categoryId);
      if (!category || !questions.length) return NextResponse.json({ error: "أضف فئة تحتوي على صور من لوحة الإدارة." }, { status: 409 });
      const first = choose(questions);
      if (!first) return NextResponse.json({ error: "تعذر اختيار صورة." }, { status: 409 });
      const teamSeconds = Math.min(600, Math.max(10, Number(contentRow?.content?.settings?.teamSeconds) || 40));
      const teamTimes: Record<string, number> = {};
      teams.forEach((team: any) => { teamTimes[team.id] = teamSeconds; });
      game = {
        status: "ready",
        categoryId,
        categoryName: first.categoryName,
        teams: teams.map((team: any) => ({ id: team.id, name: team.name })),
        activeTeamId: teams[Math.floor(Math.random() * teams.length)].id,
        selectionCycle: Date.now(),
        teamTimes,
        teamSeconds,
        eliminatedTeamIds: [],
        winnerTeamId: null,
        currentQuestion: first,
        nextImageUrl: nextQuestion(questions, [first.id], first.id)?.imageUrl || "",
        usedQuestionIds: [first.id],
        startedAt: new Date().toISOString(),
        deadlineAt: null
      };
    } else {
      if (gameState.currentParagraph !== 1 || !game.teams || !["ready","playing"].includes(String(game.status)))
        return NextResponse.json({ error: "فقرة الصور لم تبدأ أو انتهت." }, { status: 409 });
      const activeTeamId = String(game.activeTeamId || "");
      if (body.action === "start_timer") { if (game.status !== "ready") return NextResponse.json({ error: "المؤقت بدأ بالفعل." }, { status: 409 }); activateTeam(game, activeTeamId); game.status = "playing"; game.startedAt = new Date().toISOString(); }
      const secondsLeft = remaining(game);
      game.teamTimes = { ...(game.teamTimes || {}), [activeTeamId]: secondsLeft };

      if (body.action === "start_timer") { /* Host confirmed the image is ready. */ }
      else if (body.action === "pause") {
        if (game.paused) return NextResponse.json({ error: "الوقت متوقف بالفعل." }, { status: 409 });
        game.paused = true;
        game.remainingMs = secondsLeft * 1000;
        game.deadlineAt = null;
      } else if (body.action === "resume") {
        if (!game.paused) return NextResponse.json({ error: "الوقت يعمل بالفعل." }, { status: 409 });
        game.paused = false;
        game.deadlineAt = new Date(Date.now() + secondsLeft * 1000).toISOString();
        game.remainingMs = null;
      } else if (body.action === "correct") {
        if (secondsLeft <= 0) return NextResponse.json({ error: "انتهى وقت الفريق. سجّل انتهاء الوقت أولاً." }, { status: 409 });
        const contentRow = await supabase.from("paragraph_content").select("content").eq("paragraph_number", 1).maybeSingle();
        if (contentRow.error) throw contentRow.error;
        const questions = questionsFrom(contentRow.data?.content).filter(question => question.categoryId === game.categoryId);
        const next = nextQuestion(questions, game.usedQuestionIds || [], game.currentQuestion?.id);
        if (!next) return NextResponse.json({ error: "لا توجد صور أخرى. أضف صوراً جديدة." }, { status: 409 });
        game.currentQuestion = next;
        game.usedQuestionIds = [...(game.usedQuestionIds || []), next.id];
        game.nextImageUrl = nextQuestion(questions, game.usedQuestionIds, next.id)?.imageUrl || "";
        moveToNextTeam(game, activeTeamId);
      } else if (body.action === "skip") {
        const nextSeconds = Math.max(0, secondsLeft - 3);
        game.teamTimes[activeTeamId] = nextSeconds;
        const contentRow = await supabase.from("paragraph_content").select("content").eq("paragraph_number", 1).maybeSingle();
        if (contentRow.error) throw contentRow.error;
        const questions = questionsFrom(contentRow.data?.content).filter(question => question.categoryId === game.categoryId);
        const next = nextQuestion(questions, game.usedQuestionIds || [], game.currentQuestion?.id);
        if (!next) return NextResponse.json({ error: "لا توجد صور أخرى. أضف صوراً جديدة." }, { status: 409 });
        game.currentQuestion = next;
        game.usedQuestionIds = [...(game.usedQuestionIds || []), next.id];
        game.nextImageUrl = nextQuestion(questions, game.usedQuestionIds, next.id)?.imageUrl || "";
        if (nextSeconds <= 0) {
          game.eliminatedTeamIds = [...(game.eliminatedTeamIds || []), activeTeamId];
          if (!finishIfOneLeft(game)) moveToNextTeam(game, activeTeamId);
        } else {
          activateTeam(game, activeTeamId);
        }
      } else if (body.action === "timeout") {
        if (secondsLeft > 0) return NextResponse.json({ error: "لم ينته وقت الفريق بعد." }, { status: 409 });
        game.teamTimes[activeTeamId] = 0;
        game.eliminatedTeamIds = [...(game.eliminatedTeamIds || []), activeTeamId];
        const contentRow = await supabase.from("paragraph_content").select("content").eq("paragraph_number", 1).maybeSingle();
        if (contentRow.error) throw contentRow.error;
        const questions = questionsFrom(contentRow.data?.content).filter(question => question.categoryId === game.categoryId);
        const next = nextQuestion(questions, game.usedQuestionIds || [], game.currentQuestion?.id);
        if (next) {
          game.currentQuestion = next;
          game.usedQuestionIds = [...(game.usedQuestionIds || []), next.id];
          game.nextImageUrl = nextQuestion(questions, game.usedQuestionIds, next.id)?.imageUrl || "";
        } else {
          game.nextImageUrl = "";
        }
        if (!finishIfOneLeft(game)) moveToNextTeam(game, activeTeamId);
      } else {
        return NextResponse.json({ error: "الأمر غير معروف." }, { status: 400 });
      }
    }

    gameState.currentParagraph = 1;
    gameState.phase = game.status === "paragraph_complete" ? "paragraph_complete" : "paragraph1";
    gameState.paragraphOne = game;
if(body.action==="start"){const introSequence=Number(gameState.paragraphIntro?.sequence||0)+1;const resumePhase=gameState.phase||"paragraph1";gameState.paragraphIntro={paragraphNumber:1,title:"شف الوقت ينقص ويزيد",sequence:introSequence,status:"waiting",startedAt:new Date().toISOString(),resumePhase};gameState.phase="paragraph_intro";}if(gameState.paragraphIntro?.status==="waiting"&&body.action!=="start")return NextResponse.json({error:"تخطَّ شاشة الشرح أولاً."},{status:409});    const resultState = recordParagraphResult(gameState, 1, game, Number(settings.winTarget) || 5);
    settings.gameState = resultState;
    const { data: saved, error: saveError } = await supabase.rpc("save_room_settings_if_unchanged", {
      p_room_id: room.id,
      p_expected_settings: room.settings || {},
      p_new_settings: settings
    });
    if (saveError) throw saveError;
    if (!saved) return NextResponse.json({ error: "وصل تحديث آخر في نفس اللحظة. لم نفقد أي تغيير؛ حدّث الحالة وحاول مجدداً." }, { status: 409 });
    return NextResponse.json({ success: true, game });
  } catch (error) {
    console.error("Paragraph one host PATCH:", error);
    return NextResponse.json({ error: "تعذر تحديث فقرة الصور." }, { status: 500 });
  }
}
