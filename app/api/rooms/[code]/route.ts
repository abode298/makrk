import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("إعدادات قاعدة البيانات غير مكتملة في الخادم.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function GET(_request: Request, context: { params: { code: string } }) {
  try {
    const code = decodeURIComponent(context.params.code).trim().toUpperCase();
    const supabase = db();
    const { data: room, error } = await supabase
      .from("rooms")
      .select("id, code, name, status, join_open, settings")
      .eq("code", code)
      .maybeSingle();

    if (error || !room) return NextResponse.json({ error: "رمز الجلسة غير صحيح." }, { status: 404 });

    const { data: teams, error: teamsError } = await supabase
      .from("teams")
      .select("id, name, capacity")
      .eq("room_id", room.id)
      .order("name");
    if (teamsError) throw teamsError;

    const { data: players, error: playersError } = await supabase
      .from("players")
      .select("id, display_name, team_id")
      .eq("room_id", room.id);
    if (playersError) throw playersError;

    const rawState = room.settings?.gameState || null;
    const detailedGameState = rawState ? {
      phase: rawState.phase || "ready",
      currentParagraph: Number(rawState.currentParagraph) || 1,
      currentRound: Number(rawState.currentRound) || 1,
      scores: rawState.scores && typeof rawState.scores === "object" ? rawState.scores : {},
      completedParagraphs: Array.isArray(rawState.completedParagraphs) ? rawState.completedParagraphs : [],
      paragraphWinners: rawState.paragraphWinners && typeof rawState.paragraphWinners === "object" ? rawState.paragraphWinners : {},
      matchWins: rawState.matchWins && typeof rawState.matchWins === "object" ? rawState.matchWins : {},
      matchParagraphTotal: Number(rawState.matchParagraphTotal || 12),
      matchWinTarget: Number(rawState.matchWinTarget || 7),
      matchWinnerTeamId: rawState.matchWinnerTeamId || null,
      matchWinnerTeamIds: Array.isArray(rawState.matchWinnerTeamIds) ? rawState.matchWinnerTeamIds : [],
      matchComplete: Boolean(rawState.matchComplete),
      customParagraphs: Array.isArray(rawState.customParagraphs) ? rawState.customParagraphs.map((p: any) => ({ id: String(p.id || ""), title: String(p.title || "فقرة إضافية") })) : [],
      codenames: rawState.codenames ? (() => { const g = rawState.codenames; return { status: String(g.status || "playing"), paragraphNumber: Number(g.paragraphNumber || 12), title: String(g.title || "كود نيمز"), categoryName: String(g.categoryName || ""), teams: Array.isArray(g.teams) ? g.teams.map((t: any) => ({ id: t.id, name: t.name })) : [], currentTeamId: g.currentTeamId || null, clueGiverId: g.clueGiverId || null, clueGiverName: String(g.clueGiverName || ""), selectionCycle: Number(g.selectionCycle || 0), clue: String(g.clue || ""), clueNumber: Number(g.clueNumber || 0), guessesLeft: Number(g.guessesLeft || 0), words: Array.isArray(g.words) ? g.words.map((w: any) => ({ text: String(w.text || ""), revealed: Boolean(w.revealed), revealedRole: w.revealed ? String(w.role || "") : null })) : [], winnerTeamId: g.winnerTeamId || null, message: String(g.message || "") }; })() : null,
      customParagraph: rawState.customParagraph ? (() => {
        const g = rawState.customParagraph;
        const item = g.items?.[g.itemIndex];
        return {
          status: String(g.status || "playing"),
          paragraphNumber: Number(g.paragraphNumber || 12),
          title: String(g.title || "فقرة إضافية"),
          categoryName: String(g.categoryName || ""),
          itemIndex: Number(g.itemIndex || 0),
          itemCount: Array.isArray(g.items) ? g.items.length : 0,
          durationSeconds: Number(g.durationSeconds || 0), deadlineAt: g.deadlineAt || null, pointsPerWin: Number(g.pointsPerWin || 1),
          item: item ? {
            text: String(item.text || ""),
            imageUrl: String(item.imageUrl || ""),
            mediaUrl: String(item.mediaUrl || ""),
            type: String(item.type || "question"),
            answer: g.answerRevealed ? String(item.answer || "") : "",
            answerRevealed: Boolean(g.answerRevealed)
          } : null,
          scores: g.scores && typeof g.scores === "object" ? g.scores : {},
          history: Array.isArray(g.history) ? g.history : [],
          message: String(g.message || ""),
          winnerTeamId: g.winnerTeamId || null,
          winnerTeamIds: Array.isArray(g.winnerTeamIds) ? g.winnerTeamIds : []
        };
      })() : null,
      paragraphOne: rawState.paragraphOne ? {
        status: String(rawState.paragraphOne.status || "playing"),
        teams: Array.isArray(rawState.paragraphOne.teams) ? rawState.paragraphOne.teams.map((team: any) => ({ id: team.id, name: team.name })) : [],
        activeTeamId: String(rawState.paragraphOne.activeTeamId || ""),
        teamTimes: rawState.paragraphOne.teamTimes && typeof rawState.paragraphOne.teamTimes === "object" ? rawState.paragraphOne.teamTimes : {},
        eliminatedTeamIds: Array.isArray(rawState.paragraphOne.eliminatedTeamIds) ? rawState.paragraphOne.eliminatedTeamIds : [],
        winnerTeamId: rawState.paragraphOne.winnerTeamId || null,
        deadlineAt: rawState.paragraphOne.deadlineAt || null,
        nextImageUrl: String(rawState.paragraphOne.nextImageUrl || ""),
        currentQuestion: rawState.paragraphOne.currentQuestion ? {
          id: rawState.paragraphOne.currentQuestion.id,
          prompt: rawState.paragraphOne.currentQuestion.prompt,
          imageUrl: rawState.paragraphOne.currentQuestion.imageUrl,
          categoryName: rawState.paragraphOne.currentQuestion.categoryName
        } : null
      } : null,
      paragraphTwo: rawState.paragraphTwo ? (() => {
        const g = rawState.paragraphTwo;
        const team = g.teams?.[g.activeTeamIndex];
        const q = team?.questions?.[team?.questionIndex];
        return {
          status: String(g.status || "playing"),
          teams: Array.isArray(g.teams) ? g.teams.map((t: any) => ({ id: t.id, name: t.name, total: Number(t.total || 0), completed: Number(t.questionIndex || 0) })) : [],
          activeTeamId: team?.id || null,
          activeTeamName: team?.name || null,
          questionNumber: Number(team?.questionIndex || 0) + 1,
          prompt: q?.prompt || "",
    imageUrl: q?.imageUrl || "",
          currentPoints: Number(team?.currentPoints ?? 70),
          attemptsLeft: Number(team?.attemptsLeft ?? 3),
          revealedHints: Array.isArray(team?.revealedHints) ? team.revealedHints.map((i: number) => ({ index: i, text: q?.hints?.[i] || "" })) : [],
          message: String(g.message || ""),
          lastWrongAt: Number(g.lastWrongAt || 0),
          wrongCount: Number(g.wrongCount || 0),
          finalScores: Array.isArray(g.finalScores) ? g.finalScores : null,
          winnerTeamId: g.winnerTeamId || null
        };
      })() : null,
      paragraphThree: rawState.paragraphThree ? (() => { const g = rawState.paragraphThree; return { round:Number(g.round)||1, status:String(g.status||"bidding"), participants:Array.isArray(g.participants)?g.participants.map((p:any)=>({teamId:p.teamId,teamName:p.teamName,playerId:p.playerId,playerName:p.playerName})):[], activeBidderIndex:Number(g.activeBidderIndex)||0, bids:g.bids&&typeof g.bids==="object"?g.bids:{}, highBid:Number(g.highBid)||0, highBidTeamId:g.highBidTeamId||null, challengeCount:Number(g.challengeCount)||0, deadlineAt:g.deadlineAt||null, message:String(g.message||""), roundWinnerTeamId:g.roundWinnerTeamId||null, winnerTeamId:g.winnerTeamId||null, history:Array.isArray(g.history)?g.history:[], auction:g.currentAuction||g.auctions?.[g.round-1] ? {prompt:(g.currentAuction||g.auctions?.[g.round-1])?.prompt||"",imageUrl:(g.currentAuction||g.auctions?.[g.round-1])?.imageUrl||"",categoryName:(g.currentAuction||g.auctions?.[g.round-1])?.categoryName||""}:null }; })() : null,
      paragraphFive: rawState.paragraphFive ? {
        status: String(rawState.paragraphFive.status || "playing"),
        activeTeamIndex: Number(rawState.paragraphFive.activeTeamIndex) || 0,
        participants: Array.isArray(rawState.paragraphFive.participants) ? rawState.paragraphFive.participants.map((p: any) => p ? ({ teamId: p.teamId, teamName: p.teamName, playerId: p.playerId, playerName: p.playerName }) : null) : [],
        activePlayerName: String(rawState.paragraphFive.activePlayer?.playerName || ""),
        activeTeamName: String(rawState.paragraphFive.activePlayer?.teamName || ""),
        turnNumber: Number(rawState.paragraphFive.turnNumber || 0),
        totalTurns: Array.isArray(rawState.paragraphFive.turns) ? rawState.paragraphFive.turns.length : 0,
        wordNumber: Number(rawState.paragraphFive.wordIndex || 0) + 1,
        selectionCycle: Number(rawState.paragraphFive.selectionCycle || 0),
        scores: rawState.paragraphFive.scores && typeof rawState.paragraphFive.scores === "object" ? rawState.paragraphFive.scores : {},
        deadlineAt: rawState.paragraphFive.deadlineAt || null,
        winnerTeamId: rawState.paragraphFive.winnerTeamId || null
      } : null,
      paragraphSeven: rawState.paragraphSeven ? (() => {
        const g = rawState.paragraphSeven;
        const q = g.questions?.[g.questionIndex];
        return { status: String(g.status || "writing"), questionIndex: Number(g.questionIndex || 0), questionCount: Array.isArray(g.questions) ? g.questions.length : 0, selectedPlayers: g.selectedPlayers && typeof g.selectedPlayers === "object" ? g.selectedPlayers : {}, prompt: String(q?.prompt || ""), imageUrl: String(q?.imageUrl || ""), type: q?.type === "against" ? "against" : "together", deadlineAt: g.deadlineAt || null, revealedAnswers: g.status === "revealed" || g.status === "complete" ? (Array.isArray(g.revealedAnswers) ? g.revealedAnswers : []) : [], scores: g.scores && typeof g.scores === "object" ? g.scores : {}, winnerTeamId: g.winnerTeamId || null, message: String(g.message || "") };
      })() : null,
      paragraphSix: rawState.paragraphSix ? (() => {
        const g = rawState.paragraphSix;
        const round = g.rounds?.[g.roundIndex];
        const question = round?.questions?.[g.questionIndex];
        return {
          status: String(g.status || "clue_question"),
          roundIndex: Number(g.roundIndex || 0),
          roundTitle: String(round?.title || ""),
          questionIndex: Number(g.questionIndex || 0),
          questionCount: Array.isArray(round?.questions) ? round.questions.length : 0,
          prompt: g.status === "clue_question" ? String(question?.prompt || "") : "ما الجواب النهائي؟",
          imageUrl: g.status === "clue_question" ? String(question?.imageUrl || "") : "",
          revealedClues: Array.isArray(g.revealedClues) ? g.revealedClues.map((clue: any) => ({ prompt: String(clue.prompt || clue.question || "") })) : [],
          buzz: g.buzz ? { teamId: g.buzz.teamId, teamName: g.buzz.teamName, playerName: g.buzz.playerName } : null,
          scores: g.scores && typeof g.scores === "object" ? g.scores : {},
          history: Array.isArray(g.history) ? g.history : [],
          lastMessage: String(g.lastMessage || ""),
          winnerTeamId: g.winnerTeamId || null
        };
      })() : null,
      paragraphEight: rawState.paragraphEight ? (() => { const g = rawState.paragraphEight; const revealed = g.status === "round_complete" || g.status === "complete"; return { status: String(g.status || "distributing"), round: Number(g.round || 1), prompt: String(g.prompt || ""), imageUrl: String(g.imageUrl || ""), options: Array.isArray(g.options) ? g.options : [], correctIndex: revealed ? Number(g.correctIndex) : null, scores: revealed && g.scores ? g.scores : {}, roundScores: revealed && g.roundScores ? g.roundScores : {}, totalScores: g.totalScores && typeof g.totalScores === "object" ? g.totalScores : {}, revealedAllocations: revealed ? g.revealedAllocations : null, winnerTeamId: g.status === "complete" ? g.winnerTeamId : null, message: String(g.message || "") }; })() : null,
      paragraphTen: rawState.paragraphTen ? (() => { const g = rawState.paragraphTen; const q=g.questions?.[g.questionIndex]; const revealed=g.status==="revealed"||g.status==="complete"; return {status:String(g.status||"playing"),categoryName:String(g.categoryName||""),questionIndex:Number(g.questionIndex||0),assignments:g.assignments&&typeof g.assignments==="object"?g.assignments:{},prompt:String(q?.prompt||""),imageUrl:String(q?.imageUrl||""),options:Array.isArray(q?.options)?q.options:[],results:revealed&&g.currentResult?g.currentResult.teams.map((t:any)=>({teamId:t.teamId,teamName:t.teamName,choice:t.choice,percent:t.percent})):[],scores:revealed&&g.scores?g.scores:{},winnerTeamId:g.status==="complete"?g.winnerTeamId||null:null,message:String(g.message||"")}; })() : null,
      paragraphEleven: rawState.paragraphEleven ? (() => { const g=rawState.paragraphEleven; return {status:String(g.status||"turn_ready"),categoryName:String(g.categoryName||""),turnIndex:Number(g.turnIndex||0),turnCount:6,activeTeamId:g.activeTeamId||null,activeTeamName:String(g.activePlayer?.teamName||""),activePlayerName:String(g.activePlayer?.playerName||""),participants:Array.isArray(g.turns)?g.turns.slice(Math.floor(Number(g.turnIndex||0)/2)*2,Math.floor(Number(g.turnIndex||0)/2)*2+2).map((p:any)=>({teamId:p.teamId,teamName:p.teamName,playerId:p.playerId,playerName:p.playerName})):[],deadlineAt:g.deadlineAt||null,isRisk:["risk_ready","risk_playing"].includes(g.status),scores:g.scores&&typeof g.scores==="object"?g.scores:{},winnerTeamId:g.status==="complete"?g.winnerTeamId||null:null,message:String(g.message||"")}; })() : null,
      paragraphNine: rawState.paragraphNine ? (() => { const g = rawState.paragraphNine; const r = g.status === "revealed" || g.status === "complete" ? g.currentResult : null; return { status: String(g.status || "answering"), categoryName: String(g.categoryName || ""), questionIndex: Number(g.questionIndex || 0), questionCount: Array.isArray(g.questions) ? g.questions.length : 0, prompt: String(g.questions?.[g.questionIndex]?.prompt || ""), imageUrl: String(g.questions?.[g.questionIndex]?.imageUrl || ""), currentResult: r ? { correctAnswer: Number(r.correctAnswer), teams: Array.isArray(r.teams) ? r.teams : [], winnerTeamIds: Array.isArray(r.winnerTeamIds) ? r.winnerTeamIds : [] } : null, scores: g.scores && typeof g.scores === "object" ? g.scores : {}, winnerTeamId: g.winnerTeamId || null, message: String(g.message || "") }; })() : null,
      paragraphFour: rawState.paragraphFour ? {
        round: Number(rawState.paragraphFour.round) || 1,
        status: String(rawState.paragraphFour.status || "writing"),
        activeTeamIndex: Number(rawState.paragraphFour.activeTeamIndex) || 0,
        participants: Array.isArray(rawState.paragraphFour.participants) ? rawState.paragraphFour.participants.map((p: any) => ({
          teamId: p.teamId, teamName: p.teamName, playerId: p.playerId, playerName: p.playerName
        })) : [],
        visibleClue: String(rawState.paragraphFour.visibleClue || ""),
        deadlineAt: rawState.paragraphFour.deadlineAt || null,
        paused: Boolean(rawState.paragraphFour.paused),
        remainingMs: Number(rawState.paragraphFour.remainingMs) || 0,
        clueNumber: Number(rawState.paragraphFour.clueNumber) || 1,
        bonusCluesByTeam: rawState.paragraphFour.bonusCluesByTeam && typeof rawState.paragraphFour.bonusCluesByTeam === "object" ? rawState.paragraphFour.bonusCluesByTeam : {},
        wins: rawState.paragraphFour.wins && typeof rawState.paragraphFour.wins === "object" ? rawState.paragraphFour.wins : {},
        paragraphWinner: rawState.paragraphFour.paragraphWinner || null
      } : null
    } : null;


    const introWaiting = rawState?.paragraphIntro?.status === "waiting";
    const publicGameState = introWaiting ? {
      phase: "paragraph_intro",
      currentParagraph: Number(rawState.currentParagraph) || 1,
      currentRound: Number(rawState.currentRound) || 1,
      scores: rawState.scores && typeof rawState.scores === "object" ? rawState.scores : {},
      completedParagraphs: Array.isArray(rawState.completedParagraphs) ? rawState.completedParagraphs : [],
      matchWins: rawState.matchWins && typeof rawState.matchWins === "object" ? rawState.matchWins : {},
      matchParagraphTotal: Number(rawState.matchParagraphTotal || 12),
      matchWinTarget: Number(rawState.matchWinTarget || 7),
      matchComplete: Boolean(rawState.matchComplete),
      customParagraphs: Array.isArray(rawState.customParagraphs) ? rawState.customParagraphs.map((p: any) => ({ id: String(p.id || ""), title: String(p.title || "فقرة إضافية") })) : [],
      paragraphIntro: {
        status: "waiting",
        paragraphNumber: Number(rawState.paragraphIntro?.paragraphNumber || rawState.currentParagraph || 1),
        title: String(rawState.paragraphIntro?.title || ""),
        sequence: Number(rawState.paragraphIntro?.sequence || 0)
      }
    } : detailedGameState ? {
      ...detailedGameState,
      paragraphIntro: rawState?.paragraphIntro ? {
        status: String(rawState.paragraphIntro.status || ""),
        paragraphNumber: Number(rawState.paragraphIntro.paragraphNumber || rawState.currentParagraph || 1),
        title: String(rawState.paragraphIntro.title || ""),
        sequence: Number(rawState.paragraphIntro.sequence || 0)
      } : null
    } : null;

    const introWaiting = rawState?.paragraphIntro?.status === "waiting";
    const publicGameState = introWaiting ? {
      phase: "paragraph_intro",
      currentParagraph: Number(rawState.currentParagraph) || 1,
      currentRound: Number(rawState.currentRound) || 1,
      scores: rawState.scores && typeof rawState.scores === "object" ? rawState.scores : {},
      completedParagraphs: Array.isArray(rawState.completedParagraphs) ? rawState.completedParagraphs : [],
      matchWins: rawState.matchWins && typeof rawState.matchWins === "object" ? rawState.matchWins : {},
      matchParagraphTotal: Number(rawState.matchParagraphTotal || 12),
      matchWinTarget: Number(rawState.matchWinTarget || 7),
      matchComplete: Boolean(rawState.matchComplete),
      customParagraphs: Array.isArray(rawState.customParagraphs) ? rawState.customParagraphs.map((p: any) => ({ id: String(p.id || ""), title: String(p.title || "فقرة إضافية") })) : [],
      paragraphIntro: { status: "waiting", paragraphNumber: Number(rawState.paragraphIntro?.paragraphNumber || rawState.currentParagraph || 1), title: String(rawState.paragraphIntro?.title || ""), sequence: Number(rawState.paragraphIntro?.sequence || 0) }
    } : detailedGameState ? {
      ...detailedGameState,
      paragraphIntro: rawState?.paragraphIntro ? { status: String(rawState.paragraphIntro.status || ""), paragraphNumber: Number(rawState.paragraphIntro.paragraphNumber || rawState.currentParagraph || 1), title: String(rawState.paragraphIntro.title || ""), sequence: Number(rawState.paragraphIntro.sequence || 0) } : null
    } : null;
    const teamList = (teams || []).map(team => ({
      ...team,
      playerCount: (players || []).filter(player => player.team_id === team.id).length
    }));

    return NextResponse.json({
      room: {
        code: room.code,
        name: room.name,
        status: room.status,
        joinOpen: room.join_open,
        gameState: publicGameState
      },
      teams: teamList,
      players: (players || []).map((player: any) => ({ id: player.id, display_name: player.display_name, team_id: player.team_id }))
    });
  } catch (error) {
    console.error("Room lookup failed:", error);
    return NextResponse.json({ error: "تعذر تحميل بيانات الجلسة." }, { status: 500 });
  }
}

export async function POST(request: Request, context: { params: { code: string } }) {
  try {
    const code = decodeURIComponent(context.params.code).trim().toUpperCase();
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 24) : "";
    const teamId = typeof body.teamId === "string" ? body.teamId : "";
    if (!name) return NextResponse.json({ error: "اكتب اسمك أولاً." }, { status: 400 });
    if (!teamId) return NextResponse.json({ error: "اختر فريقك." }, { status: 400 });

    const supabase = db();
    const playerToken = randomBytes(32).toString("hex");
    const playerTokenHash = createHash("sha256").update(playerToken).digest("hex");
    const { data: joined, error: joinError } = await supabase
      .rpc("join_room_player", {
        p_code: code,
        p_team_id: teamId,
        p_name: name,
        p_player_token_hash: playerTokenHash
      })
      .single();

    if (joinError) {
      const reason = String(joinError.message || "");
      if (reason.includes("ROOM_NOT_FOUND"))
        return NextResponse.json({ error: "رمز الجلسة غير صحيح." }, { status: 404 });
      if (reason.includes("TEAM_NOT_FOUND"))
        return NextResponse.json({ error: "الفريق غير موجود في هذه الجلسة." }, { status: 404 });
      if (reason.includes("TEAM_FULL"))
        return NextResponse.json({ error: "هذا الفريق اكتمل. اختر فريقاً آخر." }, { status: 409 });
      if (reason.includes("JOIN_CLOSED"))
        return NextResponse.json({ error: "المضيف أغلق الانضمام أو بدأت اللعبة." }, { status: 409 });
      throw joinError;
    }

    const joinedRow = joined as {
      player_id: string;
      display_name: string;
      team_id: string;
      team_name: string;
    };
    const player = {
      id: joinedRow.player_id,
      display_name: joinedRow.display_name,
      team_id: joinedRow.team_id
    };
    const teamName = joinedRow.team_name;

    return NextResponse.json({ player, playerToken, teamName }, { status: 201 });
  } catch (error) {
    console.error("Player join failed:", error);
    return NextResponse.json({ error: "تعذر الانضمام. حاول مرة أخرى." }, { status: 500 });
  }
}
