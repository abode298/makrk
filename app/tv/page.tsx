"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Team = { id: string; name: string; capacity: number; playerCount: number };
type RoomPlayer = { id: string; display_name: string; team_id: string };
type GameState = { phase: string; currentParagraph: number; currentRound: number; scores: Record<string, number>; completedParagraphs: number[]; paragraphWinners?: Record<string, string[]>; matchWins?: Record<string, number>; matchWinnerTeamId?: string | null; matchWinnerTeamIds?: string[]; matchComplete?: boolean; matchWinTarget?: number; matchParagraphTotal?: number; paragraphOne?: any; paragraphTwo?: any; paragraphThree?: any; paragraphFour?: any; paragraphFive?: any; paragraphSix?: any; paragraphSeven?: any; paragraphEight?: any; paragraphNine?: any; paragraphTen?: any; paragraphEleven?: any; paragraphIntro?: any; customParagraphs?: { id: string; title: string }[]; customParagraph?: any; codenames?: any };

const paragraphIntroDetails: Record<number, { icon: string; goal: string; steps: string[]; example: string }> = {
  1: { icon: "⏱️", goal: "مواجهة لاعب ضد لاعب في تحدي الصور.", steps: ["تتكون الفقرة من 3 جولات.", "يتغير اللاعبان عشوائياً بالكامل في كل جولة.", "الفريق الذي يفوز بجولتين يحسم الفقرة."], example: "شاهد الصورة بسرعة وحاول التفوق على لاعب الفريق المنافس." },
  2: { icon: "🧩", goal: "اكتشف الإجابة من التلميحات وحافظ على نقاط فريقك.", steps: ["يبدأ السؤال بـ70 نقطة و6 تلميحات.", "كل تلميح تكشفه يخصم 10 نقاط.", "للفريق 3 محاولات للإجابة."], example: "كلما كشفت تلميحات أكثر أصبحت الإجابة أوضح، لكن نقاط السؤال تقل." },
  3: { icon: "🔨", goal: "زايد على التحدي، ثم ورّط زميلك في تنفيذه.", steps: ["يدخل لاعب من كل فريق في مزاد بالأرقام.", "يستمر المزاد حتى ينسحب أحد اللاعبين.", "صاحب آخر مزايدة يختار التحدي لزميله، وعلى الزميل تنفيذه خلال 30 ثانية."], example: "مثال: تحدي ذكر 10 أفلام ديزني خلال 30 ثانية." },
  4: { icon: "🔐", goal: "اكتب تلميحاً يساعد زميلك على معرفة الكلمة السرية.", steps: ["تتكون الفقرة من 5 جولات، والفوز بثلاث جولات يحسمها.", "لديك 30 ثانية لكتابة التلميح، ثم يراجعه المضيف.", "إذا وافق المضيف يظهر التلميح، ويبدأ وقت التخمين."], example: "اكتب تلميحاً واضحاً للكلمة من دون كشفها مباشرة." },
  5: { icon: "🎭", goal: "مثّل الكلمات لفريقك من دون أن تتكلم.", steps: ["كل لاعب يشارك مرة واحدة ويمثل 5 كلمات.", "لكل لاعب 50 ثانية.", "المضيف يتخطى الكلمة عند الحاجة، وينتقل الدور عند انتهاء الوقت."], example: "استخدم الحركات والإشارات فقط، ممنوع الكلام." },
  6: { icon: "🕵️", goal: "اكتشف الجواب النهائي المخفي من ثلاث قرائن.", steps: ["تتكون الفقرة من 3 جولات.", "تظهر القرائن بالتتابع، والجواب النهائي واحد ومخفي.", "اضغطوا الجرس عند معرفة الجواب؛ أول فريق يجيب صح يفوز بالجولة."], example: "كل القرائن الثلاث تقود إلى نفس الإجابة، لكن لا تظهر الإجابة أثناء التخمين." },
  7: { icon: "🧠", goal: "اختبروا مدى تطابق تفكير أعضاء الفريق أو اختلافه.", steps: ["يحدد السؤال هل المطلوب إجابات متطابقة أو مختلفة.", "كل لاعب يكتب إجابته عن السؤال نفسه.", "النظام يقترح النتيجة، والمضيف يراجع ويعتمد أو يرفض لكل فريق قبل احتساب النقطة."], example: "انتظروا موافقة المضيف؛ لا تُضاف النقاط بمجرد انتهاء الوقت." },
  8: { icon: "🎯", goal: "وزّعوا نقاطكم العشر على الخيارات السبعة وتوقعوا الإجابة الصحيحة.", steps: ["كل فريق يوزّع 10 نقاط من جوالاته على 7 خيارات.", "يبقى التوزيع سرياً حتى ينتهي الفريقان.", "بعد الكشف، تُحسب للفريق النقاط التي وضعها على الخيار الصحيح."], example: "ركّزوا نقاطكم على الخيار الذي تتوقعون أنه الصحيح." },
  9: { icon: "🔢", goal: "قدّروا الإجابة بالأرقام وحاولوا الاقتراب من الصحيح.", steps: ["كل فئة تحتوي 5 أسئلة.", "يشارك لاعبان مختاران من كل فريق بإجابات رقمية.", "يكشف المضيف الإجابة الصحيحة ونتائج الفريقين."], example: "اكتبوا الرقم الذي تعتقدون أنه الأقرب للإجابة الصحيحة." },
  10: { icon: "🎲", goal: "هل يعرف زميلك اختيارك؟ اختبروا التوقع بين لاعبي الفريق.", steps: ["لكل فريق 3 أسئلة، ولكل سؤال 5 خيارات.", "اللاعب الأول يختار خياراً واحداً.", "اللاعب الثاني يوزّع 4 حصص، كل حصة 25%، على الخيارات التي يتوقعها."], example: "يمكن توزيع الحصص بحرية، حتى لو تركزت كلها على خيار واحد." },
  11: { icon: "🤫", goal: "مثّل الكلمة بصمت، واختاروا بين اللعب العادي والمخاطرة.", steps: ["6 أسئلة في الفقرة، وكل لاعب يمثل 3 مرات؛ السؤال العادي 60 ثانية ونقطة.", "قبل ظهور الكلمة تظهر 10 خيارات، ويختار اللاعب رقماً من 1 إلى 10.", "المخاطرة يفعّلها المضيف قبل رؤية الكلمة: 20 ثانية، والصحيح نقطتان والخطأ يمنح النقاط للمنافس."], example: "إذا لم ينجح الفريق الأول، يستطيع الفريق الثاني سرقة النقطة." },
  12: { icon: "🕶️", goal: "اكتشفوا كلمات فريقكم من تلميحات قائد الفريق.", steps: ["يختار الفريق قائداً يعطي تلميحاً من كلمة واحدة ورقماً.", "يحاول الفريق تخمين الكلمات المرتبطة بالتلميح.", "انتبهوا للكلمات المحايدة وكلمة الخطر، واتبعوا تعليمات المضيف."], example: "ناقشوا التلميح مع فريقكم قبل اختيار الكلمات." }
};

export default function TVPage() {
  const [code, setCode] = useState("");
  const [codeDraft, setCodeDraft] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomStatus, setRoomStatus] = useState("waiting");
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [selection, setSelection] = useState<any>(null);
  const lastSelectionKey = useRef("");
  const playersRef = useRef<RoomPlayer[]>([]);
  const teamsRef = useRef<Team[]>([]);
  const [error, setError] = useState("");
  const [paragraphOneSeconds, setParagraphOneSeconds] = useState(0);
  const [paragraphOneImageUrl, setParagraphOneImageUrl] = useState("");
  const [paragraphFourSeconds, setParagraphFourSeconds] = useState(0);
  const [paragraphElevenSeconds, setParagraphElevenSeconds] = useState(0);
  const [paragraphThreeSeconds, setParagraphThreeSeconds] = useState(0);
  const [paragraphFiveSeconds, setParagraphFiveSeconds] = useState(0);
  const [paragraphSevenSeconds, setParagraphSevenSeconds] = useState(0);
  const [customParagraphSeconds, setCustomParagraphSeconds] = useState(0);
  const [introStage, setIntroStage] = useState<"versus" | "board" | null>(null);
  const introStarted = useRef(false);
  const introFinished = useRef(false);
  const previousParagraph = useRef<number | null>(null);
  const [paragraphTransition, setParagraphTransition] = useState<number | null>(null);
  const [wrongAnswerFlash, setWrongAnswerFlash] = useState(false);
  const lastWrongAnswerCount = useRef<{ timestamp: number; count: number } | null>(null);
  const [showParagraphTwoResult, setShowParagraphTwoResult] = useState(false);
  const tvParagraphs = ["شف الوقت ينقص ويزيد","اكشط وأخسر","ورّط خويك","الشفرة","الأوسكاري بدون كلام","الجواب المستخبي","التخاطر","وزّع يا ذيبان","عون ولا فرعون","ازهلني","اسكت بدون كلام","كود نيمز"];
  const tvParagraphNames = [...tvParagraphs, ...(gameState?.customParagraphs || []).map(paragraph => paragraph.title)];
  playersRef.current = players;
  teamsRef.current = teams;

  useEffect(() => {
    const roomCode = new URLSearchParams(window.location.search).get("code")?.toUpperCase() || "";
    setCode(roomCode);
    if (!roomCode) return;

    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}`, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر تحميل الجلسة.");
        if (active) {
          setRoomName((current) => current === result.room.name ? current : result.room.name);
          setRoomStatus((current) => current === result.room.status ? current : result.room.status);
          setGameState((current) => JSON.stringify(current) === JSON.stringify(result.room.gameState || null) ? current : result.room.gameState || null);
          setTeams((current) => JSON.stringify(current) === JSON.stringify(result.teams) ? current : result.teams);
          setPlayers((current) => JSON.stringify(current) === JSON.stringify(result.players || []) ? current : result.players || []);
          setError("");
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "تعذر تحميل الجلسة.");
      }
    };
    load();
    const timer = window.setInterval(load, 750);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (roomStatus !== "playing" || !teams.length || introStarted.current) return;
    introStarted.current = true;
    introFinished.current = false;
    setIntroStage("versus");
    const boardTimer = window.setTimeout(() => setIntroStage("board"), 4200);
    const closeTimer = window.setTimeout(() => { introFinished.current = true; setIntroStage(null); }, 8200);
    return () => { window.clearTimeout(boardTimer); window.clearTimeout(closeTimer); };
  }, [roomStatus, teams.length]);

  useEffect(() => {
    const currentPlayers = playersRef.current;
    const currentTeams = teamsRef.current;
    if (introStarted.current && !introFinished.current) return;
    const paragraph = Number(gameState?.currentParagraph || 0);
    const game = paragraph === 1 ? gameState?.paragraphOne : paragraph === 2 ? gameState?.paragraphTwo
      : paragraph === 3 ? gameState?.paragraphThree
      : paragraph === 4 ? gameState?.paragraphFour
      : paragraph === 5 ? gameState?.paragraphFive
      : paragraph === 9 ? gameState?.paragraphNine
      : paragraph === 10 ? gameState?.paragraphTen
      : paragraph === 11 ? gameState?.paragraphEleven : paragraph === Number(gameState?.codenames?.paragraphNumber || 12) ? gameState?.codenames : null;
    if (paragraph === 1) { setSelection(null); return; }
    let sides: any[] = [];
    let cycle: any = "initial";
    let keyParts: string[] = [];
    if (paragraph === 2 && Array.isArray(game?.teams) && game.teams.length >= 2) {
      const chosenTeam = game.teams[Number(game.startingTeamIndex ?? game.activeTeamIndex ?? 0)] || game.teams[0];
      const teamNames = game.teams.map((team: any) => String(team.name || "")).filter(Boolean);
      if (!chosenTeam?.name || teamNames.length < 2) return;
      sides = [{ teamName: "مين يبدأ؟", selectedName: String(chosenTeam.name), names: teamNames }];
      cycle = game.selectionCycle || game.startedAt || "initial";
      keyParts = [String(chosenTeam.id || chosenTeam.name)];
    } else if (game?.clueGiverId && paragraph === Number(game.paragraphNumber || 12)) {
      cycle = game.selectionCycle || 0;
      const team = currentTeams.find((t: any) => t.id === game.currentTeamId);
      const selected = currentPlayers.find((p: any) => p.id === game.clueGiverId);
      const names = currentPlayers.filter((p: any) => p.team_id === game.currentTeamId).map((p: any) => p.display_name);
      if (!team || !selected || !names.length) return;
      sides = [{ teamName: team.name, selectedName: selected.display_name, names }];
      keyParts = [String(game.clueGiverId)];
    } else if (paragraph === 9 && game?.selectedPlayers) {
      cycle = game.questionIndex || 0;
      sides = currentTeams.map(team => {
        const all = currentPlayers.filter(player => player.team_id === team.id);
        const selectedIds = game.selectedPlayers?.[team.id] || [];
        const selectedName = selectedIds.map((id: string) => all.find(player => player.id === id)?.display_name).filter(Boolean).join(" + ");
        const names = all.flatMap((one, i) => all.slice(i + 1).map(two => `${one.display_name} + ${two.display_name}`));
        return { teamName: team.name, selectedName, names };
      });
      keyParts = currentTeams.flatMap(team => (game.selectedPlayers?.[team.id] || []).map((id: string) => String(id)));
    } else if (paragraph === 10 && game?.assignments) {
      cycle = game.questionIndex || 0;
      sides = currentTeams.map(team => {
        const all = currentPlayers.filter(player => player.team_id === team.id);
        const assignment = game.assignments?.[team.id] || {};
        const chooser = all.find(player => player.id === assignment.chooserId)?.display_name || "";
        const distributor = all.find(player => player.id === assignment.distributorId)?.display_name || "";
        const selectedName = `الاختيار: ${chooser} · التوزيع: ${distributor}`;
        const names = all.flatMap(one => all.filter(two => two.id !== one.id).map(two => `الاختيار: ${one.display_name} · التوزيع: ${two.display_name}`));
        return { teamName: team.name, selectedName, names };
      });
      keyParts = currentTeams.flatMap(team => [String(game.assignments?.[team.id]?.chooserId || ""), String(game.assignments?.[team.id]?.distributorId || "")]);
    } else {
      const participants = Array.isArray(game?.participants) ? game.participants : [];
      if (participants.length < 2 || !participants.every((p: any) => p?.playerName && p?.teamId)) return;
      cycle = paragraph === 3 || paragraph === 4 ? game.round : paragraph === 5 ? game.selectionCycle : paragraph === 11 ? Math.floor(Number(game.turnIndex || 0) / 2) : "initial";
      sides = participants.slice(0, 2).map((p: any) => ({
        teamName: p.teamName,
        selectedName: p.playerName,
        names: currentPlayers.filter(player => player.team_id === p.teamId).map(player => player.display_name)
      }));
      keyParts = participants.map((p: any) => p.playerId || p.playerName);
    }
    if (!sides.length || sides.some((side: any) => !side.selectedName || !side.names.length)) return;
    const key = `${paragraph}:${cycle}:${keyParts.join("|")}`;
    if (lastSelectionKey.current === key) return;
    lastSelectionKey.current = key;
    setSelection({ sides, names: sides.map((side: any) => side.names[0]), done: false, title: game?.clueGiverId ? "اختيار قائد كود نيمز" : paragraph === 2 ? "اختيار الفريق الذي يبدأ" : undefined });
    let step = 0;
    let cancelled = false;
    let spinTimer: number;
    let hideTimer: number | undefined;
    const spin = () => {
      if (cancelled) return;
      setSelection((current: any) => current ? ({ ...current, names: current.sides.map((side: any) => side.names[Math.floor(Math.random() * side.names.length)]) }) : current);
      step += 1;
      if (step < 30) {
        const delay = step < 15 ? 65 : step < 23 ? 115 : step < 27 ? 210 : 340;
        spinTimer = window.setTimeout(spin, delay);
      }
    };
    spinTimer = window.setTimeout(spin, 65);
    const finish = window.setTimeout(() => {
      cancelled = true;
      window.clearTimeout(spinTimer);
      setSelection((current: any) => current ? ({ ...current, names: current.sides.map((side: any) => side.selectedName), done: true }) : current);
      hideTimer = window.setTimeout(() => setSelection(null), 2400);
    }, 3500);
    return () => { cancelled = true; window.clearTimeout(spinTimer); window.clearTimeout(finish); if (hideTimer !== undefined) window.clearTimeout(hideTimer); };
  }, [gameState?.currentParagraph, gameState?.currentRound, gameState?.paragraphTwo?.startingTeamIndex, gameState?.paragraphTwo?.selectionCycle, gameState?.paragraphTwo?.startedAt, gameState?.paragraphThree?.round, gameState?.paragraphFour?.round, gameState?.paragraphFive?.selectionCycle, gameState?.paragraphNine?.questionIndex, gameState?.paragraphTen?.questionIndex, gameState?.paragraphEleven?.turnIndex, gameState?.codenames?.selectionCycle, gameState?.codenames?.clueGiverId, players.length, teams.length, introStage]);

  useEffect(() => {
    const game = gameState?.paragraphThree;
    if (!game || game.status !== "challenge" || !game.deadlineAt) { setParagraphThreeSeconds(0); return; }
    const update = () => setParagraphThreeSeconds(Math.max(0, Math.ceil((new Date(game.deadlineAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [gameState?.paragraphThree?.deadlineAt, gameState?.paragraphThree?.status]);

  useEffect(() => {
    const game = gameState?.paragraphFive;
    if (!game || !game.deadlineAt) { setParagraphFiveSeconds(0); return; }
    const update = () => setParagraphFiveSeconds(Math.max(0, Math.ceil((new Date(game.deadlineAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [gameState?.paragraphFive?.deadlineAt]);

  useEffect(() => {
    const game = gameState?.paragraphSeven;
    if (!game || game.status !== "writing" || !game.deadlineAt) { setParagraphSevenSeconds(0); return; }
    const update = () => setParagraphSevenSeconds(Math.max(0, Math.ceil((new Date(game.deadlineAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [gameState?.paragraphSeven?.deadlineAt, gameState?.paragraphSeven?.status]);

  useEffect(() => {
    const game = gameState?.paragraphFour;
    if (!game) { setParagraphFourSeconds(0); return; }
    if (game.paused) { setParagraphFourSeconds(Math.ceil((Number(game.remainingMs) || 0) / 1000)); return; }
    if (!game.deadlineAt) { setParagraphFourSeconds(0); return; }
    const update = () => setParagraphFourSeconds(Math.max(0, Math.ceil((new Date(game.deadlineAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [gameState?.paragraphFour?.deadlineAt, gameState?.paragraphFour?.paused, gameState?.paragraphFour?.remainingMs]);

  useEffect(() => {
    const nextImageUrl = String(gameState?.paragraphOne?.currentQuestion?.imageUrl || "");
    if (!nextImageUrl || nextImageUrl === paragraphOneImageUrl) return;
    let cancelled = false;
    const preload = new window.Image();
    preload.decoding = "async";
    preload.onload = async () => {
      try { if (preload.decode) await preload.decode(); } catch {}
      if (!cancelled) setParagraphOneImageUrl(nextImageUrl);
    };
    preload.onerror = () => { if (!cancelled && !paragraphOneImageUrl) setParagraphOneImageUrl(nextImageUrl); };
    preload.src = nextImageUrl;
    if (preload.complete && preload.naturalWidth > 0) preload.onload?.(new Event("load"));
    return () => { cancelled = true; };
  }, [gameState?.paragraphOne?.currentQuestion?.imageUrl, paragraphOneImageUrl]);

  useEffect(() => {
    const deadlineAt = gameState?.paragraphOne?.deadlineAt;
    const game = gameState?.paragraphOne;
    if (game?.paused) { setParagraphOneSeconds(Math.max(0, Math.ceil((Number(game.remainingMs) || 0) / 1000))); return; }
    if (!deadlineAt || game?.status !== "playing") { setParagraphOneSeconds(0); return; }
    const update = () => setParagraphOneSeconds(Math.max(0, Math.ceil((new Date(deadlineAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [gameState?.paragraphOne?.deadlineAt, gameState?.paragraphOne?.status, gameState?.paragraphOne?.paused, gameState?.paragraphOne?.remainingMs]);

  useEffect(() => {
    const game = gameState?.paragraphEleven;
    if (!game || !game.deadlineAt || !["playing","risk_playing"].includes(game.status)) { setParagraphElevenSeconds(0); return; }
    const update = () => setParagraphElevenSeconds(Math.max(0, Math.ceil((new Date(game.deadlineAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [gameState?.paragraphEleven?.deadlineAt, gameState?.paragraphEleven?.status]);

  useEffect(() => {
    const timestamp = Number(gameState?.paragraphTwo?.lastWrongAt || 0);
    const count = Number(gameState?.paragraphTwo?.wrongCount || 0);
    const previous = lastWrongAnswerCount.current;
    lastWrongAnswerCount.current = { timestamp, count };
    if (timestamp <= 0 || (previous !== null && timestamp <= previous.timestamp && count <= previous.count)) return;
    setWrongAnswerFlash(false);
    const showTimer = window.setTimeout(() => setWrongAnswerFlash(true), 30);
    const hideTimer = window.setTimeout(() => setWrongAnswerFlash(false), 2300);
    return () => { window.clearTimeout(showTimer); window.clearTimeout(hideTimer); };
  }, [gameState?.paragraphTwo?.lastWrongAt, gameState?.paragraphTwo?.wrongCount]);

  useEffect(() => {
    const isP2Complete = Number(gameState?.currentParagraph) === 2 && gameState?.paragraphTwo?.status === "paragraph_complete";
    if (!isP2Complete) {
      setShowParagraphTwoResult(false);
      return;
    }
    setShowParagraphTwoResult(true);
    const timer = window.setTimeout(() => setShowParagraphTwoResult(false), 4500);
    return () => window.clearTimeout(timer);
  }, [gameState?.currentParagraph, gameState?.paragraphTwo?.status]);

  useEffect(() => {
    const current = Number(gameState?.currentParagraph || 0);
    if (!current) return;
    const previous = previousParagraph.current;
    previousParagraph.current = current;
    if (previous === null || previous === current || roomStatus !== "playing") return;
    setParagraphTransition(current);
    const timer = window.setTimeout(() => setParagraphTransition(null), 2100);
    return () => window.clearTimeout(timer);
  }, [gameState?.currentParagraph, roomStatus]);

  const activeParagraphGame = gameState ? (gameState.currentParagraph === 12 ? gameState.codenames : gameState.currentParagraph > 12 ? (gameState.codenames?.paragraphNumber === gameState.currentParagraph ? gameState.codenames : gameState.customParagraph) : (gameState as any)[`paragraph${gameState.currentParagraph === 1 ? "One" : gameState.currentParagraph === 2 ? "Two" : gameState.currentParagraph === 3 ? "Three" : gameState.currentParagraph === 4 ? "Four" : gameState.currentParagraph === 5 ? "Five" : gameState.currentParagraph === 6 ? "Six" : gameState.currentParagraph === 7 ? "Seven" : gameState.currentParagraph === 8 ? "Eight" : gameState.currentParagraph === 9 ? "Nine" : gameState.currentParagraph === 10 ? "Ten" : "Eleven"}`]) : null;
  const paragraphFinished = Boolean(activeParagraphGame && ["paragraph_complete", "complete"].includes(String(activeParagraphGame.status)));
  const paragraphWinnerId = activeParagraphGame?.winnerTeamId || activeParagraphGame?.paragraphWinner || null;
  const paragraphWinner = paragraphFinished && paragraphWinnerId ? teams.find(team => team.id === paragraphWinnerId) : null;
  const paragraphResultMessage = String(activeParagraphGame?.message || activeParagraphGame?.lastMessage || "");
  const matchWinnerIds = Array.isArray((gameState as any)?.matchWinnerTeamIds) ? (gameState as any).matchWinnerTeamIds : gameState?.matchWinnerTeamId ? [gameState.matchWinnerTeamId] : [];
  const matchWinnerTeams = teams.filter(team => matchWinnerIds.includes(team.id));
  const paragraphWinners = gameState?.paragraphWinners || {};
  const matchWins = gameState?.matchWins || {};
  const matchComplete = Boolean((gameState as any)?.matchComplete || matchWinnerTeams.length);
  return <main className={`tv-screen ${roomStatus === "playing" ? "tv-screen-playing" : ""}`}>
    <Link href="/" className="tv-brand">MAKRK <span>مكرك</span></Link>
    {wrongAnswerFlash ? <div role="alert" dir="rtl" style={{position:"fixed",inset:0,zIndex:1000,display:"grid",placeItems:"center",padding:24,background:"rgba(0,0,0,.78)",backdropFilter:"blur(7px)"}}>
      <style>{`@keyframes makrkWrongPop{0%{opacity:0;transform:scale(.55) rotate(-5deg)}65%{opacity:1;transform:scale(1.08) rotate(1deg)}100%{opacity:1;transform:scale(1) rotate(0)}}@keyframes makrkWrongShake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-10px)}40%,80%{transform:translateX(10px)}}`}</style>
      <div style={{width:"min(720px,92vw)",padding:"clamp(28px,6vw,64px)",borderRadius:28,textAlign:"center",background:"linear-gradient(145deg,#641414,#170909)",border:"4px solid #ff5555",boxShadow:"0 24px 90px rgba(0,0,0,.65)",animation:"makrkWrongPop .42s cubic-bezier(.2,.9,.25,1.2) both, makrkWrongShake .38s .42s ease-in-out"}}>
        <div style={{fontSize:"clamp(58px,11vw,112px)",lineHeight:1,marginBottom:18}}>✕</div>
        <h2 style={{fontSize:"clamp(42px,8vw,82px)",fontWeight:1000,color:"#fff",margin:0}}>الإجابة غلط!</h2>
      </div>
    </div> : null}
    {introStage ? <div className={`tv-game-intro ${introStage === "board" ? "tv-game-intro-board" : "tv-game-intro-versus"}`} dir="rtl">
      {introStage === "versus" ? <div className="tv-versus-stage">
        <div className="tv-versus-team tv-versus-left"><strong>{teams[0]?.name || "الفريق الأول"}</strong>{players.filter(p=>p.team_id===teams[0]?.id).map(p=><span key={p.id}>{p.display_name}</span>)}</div>
        <b className="tv-versus-mark">VS</b>
        <div className="tv-versus-team tv-versus-right"><strong>{teams[1]?.name || "الفريق الثاني"}</strong>{players.filter(p=>p.team_id===teams[1]?.id).map(p=><span key={p.id}>{p.display_name}</span>)}</div>
        <small>استعدوا للمواجهة</small>
      </div> : <div className="tv-paragraph-board">
        <div className="tv-paragraph-grid">{tvParagraphs.map((name,index)=><div className={`tv-paragraph-tile tv-tile-${index%6}`} key={name} style={{animationDelay:`${index*75}ms`}}><span>فقرة</span><strong>{name}</strong><b>{index+1}</b></div>)}</div>
        <p>كل لعبة بنقطة، والتعادل نقطة لكل فريق</p><h2>طريق المباراة</h2>
      </div>}
    </div> : null}
    {gameState?.paragraphIntro?.status === "waiting" ? (() => {
      const number = Number(gameState.paragraphIntro.paragraphNumber || gameState.currentParagraph || 0);
      const detail = paragraphIntroDetails[number] || {
        icon: "✨",
        goal: "استعدوا للفقرة الإضافية.",
        steps: ["اقرؤوا التعليمات المعروضة جيداً.", "انتظروا المضيف حتى يتخطى الشرح.", "بعدها تبدأ الفقرة."],
        example: String(gameState.customParagraph?.rulesSummary || "اتبعوا تعليمات المضيف.")
      };
      const title = String(gameState.paragraphIntro.title || gameState.customParagraph?.title || tvParagraphNames[number - 1] || "فقرة جديدة");
      return <div className="tv-paragraph-intro-overlay" dir="rtl" role="status" aria-live="polite">
        <style>{`
          .tv-paragraph-intro-overlay{position:fixed;inset:0;z-index:1500;display:grid;place-items:center;padding:clamp(18px,3vw,48px);background:radial-gradient(ellipse at 15% 20%,rgba(110,75,205,.38),transparent 42%),radial-gradient(ellipse at 85% 80%,rgba(28,150,170,.2),transparent 38%),#090912}
          .tv-paragraph-intro-card{width:min(1500px,96vw);min-height:min(760px,88vh);display:grid;grid-template-columns:minmax(240px,.78fr) minmax(0,1.5fr);gap:clamp(22px,4vw,64px);align-items:stretch;padding:clamp(24px,4vw,58px);border:1px solid rgba(255,255,255,.16);border-radius:32px;background:linear-gradient(145deg,rgba(27,24,48,.98),rgba(14,14,27,.98));box-shadow:0 30px 110px rgba(0,0,0,.55);direction:ltr}
          .tv-paragraph-intro-art{display:grid;place-items:center;position:relative;overflow:hidden;border-radius:24px;background:linear-gradient(145deg,rgba(147,100,255,.22),rgba(91,217,237,.1));border:1px solid rgba(255,255,255,.12);min-height:300px}
          .tv-paragraph-intro-art:before,.tv-paragraph-intro-art:after{content:"";position:absolute;border:1px solid rgba(255,255,255,.12);border-radius:50%;width:72%;aspect-ratio:1}
          .tv-paragraph-intro-art:after{width:48%}
          .tv-paragraph-intro-icon{font-size:clamp(100px,15vw,210px);filter:drop-shadow(0 18px 28px rgba(0,0,0,.38));animation:makrkIntroFloat 3s ease-in-out infinite}
          .tv-paragraph-intro-content{direction:rtl;text-align:right;display:flex;flex-direction:column;justify-content:center;min-width:0}
          .tv-paragraph-intro-kicker{font:800 clamp(12px,1.2vw,17px) Outfit,sans-serif;letter-spacing:3px;color:#5bd9ed}
          .tv-paragraph-intro-content h2{font-size:clamp(34px,5.2vw,72px);line-height:1.18;margin:12px 0 16px;font-weight:1000}
          .tv-paragraph-intro-goal{font-size:clamp(18px,2vw,27px);line-height:1.7;color:#e8e3ff;margin:0 0 22px}
          .tv-paragraph-intro-steps{display:grid;gap:10px;margin:0;padding:0;list-style:none}
          .tv-paragraph-intro-steps li{display:flex;gap:12px;align-items:flex-start;padding:10px 13px;border-radius:12px;background:rgba(255,255,255,.055);font-size:clamp(15px,1.45vw,20px);line-height:1.55}
          .tv-paragraph-intro-steps b{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:rgba(147,100,255,.28);color:#d8c9ff;font:800 14px Outfit}
          .tv-paragraph-intro-example{margin-top:18px;padding:13px 16px;border-right:4px solid #5bd9ed;border-radius:10px;background:rgba(91,217,237,.08);font-size:clamp(14px,1.3vw,18px);line-height:1.6;color:#d9f8ff}
          .tv-paragraph-intro-wait{margin-top:18px;color:#a5a2b5;font-size:14px;display:flex;align-items:center;gap:9px}
          .tv-paragraph-intro-wait i{width:8px;height:8px;border-radius:50%;background:#5bd9ed;box-shadow:0 0 14px #5bd9ed}
          @keyframes makrkIntroFloat{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-12px) rotate(3deg)}}
          @media(max-width:850px){.tv-paragraph-intro-card{grid-template-columns:1fr;min-height:0;max-height:94vh;overflow:auto}.tv-paragraph-intro-art{min-height:150px}.tv-paragraph-intro-icon{font-size:90px}.tv-paragraph-intro-content h2{font-size:34px}}
        `}</style>
        <div className="tv-paragraph-intro-card">
          <div className="tv-paragraph-intro-art" aria-hidden="true"><span className="tv-paragraph-intro-icon">{detail.icon}</span></div>
          <div className="tv-paragraph-intro-content">
            <span className="tv-paragraph-intro-kicker">MAKRK · شرح الفقرة {number}</span>
            <h2>{title}</h2>
            <p className="tv-paragraph-intro-goal">{detail.goal}</p>
            <ol className="tv-paragraph-intro-steps">{detail.steps.map((step,index)=><li key={index}><b>{index+1}</b><span>{step}</span></li>)}</ol>
            <div className="tv-paragraph-intro-example"><strong>تذكّروا: </strong>{detail.example}</div>
            <div className="tv-paragraph-intro-wait"><i /> اقرأوا الشرح بهدوء — المضيف سيبدأ الفقرة عند التخطي</div>
          </div>
        </div>
      </div>;
    })() : null}
    {selection ? <div className="tv-selection-overlay" dir="rtl"><div className="tv-selection-title">{selection.title || (selection.done ? "تم اختيار المشاركين!" : "مين يواجه أول؟")}</div><div className={`tv-selection-sides ${selection.sides.length === 1 ? "single" : ""}`}>{selection.sides.map((side:any,index:number)=><div className={`tv-selection-side ${selection.done ? "selected" : "spinning"}`} key={side.teamName}><span>{side.teamName}</span><strong>{selection.names[index]}</strong><small>{selection.done ? "المشارك المختار" : "جارٍ الاختيار..."}</small></div>)}</div></div> : null}
    {matchComplete ? <div className="tv-match-winner-overlay" dir="rtl" role="status">
      <div className="tv-match-winner-card">
        <span>MAKRK · نهاية المباراة</span><div aria-hidden="true">🏆</div>
        <h2>{matchWinnerTeams.length > 1 ? "تعادل في المباراة!" : "بطل مكرك!"}</h2>
        <strong>{matchWinnerTeams.map(team => team.name).join(" × ") || "انتهت المباراة"}</strong>
        <p>{matchWinnerTeams.length > 1 ? "وصل أكثر من فريق إلى هدف الانتصارات في الجولة نفسها." : `وصل الفريق إلى ${gameState?.matchWinTarget || 7} من ${gameState?.matchParagraphTotal || 12} فقرات.`}</p>
        <small>أحسنتم جميعاً</small>
      </div>
    </div> : null}
    {paragraphFinished && !matchComplete && (Number(gameState?.currentParagraph) !== 2 || showParagraphTwoResult) ? <div className="tv-champion-overlay" dir="rtl" role="status">
      <div className="tv-champion-particles" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i><i>✧</i><i>✦</i><i>✧</i><i>✦</i></div>
      <div className="tv-champion-card">
        <span className="tv-champion-kicker">MAKRK · نهاية الفقرة {gameState?.currentParagraph}</span>
        <div className="tv-champion-cup" aria-hidden="true">🏆</div>
        <h2>{paragraphWinner ? "الفريق الفائز!" : paragraphResultMessage.includes("تعادل") ? "تعــــادل!" : "انتهت الفقرة!"}</h2>
        {paragraphWinner ? <strong className="tv-champion-name">{paragraphWinner.name}</strong> : <p className="tv-champion-note">{paragraphResultMessage || "اكتملت الفقرة."}</p>}
        <span className="tv-champion-caption">{paragraphWinner ? "أحسنتم! تستاهلون الفوز" : "استعدوا للفقرة التالية"}</span>
      </div>
    </div> : null}
    {paragraphTransition ? <div className="tv-paragraph-transition" dir="rtl" aria-live="polite">
      <span>استعدوا للتحدي التالي</span>
      <small>الفقرة {paragraphTransition}</small>
      <strong>{tvParagraphNames[paragraphTransition - 1] || "الفقرة التالية"}</strong>
      <i>VS</i>
    </div> : null}
    <div className="tv-center">
      <span className="eyebrow">غرفة اللعب</span>
      <h1>{roomName || "جاهزين؟"}<br /><em>للتحدي!</em></h1>
      {code ? <>
        {roomStatus === "playing" ? <>
          <div className="tv-code">{code}</div>
          <h2 style={{ marginTop: 24 }}>بدأ التحدي!</h2>
          <p>الفقرة {gameState?.currentParagraph || 1} — الجولة {gameState?.currentRound || 1}</p>
          {gameState?.currentParagraph===1 && gameState.paragraphOne ? <section className="tv-round-scene tv-paragraph-one-scene" style={{marginTop:24,width:"100%"}}>
            <h2>شف الوقت ينقص ويزيد</h2>
            <p>الفريق الحالي: {gameState.paragraphOne.teams?.find((team:any)=>team.id===gameState.paragraphOne.activeTeamId)?.name || "—"}</p>
            <div className="tv-code" style={{fontSize:34,marginTop:12}}>{paragraphOneSeconds} ثانية</div>
            {paragraphOneImageUrl ? <img src={paragraphOneImageUrl} alt="صورة التحدي" loading="eager" fetchPriority="high" decoding="async" onLoad={e => { e.currentTarget.decode?.().catch(() => {}); }} onError={e => { e.currentTarget.style.display = "none"; const fallback = e.currentTarget.nextElementSibling as HTMLElement | null; if (fallback?.nextElementSibling) (fallback.nextElementSibling as HTMLElement).style.display = "block"; }} style={{display:"block",width:"100%",maxHeight:"48vh",objectFit:"contain",borderRadius:16,margin:"18px auto",background:"rgba(0,0,0,.2)"}} /> : null}<p style={{display:gameState.paragraphOne.currentQuestion?.imageUrl ? "none" : "block"}}>بانتظار الصورة...</p><p style={{display:"none"}}>تعذر تحميل الصورة. راجع رابط الصورة من لوحة الإدارة.</p>
            {gameState.paragraphOne.currentQuestion?.categoryName ? <p>{gameState.paragraphOne.currentQuestion.categoryName}</p> : null}
            {gameState.paragraphOne.status==="paragraph_complete" ? <p className="tv-waiting">الفائز: {gameState.paragraphOne.teams?.find((team:any)=>team.id===gameState.paragraphOne.winnerTeamId)?.name || "—"}</p> : <p className="tv-waiting">جاوبوا قبل انتهاء الوقت!</p>}
          </section> : null}
          {gameState?.currentParagraph===2 && gameState.paragraphTwo ? <section key={`${gameState.paragraphTwo.activeTeamId}:${gameState.paragraphTwo.questionNumber}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}>
            <h2>اكشط وأخسر</h2>
            {gameState.paragraphTwo.status==="paragraph_complete" ? <>
              <h3 className="tv-waiting">انتهت الفقرة — {gameState.paragraphTwo.message}</h3>
              <div className="tv-teams">{gameState.paragraphTwo.finalScores?.map((s:any)=><div className="tv-team" key={s.teamId}><strong>{s.teamName}</strong><span>{s.total} نقطة</span></div>)}</div>
              <p className="tv-waiting">بانتظار المضيف لاختيار الفقرة التالية...</p>
            </> : <>
              <h3>الفريق الحالي: {gameState.paragraphTwo.activeTeamName}</h3>
              <p>السؤال {gameState.paragraphTwo.questionNumber} من 3</p>
              <div className="tv-code" style={{fontSize:25,marginTop:14}}>{gameState.paragraphTwo.prompt}</div>{gameState.paragraphTwo.imageUrl ? <img src={gameState.paragraphTwo.imageUrl} alt="صورة السؤال" style={{display:"block",width:"100%",maxHeight:"42vh",objectFit:"contain",borderRadius:16,margin:"14px auto"}} /> : null}
              <div className="tv-teams" style={{marginTop:16}}>{gameState.paragraphTwo.teams?.map((t:any)=><div className="tv-team" key={t.id}><strong>{t.name}</strong><span>{t.total} نقطة</span><small>{t.completed}/3 أسئلة</small></div>)}</div>
              <p>رصيد السؤال: {gameState.paragraphTwo.currentPoints} نقطة — المحاولات: {gameState.paragraphTwo.attemptsLeft}</p>
              <div style={{display:"grid",gap:8,marginTop:12}}>{[0,1,2,3,4,5].map((i:number)=><div key={i} style={{padding:12,border:"1px solid rgba(255,255,255,.16)",borderRadius:10}}>{gameState.paragraphTwo.revealedHints?.some((h:any)=>h.index===i) ? gameState.paragraphTwo.revealedHints.find((h:any)=>h.index===i)?.text : "التلميح "+(i+1)+" — مقفل"}</div>)}</div>
              {gameState.paragraphTwo.message ? <p className="tv-waiting">{gameState.paragraphTwo.message}</p> : <p className="tv-waiting">الإجابة عند المضيف — فكروا في الحل!</p>}
            </>}
          </section> : null}
          {gameState?.currentParagraph===3 && gameState.paragraphThree ? <section key={`${gameState.paragraphThree.round}:${gameState.paragraphThree.status}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}><h2>ورّط خويك — السؤال {gameState.paragraphThree.round} من 3</h2><p>{gameState.paragraphThree.auction?.prompt}</p>{gameState.paragraphThree.auction?.imageUrl ? <img src={gameState.paragraphThree.auction.imageUrl} alt="صورة التحدي" style={{display:"block",width:"100%",maxHeight:"42vh",objectFit:"contain",borderRadius:16,margin:"14px auto"}} /> : null}<p key={gameState.paragraphThree.highBid} className="tv-round-detail">أعلى مزايدة: {gameState.paragraphThree.highBid} — {gameState.paragraphThree.participants?.find((p:any)=>p.teamId===gameState.paragraphThree.highBidTeamId)?.teamName}</p>{gameState.paragraphThree.status==="challenge" ? <><h2>{gameState.paragraphThree.challengeCount} / {gameState.paragraphThree.highBid}</h2><div className="tv-code" style={{fontSize:34,marginTop:12}}>{paragraphThreeSeconds} ثانية</div><p className="tv-waiting">التحدي بدأ! الوقت يتناقص.</p></> : gameState.paragraphThree.status==="round_complete" ? <p className="tv-waiting">{gameState.paragraphThree.message}</p> : gameState.paragraphThree.status==="paragraph_complete" ? <p className="tv-waiting">انتهت الفقرة — الفائز: {gameState.paragraphThree.participants?.find((p:any)=>p.teamId===gameState.paragraphThree.winnerTeamId)?.teamName||"تعادل"}</p> : <p className="tv-waiting">المزاد مستمر — {gameState.paragraphThree.participants?.[gameState.paragraphThree.activeBidderIndex]?.teamName} عليه الدور.</p>}<div className="tv-teams">{gameState.paragraphThree.participants?.map((p:any)=><div className="tv-team" key={p.teamId}><strong>{p.teamName}</strong><span>{gameState.paragraphThree.bids?.[p.teamId]||"—"}</span></div>)}</div></section> : gameState?.currentParagraph===7 && gameState.paragraphSeven ? <section key={`${gameState.paragraphSeven.questionIndex}:${gameState.paragraphSeven.status}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}><h2>التخاطر — السؤال {gameState.paragraphSeven.questionIndex+1} من {gameState.paragraphSeven.questionCount}</h2><div className="tv-code" style={{fontSize:28,marginTop:18}}>{gameState.paragraphSeven.prompt}</div>{gameState.paragraphSeven.imageUrl ? <img src={gameState.paragraphSeven.imageUrl} alt="صورة السؤال" style={{display:"block",width:"100%",maxHeight:"42vh",objectFit:"contain",borderRadius:16,margin:"14px auto"}} /> : null}<p>{gameState.paragraphSeven.type==="against"?"ضدي — إجابتان مختلفتان":"أنت معي — إجابتان متطابقتان"}</p>{gameState.paragraphSeven.status==="ready"?<p className="tv-waiting">السؤال جاهز — المضيف سيبدأ الوقت عند استعداد الفريقين.</p>:gameState.paragraphSeven.status==="writing"?<><div className="tv-code" style={{fontSize:34,marginTop:12}}>{paragraphSevenSeconds} ثانية</div><p className="tv-waiting">الإجابات سرية حتى يكشفها المضيف.</p></>:<>{gameState.paragraphSeven.revealedAnswers?.map((team:any)=><div className="tv-team" key={team.teamId}><strong>{team.teamName} — {team.success?"نقطة ✓":"لم يحقق الشرط"}</strong>{team.players?.map((player:any)=><p key={player.playerId}>{player.playerName}: {player.text||"لم يجب"}</p>)}</div>)}<div className="tv-teams">{teams.map((team:any)=><div className="tv-team" key={team.id}><strong>{team.name}</strong><span>{gameState.paragraphSeven.scores?.[team.id]||0} نقطة</span></div>)}</div></>}{gameState.paragraphSeven.status==="complete"&&<h2>{gameState.paragraphSeven.winnerTeamId?teams.find((team:any)=>team.id===gameState.paragraphSeven.winnerTeamId)?.name+" فاز!":"تعادل"}</h2>}<p className="tv-waiting">{gameState.paragraphSeven.message}</p></section> : gameState?.currentParagraph===11 && gameState.paragraphEleven ? <section key={`${gameState.paragraphEleven.turnIndex}:${gameState.paragraphEleven.status}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}><h2>اسكت بدون كلام — الدور {gameState.paragraphEleven.turnIndex+1} من 6</h2><p>{gameState.paragraphEleven.categoryName}</p><h3>{gameState.paragraphEleven.activeTeamName} — {gameState.paragraphEleven.activePlayerName}</h3>{gameState.paragraphEleven.deadlineAt&&<><p>{gameState.paragraphEleven.isRisk?"مخاطرة":"عادي"}</p><div className="tv-code" style={{fontSize:34}}>{paragraphElevenSeconds} ثانية</div></>}<div className="tv-teams">{teams.map((t:any)=><div className="tv-team" key={t.id}><strong>{t.name}</strong><span>{gameState.paragraphEleven.scores?.[t.id]||0} نقطة</span></div>)}</div><p className="tv-waiting">{gameState.paragraphEleven.message||"الشرح بدون كلام — استعدوا!"}</p>{gameState.paragraphEleven.status==="complete"&&<h2>{gameState.paragraphEleven.winnerTeamId?teams.find((t:any)=>t.id===gameState.paragraphEleven.winnerTeamId)?.name+" فاز بالفقرة!":"تعادل الفريقان"}</h2>}</section> : gameState?.currentParagraph===10 && gameState.paragraphTen ? <section key={`${gameState.paragraphTen.questionIndex}:${gameState.paragraphTen.status}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}><h2>ازهلني — السؤال {gameState.paragraphTen.questionIndex+1} من 3</h2><p>الفئة: {gameState.paragraphTen.categoryName}</p><div className="tv-code" style={{fontSize:28}}>{gameState.paragraphTen.prompt}</div>{gameState.paragraphTen.imageUrl ? <img src={gameState.paragraphTen.imageUrl} alt="صورة السؤال" style={{display:"block",width:"100%",maxHeight:"42vh",objectFit:"contain",borderRadius:16,margin:"14px auto"}} /> : null}{gameState.paragraphTen.options?.map((o:string,i:number)=><div className="tv-team" key={i}><strong>{i+1}. {o}</strong></div>)}{gameState.paragraphTen.status==="playing"?<p className="tv-waiting">الاختيارات والتوزيع مخفيان حتى كشف المضيف.</p>:<>{gameState.paragraphTen.results?.map((t:any)=><div className="tv-team" key={t.teamId}><strong>{t.teamName}</strong><p>{t.choice}</p><h2>{t.percent}%</h2></div>)}{teams.map((t:any)=><div className="tv-team" key={t.id}>{t.name}: {gameState.paragraphTen.scores?.[t.id]??"—"}%</div>)}{gameState.paragraphTen.status==="complete"&&<h2>{gameState.paragraphTen.winnerTeamId?teams.find((t:any)=>t.id===gameState.paragraphTen.winnerTeamId)?.name+" فاز!":"تعادل"}</h2>}</>}</section> : gameState?.currentParagraph===9 && gameState.paragraphNine ? <section key={`${gameState.paragraphNine.questionIndex}:${gameState.paragraphNine.status}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}><h2>عون ولا فرعون</h2><p>{gameState.paragraphNine.categoryName} — السؤال {gameState.paragraphNine.questionIndex+1} من {gameState.paragraphNine.questionCount}</p><div className="tv-code" style={{fontSize:28,marginTop:18}}>{gameState.paragraphNine.prompt}</div>{gameState.paragraphNine.imageUrl ? <img src={gameState.paragraphNine.imageUrl} alt="صورة السؤال" style={{display:"block",width:"100%",maxHeight:"42vh",objectFit:"contain",borderRadius:16,margin:"14px auto"}} /> : null}{gameState.paragraphNine.status==="answering"?<p className="tv-waiting">كل لاعب يكتب رقمه من جواله — الإجابة الصحيحة سرية حتى يكشفها المضيف.</p>:<><h3>الإجابة الصحيحة: {gameState.paragraphNine.currentResult?.correctAnswer}</h3>{gameState.paragraphNine.currentResult?.teams?.map((t:any)=><div className="tv-team" key={t.teamId}><strong>{t.teamName}</strong>{t.players?.map((p:any)=><p key={p.playerId}>{p.playerName}: {p.value}</p>)}<p>الفرق بين الرقمين: {t.difference} — البعد عن الصحيح: {t.distance}</p><strong>{gameState.paragraphNine.currentResult?.winnerTeamIds?.includes(t.teamId)?"فاز بالسؤال ✓":"لم يفز بالسؤال"}</strong></div>)}<div className="tv-teams">{teams.map((t:any)=><div className="tv-team" key={t.id}><strong>{t.name}</strong><span>{gameState.paragraphNine.scores?.[t.id]||0} نقاط</span></div>)}</div></>}{gameState.paragraphNine.status==="complete"&&<h2>{gameState.paragraphNine.winnerTeamId?teams.find((t:any)=>t.id===gameState.paragraphNine.winnerTeamId)?.name+" فاز بالفقرة!":"تعادل الفريقان"}</h2>}<p className="tv-waiting">{gameState.paragraphNine.message}</p></section> : gameState?.currentParagraph===8 && gameState.paragraphEight ? <section key={`${gameState.paragraphEight.round}:${gameState.paragraphEight.status}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}><h2>وزّع يا ذيبان — الجولة {gameState.paragraphEight.round||1} من 5</h2><div className="tv-code" style={{fontSize:28,marginTop:18}}>{gameState.paragraphEight.prompt}</div>{gameState.paragraphEight.imageUrl ? <img src={gameState.paragraphEight.imageUrl} alt="صورة السؤال" style={{display:"block",width:"100%",maxHeight:"42vh",objectFit:"contain",borderRadius:16,margin:"14px auto"}} /> : null}<div className="tv-teams" style={{marginTop:16}}>{gameState.paragraphEight.options?.map((option:string,i:number)=><div className="tv-team" key={i}><strong>{i+1}. {option}</strong></div>)}</div>{["complete","round_complete"].includes(gameState.paragraphEight.status)?<><h3 style={{marginTop:18}}>كشف الإجابة والتوزيع</h3><div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:12,width:"100%",alignItems:"start"}}>{teams.map((team:any,teamIndex:number)=><div key={team.id} style={{minWidth:0,background:"rgba(12,10,35,.82)",border:"1px solid rgba(151,133,255,.35)",borderRadius:12,padding:"clamp(6px,1.2vw,14px)"}}><h3 style={{color:teamIndex===0?"#42d5ff":"#52e5a4",fontSize:"clamp(14px,2vw,25px)",margin:"4px 0 10px",textAlign:"center"}}>{team.name}</h3>{gameState.paragraphEight.options?.map((option:string,i:number)=>{const points=Number(gameState.paragraphEight.revealedAllocations?.[team.id]?.[i]||0),correct=i===gameState.paragraphEight.correctIndex;return <div key={i} style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:6,alignItems:"center",minHeight:"clamp(34px,5.5vw,52px)",padding:"4px 7px",marginBottom:4,borderRadius:5,background:correct?"rgba(28,196,255,.16)":"rgba(55,43,105,.55)",border:correct?"2px solid #59dfff":"1px solid rgba(170,155,255,.22)"}}><strong style={{fontSize:"clamp(11px,1.65vw,20px)",textAlign:"right",overflowWrap:"anywhere"}}>{option}</strong><div style={{display:"flex",alignItems:"center",gap:4,whiteSpace:"nowrap"}}><b style={{color:points?"#ffd34f":"#8b86b8",fontSize:"clamp(13px,1.8vw,22px)",minWidth:14}}>{points}</b><span style={{display:"grid",gridTemplateColumns:"repeat(5,7px)",gap:2}}>{Array.from({length:10},(_,dot)=><i key={dot} style={{width:7,height:7,borderRadius:2,background:dot<points?"#ffc83d":"rgba(130,120,180,.22)",boxShadow:dot<points?"0 0 5px rgba(255,194,48,.65)":"none"}} />)}</span></div></div>;})}<p style={{textAlign:"center",margin:"8px 0 2px",fontSize:"clamp(11px,1.4vw,17px)"}}>هذه الجولة: <b>{gameState.paragraphEight.roundScores?.[team.id]||0}</b> · المجموع: <b>{gameState.paragraphEight.totalScores?.[team.id]||0}</b></p></div>)}</div><h2 style={{marginTop:16,color:"#62dcff",fontSize:"clamp(18px,2.5vw,30px)"}}>الإجابة الصحيحة: {gameState.paragraphEight.options?.[gameState.paragraphEight.correctIndex]}</h2>{gameState.paragraphEight.status==="complete"&&<h2>{gameState.paragraphEight.winnerTeamId?teams.find((t:any)=>t.id===gameState.paragraphEight.winnerTeamId)?.name+" فاز بالفقرة!":"تعادل الفريقان بعد خمس جولات"}</h2>}</>:<p className="tv-waiting">وزّعوا نقاطكم العشر من الجوالات — التوزيع سري حتى يكشفه المضيف.</p>}<p className="tv-waiting">{gameState.paragraphEight.message}</p></section> : gameState?.currentParagraph===6 && gameState.paragraphSix ? <section key={`${gameState.paragraphSix.roundIndex}:${gameState.paragraphSix.questionIndex}:${gameState.paragraphSix.status}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}><h2>الجواب المستخبي — الجولة {gameState.paragraphSix.roundIndex+1} من 3</h2><p>{gameState.paragraphSix.roundTitle}</p><div className="tv-code" style={{fontSize:28,marginTop:18}}>{gameState.paragraphSix.prompt}</div>{gameState.paragraphSix.status==="clue_question" && gameState.paragraphSix.imageUrl ? <img src={gameState.paragraphSix.imageUrl} alt="صورة القرينة" style={{display:"block",width:"100%",maxHeight:"42vh",objectFit:"contain",borderRadius:16,margin:"14px auto"}} /> : null}<div style={{marginTop:18,textAlign:"right"}}><h3>القرائن المكتشفة</h3>{gameState.paragraphSix.revealedClues?.length?gameState.paragraphSix.revealedClues.map((c:any,i:number)=><p key={i} style={{padding:10,border:"1px solid rgba(255,255,255,.14)",borderRadius:10}}>{i+1}. {c.prompt}</p>):<p>بانتظار أول قرينة...</p>}</div>{gameState.paragraphSix.buzz&&<div key={`${gameState.paragraphSix.buzz.playerName}:${gameState.paragraphSix.buzz.teamId}`} className="session-box tv-buzz-card"><h2>أول من ضغط الجرس</h2><h3>{gameState.paragraphSix.buzz.playerName}</h3><p>{gameState.paragraphSix.buzz.teamName}</p></div>}<div className="tv-teams">{teams.map((t:any)=><div className="tv-team" key={t.id}><strong>{t.name}</strong><span>{gameState.paragraphSix.scores?.[t.id]||0} نقطة</span></div>)}</div><p className="tv-waiting">{gameState.paragraphSix.status==="paragraph_complete"?(gameState.paragraphSix.winnerTeamId?"انتهت الفقرة — الفائز":"انتهت الفقرة — تعادل"):gameState.paragraphSix.status==="round_complete"?"انتهت الجولة":gameState.paragraphSix.lastMessage||"أسرعوا بالضغط على الجرس!"}</p></section> : gameState?.currentParagraph===5 && gameState.paragraphFive ? <section key={`${gameState.paragraphFive.turnNumber}:${gameState.paragraphFive.wordNumber}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}><h2>الأوسكاري بدون كلام</h2><h3>{gameState.paragraphFive.activeTeamName} — {gameState.paragraphFive.activePlayerName}</h3><p>اللاعب {gameState.paragraphFive.turnNumber} من {gameState.paragraphFive.totalTurns} · الكلمة {gameState.paragraphFive.wordNumber} من 5</p>{gameState.paragraphFive.deadlineAt ? <div className="tv-code" style={{fontSize:34,marginTop:12}}>{paragraphFiveSeconds} ثانية</div> : <p className="tv-waiting">الدور جاهز — المضيف يبدأ الوقت عند استعداد اللاعب.</p>}<div className="tv-teams">{gameState.paragraphFive.participants?.filter(Boolean).map((p:any)=><div className="tv-team" key={p.teamId}><strong>{p.teamName}</strong><span>{p.playerName}</span><small>{gameState.paragraphFive.scores?.[p.teamId]||0} نقطة</small></div>)}</div><p className="tv-waiting">{gameState.paragraphFive.status==="paragraph_complete"?(gameState.paragraphFive.winnerTeamId?"انتهت الفقرة — الفائز":"انتهت الفقرة — تعادل"):"الممثل يشرح الكلمة بدون كلام!"}</p></section> : gameState?.currentParagraph===4 && gameState.paragraphFour ? <section key={`${gameState.paragraphFour.round}:${gameState.paragraphFour.status}:${gameState.paragraphFour.clueNumber}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}>
            <h2>الشفرة — الجولة {gameState.paragraphFour.round} من 5</h2>
            <p>{gameState.paragraphFour.participants?.[gameState.paragraphFour.activeTeamIndex]?.teamName} — {gameState.paragraphFour.participants?.[gameState.paragraphFour.activeTeamIndex]?.playerName}</p>
            <p>{gameState.paragraphFour.paused ? "المؤقت متوقف مؤقتاً" : gameState.paragraphFour.status==="ready" ? "التلميح جاهز — بانتظار بدء المضيف" : gameState.paragraphFour.status==="guessing" ? `وقت التخمين — ${paragraphFourSeconds} ثانية` : `وقت كتابة التلميح — ${paragraphFourSeconds} ثانية`}</p>
            {gameState.paragraphFour.visibleClue && <div className="tv-code" style={{fontSize:28,marginTop:18}}>{gameState.paragraphFour.visibleClue}</div>}
            <div className="tv-teams">{gameState.paragraphFour.participants?.map((p:any)=><div className="tv-team" key={p.teamId}><strong>{p.teamName}</strong><span>{gameState.paragraphFour.wins?.[p.teamId]||0} انتصارات</span></div>)}</div>
            <p className="tv-waiting">{gameState.paragraphFour.status==="submitted"?"المضيف يراجع التلميح":gameState.paragraphFour.status==="guessing"?"حاولوا معرفة الكلمة!":gameState.paragraphFour.status==="paragraph_complete"?"انتهت الفقرة": "استعدوا للتلميح التالي"}</p>
          </section> : gameState?.codenames && gameState.currentParagraph===gameState.codenames.paragraphNumber ? <section key={`${gameState.codenames.selectionCycle}:${gameState.codenames.status}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}} dir="rtl"><h2>{gameState.codenames.title || "كود نيمز"}</h2><p>الفئة: {gameState.codenames.categoryName}</p><h3>الدور الحالي: {gameState.codenames.teams?.find((t:any)=>t.id===gameState.codenames.currentTeamId)?.name || "—"}</h3><p>قائد التلميح: {gameState.codenames.clueGiverName || players.find((p:any)=>p.id===gameState.codenames.clueGiverId)?.display_name || "جارٍ الاختيار..."}</p>{gameState.codenames.clue ? <p key={`${gameState.codenames.clue}:${gameState.codenames.clueNumber}`} className="tv-round-detail">التلميح: {gameState.codenames.clue} — {gameState.codenames.clueNumber}</p> : <p className="tv-waiting">قائد الفريق يجهز التلميح...</p>}<div style={{display:"grid",gridTemplateColumns:"repeat(5,minmax(0,1fr))",gap:10,marginTop:18}}>{gameState.codenames.words?.map((w:any,i:number)=>{const teamIndex=gameState.codenames.teams?.findIndex((t:any)=>t.id===w.revealedRole);const bg=!w.revealed?"rgba(255,255,255,.92)":w.revealedRole==="assassin"?"#252525":w.revealedRole==="neutral"?"#d8c59c":teamIndex===0?"#3288ff":"#20b56b";return <div key={i} className={w.revealed ? "tv-codenames-word is-revealed" : "tv-codenames-word"} style={{minHeight:"clamp(64px,11vw,120px)",padding:8,borderRadius:12,display:"grid",placeItems:"center",textAlign:"center",fontWeight:900,fontSize:"clamp(12px,1.8vw,22px)",background:bg,color:!w.revealed||w.revealedRole==="neutral"?"#211b14":"white",border:w.revealed?"4px solid rgba(255,255,255,.75)":"2px solid rgba(255,255,255,.18)",boxShadow:"0 6px 20px rgba(0,0,0,.2)"}}>{w.text}</div>})}</div>{gameState.codenames.status==="paragraph_complete"?<h2 style={{marginTop:20}}>الفائز: {gameState.codenames.teams?.find((t:any)=>t.id===gameState.codenames.winnerTeamId)?.name}</h2>:null}<p className="tv-waiting">{gameState.codenames.message}</p></section> : gameState && (gameState.currentParagraph ?? 0) > 12 && gameState.customParagraph ? <section key={`${gameState.customParagraph.itemIndex}:${gameState.customParagraph.item?.answerRevealed}`} className="tv-round-scene" style={{marginTop:24,width:"100%"}}><h2>{gameState.customParagraph.title}</h2><p>الفئة: {gameState.customParagraph.categoryName}</p><p>العنصر {gameState.customParagraph.itemIndex + 1} من {gameState.customParagraph.itemCount}</p>{gameState.customParagraph.durationSeconds ? <div className="tv-code" style={{fontSize:24,marginTop:10}}>{customParagraphSeconds} ثانية متبقية</div> : null}<div className="tv-code" style={{fontSize:28,marginTop:18}}>{gameState.customParagraph.item?.text || "بانتظار العنصر التالي..."}</div>{gameState.customParagraph.item?.imageUrl ? <img src={gameState.customParagraph.item.imageUrl} alt="صورة العنصر" style={{display:"block",width:"100%",maxHeight:"42vh",objectFit:"contain",borderRadius:16,margin:"14px auto"}} /> : null}{gameState.customParagraph.item?.mediaUrl ? <video src={gameState.customParagraph.item.mediaUrl} controls playsInline style={{display:"block",width:"100%",maxHeight:"48vh",borderRadius:16,margin:"14px auto"}} /> : null}{gameState.customParagraph.item?.answerRevealed ? <div className="session-box"><strong>الإجابة</strong><p>{gameState.customParagraph.item.answer || "لا توجد إجابة مسجلة."}</p></div> : <p className="tv-waiting">الإجابة مخفية — انتظروا كشف المضيف.</p>}<div className="tv-teams">{teams.map((team:any)=><div className="tv-team" key={team.id}><strong>{team.name}</strong><span>{gameState.customParagraph.scores?.[team.id] || 0} نقطة</span></div>)}</div>{gameState.customParagraph.status==="paragraph_complete" ? <h2>{gameState.customParagraph.winnerTeamId ? teams.find((team:any)=>team.id===gameState.customParagraph.winnerTeamId)?.name+" فاز بالفقرة!" : gameState.customParagraph.winnerTeamIds?.length===0 ? "انتهت الفقرة دون فائز" : "انتهت الفقرة بالتعادل"}</h2> : null}<p className="tv-waiting">{gameState.customParagraph.message}</p></section> : <p className="tv-waiting">استعدوا، المضيف يجهّز الفقرة.</p>}
        </> : <>
          <p>امسح رمز QR أو افتح رابط الانضمام واكتب اسمك واختر فريقك.</p>
          <div className="tv-code">{code}</div>
          <a className="tv-join-link" href={`/join?code=${encodeURIComponent(code)}`}>makrk-nxwd.vercel.app/join?code={code}</a>
          <div className="tv-teams">
            {teams.map(team => <div className="tv-team" key={team.id}>
              <strong>{team.name}</strong>
              <span>{team.playerCount} / {team.capacity}</span>
              <small>{team.playerCount >= team.capacity ? "اكتمل الفريق" : "بانتظار اللاعبين"}</small>
            </div>)}
          </div>
          <p className="tv-waiting">بانتظار المضيف لبدء اللعبة</p>
        </>}
      </> : <form onSubmit={(event) => { event.preventDefault(); const value = codeDraft.trim().toUpperCase(); if (value) window.location.href = `/tv?code=${encodeURIComponent(value)}`; }} style={{display:"grid",gap:12,maxWidth:420,margin:"24px auto",width:"100%"}}>
        <p>اكتب رمز الجلسة لفتح شاشة العرض، وليس رابط دخول اللاعبين.</p>
        <label htmlFor="tv-room-code" className="field-label">رمز الجلسة</label>
        <input id="tv-room-code" className="field code-input" value={codeDraft} onChange={event=>setCodeDraft(event.target.value.toUpperCase())} placeholder="MK-XXXX" maxLength={7} />
        <button className="primary" type="submit" disabled={!codeDraft.trim()}>فتح شاشة العرض ←</button>
      </form>}
      {error && <small>{error}</small>}
    </div>
    <section className="tv-match-scoreboard" dir="rtl" aria-label="نتيجة المباراة والفقرات">
      <div className="tv-match-teams">
        {teams.slice(0,2).map((team,index)=><div className={`tv-match-team ${index===0?"tv-blue":"tv-green"}`} key={team.id}>
          <span>{index===0?"الأزرق":"الأخضر"} · {team.name}</span>
          <strong>{Number(matchWins[team.id]||0)} <small>نقاط</small></strong>
        </div>)}
      </div>
      <div className="tv-match-paragraphs">
        {tvParagraphNames.map((name,index)=>{
          const winners=Array.isArray(paragraphWinners[String(index+1)])?paragraphWinners[String(index+1)]:[];
          const winnerIndex=winners.length===1?teams.findIndex(team=>team.id===winners[0]):-1;
          const tied=winners.length>1;
          const colorClass=winnerIndex===0?"tv-blue":winnerIndex===1?"tv-green":tied?"tv-tie":"tv-pending";
          return <div key={name} className={`tv-match-paragraph ${colorClass}`} title={name}>
            <b>{index+1}</b><span>{name}</span>
            <small>{winnerIndex===0?"الأزرق":winnerIndex===1?"الأخضر":tied?"تعادل":"—"}</small>
          </div>;
        })}
      </div>
    </section>
    <Link href="/" className="back">العودة</Link>
  </main>;
}