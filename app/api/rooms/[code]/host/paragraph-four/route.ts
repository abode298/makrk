import { NextResponse } from "next/server";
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
  const { data: room, error } = await supabase.from("rooms")
    .select("id,code,status,settings,host_token_hash").eq("code", code).maybeSingle();
  if (error || !room) return { error: NextResponse.json({ error: "الجلسة غير موجودة." }, { status: 404 }) };
  if (!room.host_token_hash || !matches(token, room.host_token_hash))
    return { error: NextResponse.json({ error: "رمز المضيف غير صحيح." }, { status: 403 }) };
  return { supabase, room };
}
function deadline() { return new Date(Date.now() + 30_000).toISOString(); }
function pick<T>(items: T[]): T | null { return items.length ? items[Math.floor(Math.random() * items.length)] : null; }

export async function GET(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const gameState = auth.room.settings?.gameState || null;
    return NextResponse.json({ gameState });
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
    const settings: AnyState = { ...(room.settings || {}) };
    let gameState: AnyState = { ...(settings.gameState || {}) };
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
      if (!teams || teams.length < 2) return NextResponse.json({ error: "تحتاج الفقرة إلى فريقين على الأقل." }, { status: 409 });
      const participants = teams.slice(0, 2).map(team => {
        const player = pick((players || []).filter(item => item.team_id === team.id));
        return player ? { teamId: team.id, teamName: team.name, playerId: player.id, playerName: player.display_name } : null;
      });
      if (participants.some(item => !item)) return NextResponse.json({ error: "يجب أن يكون في كل فريق لاعب واحد على الأقل." }, { status: 409 });
      const words: SecretWord[] = (contentRow?.content?.categories || []).flatMap((category: any) =>
        (Array.isArray(category.questions) ? category.questions : []).map((word: any) => ({
          id: String(word.id || word.prompt || word.answer || ""),
          answer: String(word.answer || word.prompt || "").trim(),
          categoryName: String(category.name || "")
        })).filter((word: any) => word.id && word.answer)
      );
      if (words.length < 5) return NextResponse.json({ error: "أضف خمس كلمات سرية على الأقل في إدارة الفقرة الرابعة." }, { status: 409 });
      const firstWord = pick<SecretWord>(words);
      if (!firstWord) return NextResponse.json({ error: "تعذر اختيار كلمة سرية." }, { status: 409 });
      game = {
        round: 1, wins: {}, usedWordIds: [firstWord.id], word: firstWord,
        participants, activeTeamIndex: 0, turnStartedAt: new Date().toISOString(),
        deadlineAt: deadline(), draft: "", submittedClue: null, visibleClue: "",
        status: "writing", roundHistory: [], paragraphWinner: null
      };
      gameState = { ...gameState, phase: "paragraph4", currentParagraph: 4, currentRound: 1, paragraphFour: game };
    } else {
      if (gameState.currentParagraph !== 4 || !game.participants)
        return NextResponse.json({ error: "فقرة الشفرة لم تبدأ." }, { status: 409 });
      if (body.action === "approve") {
        if (game.status !== "submitted" || !game.submittedClue)
          return NextResponse.json({ error: "لا يوجد تلميح مرسل للمراجعة." }, { status: 409 });
        game.visibleClue = game.submittedClue;
        game.submittedClue = null;
        game.status = "guessing";
      } else if (body.action === "reject") {
        if (game.status !== "submitted")
          return NextResponse.json({ error: "لا يوجد تلميح مرسل للرفض." }, { status: 409 });
        game.submittedClue = null;
        game.status = "writing";
      } else if (body.action === "next_turn") {
        if (game.status === "paragraph_complete")
          return NextResponse.json({ error: "انتهت فقرة الشفرة بفوز أحد الفريقين." }, { status: 409 });
        if (game.status === "submitted")
          return NextResponse.json({ error: "راجع التلميح المرسل أولاً." }, { status: 409 });
        if (game.status === "writing" && Date.now() < new Date(game.deadlineAt).getTime())
          return NextResponse.json({ error: "لم ينته وقت اللاعب بعد." }, { status: 409 });
        const nextIndex = 1 - Number(game.activeTeamIndex || 0);
        const startsNewRound = game.status === "round_complete" || nextIndex === 0;
        if (startsNewRound && game.round >= 5) {
          game.status = "paragraph_complete";
          game.activeTeamIndex = nextIndex;
        } else if (startsNewRound) {
          const contentRow = await supabase.from("paragraph_content").select("content").eq("paragraph_number", 4).maybeSingle();
          if (contentRow.error) throw contentRow.error;
          const used = new Set(game.usedWordIds || []);
          const candidates: SecretWord[] = (contentRow.data?.content?.categories || []).flatMap((category: any) =>
            (Array.isArray(category.questions) ? category.questions : []).map((word: any) => ({
              id: String(word.id || word.prompt || word.answer || ""),
              answer: String(word.answer || word.prompt || "").trim(),
              categoryName: String(category.name || "")
            })).filter((word: any) => word.id && word.answer && !used.has(word.id))
          );
          const nextWord = pick<SecretWord>(candidates);
          if (!nextWord) return NextResponse.json({ error: "نفدت الكلمات السرية غير المستخدمة. أضف كلمات جديدة." }, { status: 409 });
          game.round += 1; game.word = nextWord; game.usedWordIds = [...(game.usedWordIds || []), nextWord.id];
          if (!game.roundHistory?.some((entry: any) => entry.round === game.round - 1))
            game.roundHistory = [...(game.roundHistory || []), { round: game.round - 1, result: "unfinished" }];
        }
        game.activeTeamIndex = nextIndex;
        game.turnStartedAt = new Date().toISOString(); game.deadlineAt = deadline();
        game.draft = ""; game.submittedClue = null; game.visibleClue = ""; game.status = "writing";
        gameState.currentRound = game.round;
      } else if (body.action === "award_round") {
        if (game.status !== "guessing")
          return NextResponse.json({ error: "لا يمكن تسجيل فوز قبل اعتماد التلميح." }, { status: 409 });
        const winnerTeamId = typeof body.winnerTeamId === "string" ? body.winnerTeamId : "";
        if (!game.participants.some((p: any) => p.teamId === winnerTeamId))
          return NextResponse.json({ error: "الفريق الفائز غير صحيح." }, { status: 400 });
        const wins = { ...(game.wins || {}), [winnerTeamId]: Number(game.wins?.[winnerTeamId] || 0) + 1 };
        game.wins = wins;
        if (game.roundHistory?.some((entry: any) => entry.round === game.round))
          return NextResponse.json({ error: "تم تسجيل نتيجة هذه الجولة مسبقاً." }, { status: 409 });
        game.roundHistory = [...(game.roundHistory || []), { round: game.round, result: "won", winnerTeamId }];
        game.paragraphWinner = Object.entries(wins).find(([, count]) => Number(count) >= 3)?.[0] || null;
        game.status = game.paragraphWinner ? "paragraph_complete" : "round_complete";
      } else {
        return NextResponse.json({ error: "الأمر غير معروف." }, { status: 400 });
      }
      gameState = { ...gameState, paragraphFour: game };
    }

    settings.gameState = gameState;
    const { error: updateError } = await supabase.from("rooms").update({ settings }).eq("id", room.id);
    if (updateError) throw updateError;
    return NextResponse.json({ success: true, gameState });
  } catch (error) {
    console.error("Paragraph four host PATCH:", error);
    return NextResponse.json({ error: "تعذر تحديث فقرة الشفرة." }, { status: 500 });
  }
}
