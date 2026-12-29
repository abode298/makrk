"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Game = any;
export default function ParagraphOneHostPage() {
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [game, setGame] = useState<Game>(null);
  const [categories, setCategories] = useState<{id:string;name:string;imageCount:number}[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [seconds, setSeconds] = useState(40);
  const [imageReady, setImageReady] = useState(false);
  const timeoutSent = useRef(false);

  async function load(c = code, t = token) {
    if (!c || !t) return;
    const response = await fetch("/api/rooms/" + encodeURIComponent(c) + "/host/paragraph-one", {
      headers: { "x-host-token": t }, cache: "no-store"
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "تعذر تحميل الفقرة.");
    setGame(result.game || null);
    setCategories(result.categories || []);
  }

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code")?.toUpperCase() || "";
    const t = sessionStorage.getItem("makrk-host-" + c) || "";
    setCode(c); setToken(t);
    if (c && t) load(c, t).catch(e => setError(e.message));
    else setError("تعذر العثور على صلاحية المضيف. افتح الصفحة من لوحة المضيف.");
  }, []);

  useEffect(() => { setImageReady(false); }, [game?.currentQuestion?.id]);

  useEffect(() => {
    if (!code || !token) return;
    const timer = window.setInterval(() => load().catch(e => setError(e.message)), 500);
    return () => window.clearInterval(timer);
  }, [code, token]);

  useEffect(() => {
    if (game?.paused) { setSeconds(Math.max(0, Math.ceil((Number(game.remainingMs) || 0) / 1000))); return; }
    if (!game?.deadlineAt || game.status !== "playing") { setSeconds(0); return; }
    const update = () => setSeconds(Math.max(0, Math.ceil((new Date(game.deadlineAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [game?.deadlineAt, game?.status, game?.paused, game?.remainingMs]);

  useEffect(() => {
    if (!game || game.status !== "playing" || game.paused || seconds > 0 || busy || timeoutSent.current) return;
    timeoutSent.current = true;
    void action("timeout");
  }, [seconds, game?.status, busy]);

  async function action(actionName: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/rooms/" + encodeURIComponent(code) + "/host/paragraph-one", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-host-token": token },
        body: JSON.stringify({ action: actionName })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تنفيذ الأمر.");
      timeoutSent.current = false;
      setGame(result.game || null);
      setNotice(actionName === "correct" ? "انتقل الدور إلى الفريق التالي." : actionName === "skip" ? "تم خصم 3 ثوانٍ وتغيير الصورة." : actionName === "timeout" ? "انتهى وقت الفريق وانتقل الدور." : "بدأت الفقرة.");
    } catch (e) {
      timeoutSent.current = false;
      setError(e instanceof Error ? e.message : "حدث خطأ.");
    } finally { setBusy(false); }
  }

  const active = game?.teams?.find((team: any) => team.id === game.activeTeamId);
  const complete = game?.status === "paragraph_complete";
  const waitingForStart = game?.status === "ready";
  const winner = game?.teams?.find((team: any) => team.id === game.winnerTeamId);

  return <main className="subpage">
    <header className="subnav"><Link href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} className="brand">MAKRK<span>مكرك</span></Link><Link href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} className="back">لوحة المضيف ←</Link></header>
    <section className="panel">
      <span className="eyebrow">PARAGRAPH 01 · PICTURE RACE</span>
      <h1>شف الوقت ينقص ويزيد</h1>
      {!code || !token ? <p className="error-message">{error || "صلاحية المضيف غير متاحة."}</p> : !game ? <>
        <p className="muted">سيختار النظام فئة عشوائياً عند بدء الفقرة، وتبقى ثابتة حتى نهايتها. ستظهر صور الفئة بترتيب عشوائي دون تكرار.</p>
        {categories.length ? <p className="muted">الفئات الجاهزة: {categories.map(category => category.name).join("، ")}</p> : <p className="error-message">لا توجد فئات بعد. أضف فئة وصوراً من لوحة الإدارة.</p>}
        <button className="primary" disabled={busy || !categories.some(category => category.imageCount > 0)} onClick={() => action("start")}>{busy ? "جارٍ اختيار الفئة..." : "ابدأ الفقرة ←"}</button>
      </> : <>
        <div className="session-box">
          <span className="eyebrow">الفريق صاحب الدور</span>
          <h2 style={{ fontSize: 28 }}>{complete ? "انتهت الفقرة" : active?.name || "—"}</h2>
          {!complete ? <>
            {waitingForStart ? <p className="muted">انتظر تحميل الصورة على شاشة التلفزيون، ثم اضغط بدء الوقت.</p> : null}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14 }}>
              <span>الوقت المتبقي</span>
              <strong style={{ fontSize: 32, fontVariantNumeric: "tabular-nums", color: seconds <= 10 ? "#ff7777" : "inherit" }}>{seconds} ثانية</strong>
            </div>
            <div style={{ height: 9, borderRadius: 20, background: "rgba(255,255,255,.12)", overflow: "hidden", marginTop: 8 }}>
              <div style={{ height: "100%", width: (Math.min(100, Math.max(0, (seconds / Math.max(1, Number(game.teamSeconds) || 40)) * 100))) + "%", background: seconds <= 10 ? "#ff6868" : "#55d6c2", transition: "width .2s" }} />
            </div>
            {game.currentQuestion?.imageUrl ? <img src={game.currentQuestion.imageUrl} alt="الصورة المعروضة للاعبين" onLoad={() => setImageReady(true)} onError={() => setImageReady(false)} loading="eager" fetchPriority="high" decoding="async" style={{ display: "block", width: "100%", maxHeight: 360, objectFit: "contain", borderRadius: 16, margin: "22px auto", background: "rgba(0,0,0,.2)" }} /> : <p className="error-message">لا توجد صورة معروضة.</p>}
            {waitingForStart ? <button className="primary" disabled={busy || !imageReady} onClick={() => action("start_timer")}>{imageReady ? "ابدأ الوقت ▶" : "جارٍ تحميل الصورة..."}</button> : null}
            <div style={{ margin: "10px 0 14px", padding: "12px 14px", borderRadius: 12, background: "rgba(85,214,194,.10)", border: "1px solid rgba(85,214,194,.28)" }}><small style={{ display: "block", opacity: .75, marginBottom: 4 }}>اسم الصورة — يظهر للمضيف فقط</small><strong style={{ fontSize: 18 }}>{game.currentQuestion?.answer || "لم يُضف اسم لهذه الصورة بعد"}</strong></div>
            <p className="muted">الفئة: {game.currentQuestion?.categoryName || "—"}</p>
            
            <p className="muted">{game.paused ? "المؤقت متوقف مؤقتاً." : "المؤقت يعمل."}</p>
            <div className="actions" style={{ marginTop: 18 }}>
              <button className="secondary" disabled={busy || (!game.paused && seconds <= 0)} onClick={() => action(game.paused ? "resume" : "pause")}>{game.paused ? "استئناف الوقت ▶" : "إيقاف مؤقت ⏸"}</button>
              <button className="primary" disabled={busy || waitingForStart || game.paused || seconds <= 0} onClick={() => action("correct")}>انتقال للفريق التالي</button>
              <button className="secondary" disabled={busy || game.paused || seconds <= 0} onClick={() => action("skip")}>تخطي −3 ثوانٍ</button>
            </div>
          </> : <div style={{ marginTop: 18 }}>
            <h2>الفائز بالفقرة: {winner?.name || "—"}</h2>
            <p className="muted">انتهى وقت بقية الفرق.</p>
            <Link className="primary" href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`}>العودة إلى قائمة الفقرات ←</Link>
          </div>}
        </div>
        <h3 style={{ marginTop: 20 }}>أوقات الفرق</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10 }}>
          {game.teams.map((team: any) => <div key={team.id} style={{ padding: 12, border: "1px solid rgba(255,255,255,.14)", borderRadius: 12, opacity: (game.eliminatedTeamIds || []).includes(team.id) ? .45 : 1 }}>
            <strong>{team.name}</strong>
            <p style={{ margin: "6px 0 0" }}>{team.id === game.activeTeamId && !complete ? seconds : Math.max(0, Number(game.teamTimes?.[team.id] ?? 40))} ثانية</p>
            {(game.eliminatedTeamIds || []).includes(team.id) ? <small>انتهى الوقت</small> : null}
          </div>)}
        </div>
      </>}
      {error && <p role="alert" className="error-message">{error}</p>}
      {notice && <p role="status" className="muted">{notice}</p>}
    </section>
  </main>;
}
