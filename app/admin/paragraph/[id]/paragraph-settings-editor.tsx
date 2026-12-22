"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Field = { key: string; label: string; unit: string; min: number; max: number; step?: number; fallback: number; help?: string };
const configs: Record<number, Field[]> = {
  1: [{ key: "teamSeconds", label: "وقت الفريق", unit: "ثانية", min: 10, max: 600, fallback: 40 }],
  2: [
    { key: "startingPoints", label: "رصيد بداية السؤال", unit: "نقطة", min: 1, max: 1000, fallback: 70 },
    { key: "hintCost", label: "خصم كشف التلميح", unit: "نقطة", min: 0, max: 1000, fallback: 10 },
    { key: "attempts", label: "عدد المحاولات", unit: "محاولات", min: 1, max: 10, fallback: 3 }
  ],
  4: [
    { key: "clueSeconds", label: "وقت كتابة التلميح", unit: "ثانية", min: 5, max: 300, fallback: 30 },
    { key: "guessSeconds", label: "وقت التخمين", unit: "ثانية", min: 5, max: 300, fallback: 30 }
  ],
  5: [{ key: "turnSeconds", label: "وقت دور اللاعب", unit: "ثانية", min: 10, max: 300, fallback: 50 }],
  7: [
    { key: "answerSeconds", label: "وقت الإجابة", unit: "ثانية", min: 10, max: 300, fallback: 60 },
    { key: "pointsPerQuestion", label: "نقاط السؤال الصحيح", unit: "نقطة", min: 0, max: 100, fallback: 1 }
  ],
  9: [{ key: "pointsPerQuestion", label: "نقاط السؤال للفريق الأقرب", unit: "نقطة", min: 0, max: 100, fallback: 1 }],
  11: [
    { key: "normalSeconds", label: "وقت اللعب العادي", unit: "ثانية", min: 5, max: 300, fallback: 60 },
    { key: "riskSeconds", label: "وقت المخاطرة", unit: "ثانية", min: 5, max: 120, fallback: 20 },
    { key: "normalPoints", label: "نقاط النجاح العادي", unit: "نقطة", min: 0, max: 100, fallback: 1 },
    { key: "riskPoints", label: "نقاط نجاح المخاطرة / خسارة الخصم", unit: "نقطة", min: 0, max: 100, fallback: 2 }
  ]
};
const notes: Record<number, string> = {
  3: "مدة التحدي تُضبط لكل سؤال مزاد من محرر المحتوى، وعدد المزادات ثابت على خمسة حسب قواعد الفقرة.",
  8: "رصيد التوزيع ثابت على 10 نقاط مشتركة للفريق، ولا نغيّره حتى تبقى قاعدة الفقرة كما اعتمدتها.",
  6: "نقاط كل جولة تُضبط من محرر محتوى الفقرة بجانب الجواب النهائي. عدد الجولات ثلاث.",
  10: "آلية الفقرة ثابتة: ثلاثة أسئلة، خمسة خيارات، أربع حصص بنسبة 25% لكل حصة. لا نغيّر هذه القواعد من هنا."
};

export default function ParagraphSettingsEditor({ paragraph }: { paragraph: number }) {
  const fields = useMemo(() => configs[paragraph] || [], [paragraph]);
  const [values, setValues] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function token() {
    if (!supabase) throw new Error("إعدادات الاتصال غير مكتملة.");
    const { data } = await supabase.auth.getSession();
    if (!data.session?.access_token) throw new Error("سجّل الدخول مجدداً.");
    return data.session.access_token;
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const access = await token();
        const response = await fetch(`/api/admin/paragraph-content?paragraph=${paragraph}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر تحميل الإعدادات.");
        const saved = result.content?.settings && typeof result.content.settings === "object" ? result.content.settings : {};
        if (alive) setValues(Object.fromEntries(fields.map(field => {
          const legacyValue = paragraph === 2
            ? field.key === "hintCost" ? saved.revealCost : field.key === "attempts" ? saved.maxAnswers : undefined
            : undefined;
          const rawValue = saved[field.key] ?? legacyValue;
          return [field.key, Number.isFinite(Number(rawValue)) && rawValue !== undefined ? Number(rawValue) : field.fallback];
        })));
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : "تعذر تحميل الإعدادات."); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [paragraph, fields]);

  async function save() {
    setSaving(true); setError(""); setNotice("");
    try {
      const access = await token();
      const getResponse = await fetch(`/api/admin/paragraph-content?paragraph=${paragraph}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
      const current = await getResponse.json();
      if (!getResponse.ok) throw new Error(current.error || "تعذر تحميل محتوى الفقرة.");
      const content = current.content && typeof current.content === "object" ? current.content : {};
      const response = await fetch("/api/admin/paragraph-content", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` },
        body: JSON.stringify({ paragraphNumber: paragraph, content: { ...content, settings: values } })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ الإعدادات.");
      setNotice("تم حفظ الإعدادات. ستُطبّق على الفقرة عند بدء جولة جديدة.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ الإعدادات."); }
    finally { setSaving(false); }
  }

  if (loading) return <p className="admin-muted">جارٍ تحميل إعدادات الفقرة...</p>;
  return <div className="paragraph-content-editor">
    <p className="admin-muted">القيم المعروضة هي القيم الافتراضية الحالية للعبة. غيّر ما تريد ثم احفظ؛ لا تؤثر التعديلات على جولة بدأت بالفعل.</p>
    {fields.length ? <div className="session-box" style={{ display: "grid", gap: 14 }}>
      {fields.map(field => <label key={field.key} className="field-label">
        {field.label} ({field.unit})
        <input className="field" type="number" min={field.min} max={field.max} step={field.step || 1} value={values[field.key] ?? field.fallback}
          onChange={event => setValues(old => ({ ...old, [field.key]: event.target.value === "" ? field.fallback : Number(event.target.value) }))} />
        {field.help ? <small className="admin-muted">{field.help}</small> : null}
      </label>)}
      <button type="button" className="primary" disabled={saving} onClick={() => void save()}>{saving ? "جارٍ الحفظ..." : "حفظ إعدادات الفقرة ←"}</button>
    </div> : null}
    {notes[paragraph] ? <div className="session-box" style={{ marginTop: 14 }}><strong>إعدادات مرتبطة بالمحتوى</strong><p className="admin-muted">{notes[paragraph]}</p></div> : null}
    {error ? <p className="error-message" role="alert">{error}</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
  </div>;
}
