"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Player = { id: string; display_name: string; team_id: string };
type TestPlayer = { id: string; displayName: string; teamId: string; teamName: string; token: string };
type Team = { id: string; name: string; capacity: number; players: Player[] };
type Room = {
  id?: string; code: string; name: string; status: string;
  settings: { teamCount: number; playersPerTeam: number; currentSegment?: number; gameState?: { matchWins?: Record<string, number>; matchWinnerTeamId?: string | null; matchWinnerTeamIds?: string[]; matchComplete?: boolean; matchWinTarget?: number; matchParagraphTotal?: number; customParagraphs?: { id: string; title: string }[] } };
  join_open: boolean; joinOpen?: boolean;
};

export default function HostPage() {
  const [name, setName] = useState("تحدي الأصدقاء");
  const [playersPerTeam, setPlayersPerTeam] = useState("2");
  const [room, setRoom] = useState<Room | null>(null);
  const [hostToken, setHostToken] = useState("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showIncompleteWarning, setShowIncompleteWarning] = useState(false);
  const [testPlayers, setTestPlayers] = useState<TestPlayer[]>([]);
  const [showTestPlayers, setShowTestPlayers] = useState(false);
  const [testPlayersLoading, setTestPlayersLoading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || window.location.hash !== "#paragraph-selection") return;
    const timer = window.setTimeout(() => document.getElementById("paragraph-selection")?.scrollIntoView({ behavior: "smooth", block: "start" }), 180);
    return () => window.clearTimeout(timer);
  }, [room?.status]);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const requestedCode = new URLSearchParams(window.location.search).get("code")?.trim().toUpperCase() || "";
        const keys = Object.keys(sessionStorage).filter(key => key.startsWith("makrk-host-"));
        const key = requestedCode
          ? `makrk-host-${requestedCode}`
          : keys[keys.length - 1];
        if (!key) return;
        const code = key.replace("makrk-host-", "");
        const token = sessionStorage.getItem(key) || "";
        if (!token) return;
        const response = await fetch(`/api/rooms/${encodeURIComponent(code)}/host`, {
          headers: { "x-host-token": token }, cache: "no-store"
        });
        const result = await response.json();
        if (active && response.ok) {
          setHostToken(token);
          setRoom(result.room);
          setTeams(result.teams || []);
          try {
            const saved = JSON.parse(localStorage.getItem(`makrk-test-players-${code}`) || "[]");
            setTestPlayers(Array.isArray(saved) ? saved : []);
          } catch { setTestPlayers([]); }
        }
      } catch { /* The host can still create a new session if restoration fails. */ }
    }
    void restoreSession();
    return () => { active = false; };
  }, []);

  async function createRoom() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/rooms", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, teamCount: 2, playersPerTeam: Number(playersPerTeam), })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر إنشاء الجلسة.");
      sessionStorage.setItem(`makrk-host-${result.room.code}`, result.hostToken);
      setHostToken(result.hostToken); setRoom(result.room);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.");
    } finally { setLoading(false); }
  }

  const loadLobby = useCallback(async () => {
    if (!room || !hostToken) return;
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(room.code)}/host`, {
        headers: { "x-host-token": hostToken }, cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تحميل اللاعبين.");
      setTeams(result.teams || []);
      setRoom(current => current ? { ...current, ...result.room } : current);
      setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "تعذر تحديث قائمة اللاعبين."); }
  }, [room?.code, hostToken]);

  useEffect(() => {
    if (!room || !hostToken) return;
    void loadLobby();
    const timer = window.setInterval(() => void loadLobby(), 3000);
    return () => window.clearInterval(timer);
  }, [room?.code, hostToken, loadLobby]);

  async function hostAction(action: "close_join" | "start") {
    if (!room || !hostToken) return;
    setActionLoading(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(room.code)}/host`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-host-token": hostToken },
        body: JSON.stringify({ action })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تنفيذ الأمر.");
      await loadLobby();
      setNotice(action === "start" ? "بدأت الجلسة! تم إغلاق الانضمام والانتقال إلى حالة اللعب." : "تم إغلاق دخول اللاعبين.");
    } catch (err) { setError(err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى."); }
    finally { setActionLoading(false); }
  }

  async function createTestPlayers() {
    if (!room || !hostToken) return;
    setTestPlayersLoading(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(room.code)}/host/test-players`, {
        method: "POST", headers: { "x-host-token": hostToken }
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر إنشاء اللاعبين التجريبيين.");
      const next = [...testPlayers.filter(old => !(result.created || []).some((fresh: TestPlayer) => fresh.id === old.id)), ...(result.created || [])];
      setTestPlayers(next);
      localStorage.setItem(`makrk-test-players-${room.code}`, JSON.stringify(next));
      setTeams(result.teams || teams);
      setNotice(result.created?.length ? `تم تجهيز ${result.created.length} لاعب تجريبي.` : "اللاعبون التجريبيون جاهزون على هذا الجهاز، أو أن الفرق مكتملة.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إنشاء اللاعبين التجريبيين.");
    } finally { setTestPlayersLoading(false); }
  }

  function openAsTestPlayer(player: TestPlayer) {
    if (!room) return;
    localStorage.setItem(`makrk-player-${room.code}`, JSON.stringify({
      token: player.token, playerId: player.id, displayName: player.displayName, teamId: player.teamId
    }));
    window.location.href = `/play?code=${encodeURIComponent(room.code)}`;
  }

  const completedParagraphs = (room?.settings?.gameState as any)?.completedParagraphs || [];
  const isParagraphCompleted = (number: number) => completedParagraphs.map(Number).includes(number);
  const matchWinnerIds = room?.settings?.gameState?.matchWinnerTeamIds || (room?.settings?.gameState?.matchWinnerTeamId ? [room.settings.gameState.matchWinnerTeamId] : []);
  const matchWinnerNames = teams.filter(team => matchWinnerIds.includes(team.id)).map(team => team.name);
  const matchComplete = Boolean(room?.settings?.gameState?.matchComplete || matchWinnerIds.length);
  const teamsReady = teams.length === 2;
  const allTeamsFull = teams.length === 2 && teams.every(team => team.players.length === team.capacity);
  const incompleteTeams = teams.filter(team => team.players.length < team.capacity);
  const incompleteTeamNames = incompleteTeams.map(team => `${team.name} (${team.players.length}/${team.capacity})`);

  return <main className="subpage">
    <header className="subnav"><Link href="/" className="brand">MAKRK<span>مكرك</span></Link><Link href="/" className="back">الصفحة الرئيسية ←</Link></header>
    {room && hostToken && <div style={{ position: "fixed", top: 12, left: 12, zIndex: 80, direction: "rtl" }}>
      <button type="button" className="secondary" onClick={() => setShowTestPlayers(value => !value)} aria-expanded={showTestPlayers} style={{ borderRadius: 999, padding: "9px 13px", boxShadow: "0 6px 24px rgba(0,0,0,.28)", fontSize: 13, fontWeight: 800 }}>
        {showTestPlayers ? "إغلاق ×" : `🎮 تحكم اللاعبين التجريبيين ${testPlayers.length ? `(${testPlayers.length})` : ""}`}
      </button>
      {showTestPlayers && <div style={{ position: "absolute", top: 48, left: 0, width: "min(320px, calc(100vw - 24px))", maxHeight: "58vh", overflowY: "auto", padding: 13, borderRadius: 16, border: "1px solid rgba(255,255,255,.16)", background: "var(--panel, #171923)", boxShadow: "0 14px 42px rgba(0,0,0,.42)" }}>
        <strong style={{ display: "block", marginBottom: 5 }}>التحكم باللاعبين</strong>
        <p className="muted" style={{ fontSize: 12, margin: "0 0 10px" }}>اختر لاعبًا لفتح واجهته الحقيقية، ثم ارجع للوحة المضيف وبدّل للاعب التالي.</p>
        <button type="button" className="primary" onClick={createTestPlayers} disabled={testPlayersLoading} style={{ width: "100%", padding: "9px 10px", fontSize: 13 }}>
          {testPlayersLoading ? "جارٍ تجهيز اللاعبين..." : "تجهيز اللاعبين التجريبيين"}
        </button>
        {teams.map(team => <div key={team.id} style={{ marginTop: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
            <strong>{team.name}</strong><span className="muted">{team.players.length}/{team.capacity}</span>
          </div>
          <div style={{ display: "grid", gap: 6 }}>
            {team.players.map(player => {
              const saved = testPlayers.find(item => item.id === player.id);
              return <div key={player.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "7px 8px", borderRadius: 10, background: "rgba(255,255,255,.055)" }}>
                <span style={{ minWidth: 0, fontSize: 13, overflowWrap: "anywhere" }}>{player.display_name}</span>
                {saved ? <button type="button" className="secondary" onClick={() => openAsTestPlayer(saved)} style={{ whiteSpace: "nowrap", padding: "6px 9px", fontSize: 12 }}>تحكم ←</button> : <span className="muted" style={{ fontSize: 10, whiteSpace: "nowrap" }}>لاعب عادي</span>}
              </div>;
            })}
          </div>
        </div>)}
        {!teams.length && <p className="muted" style={{ fontSize: 12 }}>جاري تحميل الفرق...</p>}
      </div>}
    </div>}

    <section className="panel">
      <span className="eyebrow">HOST CONTROL</span>
      <h1>{room ? "لوحة المضيف" : "إنشاء جلسة"}</h1>
      <p className="muted">{room ? "تابع دخول اللاعبين وجهّز الفرق قبل بدء التحدي." : "جهّز الفرق وعدد اللاعبين، ثم شارك رمز الدخول مع العائلة."}</p>
      {!room ? <>
        <label className="field-label" htmlFor="room-name">اسم الجلسة</label>
        <input id="room-name" className="field" value={name} onChange={event => setName(event.target.value)} maxLength={60} />
        <div className="settings-grid">
          <div><label className="field-label">عدد الفرق</label>
            <div className="field" aria-label="عدد الفرق ثابت: فريقان" style={{ display: "flex", alignItems: "center" }}>فريقان فقط</div></div>
          <div><label className="field-label" htmlFor="player-count">اللاعبون في كل فريق</label>
            <select id="player-count" className="field" value={playersPerTeam} onChange={event => setPlayersPerTeam(event.target.value)}>
              {Array.from({ length: 19 }, (_, i) => i + 2).map(n => <option key={n} value={n}>{n} لاعب</option>)}
            </select></div>
          <div><label className="field-label">طريقة الفوز</label><div className="field">أول فريق يفوز بأكثر من نصف الفقرات</div></div>
        </div>
        <button className="primary" onClick={createRoom} disabled={loading || !name.trim()}>{loading ? "جارٍ تجهيز الجلسة والفرق..." : "إنشاء الجلسة ←"}</button>
      </> : <div className="session-box">
        <span className="eyebrow">رمز دخول اللاعبين</span><strong>{room.code}</strong><p>{room.name}</p>
        <div className="actions">
          <Link className="secondary" href={`/tv?code=${encodeURIComponent(room.code)}`}>شاشة التلفزيون</Link>
          <Link className="secondary" href={`/join?code=${encodeURIComponent(room.code)}`}>صفحة دخول اللاعبين</Link>
        </div>
        <button className="secondary" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/join?code=${room.code}`)}>نسخ رابط الانضمام</button>
        <h2 style={{ marginTop: 28 }}>الفرق واللاعبون</h2>
        <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
          {teams.map(team => <div key={team.id} style={{ padding: 14, border: "1px solid rgba(255,255,255,.12)", borderRadius: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
              <strong>{team.name}</strong><span>{team.players.length} / {team.capacity}</span>
            </div>
            <p style={{ margin: "8px 0 0", color: "var(--muted, #aaa)" }}>{team.players.length ? team.players.map(player => player.display_name).join("، ") : "بانتظار اللاعبين..."}</p>
          </div>)}
        </div>
        <p className="muted" style={{ marginTop: 16 }}>الفوز لأول فريق يحقق أكثر من نصف فقرات المباراة. يتم تحديث القائمة تلقائياً.</p>
        {room.status === "playing" ? <div style={{ marginTop: 20, padding: 16, borderRadius: 14, background: "rgba(255,255,255,.07)" }}>
          {matchComplete ? <div className="session-box" role="status">
            <span className="eyebrow">انتهت المباراة</span><h2>{matchWinnerNames.length > 1 ? "تعادل المباراة" : `بطل مكرك: ${matchWinnerNames[0] || "الفريق الفائز"}`}</h2>
            <p className="muted">{matchWinnerNames.length > 1 ? "وصل أكثر من فريق إلى هدف الانتصارات في الجولة نفسها." : `فاز الفريق بعد تحقيق ${room.settings.gameState?.matchWinTarget || 7} من ${room.settings.gameState?.matchParagraphTotal || 12} فقرة.`}</p>
          </div> : <>
          <strong>اختر الفقرة التي ستديرها</strong>
          <p className="muted">اختر واحدة من فقرات مكرك الـ12 لفتح لوحة إدارتها.</p>
          <div id="paragraph-selection" className="host-paragraph-grid" style={{ scrollMarginTop: 24 }}>
            {[
              "شف الوقت ينقص ويزيد",
              "اكشط وأخسر",
              "ورط خويك",
              "الشفرة",
              "الأوسكاري بدون كلام",
              "الجواب المستخبي",
              "التخاطر",
              "وزع يا ذيبان",
              "عون ولا فرعون",
              "ازهلني",
              "اسكت بدون كلام",
              "كود نيمز"
            ].map((title,index) => {
              const paragraphNumber = index + 1;
              const href = paragraphNumber === 1
                ? `/host/paragraph-one?code=${encodeURIComponent(room.code)}`
                : paragraphNumber === 2
                  ? `/host/paragraph-two?code=${encodeURIComponent(room.code)}`
                  : paragraphNumber === 3
                    ? `/host/paragraph-three?code=${encodeURIComponent(room.code)}`
                    : paragraphNumber === 4
                    ? `/host/paragraph-four?code=${encodeURIComponent(room.code)}`
                    : paragraphNumber === 5
                      ? `/host/paragraph-five?code=${encodeURIComponent(room.code)}`
                      : paragraphNumber === 6
                        ? `/host/paragraph-six?code=${encodeURIComponent(room.code)}`
                        : paragraphNumber === 7
                          ? `/host/paragraph-seven?code=${encodeURIComponent(room.code)}`
                          : paragraphNumber === 8
                            ? `/host/paragraph-eight?code=${encodeURIComponent(room.code)}`
                            : paragraphNumber === 9
                              ? `/host/paragraph-nine?code=${encodeURIComponent(room.code)}`
                              : paragraphNumber === 10
                                ? `/host/paragraph-ten?code=${encodeURIComponent(room.code)}`
                                : paragraphNumber === 11
                                  ? `/host/paragraph-eleven?code=${encodeURIComponent(room.code)}`
                                  : paragraphNumber === 12
                                    ? `/host/codenames?code=${encodeURIComponent(room.code)}`
                                    : "";
              return href ? (
                <Link key={paragraphNumber} href={href} className="host-paragraph-card">
                  <span className="host-paragraph-number">الفقرة {String(paragraphNumber).padStart(2,"0")}</span>
                  <strong>{title}</strong>
                  {isParagraphCompleted(paragraphNumber) ? <span style={{ color: "#35c978", fontWeight: 900, marginTop: 5 }}>✓ مكتملة</span> : null}
                  <span className="host-paragraph-open">إدارة الفقرة ←</span>
                </Link>
              ) : (
                <div key={paragraphNumber} aria-disabled="true" className="host-paragraph-card disabled">
                  <span className="host-paragraph-number">الفقرة {String(paragraphNumber).padStart(2,"0")}</span>
                  <strong>{title}</strong>
                  <span className="host-paragraph-open">قيد التجهيز</span>
                </div>
              );
            })}
          </div>
          {(room.settings.gameState?.customParagraphs || []).length > 0 ? <>
            <h3 style={{ marginTop: 24 }}>الفقرات الإضافية</h3>
            <p className="muted">اختر فقرة أضفتها من لوحة الإدارة لإدارتها أثناء المباراة.</p>
            <div className="host-paragraph-grid">
              {(room.settings.gameState?.customParagraphs || []).map((paragraph, index) => (
                <Link key={paragraph.id} href={`${/(codenames|كود\s*نيمز)/i.test(paragraph.title) ? "/host/codenames" : "/host/custom-paragraph"}?code=${encodeURIComponent(room.code)}&id=${encodeURIComponent(paragraph.id)}`} className="host-paragraph-card">
                  <span className="host-paragraph-number">الفقرة {index + 13}</span>
                  <strong>{paragraph.title}</strong>
                  <span className="host-paragraph-open">إدارة الفقرة ←</span>
                </Link>
              ))}
            </div>
          </> : null}
          </>}
        </div> : <>
          {room.joinOpen !== false && <button className="secondary" style={{ width: "100%", marginTop: 18 }} onClick={() => hostAction("close_join")} disabled={actionLoading}>إغلاق دخول اللاعبين</button>}
          {!allTeamsFull && <p className="muted" role="status" style={{ marginTop: 12 }}>تقدر تبدأ حتى لو بعض اللاعبين ما دخلوا. الفرق غير المكتملة: {incompleteTeamNames.join("، ") || "بانتظار اللاعبين"}.</p>}
          <button className="primary" style={{ width: "100%", marginTop: 12 }} onClick={() => {
            if (!teamsReady) return;
            if (!allTeamsFull) setShowIncompleteWarning(true);
            else void hostAction("start");
          }} disabled={actionLoading || !teamsReady}>{actionLoading ? "جارٍ التنفيذ..." : "ابدأ اللعبة ←"}</button>
          {showIncompleteWarning && <div role="alertdialog" aria-modal="true" aria-labelledby="incomplete-warning-title" style={{ marginTop: 14, padding: 16, border: "1px solid rgba(255,190,70,.45)", borderRadius: 14, background: "rgba(255,190,70,.08)" }}>
            <strong id="incomplete-warning-title">تنبيه: الفرق غير مكتملة</strong>
            <p className="muted" style={{ marginTop: 8 }}>اللاعبون الناقصون: {incompleteTeamNames.join("، ")}. تقدر تبدأ الآن، لكن بعض الفقرات قد تكون أصعب بدون اكتمال اللاعبين.</p>
            <div className="actions" style={{ marginTop: 12 }}>
              <button className="primary" onClick={() => { setShowIncompleteWarning(false); void hostAction("start"); }} disabled={actionLoading}>ابدأ رغم النقص</button>
              <button className="secondary" onClick={() => setShowIncompleteWarning(false)} disabled={actionLoading}>رجوع</button>
            </div>
          </div>}
        </>}
      </div>}
      {error && <p role="alert" className="error-message">{error}</p>}
      {notice && <p role="status" style={{ marginTop: 14 }}>{notice}</p>}
    </section>
  </main>;
}
