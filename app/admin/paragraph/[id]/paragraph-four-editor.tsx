"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type WordItem = { id: string; prompt: string; answer: string; imageUrl: string; timeLimit: number };
type Category = { id: string; name: string; questions: WordItem[] };
type Data = { categories: Category[] };

const makeId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random());
const makeWord = (): WordItem => ({ id: makeId(), prompt: "", answer: "", imageUrl: "", timeLimit: 30 });
const makeCategory = (index: number): Category => ({ id: makeId(), name: `الفئة ${index + 1}`, questions: [] });

function normalizeCategory(item: any, index: number): Category {
  const questions = Array.isArray(item?.questions) ? item.questions : [];
  return {
    id: typeof item?.id === "string" ? item.id : makeId(),
    name: typeof item?.name === "string" && item.name.trim() ? item.name : `الفئة ${index + 1}`,
    questions: questions.map((question: any) => ({
      id: typeof question?.id === "string" ? question.id : makeId(),
      prompt: typeof question?.prompt === "string" ? question.prompt : "",
      answer: typeof question?.answer === "string" ? question.answer : (typeof question?.prompt === "string" ? question.prompt : ""),
      imageUrl: typeof question?.imageUrl === "string" ? question.imageUrl : "",
      timeLimit: 30
    }))
  };
}

export default function ParagraphFourEditor() {
  const [data, setData] = useState<Data>({ categories: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);

  async function getToken() {
    if (!supabase) throw new Error("إعدادات الاتصال غير مكتملة.");
    const { data } = await supabase.auth.getSession();
    if (!data.session?.access_token) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
    return data.session.access_token;
  }

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true); setError("");
      try {
        const accessToken = await getToken();
        const response = await fetch("/api/admin/paragraph-content?paragraph=4", {
          headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر تحميل محتوى الفقرة.");
        const categories = Array.isArray(result.content?.categories) ? result.content.categories.map(normalizeCategory) : [];
        if (alive) setData({ categories });
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "تعذر تحميل المحتوى.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => { alive = false; };
  }, []);

  function updateCategory(categoryId: string, updater: (category: Category) => Category) {
    setData((current) => ({ categories: current.categories.map((category) => category.id === categoryId ? updater(category) : category) }));
  }

  function updateWord(categoryId: string, wordId: string, value: string) {
    updateCategory(categoryId, (category) => ({
      ...category,
      questions: category.questions.map((word) => word.id === wordId ? { ...word, prompt: value, answer: value } : word)
    }));
  }

  async function save() {
    setSaving(true); setError(""); setNotice("");
    try {
      const accessToken = await getToken();
      const categories = data.categories.map((category) => ({
        id: category.id,
        name: category.name.trim(),
        questions: category.questions.map((word) => ({
          id: word.id, prompt: word.prompt.trim(), answer: word.prompt.trim(), imageUrl: "", timeLimit: 30
        }))
      }));
      if (categories.some((category) => !category.name || category.questions.some((word) => !word.prompt))) {
        throw new Error("اكتب اسم كل فئة والكلمات السرية أو احذف الحقول الفارغة.");
      }
      const response = await fetch("/api/admin/paragraph-content", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ paragraphNumber: 4, content: { categories } })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ التعديلات.");
      setNotice("تم حفظ الفئات والكلمات السرية بنجاح.");
      setEditingCategoryId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر الحفظ.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="admin-coming-soon"><p>جارٍ تحميل الفئات والكلمات...</p></div>;

  return (
    <div className="admin-editor">
      <div className="admin-editor-toolbar">
        <div><strong>إدارة فئات الشفرة</strong><p className="admin-muted">أضف الكلمات السرية التي سيحاول كل فريق إيصالها لزميله بالتلميح.</p></div>
        <button type="button" className="secondary" onClick={() => {
          const category = makeCategory(data.categories.length);
          setData((current) => ({ categories: [...current.categories, category] }));
          setEditingCategoryId(category.id);
        }}>＋ إضافة فئة</button>
      </div>

      <div className="admin-coming-soon" style={{ marginBottom: 16 }}>
        <strong>قواعد التلميح المعتمدة</strong>
        <p>لكل تلميح 30 ثانية تشمل الكتابة والتعديل. يرى المضيف الكتابة مباشرة، ولا تظهر له أزرار القبول والرفض إلا بعد ضغط اللاعب على إرسال. عند الرفض يعود التلميح للاعب ليعدّله ضمن الوقت المتبقي.</p>
      </div>

      {data.categories.length === 0 ? <div className="admin-coming-soon"><p>ما أضفت أي فئات بعد. ابدأ بإضافة أول فئة.</p></div> : data.categories.map((category, index) => {
        const editing = editingCategoryId === category.id;
        return (
          <section key={category.id} className="admin-editor-card" style={{ marginBottom: 12 }}>
            <div className="admin-editor-toolbar">
              <div><strong>{category.name || `الفئة ${index + 1}`}</strong><p className="admin-muted">{category.questions.length} من 5 كلمات سرية</p></div>
              <div className="admin-editor-actions">
                <button type="button" className="secondary" onClick={() => setEditingCategoryId(editing ? null : category.id)}>{editing ? "إغلاق" : "تعديل"}</button>
                <button type="button" className="danger" onClick={() => {
                  if (!window.confirm("هل تريد حذف هذه الفئة وكل كلماتها؟")) return;
                  setData((current) => ({ categories: current.categories.filter((item) => item.id !== category.id) }));
                  if (editingCategoryId === category.id) setEditingCategoryId(null);
                }}>حذف</button>
              </div>
            </div>
            {editing && <div className="admin-editor-fields">
              <label className="admin-field"><span>اسم الفئة</span><input value={category.name} onChange={(event) => updateCategory(category.id, (item) => ({ ...item, name: event.target.value }))} placeholder="مثال: أشياء يومية" /></label>
              <div className="admin-editor-toolbar"><strong>الكلمات السرية</strong><button type="button" className="secondary" disabled={category.questions.length >= 5} onClick={() => updateCategory(category.id, (item) => ({ ...item, questions: [...item.questions, makeWord()] }))}>＋ إضافة كلمة</button></div>
              {category.questions.length === 0 && <p className="admin-muted">أضف الكلمات التي ستظهر للاعبين المختارين.</p>}
              {category.questions.map((word, wordIndex) => <div key={word.id} className="admin-editor-row" style={{ display: "flex", gap: 10, alignItems: "end", marginBottom: 10 }}>
                <label className="admin-field" style={{ flex: 1 }}><span>الكلمة السرية {wordIndex + 1}</span><input value={word.prompt} onChange={(event) => updateWord(category.id, word.id, event.target.value)} placeholder="اكتب الكلمة أو العبارة السرية" /></label>
                <button type="button" className="danger" onClick={() => updateCategory(category.id, (item) => ({ ...item, questions: item.questions.filter((entry) => entry.id !== word.id) }))}>حذف</button>
              </div>)}
            </div>}
          </section>
        );
      })}

      {error && <p role="alert" className="admin-error">{error}</p>}
      {notice && <p role="status" className="admin-success">{notice}</p>}
      <div className="admin-editor-footer"><button type="button" className="primary" disabled={saving} onClick={() => void save()}>{saving ? "جارٍ الحفظ..." : "حفظ التعديلات"}</button></div>
    </div>
  );
}
