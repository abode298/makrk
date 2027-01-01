"use client";

import { useEffect, useState } from "react";

type IntroState = {
  status?: string;
  paragraphNumber?: number;
  title?: string;
  sequence?: number;
};

export default function ParagraphIntroHostControl() {
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [intro, setIntro] = useState<IntroState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let lastKey = "";
    const load = async () => {
      const nextCode = new URLSearchParams(window.location.search).get("code")?.toUpperCase() || "";
      const nextToken = nextCode ? sessionStorage.getItem(`makrk-host-${nextCode}`) || "" : "";
      if (!active || !nextCode || !nextToken) {
        if (active && (!nextCode || !nextToken)) setIntro(null);
        return;
      }
      setCode(current => current === nextCode ? current : nextCode);
      setToken(current => current === nextToken ? current : nextToken);
      const key = nextCode + ":" + nextToken;
      if (key === lastKey) return;
      lastKey = key;
    };
    void load();
    const timer = window.setInterval(async () => {
      await load();
      const currentCode = new URLSearchParams(window.location.search).get("code")?.toUpperCase() || "";
      const currentToken = currentCode ? sessionStorage.getItem(`makrk-host-${currentCode}`) || "" : "";
      if (!active || !currentCode || !currentToken) return;
      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(currentCode)}/host`, {
          headers: { "x-host-token": currentToken }, cache: "no-store"
        });
        if (!response.ok) return;
        const result = await response.json();
        const nextIntro = result.room?.settings?.gameState?.paragraphIntro || null;
        setIntro(nextIntro?.status === "waiting" ? nextIntro : null);
      } catch {}
    }, 900);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  async function skipIntro() {
    if (!code || !token || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(code)}/host`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-host-token": token },
        body: JSON.stringify({ action: "skip_paragraph_intro" })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تخطي الشرح.");
      setIntro(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تخطي الشرح.");
    } finally {
      setBusy(false);
    }
  }

  if (!intro || intro.status !== "waiting") return null;

  return (
    <aside dir="rtl" role="status" aria-live="polite" style={{
      position: "fixed", right: 14, bottom: 14, zIndex: 500,
      width: "min(430px, calc(100vw - 28px))", padding: 16,
      border: "1px solid rgba(91,217,237,.45)", borderRadius: 16,
      background: "rgba(17,19,32,.97)", color: "#fff",
      boxShadow: "0 16px 48px rgba(0,0,0,.42)", backdropFilter: "blur(12px)"
    }}>
      <strong style={{ display: "block", fontSize: 16 }}>شرح الفقرة ظاهر على شاشة التلفزيون</strong>
      <p style={{ margin: "7px 0 12px", color: "#d5d3e2", fontSize: 13, lineHeight: 1.6 }}>
        {intro.title || `الفقرة ${intro.paragraphNumber || ""}`} — خذوا وقتكم في قراءة التعليمات. لن تبدأ الفقرة أو مؤقتها قبل تخطي الشرح.
      </p>
      {error ? <p role="alert" style={{ color: "#ff9b9b", fontSize: 12, margin: "0 0 9px" }}>{error}</p> : null}
      <button type="button" className="primary" onClick={skipIntro} disabled={busy} style={{ width: "100%" }}>
        {busy ? "جارٍ تخطي الشرح..." : "تخطي الشرح وابدأ الفقرة ←"}
      </button>
    </aside>
  );
}
