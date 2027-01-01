"use client";

type Team = { id: string; name: string };
type Props = {
  paragraph: 4 | 5 | 6;
  game: any;
  teams: Team[];
  seconds?: number;
};

function clock(value: number) {
  const safe = Math.max(0, Math.floor(Number(value) || 0));
  return `0:${String(safe).padStart(2, "0")}`;
}

export default function ParagraphBroadcastScene({ paragraph, game, teams, seconds = 0 }: Props) {
  if (paragraph === 4) {
    const participants = Array.isArray(game.participants) ? game.participants : [];
    const active = participants[Number(game.activeTeamIndex) || 0];
    const cluePhase = game.status === "writing" || game.status === "ready" || game.status === "submitted";
    const round = Math.min(5, Math.max(1, Number(game.round) || 1));
    return <section key={`code-${game.round}-${game.clueNumber}-${game.status}`} className="tv-round-scene tv-broadcast-scene tv-code-scene" dir="rtl">
      <header className="tv-broadcast-heading">
        <div><small>الشفرة</small><h2>تلويح {active?.playerName || "اللاعب"}</h2></div>
        <div className="tv-broadcast-timer" aria-label="الوقت المتبقي">{clock(seconds)}</div>
        <div className="tv-broadcast-point">{game.status === "round_complete" ? "نقطة" : cluePhase ? "التلميحات" : "التخمين"}</div>
      </header>
      <div className="tv-code-clue-area">
        <span className="tv-code-active-player">{active?.playerName || "—"}</span>
        <div className={`tv-code-visible-clue ${game.visibleClue ? "is-visible" : "is-empty"}`} key={`${game.round}:${game.clueNumber}:${game.visibleClue || game.status}`}>
          {game.visibleClue || (game.status === "submitted" ? "المضيف يراجع التلميح" : "بانتظار التلميح")}
        </div>
      </div>
      <div className="tv-code-progress" aria-label={`الكلمة ${round} من 5`}>
        <span>الكلمة {round}</span>
        <div>{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < round ? "is-done" : ""} />)}</div>
      </div>
      <div className="tv-broadcast-teams">
        {participants.map((p: any, i: number) => <div className={`tv-broadcast-team ${i === 0 ? "is-blue" : "is-green"}`} key={p?.teamId || i}>
          <strong>{p?.teamName || teams[i]?.name || `الفريق ${i + 1}`}</strong>
          <span>{Number(game.wins?.[p?.teamId] || 0)} نقطة</span>
          <small>{p?.playerName || "بانتظار اللاعب"}</small>
        </div>)}
      </div>
      <p className="tv-broadcast-status">{game.status === "guessing" ? "حاولوا معرفة الكلمة!" : game.status === "paragraph_complete" ? "انتهت الفقرة" : game.status === "submitted" ? "التلميح عند المضيف للمراجعة" : game.paused ? "المؤقت متوقف" : "استعدوا للتلميح التالي"}</p>
    </section>;
  }

  if (paragraph === 5) {
    const turns = Array.isArray(game.turns) ? game.turns : [];
    const turn = turns[Number(game.turnIndex) || 0];
    const words = Array.isArray(turn?.words) ? turn.words : [];
    const wordIndex = Math.max(0, Math.min(5, Number(game.wordIndex) || 0));
    const participants = Array.isArray(game.participants) ? game.participants.filter(Boolean) : [];
    return <section key={`oscar-${game.turnIndex}-${game.wordIndex}-${game.status}`} className="tv-round-scene tv-broadcast-scene tv-oscar-scene" dir="rtl">
      <header className="tv-oscar-heading">
        <small>الأوسكاري بدون كلام</small>
        <h2>{game.activePlayer?.playerName || "اللاعب الممثل"} يمثل</h2>
      </header>
      <div className="tv-oscar-timer">{game.deadlineAt ? clock(seconds) : "استعدوا"}</div>
      <div className="tv-oscar-words" aria-label={`الكلمة ${Math.min(wordIndex + 1, 5)} من 5`}>
        {Array.from({ length: 5 }, (_, i) => {
          const solved = i < wordIndex;
          const active = i === wordIndex && wordIndex < 5;
          return <div key={i} className={`tv-oscar-word ${solved ? "is-solved" : active ? "is-active" : "is-hidden"}`}>
            {solved ? <><b>{words[i]?.answer || "تم الحل"}</b><span>✓</span></> : active ? <strong>؟</strong> : <i />}
          </div>;
        })}
      </div>
      <div className="tv-oscar-footer"><span>اللاعب {Number(game.turnNumber) || 1} من {Number(game.turns?.length) || 1}</span><span>الكلمة {Math.min(wordIndex + 1, 5)} من 5</span></div>
      <div className="tv-broadcast-teams">
        {participants.map((p: any, i: number) => <div className={`tv-broadcast-team ${i === 0 ? "is-blue" : "is-green"}`} key={p.teamId}>
          <strong>{p.teamName}</strong><span>{Number(game.scores?.[p.teamId] || 0)} نقطة</span><small>{p.playerName}</small>
        </div>)}
      </div>
      <p className="tv-broadcast-status">{game.status === "paragraph_complete" ? "انتهت الفقرة" : "الممثل يشرح الكلمة بدون كلام!"}</p>
    </section>;
  }

  const rounds = Array.isArray(game.rounds) ? game.rounds : [];
  const round = rounds[Number(game.roundIndex) || 0];
  const questions = Array.isArray(round?.questions) ? round.questions : [];
  const questionIndex = Math.max(0, Math.min(questions.length - 1, Number(game.questionIndex) || 0));
  const buzz = game.buzz;
  return <section key={`hidden-${game.roundIndex}-${game.questionIndex}-${game.status}`} className="tv-round-scene tv-broadcast-scene tv-hidden-answer-scene" dir="rtl">
    <header className="tv-hidden-heading"><small>الجواب المستخبي · الجولة {Number(game.roundIndex || 0) + 1} من 3</small><h2>{round?.title || game.roundTitle || "السؤال المستخبي"}</h2></header>
    <div className="tv-hidden-questions">
      {questions.map((question: any, i: number) => {
        const revealed = i <= questionIndex;
        const current = i === questionIndex;
        return <div key={i} className={`tv-hidden-question ${revealed ? "is-revealed" : "is-hidden"} ${current ? "is-current" : ""}`}>
          <b>{i + 1}</b><span>{revealed ? question.prompt : `سؤال مخفي ${i + 1}`}</span>
          {current ? <i>؟</i> : null}
        </div>;
      })}
    </div>
    <div className="tv-hidden-buzz-row">
      <div className={`tv-buzzer-state ${buzz ? "is-pressed" : ""}`}>
        <strong>{buzz ? buzz.playerName : "الجرس مفتوح"}</strong>
        <span>{buzz ? buzz.teamName : "بانتظار أول ضغطة"}</span>
      </div>
      <div className="tv-hidden-category">{game.categoryName || "الفئة"}</div>
    </div>
    {buzz ? <div className="tv-buzz-card tv-broadcast-buzz" key={`${buzz.playerName}:${buzz.teamId}`}><small>أول من ضغط الجرس</small><strong>{buzz.playerName}</strong><span>{buzz.teamName}</span></div> : null}
    <div className="tv-broadcast-teams">
      {teams.slice(0, 2).map((team, i) => <div className={`tv-broadcast-team ${i === 0 ? "is-blue" : "is-green"}`} key={team.id}>
        <strong>{team.name}</strong><span>{Number(game.scores?.[team.id] || 0)} نقطة</span><small>{Number(game.lockedUntilByTeam?.[team.id] || 0) > Date.now() ? "موقوف مؤقتاً" : "الجرس مفتوح"}</small>
      </div>)}
    </div>
    <p className="tv-broadcast-status">{game.status === "paragraph_complete" ? "انتهت الفقرة" : game.status === "round_complete" ? game.lastMessage || "انتهت الجولة" : game.lastMessage || "أسرعوا بالضغط على الجرس!"}</p>
  </section>;
}
