"use client";

import Link from "next/link";
import { useState } from "react";

type Room = {
  id: string;
  code: string;
  name: string;
  status: string;
};

export default function HostPage() {
  const [name, setName] = useState("تحدي الأصدقاء");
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
        body: JSON.stringify({ name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر إنشاء الجلسة.");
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
      <span className="eyebrow">HOST CONTROL</span><h1>لوحة المضيف</h1>
      <p className="muted">جهّز جلستك، وبعدها افتح شاشة العرض وخلّ اللاعبين ينضمون.</p>
      {!room ? <>
        <label className="field-label" htmlFor="room-name">اسم الجلسة</label>
        <input id="room-name" className="field" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
        <button className="primary" onClick={createRoom} disabled={loading || !name.trim()}>
          {loading ? "جارٍ إنشاء الجلسة..." : "إنشاء جلسة جديدة ←"}
        </button>
        {error && <p role="alert" className="error-message">{error}</p>}
      </> : <div className="session-box">
        <span className="eyebrow">رمز الجلسة</span>
        <strong>{room.code}</strong>
        <p>تم حفظ جلسة «{room.name}» في قاعدة البيانات بنجاح.</p>
        <div className="actions">
          <Link className="secondary" href={`/tv?code=${encodeURIComponent(room.code)}`}>فتح شاشة العرض</Link>
          <Link className="secondary" href={`/join?code=${encodeURIComponent(room.code)}`}>فتح دخول اللاعبين</Link>
        </div>
      </div>}
    </section>
  </main>;
}
