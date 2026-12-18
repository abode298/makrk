"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Team = { id: string; name: string; capacity: number; playerCount: number };

export default function JoinPage() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamId, setTeamId] = useState("");
  const [roomName, setRoomName] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState("");

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("code");
    if (fromUrl) setCode(fromUrl.toUpperCase());
  }, []);

  async function findRoom() {
    setLoading(true);
    setError("");
    setLoaded(false);
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(code.trim())}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر العثور على الجلسة.");
      setRoomName(result.room.name);
      setTeams(result.teams);
      setTeamId(result.teams.find((team: Team) => team.playerCount < team.capacity)?.id || "");
      setLoaded(true);
      if (!result.room.joinOpen) setError("المضيف أغلق الانضمام.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ.");
    } finally {
      setLoading(false);
    }
  }

  async function joinRoom() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(code.trim())}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, teamId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر الانضمام.");
      if (typeof result.playerToken !== "string" || !result.player?.id) throw new Error("تعذر حفظ صلاحية اللاعب. حاول الانضمام مرة أخرى.");
      localStorage.setItem(`makrk-player-${code.trim().toUpperCase()}`, JSON.stringify({
        token: result.playerToken,
        playerId: result.player.id,
        displayName: result.player.display_name,
        teamId: result.player.team_id
      }));
      setJoined(`أهلاً ${result.player.display_name}! انضممت إلى ${result.teamName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ.");
      await findRoom();
    } finally {
      setLoading(false);
    }
  }

  return <main className="subpage">
    <header className="subnav"><Link href="/" className="brand">MAKRK<span>مكرك</span></Link><Link href="/" className="back">الصفحة الرئيسية ←</Link></header>
    <section className="panel join-panel">
      <span className="eyebrow">PLAYER ENTRY</span>
      <h1>انضم للتحدي</h1>
      <p className="muted">ما تحتاج حساب. اكتب رمز الجلسة واسمك واختر فريقك.</p>
      {joined ? <div className="session-box"><span className="eyebrow">تم الانضمام</span><h2>{joined}</h2><p>احتفظ بهذه الصفحة أو افتح واجهة اللاعب.</p><Link className="primary" href={`/play?code=${encodeURIComponent(code)}`}>فتح واجهة اللاعب ←</Link></div> : <>
        <label className="field-label" htmlFor="room-code">رمز الجلسة</label>
        <input id="room-code" className="field code-input" placeholder="MK-XXXX" value={code} onChange={event => { setCode(event.target.value.toUpperCase()); setLoaded(false); }} maxLength={7} />
        {!loaded && <button className="primary" onClick={findRoom} disabled={loading || !code.trim()}>{loading ? "جارٍ البحث..." : "العثور على الجلسة ←"}</button>}
        {loaded && <>
          <div className="room-found"><span className="eyebrow">الجلسة</span><h3>{roomName}</h3></div>
          <label className="field-label" htmlFor="player-name">اسم اللاعب</label>
          <input id="player-name" className="field" placeholder="اكتب اسمك" value={name} onChange={event => setName(event.target.value)} maxLength={24} />
          <label className="field-label" htmlFor="team-choice">اختر فريقك</label>
          <select id="team-choice" className="field" value={teamId} onChange={event => setTeamId(event.target.value)}>
            <option value="">اختر الفريق</option>
            {teams.map(team => <option key={team.id} value={team.id} disabled={team.playerCount >= team.capacity}>{team.name} — {team.playerCount}/{team.capacity}{team.playerCount >= team.capacity ? " (مكتمل)" : ""}</option>)}
          </select>
          <button className="primary" onClick={joinRoom} disabled={loading || !name.trim() || !teamId}>{loading ? "جارٍ الانضمام..." : "انضم إلى الفريق ←"}</button>
          <button className="text-button" onClick={findRoom}>تحديث الفرق</button>
        </>}
      </>}
      {error && <p role="alert" className="error-message">{error}</p>}
    </section>
  </main>;
}
