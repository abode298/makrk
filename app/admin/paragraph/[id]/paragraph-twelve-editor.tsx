"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";

function splitWords(value: string) {
  return value.split(/[,،؛;\n]+/).map(word => word.trim()).filter(Boolean);
}

export default function ParagraphTwelveEditor() {
  const [raw, setRaw] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const words = useMemo(() => splitWords(raw), [raw]);
  const uniqueWords = useMemo(() => Array.from(new Set(words)), [words]);
  const duplicates = words.length - uniqueWords.length;

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!supabase) throw new Error("إعدادات الاتصال غير مكتملة.");
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error("سجّل الدخول مجدداً.");
        const response = await fetch("/api/admin/paragraph-content?paragraph=12", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر تحميل الكلمات.");
        if (alive) setRaw(Array.isArray(result.content?.words) ? result.content.words.join(", ") : "");
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : "تعذر تحميل الكلمات."); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, []);

  async function save() {
    setSaving(true); setError(""); setNotice("");
    try {
      if (!supabase) throw new Error("إعدادات الاتصال غير مكتملة.");
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("سجّل الدخول مجدداً.");
      const response = await fetch("/api/admin/paragraph-content", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ paragraphNumber: 12, content: { words: uniqueWords } })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ الكلمات.");
      setRaw(uniqueWords.join(", "));
      setNotice(`تم حفظ ${uniqueWords.length} كلمة. ستُستخدم كلمات عشوائية منها في كل مباراة.`);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ الكلمات."); }
    finally { setSaving(false); }
  }

  if (loading) return <p className="admin-muted">جارٍ تحميل كلمات كود نيمز...</p>;
  return <div className="paragraph-content-editor" dir="rtl">
    <div className="session-box" style={{ display: "grid", gap: 12 }}>
      <div><strong>مكتبة كلمات كود نيمز</strong><p className="admin-muted">اكتب الكلمات في خانة واحدة، وافصل بينها بفاصلة. يمكنك أيضاً وضع كل كلمة في سطر مستقل. النظام يفصلها تلقائياً ويحذف الفراغات والتكرارات.</p></div>
      <label className="field-label" htmlFor="codenames-words">الكلمات</label>
      <textarea id="codenames-words" className="field" rows={9} value={raw} onChange={e => setRaw(e.target.value)} placeholder="بحر، شمس، قمر، مدرسة، مفتاح، طائرة، حصان، ساعة..." />
      <div className="settings-grid">
        <div><strong>{words.length}</strong><p className="admin-muted">كلمة مدخلة</p></div>
        <div><strong>{uniqueWords.length}</strong><p className="admin-muted">كلمة فريدة</p></div>
        <div><strong>{duplicates}</strong><p className="admin-muted">تكرار سيتم تجاهله</p></div>
      </div>
      <div className="admin-muted">مثال: «بحر، شمس، قمر» تتحول تلقائياً إلى ثلاث كلمات منفصلة. تحتاج اللعبة إلى 25 كلمة فريدة على الأقل لبدء الجولة.</div>
      {uniqueWords.length > 0 ? <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>{uniqueWords.slice(0, 60).map((word, i) => <span key={word + i} className="admin-paragraph-number" style={{ padding: "7px 10px" }}>{word}</span>)}{uniqueWords.length > 60 ? <span className="admin-muted">+ {uniqueWords.length - 60} كلمة أخرى</span> : null}</div> : null}
      <button type="button" className="primary" disabled={saving || uniqueWords.length === 0} onClick={() => void save()}>{saving ? "جارٍ الحفظ..." : "حفظ الكلمات ←"}</button>
    </div>
    {error ? <p className="error-message" role="alert">{error}</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
  </div>;
}
