"use client";

import Link from "next/link";
import { useState } from "react";

export default function JoinPage() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  return <main className="subpage">
    <header className="subnav"><Link href="/" className="brand">MAKRK<span>مكرك</span></Link><Link href="/" className="back">الصفحة الرئيسية ←</Link></header>
    <section className="panel join-panel"><span className="eyebrow">PLAYER ENTRY</span><h1>انضم للتحدي</h1><p className="muted">اكتب رمز الجلسة واسمك للانضمام من جوالك.</p>
      <label className="field-label">رمز الجلسة</label><input className="field code-input" placeholder="MK-XXXX" value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={7} />
      <label className="field-label">اسم اللاعب</label><input className="field" placeholder="اكتب اسمك" value={name} onChange={e => setName(e.target.value)} maxLength={20} />
      <button className="primary" onClick={() => alert("واجهة الانضمام التجريبية جاهزة، وسيتم تفعيل الجلسات الحقيقية لاحقاً.")} disabled={!code.trim() || !name.trim()}>انضم الآن ←</button>
    </section>
  </main>;
}