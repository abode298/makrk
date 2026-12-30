"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type TestPlayer = { id: string; displayName: string; teamId: string; teamName: string; token: string };
type Team = { id: string; name: string; capacity: number; players: { id: string; display_name: string; team_id: string }[] };

export default function TestPlayersPage() {
  const [code, setCode] = useState("");
  const [hostToken, setHostToken] = useState("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<TestPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (roomCode: string, token: string) => {
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/host`, {
      headers: { "x-host-token": token }, cache: "no-store"
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "تعذر تحميل اللاعبين.");
    setTeams(result.teams || []);
  }, []);

  useEffect(() => {
    const roomCode = new URLSearchParams(window.location.search).get("code")?.trim().toUpperCase() || "";
    const token = sessionStorage.getItem(`makrk-host-${roomCode}`) || "";
    setCode(roomCode);
    setHostToken(token);
    if (!roomCode || !token) {
      setError("افتح وضع الاختبار من لوحة المضيف حتى نتحقق من صلاحيتك.");
      setLoading(false);
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(`makrk-test-players-${roomCode}`) || "[]");
      if (Array.isArray(saved)) setPlayers(saved);
    } catch {}
    load(roomCode, token).catch(e => setError(e instanceof Error ? e.message : "تعذر تحميل الجلسة."))
      .finally(() => setLoading(false));
  }, [load]);

  async function createPlayers() {
    if (!code || !hostToken) return;
    setCreating(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(code)}/host/test-players`, {
        method: "POST", headers: { "x-host-token": hostToken }
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر إنشاء اللاعبين.");
      const next = [...players.filter(old => !result.created.some((fresh: TestPlayer) => fresh.id === old.id)), ...(result.created || [])];
      setPlayers(next);
      localStorage.setItem(`makrk-test-players-${code}`, JSON.stringify(next));
      setTeams(result.teams || []);
      setNotice(result.created?.length
        ? `تم إنشاء ${result.created.length} لاعب تجريبي. تقدر الآن تفتح أي لاعب.`
        : "الفرق مكتملة بالفعل. إذا سبق أن أنشأت لاعبين تجريبيين على هذا الجهاز، بتلقاهم بالأسفل.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر إنشاء اللاعبين.");
    } finally {
      setCreating(false);
    }
  }

  function openAs(player: TestPlayer) {
    localStorage.setItem(`makrk-player-${code}`, JSON.stringify({
      token: player.token, playerId: player.id, displayName: player.displayName, teamId: player.teamId
    }));
    window.location.href = `/play?code=${encodeURIComponent(code)}`;
  }

  const savedById = new Map(players.map(player => [player.id, player]));
  return <main className="subpage">
    <header className="subnav">
      <Link href="/" className="brand">MAKRK<span>مكرك</span></Link>
      <Link href={`/host?code=${encodeURIComponent(code)}`} className="back">لوحة المضيف ←</Link>
    </header>
    <section className="panel">
      <span className="eyebrow">PLAYER TEST MODE</span>
      <h1>وضع اختبار اللاعبين</h1>
      <p className="muted">أنشئ لاعبين تجريبيين يمرّون عبر نظام الانضمام الحقيقي. افتح أي لاعب، جرّب حركته، ثم ارجع لهذه الصفحة واختر لاعباً آخر.</p>
      {loading ? <p className="muted">جارٍ تحميل الجلسة...</p> : <>
        <div className="session-box">
          <span className="eyebrow">رمز الجلسة</span>
          <strong>{code}</strong>
          <p>اللاعبون التجريبيون لا يحتاجون أجهزة إضافية. كل لاعب يحتفظ بصلاحية مستقلة على هذا الجهاز.</p>
        </div>
        <button className="primary" style={{ width: "100%", marginTop: 16 }} onClick={createPlayers} disabled={creating || !hostToken}>
          {creating ? "جارٍ تجهيز الفريقين..." : "إنشاء اللاعبين الناقصين للفريقين"}
        </button>
        {teams.map(team => <div key={team.id} style={{ marginTop: 18, padding: 14, border: "1px solid rgba(255,255,255,.12)", borderRadius: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <strong>{team.name}</strong><span>{team.players.length}/{team.capacity}</span>
          </div>
          <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
            {team.players.map(player => {
              const saved = savedById.get(player.id);
              return <div key={player.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: 10, borderRadius: 10, background: "rgba(255,255,255,.045)" }}>
                <div style={{ minWidth: 0 }}>
                  <strong>{player.display_name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>{saved ? "لاعب تجريبي — جاهز للتحكم" : "لاعب مسجل"}</div>
                </div>
                {saved ? <button className="secondary" style={{ whiteSpace: "nowrap" }} onClick={() => openAs(saved)}>العب بهذا اللاعب ←</button> : <span className="muted" style={{ fontSize: 12 }}>بدون صلاحية تجريبية</span>}
              </div>;
            })}
          </div>
        </div>)}
        <div className="session-box" style={{ marginTop: 18 }}>
          <strong>طريقة التبديل بين اللاعبين</strong>
          <p>بعد ما تخلص حركة اللاعب، ارجع بزر الرجوع في المتصفح لهذه الصفحة، ثم اختر لاعباً آخر. افتح لوحة المضيف في تبويب منفصل لمتابعة المباراة.</p>
        </div>
      </>}
      {error && <p role="alert" className="error-message">{error}</p>}
      {notice && <p role="status" style={{ marginTop: 14 }}>{notice}</p>}
    </section>
  </main>;
}
