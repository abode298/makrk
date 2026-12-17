"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Team = { id: string; name: string; capacity: number; playerCount: number };

export default function TVPage() {
  const [code, setCode] = useState("");
  const [roomName, setRoomName] = useState("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [error, setError] = useState("");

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
          setRoomName(result.room.name);
          setTeams(result.teams);
          setError("");
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "تعذر تحميل الجلسة.");
      }
    };
    load();
    const timer = window.setInterval(load, 4000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  return <main className="tv-screen">
    <Link href="/" className="tv-brand">MAKRK <span>مكرك</span></Link>
    <div className="tv-center">
      <span className="eyebrow">غرفة اللعب</span>
      <h1>{roomName || "جاهزين؟"}<br /><em>للتحدي!</em></h1>
      {code ? <>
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
      </> : <p>افتح شاشة التلفزيون من لوحة المضيف بعد إنشاء جلسة.</p>}
      {error && <small>{error}</small>}
    </div>
    <Link href="/" className="back">العودة</Link>
  </main>;
}
