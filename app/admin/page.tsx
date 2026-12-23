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
  const [customParagraphs, setCustomParagraphs] = useState<any[]>([]);
  const [trashParagraphs, setTrashParagraphs] = useState<any[]>([]);
  const [showTrash, setShowTrash] = useState(false);
  const [paragraphActionId, setParagraphActionId] = useState<string | null>(null);
  const [customParagraphsLoaded, setCustomParagraphsLoaded] = useState(false);
  const [showNewParagraph, setShowNewParagraph] = useState(false);
  const [editingParagraphId, setEditingParagraphId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newRules, setNewRules] = useState("");
  const [newMode, setNewMode] = useState("teams");
  const [newDuration, setNewDuration] = useState("");
  const [newRounds, setNewRounds] = useState("");
  const [newPoints, setNewPoints] = useState("");
  const [savingParagraph, setSavingParagraph] = useState(false);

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
      void loadCustomParagraphs(token);
    } else {
      await supabase.auth.signOut();
      setMessage("هذا الإيميل غير مصرح له بالدخول إلى إدارة مكرك.");
      setView("denied");
    }
  }

  useEffect(() => {
    const savedParagraph = window.localStorage.getItem("makrk_admin_last_paragraph");
    if (savedParagraph && /^(?:[1-9]|1[0-2])$/.test(savedParagraph)) setLastParagraph(savedParagraph);
    verifyOwner();
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => { void verifyOwner(); }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const saveScrollPosition = () => {
      try {
        const y = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
        window.localStorage.setItem("makrk_admin_scroll_y", String(y));
      } catch {}
    };
    const saveWhenHidden = () => { if (document.visibilityState === "hidden") saveScrollPosition(); };
    window.addEventListener("scroll", saveScrollPosition, { passive: true });
    window.addEventListener("pagehide", saveScrollPosition);
    document.addEventListener("visibilitychange", saveWhenHidden);
    return () => {
      saveScrollPosition();
      window.removeEventListener("scroll", saveScrollPosition);
      window.removeEventListener("pagehide", saveScrollPosition);
      document.removeEventListener("visibilitychange", saveWhenHidden);
    };
  }, []);

  useEffect(() => {
    if (view !== "allowed" || !customParagraphsLoaded) return;
    let cancelled = false;
    const restore = () => {
      if (cancelled) return;
      const saved = Number(window.localStorage.getItem("makrk_admin_scroll_y") || "0");
      if (Number.isFinite(saved) && saved > 0) window.scrollTo({ top: saved, left: 0, behavior: "auto" });
    };
    const timers = [100, 350, 800, 1400].map(delay => window.setTimeout(restore, delay));
    const onPageShow = () => restore();
    window.addEventListener("pageshow", onPageShow);
    return () => {
      cancelled = true;
      timers.forEach(timer => window.clearTimeout(timer));
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [view, customParagraphsLoaded, customParagraphs.length]);

  async function loadCustomParagraphs(token?: string) {
    const accessToken = token || (await supabase?.auth.getSession())?.data.session?.access_token;
    if (!accessToken) return;
    const headers = { Authorization: `Bearer ${accessToken}` };
    const [activeResponse, trashResponse] = await Promise.all([
      fetch("/api/admin/paragraphs", { headers, cache: "no-store" }),
      fetch("/api/admin/paragraphs?trash=1", { headers, cache: "no-store" })
    ]);
    const [activeResult, trashResult] = await Promise.all([activeResponse.json(), trashResponse.json()]);
    if (activeResponse.ok && trashResponse.ok) {
      setCustomParagraphs(activeResult.paragraphs || []);
      setTrashParagraphs(trashResult.paragraphs || []);
    } else setMessage(activeResult.error || trashResult.error || "تعذر تحميل الفقرات الإضافية.");
    setCustomParagraphsLoaded(true);
  }

  async function changeParagraphStatus(id: string, action: "archive" | "restore") {
    if (!supabase) return;
    setParagraphActionId(id); setMessage("");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
      const response = await fetch("/api/admin/paragraphs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id, action })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تنفيذ العملية.");
      await loadCustomParagraphs(token);
      setMessage(action === "archive" ? "نُقلت الفقرة إلى سلة المحذوفات. يمكنك استعادتها لاحقاً." : "تمت استعادة الفقرة بنجاح.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "حدث خطأ أثناء تنفيذ العملية.");
    } finally { setParagraphActionId(null); }
  }

  async function permanentlyDeleteParagraph(id: string) {
    if (!supabase || !window.confirm("حذف نهائي؟ لن تتمكن من استعادة هذه الفقرة أو محتواها.")) return;
    setParagraphActionId(id); setMessage("");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
      const response = await fetch(`/api/admin/paragraphs?id=${encodeURIComponent(id)}`, {
        method: "DELETE", headers: { Authorization: `Bearer ${token}` }
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر الحذف النهائي.");
      await loadCustomParagraphs(token);
      setMessage("تم حذف الفقرة نهائياً.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "حدث خطأ أثناء الحذف.");
    } finally { setParagraphActionId(null); }
  }

  async function createCustomParagraph(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSavingParagraph(true);
    setMessage("");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
      const response = await fetch("/api/admin/paragraphs", {
        method: editingParagraphId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: editingParagraphId, title: newTitle, description: newDescription, rules: newRules, gameMode: newMode, duration: newDuration, rounds: newRounds, points: newPoints })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ الفقرة.");
      setNewTitle(""); setNewDescription(""); setNewRules(""); setNewMode("teams");
      setNewDuration(""); setNewRounds(""); setNewPoints("");
      setShowNewParagraph(false); setEditingParagraphId(null);
      await loadCustomParagraphs(token);
      setMessage(editingParagraphId ? "تم تحديث الفقرة بنجاح." : "تم حفظ الفقرة الجديدة وقوانينها في قاعدة البيانات.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "حدث خطأ أثناء الحفظ.");
    } finally { setSavingParagraph(false); }
  }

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
                  "الجواب المستخبي","التخاطر","وزع يا ذيبان","عون ولا فرعون","ازهلني","اسكت بدون كلام","كود نيمز"
                ].map((title, index) => (
                  <Link className="admin-paragraph-card" href={`/admin/paragraph/${index + 1}`} key={title}>
                    <span className="admin-paragraph-number">{String(index + 1).padStart(2, "0")}</span>
                    <strong>{title}</strong>
                    <span className="admin-card-open">فتح الإدارة ←</span>
                  </Link>
                ))}
              </div>
              <div className="admin-custom-head">
                <div><strong>الفقرات الإضافية</strong><p className="admin-muted">فقرات تنشئها بنفسك بعد الفقرات الأساسية.</p></div>
                <button type="button" className="primary admin-add-button" onClick={() => setShowNewParagraph(value => !value)}>＋ إضافة فقرة جديدة</button>
              </div>
              {showNewParagraph ? (
                <form className="admin-new-paragraph" onSubmit={createCustomParagraph} dir="rtl">
                  <div className="admin-detail-heading" style={{alignItems:"center",gap:18,marginBottom:8}}>
                    <div><div className="eyebrow">MAKRK · PARAGRAPH STUDIO</div><h2>{editingParagraphId ? "تعديل الفقرة" : "إنشاء فقرة جديدة"}</h2><p className="admin-muted">مصمم فقرات مرن: عرّف الفكرة، اضبط طريقة اللعب، ثم ابنِ مكتبة المحتوى من محرر مستقل. كل خيار تحته شرح ومثال.</p></div>
                    <div style={{minWidth:82,height:82,borderRadius:22,display:"grid",placeItems:"center",background:"linear-gradient(145deg,rgba(255,90,60,.22),rgba(255,255,255,.04))",border:"1px solid rgba(255,255,255,.14)",fontSize:30}}>✦</div>
                  </div>
                  <div className="session-box" style={{display:"grid",gap:12,background:"linear-gradient(120deg,rgba(255,90,60,.12),rgba(255,255,255,.035))",border:"1px solid rgba(255,255,255,.12)"}}>
                    <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><strong>معاينة مباشرة للفقرة</strong><span className="admin-muted">تتحدث مع كل تعديل</span></div>
                    <div style={{fontSize:22,fontWeight:900}}>{newTitle.trim() || "اسم فقرتك يظهر هنا"}</div>
                    <p className="admin-muted" style={{margin:0}}>{newDescription.trim() || "اكتب وصفاً مختصراً ليظهر هنا ويشرح فكرة الفقرة."}</p>
                    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                      <span className="admin-paragraph-number">{newMode === "teams" ? "فريق ضد فريق" : newMode === "individual" ? "لاعب ضد لاعب" : "فرق أو أفراد"}</span>
                      <span className="admin-paragraph-number">{newDuration ? newDuration + " ثانية للعنصر" : "بدون مؤقت"}</span>
                      <span className="admin-paragraph-number">{newRounds ? newRounds + " عناصر كحد أقصى" : "كل عناصر الفئة"}</span>
                      <span className="admin-paragraph-number">{newPoints ? newPoints + " نقطة لكل فوز" : "نقطة افتراضية لكل فوز"}</span>
                    </div>
                  </div>
                  <section className="session-box" style={{display:"grid",gap:12,border:"1px solid rgba(255,255,255,.12)"}}>
                    <h3>01 · المعلومات الأساسية</h3>
                    <label className="field-label" htmlFor="new-paragraph-title">اسم الفقرة</label>
                    <input id="new-paragraph-title" className="field" value={newTitle} onChange={event => setNewTitle(event.target.value)} maxLength={80} placeholder="مثال: تحدي الذاكرة" required />
                    <p className="admin-muted">اختر اسماً قصيراً يظهر في لوحة المضيف وعلى شاشة التلفزيون. مثال: «تحدي الذاكرة».</p>
                    <label className="field-label" htmlFor="new-paragraph-description">وصف الفقرة</label>
                    <textarea id="new-paragraph-description" className="field" rows={3} value={newDescription} onChange={event => setNewDescription(event.target.value)} maxLength={500} placeholder="اكتب وصفاً مختصراً يشرح فكرة اللعبة." />
                    <p className="admin-muted">الوصف للتعريف بالفقرة داخل لوحة الإدارة. مثال: «يتنافس الفريقان على تذكر أكبر عدد من الصور».</p>
                  </section>
                  <section className="session-box" style={{display:"grid",gap:12,border:"1px solid rgba(255,255,255,.12)"}}>
                    <h3>02 · طريقة المشاركة</h3>
                    <label className="field-label" htmlFor="new-paragraph-mode">نظام اللعب</label>
                    <select id="new-paragraph-mode" className="field" value={newMode} onChange={event => setNewMode(event.target.value)}>
                      <option value="teams">فريق ضد فريق</option><option value="individual">لاعب ضد لاعب</option><option value="both">يدعم الفرق والأفراد</option>
                    </select>
                    <p className="admin-muted">حدد من يتنافس. مثال: اختر «فريق ضد فريق» إذا كان الفريق الأزرق ينافس الفريق الأخضر، أو «لاعب ضد لاعب» إذا كانت المواجهة بين مشاركين.</p>
                  </section>
                  <section className="session-box" style={{display:"grid",gap:12,border:"1px solid rgba(255,255,255,.12)"}}>
                    <h3>03 · الوقت والجولات والنقاط</h3>
                    <div><label className="field-label" htmlFor="new-paragraph-duration">مدة التحدي بالثواني (اختياري)</label><input id="new-paragraph-duration" className="field" type="number" min="0" max="10000" value={newDuration} onChange={event => setNewDuration(event.target.value)} placeholder="مثال: 30" /><p className="admin-muted">مدة العنصر التي تظهر للمضيف واللاعبين كعداد. مثال: 30 ثانية للتمثيل أو الإجابة السريعة. اتركها فارغة إذا كانت الفقرة بلا مؤقت.</p></div>
                    <div><label className="field-label" htmlFor="new-paragraph-rounds">عدد الجولات (اختياري)</label><input id="new-paragraph-rounds" className="field" type="number" min="0" max="10000" value={newRounds} onChange={event => setNewRounds(event.target.value)} placeholder="مثال: 5" /><p className="admin-muted">الحد الأقصى للعناصر التي تُلعب من الفئة المختارة. مثال: 5 يعني أول خمسة عناصر فقط؛ اتركها فارغة لاستخدام كل العناصر.</p></div>
                    <div><label className="field-label" htmlFor="new-paragraph-points">قيمة النقاط (اختياري)</label><input id="new-paragraph-points" className="field" type="number" min="0" max="10000" value={newPoints} onChange={event => setNewPoints(event.target.value)} placeholder="مثال: 10" /><p className="admin-muted">عدد نقاط الفوز التي تُضاف عند احتساب نتيجة العنصر. مثال: 10 نقاط للإجابة الصحيحة. عند التعادل يحصل الطرفان على القيمة نفسها. القيمة الافتراضية نقطة واحدة.</p></div>
                  </section>
                  <section className="session-box" style={{display:"grid",gap:12,border:"1px solid rgba(255,255,255,.12)"}}>
                    <h3>04 · قوانين الفقرة</h3>
                    <label className="field-label" htmlFor="new-paragraph-rules">القوانين والتعليمات (اختياري)</label>
                    <textarea id="new-paragraph-rules" className="field" rows={6} value={newRules} onChange={event => setNewRules(event.target.value)} placeholder={"مثال:\n1. يبدأ الفريق الأزرق.\n2. لكل فريق 30 ثانية.\n3. الإجابة الصحيحة تمنح 10 نقاط.\n4. تنتهي الجولة بعد خمس محاولات."} />
                    <p className="admin-muted">اكتب القوانين إذا كانت تساعدك على تذكر طريقة اللعبة. مثال: من يبدأ، كيف تُحسب النقاط، ومتى ينتهي الدور. لا تحتاج لكتابة قوانين إذا كانت الفقرة بسيطة.</p>
                  </section>
                  <section className="session-box" style={{display:"grid",gap:12,border:"1px solid rgba(255,255,255,.12)"}}>
                    <h3>05 · أنواع المحتوى التي يمكنك تركيبها</h3>
                    <p className="admin-muted">بعد الحفظ ستفتح إدارة الفقرة. يمكنك إنشاء فئات وإضافة عناصر متعددة من الأنواع التالية:</p>
                    <ul className="admin-muted" style={{margin:0,paddingInlineStart:22}}>
                      <li><b>سؤال:</b> مثال «ما عاصمة السعودية؟» مع إجابة مخفية.</li>
                      <li><b>كلمة:</b> مثال «نخلة» لتحديات التخمين والتمثيل.</li>
                      <li><b>نص:</b> مثال تعليمات أو عبارة تظهر للمضيف واللاعبين.</li>
                      <li><b>صورة:</b> تختار صورة مباشرة من ألبوم الآيفون.</li>
                      <li><b>فيديو:</b> تختار مقطعاً من ألبوم الآيفون ويظهر في العرض.</li>
                    </ul>
                    <p className="admin-muted">تقدر تخلط أكثر من نوع داخل الفئة نفسها، وتضيف فئات كثيرة، وتغيّر المحتوى لاحقاً دون إنشاء الفقرة من جديد. مثال: فئة «أفلام» فيها سؤال عن الفيلم، وصورة بوستر، ومقطع فيديو قصير. هذه الخيارات تضبط المحتوى وطريقة تشغيل الفقرة العامة؛ الألعاب ذات القواعد الخاصة جداً مثل كود نيمز لها محرك لعب مستقل.</p>
                  </section>
                  <div className="admin-section-navigation" style={{position:"sticky",bottom:8,zIndex:2,background:"rgba(20,20,24,.94)",backdropFilter:"blur(12px)",padding:12,borderRadius:16,border:"1px solid rgba(255,255,255,.12)"}}><button type="button" className="secondary" onClick={() => { setShowNewParagraph(false); setEditingParagraphId(null); }}>إلغاء</button><button type="submit" className="primary" disabled={savingParagraph || !newTitle.trim()}>{savingParagraph ? "جارٍ الحفظ..." : editingParagraphId ? "حفظ التعديلات ←" : "إنشاء الفقرة ←"}</button></div>
                </form>
              ) : null}
              {customParagraphs.length ? <div className="admin-paragraph-grid admin-custom-grid">{customParagraphs.map((paragraph, index) => <div className="admin-paragraph-card admin-custom-paragraph-card" key={paragraph.id}><button type="button" className="admin-trash-icon" aria-label={`نقل ${paragraph.title} إلى سلة المحذوفات`} title="نقل إلى سلة المحذوفات" disabled={paragraphActionId === paragraph.id} onClick={() => { if (window.confirm("نقل هذه الفقرة إلى سلة المحذوفات؟ يمكنك استعادتها لاحقاً.")) void changeParagraphStatus(paragraph.id, "archive"); }}>{paragraphActionId === paragraph.id ? "…" : "🗑"}</button><span className="admin-paragraph-number">إضافية {index + 1} · ترتيب {paragraph.position}</span><strong>{paragraph.title}</strong><span className="admin-muted">{paragraph.description || "بدون وصف"}</span><span className="admin-card-open">{paragraph.game_mode === "teams" ? "فرق" : paragraph.game_mode === "individual" ? "أفراد" : "فرق أو أفراد"} · {paragraph.rounds ? paragraph.rounds + " جولات" : "جولات غير محددة"}</span><span className="admin-muted">المحتوى المضاف: {paragraph.contentCount || 0} عنصر</span><Link className="primary" href={"/admin/custom-paragraph/" + paragraph.id}>إدارة الأسئلة والمحتوى ←</Link><details><summary>عرض القوانين</summary><p className="admin-muted" style={{whiteSpace:"pre-wrap"}}>{paragraph.rules}</p></details><button type="button" className="secondary" onClick={() => { setEditingParagraphId(paragraph.id); setNewTitle(paragraph.title || ""); setNewDescription(paragraph.description || ""); setNewRules(paragraph.rules || ""); setNewMode(paragraph.game_mode || "teams"); setNewDuration(paragraph.duration_seconds == null ? "" : String(paragraph.duration_seconds)); setNewRounds(paragraph.rounds == null ? "" : String(paragraph.rounds)); setNewPoints(paragraph.points == null ? "" : String(paragraph.points)); setShowNewParagraph(true);  }}>تعديل الفقرة</button>{editingParagraphId === paragraph.id ? (
                <form className="admin-new-paragraph" onSubmit={createCustomParagraph}>
                  <h2>{editingParagraphId ? "تعديل الفقرة" : "إنشاء فقرة جديدة"}</h2>
                  <label className="field-label" htmlFor="new-paragraph-title">1. اسم الفقرة</label>
                  <input id="new-paragraph-title" className="field" value={newTitle} onChange={event => setNewTitle(event.target.value)} maxLength={80} placeholder="مثال: تحدي الذاكرة" required />
                  <label className="field-label" htmlFor="new-paragraph-description">2. وصف الفقرة</label>
                  <textarea id="new-paragraph-description" className="field" rows={2} value={newDescription} onChange={event => setNewDescription(event.target.value)} placeholder="اشرح فكرة الفقرة باختصار" />
                  <label className="field-label" htmlFor="new-paragraph-mode">3. نظام اللعب</label>
                  <select id="new-paragraph-mode" className="field" value={newMode} onChange={event => setNewMode(event.target.value)}>
                    <option value="teams">فرق ضد فرق</option><option value="individual">لاعب ضد لاعب</option><option value="both">حسب الجولة: فرق أو أفراد</option>
                  </select>
                  <div className="settings-grid">
                    <div><label className="field-label" htmlFor="new-paragraph-duration">4. الوقت بالثواني (اختياري)</label><input id="new-paragraph-duration" className="field" type="number" min="0" value={newDuration} onChange={event => setNewDuration(event.target.value)} placeholder="مثال: 30" /></div>
                    <div><label className="field-label" htmlFor="new-paragraph-rounds">5. عدد الجولات (اختياري)</label><input id="new-paragraph-rounds" className="field" type="number" min="0" value={newRounds} onChange={event => setNewRounds(event.target.value)} placeholder="مثال: 5" /></div>
                    <div><label className="field-label" htmlFor="new-paragraph-points">6. النقاط (اختياري)</label><input id="new-paragraph-points" className="field" type="number" min="0" value={newPoints} onChange={event => setNewPoints(event.target.value)} placeholder="مثال: 10" /></div>
                  </div>
                  <label className="field-label" htmlFor="new-paragraph-rules">7. القوانين الخاصة بالفقرة</label>
                  <textarea id="new-paragraph-rules" className="field" rows={7} value={newRules} onChange={event => setNewRules(event.target.value)} placeholder={"اكتب القوانين بالتفصيل، مثال:\n1. يبدأ الفريق الأول.\n2. لكل فريق محاولتان.\n3. الإجابة الصحيحة تمنح نقطة.\n4. عند التعادل ننتقل لسؤال فاصل."} required />
                  <p className="admin-muted">تُحفظ القوانين كما تكتبها، ويمكننا لاحقاً ربط كل قاعدة بأزرار وخطوات تنفيذ داخل شاشة اللعب.</p>
                  <div className="admin-section-navigation" style={{position:"sticky",bottom:8,zIndex:2,background:"rgba(20,20,24,.94)",backdropFilter:"blur(12px)",padding:12,borderRadius:16,border:"1px solid rgba(255,255,255,.12)"}}><button type="button" className="secondary" onClick={() => { setShowNewParagraph(false); setEditingParagraphId(null); }}>إلغاء</button><button type="submit" className="primary" disabled={savingParagraph || !newTitle.trim() || !newRules.trim()}>{savingParagraph ? "جارٍ الحفظ..." : editingParagraphId ? "حفظ التعديلات ←" : "حفظ الفقرة ←"}</button></div>
                </form>
              ) : null}</div>)}</div> : <p className="admin-muted">لم تضف فقرات جديدة حتى الآن.</p>}
              <section className="admin-trash">
                <div className="admin-custom-head">
                  <div><strong>سلة المحذوفات ({trashParagraphs.length})</strong><p className="admin-muted">الفقرات هنا غير ظاهرة في قائمة اللعبة، ويمكنك استعادتها أو حذفها نهائياً.</p></div>
                  <button type="button" className="secondary" onClick={() => setShowTrash(value => !value)}>{showTrash ? "إخفاء السلة" : "فتح سلة المحذوفات"}</button>
                </div>
                {showTrash ? (trashParagraphs.length ? <div className="admin-paragraph-grid admin-custom-grid">{trashParagraphs.map(paragraph => <div className="admin-paragraph-card" key={paragraph.id}>
                  <span className="admin-paragraph-number">في سلة المحذوفات · ترتيبها السابق {paragraph.position}</span>
                  <strong>{paragraph.title}</strong>
                  <span className="admin-muted">{paragraph.description || "بدون وصف"}</span>
                  <details><summary>عرض القوانين</summary><p className="admin-muted" style={{whiteSpace:"pre-wrap"}}>{paragraph.rules}</p></details>
                  <button type="button" className="secondary" disabled={paragraphActionId === paragraph.id} onClick={() => void changeParagraphStatus(paragraph.id, "restore")}>{paragraphActionId === paragraph.id ? "جارٍ التنفيذ..." : "استعادة الفقرة"}</button>
                  <button type="button" className="secondary" disabled={paragraphActionId === paragraph.id} onClick={() => void permanentlyDeleteParagraph(paragraph.id)}>{paragraphActionId === paragraph.id ? "جارٍ الحذف..." : "حذف نهائي"}</button>
                </div>)}</div> : <p className="admin-muted">سلة المحذوفات فارغة.</p>) : null}
              </section>
            </div>
            <button className="secondary admin-logout" onClick={signOut}>تسجيل الخروج</button>
          </div>
        ) : null}
        {message ? <p className="admin-message">{message}</p> : null}
      </section>
    </main>
  );
}
