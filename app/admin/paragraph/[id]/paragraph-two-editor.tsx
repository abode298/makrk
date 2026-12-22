"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Puzzle = { id: string; prompt: string; answer: string; imageUrl: string; hints: string[] };
type Category = { id: string; name: string; questions: Puzzle[] };
type Data = { settings: { startingPoints: number; hintCost: number; attempts: number }; categories: Category[] };

const defaults: Data = { settings: { startingPoints: 70, hintCost: 10, attempts: 3 }, categories: [] };
const makeId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random());

export default function ParagraphTwoEditor() {
  const [data, setData] = useState<Data>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [editingCategory, setEditingCategory] = useState(false);
  const [editCategoryName, setEditCategoryName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [answer, setAnswer] = useState("");
  const [hints, setHints] = useState<string[]>(["", "", "", "", "", ""]);
  const [editingId, setEditingId] = useState("");
  const [editPrompt, setEditPrompt] = useState("");
  const [editAnswer, setEditAnswer] = useState("");
  const [editHints, setEditHints] = useState<string[]>(["", "", "", "", "", ""]);

  async function getToken() {
    if (!supabase) throw new Error("إعدادات الاتصال غير مكتملة.");
    const { data } = await supabase.auth.getSession();
    if (!data.session?.access_token) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
    return data.session.access_token;
  }

  async function load() {
    setLoading(true); setError("");
    try {
      const accessToken = await getToken();
      const response = await fetch("/api/admin/paragraph-content?paragraph=2", { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تحميل محتوى الفقرة.");
      const raw = result.content || {};
      const categories = Array.isArray(raw.categories) ? raw.categories.map((c: any) => ({
        id: c.id || makeId(), name: c.name || "", questions: Array.isArray(c.questions) ? c.questions.map((q: any) => ({
          id: q.id || makeId(), prompt: q.prompt || "", answer: q.answer || "", imageUrl: q.imageUrl || "",
          hints: Array.isArray(q.hints) ? Array.from({ length: 6 }, (_, i) => q.hints[i] || "") : ["", "", "", "", "", ""]
        })) : []
      })) : [];
      setData({
        settings: {
          startingPoints: Number(raw.settings?.startingPoints ?? 70),
          hintCost: Number(raw.settings?.hintCost ?? raw.settings?.revealCost ?? 10),
          attempts: Number(raw.settings?.attempts ?? raw.settings?.maxAnswers ?? 3)
        }, categories
      });
      setSelectedId((current) => categories.some((c: Category) => c.id === current) ? current : categories[0]?.id || "");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل المحتوى."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function save(next: Data) {
    setSaving(true); setError(""); setNotice("");
    try {
      const accessToken = await getToken();
      const response = await fetch("/api/admin/paragraph-content", {
        method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ paragraphNumber: 2, content: next })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ التعديلات.");
      setData(next); setNotice("تم حفظ التعديلات بنجاح."); return true;
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر الحفظ."); return false; }
    finally { setSaving(false); }
  }

  const active = data.categories.find(c => c.id === selectedId);
  async function updateSettings(key: keyof Data["settings"], value: number) {
    await save({ ...data, settings: { ...data.settings, [key]: value } });
  }
  async function addCategory() {
    const name = categoryName.trim(); if (!name) return;
    const category = { id: makeId(), name, questions: [] };
    const next = { ...data, categories: [...data.categories, category] };
    setCategoryName(""); setSelectedId(category.id); await save(next);
  }
  async function saveCategory() {
    if (!active || !editCategoryName.trim()) return;
    const ok = await save({ ...data, categories: data.categories.map(c => c.id === active.id ? { ...c, name: editCategoryName.trim() } : c) });
    if (ok) setEditingCategory(false);
  }
  async function addPuzzle(e: React.FormEvent) {
    e.preventDefault(); if (!active || active.questions.length >= 6 || !prompt.trim() || !answer.trim() || hints.some(h => !h.trim())) return;
    const puzzle: Puzzle = { id: makeId(), prompt: prompt.trim(), answer: answer.trim(), imageUrl: "", hints: hints.map(h => h.trim()) };
    const ok = await save({ ...data, categories: data.categories.map(c => c.id === active.id ? { ...c, questions: [...c.questions, puzzle] } : c) });
    if (ok) { setPrompt(""); setAnswer(""); setHints(["", "", "", "", "", ""]); }
  }
  function beginEdit(q: Puzzle) { setEditingId(q.id); setEditPrompt(q.prompt); setEditAnswer(q.answer); setEditHints([...q.hints]); }
  async function savePuzzle(id: string) {
    if (!active || !editPrompt.trim() || !editAnswer.trim() || editHints.some(h => !h.trim())) return;
    const ok = await save({ ...data, categories: data.categories.map(c => c.id === active.id ? { ...c, questions: c.questions.map(q => q.id === id ? { ...q, prompt: editPrompt.trim(), answer: editAnswer.trim(), hints: editHints.map(h => h.trim()) } : q) } : c) });
    if (ok) setEditingId("");
  }
  async function deletePuzzle(id: string) {
    if (!active || !window.confirm("حذف هذا السؤال؟")) return;
    await save({ ...data, categories: data.categories.map(c => c.id === active.id ? { ...c, questions: c.questions.filter(q => q.id !== id) } : c) });
  }
  async function deleteCategory() {
    if (!active || !window.confirm("حذف الفئة وجميع أسئلتها؟")) return;
    const categories = data.categories.filter(c => c.id !== active.id);
    setSelectedId(categories[0]?.id || ""); await save({ ...data, categories });
  }
  if (loading) return <p className="admin-muted">جارٍ تحميل محتوى «اكشط وأخسر»...</p>;

  return <div className="paragraph-content-editor">
    <p className="admin-muted">إدارة فئات «اكشط وأخسر». أضف لكل سؤال ستة تلميحات تُكشف بالتتابع أثناء اللعب.</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    {notice && <p className="admin-save-state" role="status">{notice}</p>}
    <h3>إعدادات الفقرة</h3>
    <div className="settings-grid">
      <label className="field-label">الرصيد عند البداية<input className="field" type="number" min="1" max="1000" value={data.settings.startingPoints} onChange={e => setData(d => ({ ...d, settings: { ...d.settings, startingPoints: Number(e.target.value) } }))} onBlur={() => void updateSettings("startingPoints", data.settings.startingPoints)} /></label>
      <label className="field-label">خصم كل تلميح<input className="field" type="number" min="0" max="1000" value={data.settings.hintCost} onChange={e => setData(d => ({ ...d, settings: { ...d.settings, hintCost: Number(e.target.value) } }))} onBlur={() => void updateSettings("hintCost", data.settings.hintCost)} /></label>
      <label className="field-label">عدد الإجابات<input className="field" type="number" min="1" max="10" value={data.settings.attempts} onChange={e => setData(d => ({ ...d, settings: { ...d.settings, attempts: Number(e.target.value) } }))} onBlur={() => void updateSettings("attempts", data.settings.attempts)} /></label>
    </div>
    <div className="admin-content-add-category">
      <label className="field-label">إضافة فئة جديدة</label>
      <div className="admin-inline-fields"><input className="field" value={categoryName} onChange={e => setCategoryName(e.target.value)} placeholder="اسم الفئة" maxLength={80} /><button className="primary" type="button" disabled={saving || !categoryName.trim()} onClick={() => void addCategory()}>إضافة الفئة</button></div>
    </div>
    {data.categories.length > 0 ? <>
      <label className="field-label">اختر الفئة</label>
      <select className="field" value={selectedId} onChange={e => setSelectedId(e.target.value)}>{data.categories.map(c => <option key={c.id} value={c.id}>{c.name} ({c.questions.length})</option>)}</select>
    </> : <p className="admin-muted">لا توجد فئات حتى الآن.</p>}
    {active && <>
      <div className="admin-content-category-head">
        {editingCategory ? <div className="admin-inline-fields"><input className="field" value={editCategoryName} onChange={e => setEditCategoryName(e.target.value)} /><button className="primary" type="button" disabled={saving || !editCategoryName.trim()} onClick={() => void saveCategory()}>حفظ الاسم</button><button className="secondary" type="button" onClick={() => setEditingCategory(false)}>إلغاء</button></div> : <><strong>{active.name}</strong><button className="secondary" type="button" onClick={() => { setEditCategoryName(active.name); setEditingCategory(true); }}>تعديل الفئة</button></>}
        <button className="secondary" type="button" disabled={saving} onClick={() => void deleteCategory()}>حذف الفئة</button>
      </div>
      <form className="admin-new-paragraph" onSubmit={addPuzzle}>
        <h3>إضافة سؤال / تحدٍ ({active.questions.length} من 6)</h3>
        <label className="field-label">نص السؤال أو عنوان التحدي<input className="field" value={prompt} onChange={e => setPrompt(e.target.value)} maxLength={1000} required /></label>
        {hints.map((hint, i) => <label className="field-label" key={i}>التلميح {i + 1}<textarea className="field" rows={2} value={hint} onChange={e => setHints(current => current.map((v, n) => n === i ? e.target.value : v))} maxLength={500} required /></label>)}
        <label className="field-label">الإجابة الصحيحة<input className="field" value={answer} onChange={e => setAnswer(e.target.value)} maxLength={1000} required /></label>
        <button className="primary" type="submit" disabled={saving || active.questions.length >= 6 || !prompt.trim() || !answer.trim() || hints.some(h => !h.trim())}>{saving ? "جارٍ الحفظ..." : "إضافة السؤال وحفظه"}</button>
      </form>
      <h3 className="admin-content-list-title">أسئلة الفئة ({active.questions.length})</h3>
      {active.questions.map((q, i) => <article className="admin-content-question" key={q.id}>
        <div className="admin-content-question-top"><strong>السؤال {i + 1}</strong><div className="admin-inline-fields"><button className="secondary" type="button" disabled={saving} onClick={() => editingId === q.id ? setEditingId("") : beginEdit(q)}>{editingId === q.id ? "إلغاء التعديل" : "تعديل السؤال"}</button><button className="secondary" type="button" disabled={saving} onClick={() => void deletePuzzle(q.id)}>حذف السؤال</button></div></div>
        {editingId === q.id ? <div className="admin-new-paragraph">
          <label className="field-label">السؤال<input className="field" value={editPrompt} onChange={e => setEditPrompt(e.target.value)} /></label>
          {editHints.map((hint, n) => <label className="field-label" key={n}>التلميح {n + 1}<textarea className="field" rows={2} value={hint} onChange={e => setEditHints(current => current.map((v, j) => j === n ? e.target.value : v))} /></label>)}
          <label className="field-label">الإجابة<input className="field" value={editAnswer} onChange={e => setEditAnswer(e.target.value)} /></label>
          <button className="primary" type="button" disabled={saving || !editPrompt.trim() || !editAnswer.trim() || editHints.some(h => !h.trim())} onClick={() => void savePuzzle(q.id)}>حفظ تعديل السؤال</button>
        </div> : <><p>{q.prompt}</p><p><b>الإجابة:</b> {q.answer}</p><ol>{q.hints.map((h, n) => <li key={n}>{h}</li>)}</ol></>}
      </article>)}
    </>}
    {saving && <p className="admin-muted">جارٍ الحفظ...</p>}
  </div>;
}
