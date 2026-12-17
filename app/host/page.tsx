"use client";

import Link from "next/link";
import { useState } from "react";

type Room = {
  id: string;
  code: string;
  name: string;
  status: string;
  settings: { teamCount: number; playersPerTeam: number; winTarget: number };
  join_open: boolean;
};

export default function HostPage() {
  const [name, setName] = useState("تحدي الأصدقاء");
  const [teamCount, setTeamCount] = useState("2");
  const [playersPerTeam, setPlayersPerTeam] = useState("2");
  const [winTarget, setWinTarget] = useState("5");
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function createRoom() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          teamCount: Number(teamCount),
          playersPerTeam: Number(playersPerTeam),
          winTarget: Number(winTarget)
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر إنشاء الجلسة.");
      sessionStorage.setItem(`makrk-host-${result.room.code}`, result.hostToken);
      setRoom(result.room);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="subpage">
    <header className="subnav"><Link href="/" className="brand">MAKRK<span>مكرك</span></Link><Link href="/" className="back">الصفحة الرئيسية ←</Link></header>
    <section className="panel">
      <span className="eyebrow">HOST CONTROL</span>
      <h1>إنشاء جلسة</h1>
      <p className="muted">جهّز الفرق وعدد اللاعبين، ثم شارك رمز الدخول مع العائلة.</p>
      {!room ? <>
        <label className="field-label" htmlFor="room-name">اسم الجلسة</label>
        <input id="room-name" className="field" value={name} onChange={event => setName(event.target.value)} maxLength={60} />
        <div className="settings-grid">
          <div>
            <label className="field-label" htmlFor="team-count">عدد الفرق</label>
            <select id="team-count" className="field" value={teamCount} onChange={event => setTeamCount(event.target.value)}>
              {Array.from({ length: 9 }, (_, i) => i + 2).map(n => <option key={n} value={n}>{n} فرق</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="player-count">اللاعبون في كل فريق</label>
            <select id="player-count" className="field" value={playersPerTeam} onChange={event => setPlayersPerTeam(event.target.value)}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n} لاعبين</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="win-target">الفوز عند</label>
            <select id="win-target" className="field" value={winTarget} onChange={event => setWinTarget(event.target.value)}>
              {[5, 6, 8].map(n => <option key={n} value={n}>أول فريق يحقق {n} انتصارات</option>)}
            </select>
          </div>
        </div>
        <button className="primary" onClick={createRoom} disabled={loading || !name.trim()}>
          {loading ? "جارٍ تجهيز الجلسة والفرق..." : "إنشاء الجلسة ←"}
        </button>
        {error && <p role="alert" className="error-message">{error}</p>}
      </> : <div className="session-box">
        <span className="eyebrow">رمز دخول اللاعبين</span>
        <strong>{room.code}</strong>
        <p>أرسل الرمز للاعبين أو افتح شاشة التلفزيون لعرضه.</p>
        <div className="actions">
          <Link className="secondary" href={`/tv?code=${encodeURIComponent(room.code)}`}>شاشة التلفزيون</Link>
          <Link className="secondary" href={`/join?code=${encodeURIComponent(room.code)}`}>صفحة دخول اللاعبين</Link>
        </div>
        <p className="muted">تم تجهيز {room.settings.teamCount} فرق، وبحد أقصى {room.settings.playersPerTeam} لاعبين لكل فريق. الفوز عند {room.settings.winTarget} انتصارات.</p>
        <button className="secondary" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/join?code=${room.code}`)}>نسخ رابط الانضمام</button>
      </div>}
    </section>
  </main>;
}
