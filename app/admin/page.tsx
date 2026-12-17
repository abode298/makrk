"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";

type ViewState = "loading" | "signed-out" | "checking" | "allowed" | "denied";

export default function AdminPage() {
  const [view, setView] = useState<ViewState>("loading");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastParagraph, setLastParagraph] = useState("1");

  async function verifyOwner() {
    if (!supabase) {
      setMessage("إعدادات Supabase غير مكتملة.");
      setView("denied");
      return;
    }
    setView("checking");
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      setView("signed-out");
      return;
    }
    const response = await fetch("/api/admin/check", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (response.ok) {
      const result = await response.json();
      setEmail(result.email || "");
      setView("allowed");
    } else {
      await supabase.auth.signOut();
      setMessage("هذا الإيميل غير مصرح له بالدخول إلى إدارة مكرك.");
      setView("denied");
    }
  }

  useEffect(() => {
    const savedParagraph = window.localStorage.getItem("makrk_admin_last_paragraph");
    if (savedParagraph && /^(?:[1-9]|10|11)$/.test(savedParagraph)) setLastParagraph(savedParagraph);
    verifyOwner();
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => { void verifyOwner(); }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function sendLoginCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim() });
    setBusy(false);
    if (error) setMessage("تعذر إرسال رمز الدخول. حاول بعد قليل أو تحقق من إعدادات البريد في Supabase.");
    else { setCodeSent(true); setMessage("أرسلنا رمز التحقق إلى بريدك. اكتبه هنا."); }
  }

  async function verifyLoginCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) { setMessage("الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً."); return; }
    await verifyOwner();
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setEmail("");
    setView("signed-out");
    setMessage("تم تسجيل الخروج من لوحة الإدارة.");
  }

  return (
    <main className="subpage">
      <nav className="subnav"><Link className="brand" href="/">MAKRK<span>مكرك</span></Link><Link className="back" href="/">العودة للرئيسية ←</Link></nav>
      <section className="panel admin-panel">
        <div className="eyebrow">OWNER CONTROL CENTER</div>
        <h1>إدارة مكرك</h1>
        {view === "loading" || view === "checking" ? <p className="admin-muted">نتحقق من صلاحية الدخول...</p> : null}
        {view === "signed-out" || view === "denied" ? (
          <form onSubmit={codeSent ? verifyLoginCode : sendLoginCode}>
            <p className="admin-muted">هذه المنطقة مخصصة لمالك المنصة فقط. سجّل الدخول برمز تحقق يُرسل إلى بريدك الإلكتروني.</p>
            <label className="field-label" htmlFor="owner-email">البريد الإلكتروني</label>
            <input id="owner-email" className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="اكتب بريد المالك" required autoComplete="email" />
            {codeSent ? <><label className="field-label" htmlFor="owner-code">رمز التحقق (8 أرقام)</label><input id="owner-code" className="field" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="123456" required /><button className="primary" type="submit" disabled={busy || code.length !== 8}>{busy ? "جارٍ التحقق..." : "تحقق وادخل"}</button><button className="secondary" type="button" onClick={() => { setCodeSent(false); setCode(""); setMessage(""); }}>تغيير البريد / إعادة الإرسال</button></> : <button className="primary" type="submit" disabled={busy}>{busy ? "جارٍ الإرسال..." : "أرسل رمز الدخول"}</button>}
          </form>
        ) : null}
        {view === "allowed" ? (
          <div className="admin-welcome">
            <div className="admin-status">✓ تم التحقق من هويتك</div>
            <p>أهلاً بك في لوحة مالك مكرك.</p>
            <p className="admin-muted">الحساب المصرح به: <b dir="ltr">{email}</b></p>
            <div className="admin-dashboard">
              <div className="admin-dashboard-head">
                <div><strong>فهرس فقرات مكرك</strong><p className="admin-muted">اختر الفقرة التي تريد إدارتها. ترتيب الأرقام هو ترتيب ظهورها في اللعبة.</p></div>
                <Link className="admin-resume" id="admin-resume-link" href={`/admin/paragraph/${lastParagraph}`}>متابعة آخر فقرة ←</Link>
              </div>
              <div className="admin-paragraph-grid">
                {[
                  "شف الوقت ينقص ويزيد","اكشط وأخسر","ورط خويك","الشفرة","الأوسكاري بدون كلام",
                  "الجواب المستخبي","التخاطر","وزع يا ذيبان","عون ولا فرعون","ازهلني","اسكت بدون كلام"
                ].map((title, index) => (
                  <Link className="admin-paragraph-card" href={`/admin/paragraph/${index + 1}`} key={title}>
                    <span className="admin-paragraph-number">{String(index + 1).padStart(2, "0")}</span>
                    <strong>{title}</strong>
                    <span className="admin-card-open">فتح الإدارة ←</span>
                  </Link>
                ))}
              </div>
            </div>
            <button className="secondary admin-logout" onClick={signOut}>تسجيل الخروج</button>
          </div>
        ) : null}
        {message ? <p className="admin-message">{message}</p> : null}
      </section>
    </main>
  );
}
