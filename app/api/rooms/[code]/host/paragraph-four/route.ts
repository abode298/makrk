import { NextResponse } from "next/server";
import { recordParagraphResult } from "../match-results";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
type AnyState = Record<string, any>;
type SecretWord = { id: string; answer: string; categoryName: string };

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
  const { data: room, error } = await supabase.from("rooms").select("id,code,status,settings,host_token_hash").eq("code", code).maybeSingle();
  if (error || !room) return { error: NextResponse.json({ error: "الجلسة غير موجودة." }, { status: 404 }) };
  if (!room.host_token_hash || !matches(token, room.host_token_hash)) return { error: NextResponse.json({ error: "رمز المضيف غير صحيح." }, { status: 403 }) };
  return { supabase, room };
}
const deadline = (seconds = 30) => new Date(Date.now() + seconds * 1000).toISOString();
function pick<T>(items: T[]): T | null { return items.length ? items[Math.floor(Math.random() * items.length)] : null; }
function makeParticipants(teams: any[], players: any[]) {
  return teams.slice(0, 2).map(team => {
    const player = pick(players.filter(item => item.team_id === team.id));
    return player ? { teamId: team.id, teamName: team.name, playerId: player.id, playerName: player.display_name } : null;
  });
}
function wordsFrom(content: any): SecretWord[] {
  return (content?.categories || []).flatMap((category: any) =>
    (Array.isArray(category.questions) ? category.questions : []).map((word: any) => ({
      id: String(word.id || word.prompt || word.answer || ""),
      answer: String(word.answer || word.prompt || "").trim(),
      categoryName: String(category.name || "")
    })).filter((word: any) => word.id && word.answer)
  );
}

export async function GET(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    return NextResponse.json({ gameState: auth.room.settings?.gameState || null });
  } catch (error) {
    console.error("Paragraph four host GET:", error);
    return NextResponse.json({ error: "تعذر تحميل حالة الشفرة." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const { supabase, room } = auth;
    const body = await request.json();
const forceStart = body.action === "force_start";
if (forceStart) body.action = "start";
    const settings: AnyState = { ...(room.settings || {}) };
    let gameState: AnyState = { ...(settings.gameState || {}) };
    if (body.action === "start" && gameState.matchComplete) return NextResponse.json({ error: "انتهت المباراة بالفعل." }, { status: 409 });
    let game: AnyState = { ...(gameState.paragraphFour || {}) };

    if (body.action === "start") {
      if (room.status !== "playing") return NextResponse.json({ error: "ابدأ الجلسة أولاً." }, { status: 409 });
      const [{ data: contentRow, error: contentError }, { data: teams, error: teamsError }, { data: players, error: playersError }] = await Promise.all([
        supabase.from("paragraph_content").select("content").eq("paragraph_number", 4).maybeSingle(),
        supabase.from("teams").select("id,name").eq("room_id", room.id).order("name"),
        supabase.from("players").select("id,display_name,team_id").eq("room_id", room.id)
      ]);
      if (contentError) throw contentError;
      if (teamsError) throw teamsError;
      if (playersError) throw playersError;
      if (!teams || teams.length !== 2) return NextResponse.json({ error: "تحتاج الفقرة إلى فريقين بالضبط." }, { status: 409 });
      const participants = makeParticipants(teams, players || []).map((item:any,index:number)=>item|| (forceStart?{teamId:teams[index].id,teamName:teams[index].name,playerId:`test-${teams[index].id}`,playerName:"لاعب تجريبي"}:null));
      if (!forceStart && participants.some(item => !item)) return NextResponse.json({ error: "يجب أن يكون في كل فريق لاعب واحد على الأقل." }, { status: 409 });
      type ParagraphFourCategory = { id: string; name?: string; questions: Array<{ id?: string; prompt?: string; answer?: string }> };
      const categories: ParagraphFourCategory[] = Array.isArray(contentRow?.content?.categories) ? contentRow.content.categories.filter((category: any) => Array.isArray(category.questions) && category.questions.filter((q: any) => String(q.answer || q.prompt || "").trim()).length === 5) : [];
      const category: ParagraphFourCategory | null = pick<ParagraphFourCategory>(categories);
      const words = category ? wordsFrom({ categories: [category] }) : [];
      if (!category || words.length !== 5) return NextResponse.json({ error: "كل فئة في فقرة الشفرة يجب أن تحتوي على خمس كلمات سرية بالضبط." }, { status: 409 });
      const firstWord = pick(words)!;
      const timing = contentRow?.content?.settings || {};
      const clueSeconds = Math.min(300, Math.max(5, Number(timing.clueSeconds) || 30));
      const guessSeconds = Math.min(300, Math.max(5, Number(timing.guessSeconds) || 30));
      game = {
        forceStart: Boolean(forceStart), round: 1, categoryId: String(category.id), categoryName: String(category.name || ""), wins: Object.fromEntries(participants.map((participant: any) => [String(participant.teamId), 0])), usedWordIds: [firstWord.id], word: firstWord,
        participants, activeTeamIndex: 0, turnStartedAt: new Date().toISOString(),
        deadlineAt: null, paused: false, remainingMs: clueSeconds * 1000, clueSeconds, guessSeconds,
        draft: "", submittedClue: null, visibleClue: "", clueNumber: 1,
        bonusCluesByTeam: {}, status: "ready", roundHistory: [], paragraphWinner: null
      };
      gameState = { ...gameState, phase: "paragraph4", currentParagraph: 4, currentRound: 1, paragraphFour: game };
    } else {
      if (gameState.currentParagraph !== 4 || !game.participants) return NextResponse.json({ error: "فقرة الشفرة لم تبدأ." }, { status: 409 });
      const now = Date.now();
      if (body.action === "start_timer") {
        if (game.status !== "ready") return NextResponse.json({ error: "التلميح ليس جاهزاً لبدء الوقت." }, { status: 409 });
        game.status = "writing"; game.deadlineAt = deadline(Number(game.clueSeconds) || 30); game.remainingMs = (Number(game.clueSeconds) || 30) * 1000; game.paused = false;
      } else if (body.action === "pause") {
        if (game.paused) return NextResponse.json({ error: "المؤقت متوقف بالفعل." }, { status: 409 });
        game.remainingMs = Math.max(0, new Date(game.deadlineAt).getTime() - now);
        game.paused = true; game.deadlineAt = null;
      } else if (body.action === "resume") {
        if (!game.paused) return NextResponse.json({ error: "المؤقت يعمل بالفعل." }, { status: 409 });
        game.paused = false; game.deadlineAt = new Date(now + Math.max(0, Number(game.remainingMs) || 0)).toISOString();
      } else if (body.action === "approve") {
        if (game.status !== "submitted" || !game.submittedClue) return NextResponse.json({ error: "لا يوجد تلميح مرسل للمراجعة." }, { status: 409 });
        game.visibleClue = game.submittedClue; game.submittedClue = null;
        game.status = "guessing"; game.deadlineAt = deadline(Number(game.guessSeconds) || 30); game.remainingMs = (Number(game.guessSeconds) || 30) * 1000; game.paused = false;
      } else if (body.action === "reject") {
        if (game.status !== "submitted") return NextResponse.json({ error: "لا يوجد تلميح مرسل للرفض." }, { status: 409 });
        game.submittedClue = null; game.status = "writing";
      } else if (body.action === "next_clue") {
        if (game.status !== "guessing" && game.status !== "guess_timeout") return NextResponse.json({ error: "لا يمكن بدء تلميح جديد الآن." }, { status: 409 });
        game.clueNumber = Number(game.clueNumber || 1) + 1;
        game.draft = ""; game.submittedClue = null; game.visibleClue = "";
        game.status = "ready"; game.paused = false; game.remainingMs = (Number(game.clueSeconds) || 30) * 1000; game.deadlineAt = null;
        game.turnStartedAt = new Date().toISOString();
      } else if (body.action === "next_turn") {
        if (game.status === "paragraph_complete") return NextResponse.json({ error: "انتهت فقرة الشفرة." }, { status: 409 });
        if (game.status === "submitted") return NextResponse.json({ error: "راجع التلميح المرسل أولاً." }, { status: 409 });
        if (game.paused) return NextResponse.json({ error: "استأنف المؤقت أو اتركه متوقفاً قبل نقل الدور." }, { status: 409 });
        if (game.status === "writing" && game.deadlineAt && now < new Date(game.deadlineAt).getTime())
          return NextResponse.json({ error: "لم ينته وقت كتابة التلميح بعد." }, { status: 409 });
        if (game.status === "writing") {
          const nextTeam = game.participants[1 - Number(game.activeTeamIndex || 0)];
          if (nextTeam) game.bonusCluesByTeam = { ...(game.bonusCluesByTeam || {}), [nextTeam.teamId]: Number(game.bonusCluesByTeam?.[nextTeam.teamId] || 0) + 2 };
        }
        const nextIndex = 1 - Number(game.activeTeamIndex || 0);
        const startsNewRound = game.status === "round_complete" || nextIndex === 0;
        if (startsNewRound) {
          if (game.round >= 5) {
            const [a,b] = game.participants;
            const aw = Number(game.wins?.[a.teamId] || 0), bw = Number(game.wins?.[b.teamId] || 0);
            game.paragraphWinner = aw === bw ? null : aw > bw ? a.teamId : b.teamId;
            game.status = "paragraph_complete";
          } else {
            const [{ data: contentRow, error: contentError }, { data: teams, error: teamsError }, { data: players, error: playersError }] = await Promise.all([
              supabase.from("paragraph_content").select("content").eq("paragraph_number", 4).maybeSingle(),
              supabase.from("teams").select("id,name").eq("room_id", room.id).order("name"),
              supabase.from("players").select("id,display_name,team_id").eq("room_id", room.id)
            ]);
            if (contentError) throw contentError;
            if (teamsError) throw teamsError;
            if (playersError) throw playersError;
            const used = new Set(game.usedWordIds || []);
            const candidates = wordsFrom({ categories: (contentRow?.content?.categories || []).filter((category: any) => String(category.id) === String(game.categoryId)) }).filter(word => !used.has(word.id));
            const nextWord = pick(candidates);
            if (!nextWord) return NextResponse.json({ error: "نفدت الكلمات السرية غير المستخدمة. أضف كلمات جديدة." }, { status: 409 });
            const participants = makeParticipants(teams || [], players || []).map((item:any,index:number)=>item|| (game.forceStart?{teamId:teams[index].id,teamName:teams[index].name,playerId:`test-${teams[index].id}`,playerName:"لاعب تجريبي"}:null));
            if (participants.some(item => !item)) return NextResponse.json({ error: "يجب أن يبقى في كل فريق لاعب واحد على الأقل." }, { status: 409 });
            game.round += 1; game.word = nextWord; game.usedWordIds = [...(game.usedWordIds || []), nextWord.id];
            game.participants = participants; game.activeTeamIndex = nextIndex;
            game.clueNumber = 1;
            game.draft = ""; game.submittedClue = null; game.visibleClue = "";
            game.status = "ready"; game.paused = false; game.remainingMs = (Number(game.clueSeconds) || 30) * 1000; game.deadlineAt = null;
          }
        } else {
          game.activeTeamIndex = nextIndex; game.clueNumber = 1;
          game.draft = ""; game.submittedClue = null; game.visibleClue = "";
          game.status = "ready"; game.paused = false; game.remainingMs = (Number(game.clueSeconds) || 30) * 1000; game.deadlineAt = null;
        }
      } else if (body.action === "award_round") {
        if (game.status !== "guessing") return NextResponse.json({ error: "لا يمكن تسجيل الفوز قبل عرض التلميح." }, { status: 409 });
        const winnerTeamId = typeof body.winnerTeamId === "string" ? body.winnerTeamId : "";
        if (!game.participants.some((p: any) => p.teamId === winnerTeamId)) return NextResponse.json({ error: "الفريق الفائز غير صحيح." }, { status: 400 });
        if (game.roundHistory?.some((entry: any) => entry.round === game.round)) return NextResponse.json({ error: "تم تسجيل نتيجة هذه الكلمة مسبقاً." }, { status: 409 });
        game.wins = { ...(game.wins || {}), [winnerTeamId]: Number(game.wins?.[winnerTeamId] || 0) + 1 };
        game.roundHistory = [...(game.roundHistory || []), { round: game.round, result: "won", winnerTeamId }];
        game.status = "round_complete"; game.paused = false;
        if (Number(game.wins[winnerTeamId]) >= 3 || game.round >= 5) {
          const [a,b] = game.participants;
          const aw = Number(game.wins?.[a.teamId] || 0), bw = Number(game.wins?.[b.teamId] || 0);
          game.paragraphWinner = aw === bw ? null : aw > bw ? a.teamId : b.teamId;
          game.status = "paragraph_complete";
        }
      } else {
        return NextResponse.json({ error: "الأمر غير معروف." }, { status: 400 });
      }
      gameState = { ...gameState, paragraphFour: game, currentRound: game.round };
    }
if(body.action==="start"){const introSequence=Number(gameState.paragraphIntro?.sequence||0)+1;const resumePhase=gameState.phase||"paragraph4";gameState.paragraphIntro={paragraphNumber:4,title:"الشفرة",sequence:introSequence,status:"waiting",startedAt:new Date().toISOString(),resumePhase};gameState.phase="paragraph_intro";}if(gameState.paragraphIntro?.status==="waiting"&&body.action!=="start")return NextResponse.json({error:"تخطَّ شاشة الشرح أولاً."},{status:409});    gameState = recordParagraphResult(gameState, 4, game, Number(settings.winTarget) || 5);
    settings.gameState = gameState;
    const { data: updated, error: updateError } = await supabase.rpc("save_room_settings_if_unchanged", { p_room_id: room.id, p_expected_settings: room.settings || {}, p_new_settings: settings });
    if (updateError) throw updateError;
    if (!updated) return NextResponse.json({ error: "تغيرت حالة اللعبة. حدّث الصفحة وحاول مجدداً." }, { status: 409 });
    return NextResponse.json({ success: true, gameState });
  } catch (error) {
    console.error("Paragraph four host PATCH:", error);
    return NextResponse.json({ error: "تعذر تحديث فقرة الشفرة." }, { status: 500 });
  }
}
