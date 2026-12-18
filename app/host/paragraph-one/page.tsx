"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Game = any;
export default function ParagraphOneHostPage() {
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [game, setGame] = useState<Game>(null);
  const [categories, setCategories] = useState<{id:string;name:string;imageCount:number}[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [seconds, setSeconds] = useState(40);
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
    setSelectedCategory(current => (result.categories || []).some((item:any) => item.id === current) ? current : (result.categories || [])[0]?.id || "");
  }

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code")?.toUpperCase() || "";
    const t = sessionStorage.getItem("makrk-host-" + c) || "";
    setCode(c); setToken(t);
    if (c && t) load(c, t).catch(e => setError(e.message));
    else setError("تعذر العثور على صلاحية المضيف. افتح الصفحة من لوحة المضيف.");
  }, []);

  useEffect(() => {
    if (!code || !token) return;
    const timer = window.setInterval(() => load().catch(e => setError(e.message)), 900);
    return () => window.clearInterval(timer);
  }, [code, token]);

  useEffect(() => {
    if (!game?.deadlineAt || game.status !== "playing") { setSeconds(0); return; }
    const update = () => setSeconds(Math.max(0, Math.ceil((new Date(game.deadlineAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [game?.deadlineAt, game?.status]);

  useEffect(() => {
    if (!game || game.status !== "playing" || seconds > 0 || busy || timeoutSent.current) return;
    timeoutSent.current = true;
    void action("timeout");
  }, [seconds, game?.status, busy]);

  async function action(actionName: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/rooms/" + encodeURIComponent(code) + "/host/paragraph-one", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-host-token": token },
        body: JSON.stringify({ action: actionName, categoryId: selectedCategory })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تنفيذ الأمر.");
      timeoutSent.current = false;
      setGame(result.game || null);
      setNotice(actionName === "correct" ? "تم تسجيل الإجابة الصحيحة وانتقل الدور." : actionName === "skip" ? "تم خصم 3 ثوانٍ وتغيير الصورة." : actionName === "timeout" ? "انتهى وقت الفريق وانتقل الدور." : "بدأت الفقرة.");
    } catch (e) {
      timeoutSent.current = false;
      setError(e instanceof Error ? e.message : "حدث خطأ.");
    } finally { setBusy(false); }
  }

  const active = game?.teams?.find((team: any) => team.id === game.activeTeamId);
  const complete = game?.status === "paragraph_complete";
  const selectedCategoryInfo = categories.find(category => category.id === selectedCategory);
  const winner = game?.teams?.find((team: any) => team.id === game.winnerTeamId);

  return <main className="subpage">
    <header className="subnav"><Link href="/host" className="brand">MAKRK<span>مكرك</span></Link><Link href="/host" className="back">لوحة المضيف ←</Link></header>
    <section className="panel">
      <span className="eyebrow">PARAGRAPH 01 · PICTURE RACE</span>
      <h1>شف الوقت ينقص ويزيد</h1>
      {!code || !token ? <p className="error-message">{error || "صلاحية المضيف غير متاحة."}</p> : !game ? <>
        <p className="muted">اختر الفئة أولاً. ستظهر صور هذه الفئة فقط، بترتيب عشوائي دون تكرار.</p>
        <label className="field-label" htmlFor="paragraph-one-category">فئة الصور</label>
        <select id="paragraph-one-category" className="field" value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)} disabled={!categories.length || busy}>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name} — {category.imageCount} صورة</option>)}
        </select>
        {selectedCategoryInfo ? <p className="muted">في هذه الفئة {selectedCategoryInfo.imageCount} صورة جاهزة. الأفضل توفير 30 صورة أو أكثر للجولة الطويلة.</p> : <p className="error-message">لا توجد فئات بعد. أضف فئة وصوراً من لوحة الإدارة.</p>}
        <button className="primary" disabled={busy || !selectedCategory || !selectedCategoryInfo?.imageCount} onClick={() => action("start")}>{busy ? "جارٍ تجهيز الصور..." : "ابدأ الفقرة ←"}</button>
      </> : <>
        <div className="session-box">
          <span className="eyebrow">الفريق صاحب الدور</span>
          <h2 style={{ fontSize: 28 }}>{complete ? "انتهت الفقرة" : active?.name || "—"}</h2>
          {!complete ? <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14 }}>
              <span>الوقت المتبقي</span>
              <strong style={{ fontSize: 32, fontVariantNumeric: "tabular-nums", color: seconds <= 10 ? "#ff7777" : "inherit" }}>{seconds} ثانية</strong>
            </div>
            <div style={{ height: 9, borderRadius: 20, background: "rgba(255,255,255,.12)", overflow: "hidden", marginTop: 8 }}>
              <div style={{ height: "100%", width: ((seconds / 40) * 100) + "%", background: seconds <= 10 ? "#ff6868" : "#55d6c2", transition: "width .2s" }} />
            </div>
            {game.currentQuestion?.imageUrl ? <img src={game.currentQuestion.imageUrl} alt="الصورة المعروضة للاعبين" style={{ display: "block", width: "100%", maxHeight: 360, objectFit: "contain", borderRadius: 16, margin: "22px auto", background: "rgba(0,0,0,.2)" }} /> : <p className="error-message">لا توجد صورة لهذا السؤال.</p>}
            <p className="muted">الفئة: {game.currentQuestion?.categoryName || "—"}</p>
            {game.currentQuestion?.prompt ? <p>{game.currentQuestion.prompt}</p> : null}
            <div style={{ padding: 14, border: "1px solid rgba(255,255,255,.15)", borderRadius: 12, marginTop: 14 }}>
              <span className="eyebrow">الإجابة الصحيحة — للمضيف فقط</span>
              <strong style={{ display: "block", fontSize: 22, marginTop: 6 }}>{game.currentQuestion?.answer}</strong>
              {game.currentQuestion?.acceptedAnswers?.length ? <small className="muted">إجابات مقبولة: {game.currentQuestion.acceptedAnswers.join("، ")}</small> : null}
            </div>
            <div className="actions" style={{ marginTop: 18 }}>
              <button className="primary" disabled={busy || seconds <= 0} onClick={() => action("correct")}>✓ إجابة صحيحة — الفريق التالي</button>
              <button className="secondary" disabled={busy || seconds <= 0} onClick={() => action("skip")}>تخطي −3 ثوانٍ</button>
            </div>
          </> : <div style={{ marginTop: 18 }}>
            <h2>الفائز بالفقرة: {winner?.name || "—"}</h2>
            <p className="muted">انتهى وقت بقية الفرق.</p>
            <Link className="primary" href="/host">العودة إلى قائمة الفقرات ←</Link>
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
