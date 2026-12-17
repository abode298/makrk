"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";

type ViewState = "loading" | "signed-out" | "checking" | "allowed" | "denied";

export default function AdminPage() {
  const [view, setView] = useState<ViewState>("loading");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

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
    verifyOwner();
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => { void verifyOwner(); }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function sendLoginLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    setMessage(error ? "تعذر إرسال رابط الدخول. تأكد من إعدادات البريد في Supabase." : "أرسلنا رابط دخول إلى بريدك. افتح الرسالة من نفس الجهاز واضغط الرابط.");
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
          <form onSubmit={sendLoginLink}>
            <p className="admin-muted">هذه المنطقة مخصصة لمالك المنصة فقط. سجّل الدخول عبر رابط تحقق يُرسل إلى بريدك الإلكتروني.</p>
            <label className="field-label" htmlFor="owner-email">البريد الإلكتروني</label>
            <input id="owner-email" className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="اكتب بريد المالك" required autoComplete="email" />
            <button className="primary" type="submit" disabled={busy}>{busy ? "جارٍ الإرسال..." : "أرسل رابط الدخول"}</button>
          </form>
        ) : null}
        {view === "allowed" ? (
          <div className="admin-welcome">
            <div className="admin-status">✓ تم التحقق من هويتك</div>
            <p>أهلاً بك في لوحة مالك مكرك.</p>
            <p className="admin-muted">الحساب المصرح به: <b dir="ltr">{email}</b></p>
            <div className="admin-placeholder"><strong>مركز إدارة محتوى اللعبة</strong><span>سيتم إضافة أدوات تعديل الفقرات والأسئلة والصور والإجابات هنا في المرحلة التالية.</span></div>
            <button className="secondary admin-logout" onClick={signOut}>تسجيل الخروج</button>
          </div>
        ) : null}
        {message ? <p className="admin-message">{message}</p> : null}
      </section>
    </main>
  );
}
