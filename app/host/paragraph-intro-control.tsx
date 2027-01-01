"use client";

import { useEffect, useState } from "react";

type IntroState = { status?: string; paragraphNumber?: number; title?: string; sequence?: number };

export default function ParagraphIntroControl() {
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [intro, setIntro] = useState<IntroState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const syncHostAccess = () => {
      const requestedCode = new URLSearchParams(window.location.search).get("code")?.trim().toUpperCase() || "";
      const hostKeys = Object.keys(sessionStorage).filter(key => key.startsWith("makrk-host-"));
      const roomCode = requestedCode || hostKeys[hostKeys.length - 1]?.replace("makrk-host-", "") || "";
      const hostToken = roomCode ? sessionStorage.getItem(`makrk-host-${roomCode}`) || "" : "";
      if (!active) return;
      setCode(current => current === roomCode ? current : roomCode);
      setToken(current => current === hostToken ? current : hostToken);
    };
    syncHostAccess();
    // The host token may be created after this shared layout has mounted.
    const timer = window.setInterval(syncHostAccess, 500);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!code || !token) return;
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(code)}/host`, {
          headers: { "x-host-token": token }, cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر التحقق من شاشة الشرح.");
        if (active) setIntro(result.room?.settings?.gameState?.paragraphIntro || null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "تعذر تحميل حالة الشرح.");
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 650);
    return () => { active = false; window.clearInterval(timer); };
  }, [code, token]);

  async function skipIntro() {
    if (!code || !token || busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(code)}/host`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-host-token": token },
        body: JSON.stringify({ action: "skip_paragraph_intro" })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تخطي الشرح.");
      setIntro(result.gameState?.paragraphIntro || { ...intro, status: "skipped" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تخطي الشرح.");
    } finally { setBusy(false); }
  }

  if (!intro || intro.status !== "waiting") return null;
  return <div dir="rtl" style={{ position: "fixed", left: 16, bottom: 16, zIndex: 1200, width: "min(360px, calc(100vw - 32px))" }}>
    <div style={{ padding: 14, borderRadius: 16, border: "1px solid rgba(147,100,255,.55)", background: "rgba(17,16,31,.97)", boxShadow: "0 16px 48px rgba(0,0,0,.5)" }}>
      <strong style={{ display: "block", marginBottom: 4 }}>شاشة شرح الفقرة {intro.paragraphNumber}</strong>
      <p style={{ margin: "0 0 10px", color: "#c8c4d8", fontSize: 13 }}>التلفزيون يعرض الشرح الآن. لن يبدأ اللعب حتى تتأكد أن الجميع قرأ القواعد.</p>
      <button type="button" className="primary" disabled={busy} onClick={skipIntro} style={{ width: "100%", marginTop: 0 }}>
        {busy ? "جارٍ بدء الفقرة..." : "تخطي الشرح وابدأ الفقرة ▶"}
      </button>
      {error ? <small role="alert" style={{ display: "block", color: "#ff9a9a", marginTop: 7 }}>{error}</small> : null}
    </div>
  </div>;
}
