"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Team = { id: string; name: string };
type Category = { id: string; name: string; itemCount: number };
type ParagraphItem = { id: string; text: string; answer?: string; imageUrl?: string; mediaUrl?: string; type?: string };
type Game = {
  status: string; paragraphId: string; paragraphNumber: number; title: string;
  categoryName: string; itemIndex: number; items: ParagraphItem[];
  answerRevealed: boolean; scores: Record<string, number>;
  history: { itemId: string; winnerTeamIds: string[] }[];
  message?: string; winnerTeamId?: string | null; durationSeconds?: number; deadlineAt?: string | null; pointsPerWin?: number;
};

export default function CustomParagraphHostPage() {
  const [code, setCode] = useState("");
  const [paragraphId, setParagraphId] = useState("");
  const [token, setToken] = useState("");
  const [paragraphs, setParagraphs] = useState<{ id: string; title: string; paragraphNumber: number }[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [game, setGame] = useState<Game | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  const load = useCallback(async (roomCode = code, hostToken = token, id = paragraphId) => {
    if (!roomCode || !hostToken || !id) return;
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/host/custom-paragraph?id=${encodeURIComponent(id)}`, {
      headers: { "x-host-token": hostToken }, cache: "no-store"
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "تعذر تحميل الفقرة.");
    setParagraphs(result.paragraphs || []);
    setCategories(result.categories || []);
    setTeams(result.teams || []);
    setGame(result.game || null);
    setCategoryId(current => current || result.categories?.[0]?.id || "");
  }, [code, token, paragraphId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomCode = (params.get("code") || "").toUpperCase();
    const id = params.get("id") || "";
    const hostToken = sessionStorage.getItem(`makrk-host-${roomCode}`) || "";
    setCode(roomCode); setParagraphId(id); setToken(hostToken);
    if (!roomCode || !id || !hostToken) {
      setError("تعذر العثور على رمز المضيف. ارجع إلى لوحة المضيف وافتح الفقرة من هناك.");
      setLoading(false);
      return;
    }
    void (async () => {
      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/host/custom-paragraph?id=${encodeURIComponent(id)}`, {
          headers: { "x-host-token": hostToken }, cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر تحميل الفقرة.");
        setParagraphs(result.paragraphs || []);
        setCategories(result.categories || []);
        setTeams(result.teams || []);
        setGame(result.game || null);
        setCategoryId(result.categories?.[0]?.id || "");
      } catch (e) {
        setError(e instanceof Error ? e.message : "تعذر تحميل الفقرة.");
      } finally { setLoading(false); }
    })();
  }, []);

  useEffect(() => {
    if (!code || !token || !paragraphId) return;
    const timer = window.setInterval(() => { void load().catch(e => setError(e.message)); }, 1800);
    return () => window.clearInterval(timer);
  }, [code, token, paragraphId, load]);

  async function action(name: string, extra: Record<string, unknown> = {}) {
    if (!code || !token) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(code)}/host/custom-paragraph`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-host-token": token },
        body: JSON.stringify({ action: name, paragraphId, categoryId, ...extra })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تنفيذ الأمر.");
      await load();
      setNotice(name === "start" ? "بدأت الفقرة." : name === "next" && result.game?.status === "paragraph_complete" ? "انتهت الفقرة وتم احتساب نتيجتها." : "تم تحديث الفقرة.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "حدث خطأ أثناء تنفيذ الأمر.");
    } finally { setBusy(false); }
  }

  useEffect(() => {
    if (!game?.deadlineAt || game.answerRevealed) { setRemainingSeconds(null); return; }
    let revealRequested = false;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((new Date(game.deadlineAt as string).getTime() - Date.now()) / 1000));
      setRemainingSeconds(remaining);
      if (remaining === 0 && !revealRequested) {
        revealRequested = true;
        void action("reveal");
      }
    };
    update();
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [game?.deadlineAt, game?.answerRevealed]);

  const paragraph = paragraphs.find(p => p.id === paragraphId);
  const item = game?.items?.[game.itemIndex] || null;
  const scored = Boolean(item && game?.history?.some(entry => entry.itemId === item.id));
  const finished = game?.status === "paragraph_complete";

  if (loading) return <main className="subpage"><section className="panel"><p>جارٍ تحميل الفقرة...</p></section></main>;

  return <main className="subpage">
    <header className="subnav"><Link href="/" className="brand">MAKRK<span>مكرك</span></Link><Link href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} className="back">لوحة المضيف ←</Link></header>
    <section className="panel">
      <span className="eyebrow">CUSTOM PARAGRAPH</span>
      <h1>{paragraph?.title || game?.title || "إدارة فقرة إضافية"}</h1>
      <p className="muted">اختر الفئة، ثم اعرض العناصر واحداً واحداً. بعد كل عنصر اكشف الإجابة وحدد نتيجة الفريقين.</p>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      {notice ? <p className="admin-save-state" role="status">{notice}</p> : null}

      {!game || game.paragraphId !== paragraphId ? <>
        <label className="field-label" htmlFor="custom-category">الفئة</label>
        <select id="custom-category" className="field" value={categoryId} onChange={e => setCategoryId(e.target.value)}>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name} · {category.itemCount} عنصر</option>)}
        </select>
        {!categories.length ? <p className="muted">لا توجد فئات تحتوي على عناصر. أضف محتوى للفقرة من لوحة الإدارة أولاً.</p> : null}
        <button className="primary" onClick={() => void action("start")} disabled={busy || !categoryId || !categories.some(c => c.id === categoryId && c.itemCount > 0)}>ابدأ الفقرة ←</button>
      </> : finished ? <div className="session-box">
        <h2>انتهت الفقرة</h2>
        <p>{game.message}</p>
        <div className="tv-teams">{teams.map(team => <div className="tv-team" key={team.id}><strong>{team.name}</strong><span>{game.scores?.[team.id] || 0} نقطة</span></div>)}</div>
        <p className="muted">تم احتساب نتيجة هذه الفقرة ضمن نتيجة المباراة.</p>
        <Link className="secondary" href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`}>العودة إلى لوحة المضيف</Link>
      </div> : item ? <>
        <div className="session-box">
          <span className="eyebrow">{game.categoryName} · العنصر {game.itemIndex + 1} من {game.items.length}</span>
          {game.durationSeconds ? <div className="tv-code" style={{fontSize:24,marginTop:10}}>{game.deadlineAt ? `${remainingSeconds ?? game.durationSeconds} ثانية متبقية` : "المؤقت متوقف — جاهز للبدء"}</div> : null}
          <h2>{item.text}</h2>
          {item.imageUrl ? <img src={item.imageUrl} alt="صورة العنصر" style={{ width: "100%", maxHeight: 320, objectFit: "contain", borderRadius: 14, marginTop: 12 }} /> : null}
          {item.mediaUrl ? <video src={item.mediaUrl} controls playsInline style={{ width: "100%", maxHeight: 360, borderRadius: 14, marginTop: 12 }} /> : null}
          {game.answerRevealed ? <div style={{ marginTop: 14 }}><strong>الإجابة / الملاحظة</strong><p>{item.answer || "لا توجد إجابة مسجلة لهذا العنصر."}</p></div> : <p className="muted">الإجابة مخفية عن شاشة التلفزيون حتى تكشفها.</p>}
        </div>
        <div className="tv-teams" style={{ marginTop: 16 }}>
          {teams.map(team => <div className="tv-team" key={team.id}><strong>{team.name}</strong><span>{game.scores?.[team.id] || 0} نقطة</span></div>)}
        </div>
        {game.durationSeconds && !game.deadlineAt && !game.answerRevealed ? <button className="primary" onClick={() => void action("start_timer")} disabled={busy}>ابدأ المؤقت — {game.durationSeconds} ثانية ▶</button> : null}
        {!game.answerRevealed ? <button className="primary" onClick={() => void action("reveal")} disabled={busy || Boolean(game.durationSeconds && !game.deadlineAt)}>كشف الإجابة</button> : !scored ? <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
          <strong>من فاز بهذا العنصر؟</strong>
          {teams.map(team => <button key={team.id} className="secondary" onClick={() => void action("award", { winner: team.id })} disabled={busy}>فاز {team.name} (+{game.pointsPerWin || 1})</button>)}
          <button className="secondary" onClick={() => void action("award", { winner: "tie" })} disabled={busy}>تعادل الفريقان (+{game.pointsPerWin || 1} لكل فريق)</button>
          <button className="secondary" onClick={() => void action("award", { winner: "none" })} disabled={busy}>بدون نقاط</button>
        </div> : <button className="primary" style={{ marginTop: 16 }} onClick={() => void action("next")} disabled={busy}>{game.itemIndex + 1 === game.items.length ? "إنهاء الفقرة واحتساب الفائز" : "العنصر التالي ←"}</button>}
        <p className="muted" style={{ marginTop: 12 }}>{game.message}</p>
      </> : <p className="muted">لا توجد عناصر في الفئة المختارة.</p>}
    </section>
  </main>;
}
