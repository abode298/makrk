"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type WordItem = { id: string; prompt?: string; imageUrl?: string; answer: string; acceptedAnswers?: string[] };
type Category = { id: string; name: string; questions: WordItem[] };
type Content = { categories: Category[]; settings?: { turnSeconds?: number } };

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random());
}

export default function ParagraphFiveEditor() {
  const [content, setContent] = useState<Content>({ categories: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [words, setWords] = useState<string[]>(["", "", "", "", ""]);

  async function token() {
    if (!supabase) throw new Error("إعدادات الاتصال غير مكتملة. تحقق من إعدادات Supabase.");
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || "";
  }

  async function load() {
    setLoading(true); setError("");
    try {
      const accessToken = await token();
      if (!accessToken) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
      const response = await fetch("/api/admin/paragraph-content?paragraph=5", {
        headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تحميل المحتوى.");
      const next: Content = result.content && Array.isArray(result.content.categories) ? result.content : { categories: [] };
      setContent(next);
      const first = next.categories[0];
      setSelectedCategory(first?.id || "");
      setWords(Array.from({ length: 5 }, (_, i) => String(first?.questions?.[i]?.answer || first?.questions?.[i]?.prompt || "")));
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء تحميل المحتوى.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  const activeCategory = content.categories.find(category => category.id === selectedCategory);

  useEffect(() => {
    setWords(Array.from({ length: 5 }, (_, i) => String(activeCategory?.questions?.[i]?.answer || activeCategory?.questions?.[i]?.prompt || "")));
  }, [selectedCategory, content.categories]);

  async function save(next: Content) {
    setSaving(true); setError(""); setNotice("");
    try {
      const accessToken = await token();
      if (!accessToken) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
      const response = await fetch("/api/admin/paragraph-content", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ paragraphNumber: 5, content: next })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ التعديلات.");
      setContent(next);
      setNotice("تم حفظ التعديلات بنجاح.");
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء الحفظ.");
      return false;
    } finally { setSaving(false); }
  }

  async function addCategory() {
    const name = categoryName.trim();
    if (!name) return;
    const category = { id: makeId(), name, questions: [] as WordItem[] };
    const next = { ...content, categories: [...content.categories, category] };
    const saved = await save(next);
    if (saved) { setCategoryName(""); setSelectedCategory(category.id); setWords(["", "", "", "", ""]); }
  }

  async function saveWords() {
    if (!activeCategory) return;
    const cleaned = words.map(word => word.trim());
    if (cleaned.some(word => !word)) {
      setError("اكتب الكلمات الخمس كلها قبل الحفظ.");
      setNotice("");
      return;
    }
    const questions = cleaned.map((answer, index) => ({
      id: activeCategory.questions[index]?.id || makeId(),
      prompt: "",
      imageUrl: "",
      answer,
      acceptedAnswers: []
    }));
    const next = {
      ...content,
      categories: content.categories.map(category => category.id === activeCategory.id ? { ...category, questions } : category)
    };
    await save(next);
  }

  async function renameCategory(name: string) {
    if (!activeCategory || !name.trim()) return;
    const next = { ...content, categories: content.categories.map(category => category.id === activeCategory.id ? { ...category, name: name.trim() } : category) };
    await save(next);
  }

  async function deleteCategory() {
    if (!activeCategory || !window.confirm("حذف الفئة سيحذف كلماتها الخمس. هل تريد المتابعة؟")) return;
    const categories = content.categories.filter(category => category.id !== activeCategory.id);
    const next = { ...content, categories };
    const saved = await save(next);
    if (saved) setSelectedCategory(categories[0]?.id || "");
  }

  if (loading) return <p className="admin-muted">جارٍ تحميل كلمات الأوسكاري...</p>;

  return <div className="paragraph-content-editor">
    <p className="admin-muted">أضف فئة، ثم اكتب خمس كلمات منفصلة. كل لاعب يمثل الكلمات بالتتابع خلال وقته. لا توجد أسئلة أو تلميحات أو صور في هذه الفقرة.</p>
    {error ? <p className="error-message" role="alert">{error}</p> : null}
    {notice ? <p className="admin-save-state" role="status">{notice}</p> : null}

    <section className="admin-content-add-category">
      <label className="field-label" htmlFor="oscary-category-name">إضافة فئة جديدة</label>
      <div className="admin-inline-fields">
        <input id="oscary-category-name" className="field" value={categoryName} onChange={event => setCategoryName(event.target.value)} placeholder="مثال: حيوانات" maxLength={80} />
        <button type="button" className="primary" disabled={saving || !categoryName.trim()} onClick={() => void addCategory()}>إضافة الفئة</button>
      </div>
    </section>

    {content.categories.length ? <>
      <label className="field-label" htmlFor="oscary-category-select">الفئات ({content.categories.length})</label>
      <select id="oscary-category-select" className="field" value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)}>
        {content.categories.map(category => <option key={category.id} value={category.id}>{category.name} · {category.questions.length}/5 كلمات</option>)}
      </select>
    </> : <div className="admin-coming-soon"><strong>لا توجد فئات بعد</strong><p>أضف أول فئة، ثم أدخل كلماتها الخمس.</p></div>}

    {activeCategory ? <>
      <div className="admin-content-category-head">
        <input className="field" aria-label="اسم الفئة" value={activeCategory.name} maxLength={80} onChange={event => setContent(old => ({ ...old, categories: old.categories.map(category => category.id === activeCategory.id ? { ...category, name: event.target.value } : category) }))} />
        <button type="button" className="secondary" disabled={saving} onClick={() => void renameCategory(activeCategory.name)}>حفظ الاسم</button>
        <button type="button" className="secondary" disabled={saving} onClick={() => void deleteCategory()}>حذف الفئة</button>
      </div>
      <form className="admin-new-paragraph" onSubmit={event => { event.preventDefault(); void saveWords(); }}>
        <h3>كلمات الفئة — خمس كلمات بالضبط</h3>
        {words.map((word, index) => <div key={index}>
          <label className="field-label" htmlFor={`oscary-word-${index}`}>الكلمة {index + 1}</label>
          <input id={`oscary-word-${index}`} className="field" value={word} maxLength={100} onChange={event => setWords(old => old.map((value, i) => i === index ? event.target.value : value))} placeholder={`اكتب الكلمة رقم ${index + 1}`} />
        </div>)}
        <button type="submit" className="primary" disabled={saving || words.some(word => !word.trim())}>{saving ? "جارٍ الحفظ..." : "حفظ الكلمات الخمس"}</button>
      </form>
    </> : null}
    <p className="admin-muted">وقت كل لاعب: 50 ثانية. تُختار فئة واحدة عشوائياً عند بدء الفقرة، وتُخلط الكلمات للاعبين.</p>
  </div>;
}
