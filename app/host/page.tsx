"use client";

import Link from "next/link";
import { useState } from "react";

export default function HostPage() {
  const [session, setSession] = useState(false);
  const [code] = useState("MK-" + Math.random().toString(36).slice(2, 6).toUpperCase());
  return <main className="subpage">
    <header className="subnav"><Link href="/" className="brand">MAKRK<span>مكرك</span></Link><Link href="/" className="back">الصفحة الرئيسية ←</Link></header>
    <section className="panel">
      <span className="eyebrow">HOST CONTROL</span><h1>لوحة المضيف</h1>
      <p className="muted">جهّز جلستك، وبعدها افتح شاشة العرض وخلّ اللاعبين ينضمون.</p>
      {!session ? <><label className="field-label">اسم الجلسة</label><input className="field" defaultValue="تحدي الأصدقاء" /><button className="primary" onClick={() => setSession(true)}>إنشاء جلسة تجريبية ←</button></> :
      <div className="session-box"><span className="eyebrow">رمز الجلسة</span><strong>{code}</strong><p>هذه واجهة أولية. ربط اللاعبين والمزامنة الفورية قيد التطوير.</p><div className="actions"><Link className="secondary" href="/tv">فتح شاشة العرض</Link><Link className="secondary" href="/join">معاينة دخول اللاعبين</Link></div></div>}
    </section>
  </main>;
}