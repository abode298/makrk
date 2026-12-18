"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Question = { id: string; prompt: string; imageUrl: string; answer: string; acceptedAnswers: string[] };
type Category = { id: string; name: string; questions: Question[] };
type Content = { categories: Category[] };

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random());
}

export default function ParagraphOneEditor() {
  const [content, setContent] = useState<Content>({ categories: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [questionPrompt, setQuestionPrompt] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imagePreview, setImagePreview] = useState("");
  const [answer, setAnswer] = useState("");
  const [acceptedAnswers, setAcceptedAnswers] = useState("");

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
      const response = await fetch("/api/admin/paragraph-content?paragraph=1", {
        headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تحميل المحتوى.");
      const next = result.content && Array.isArray(result.content.categories) ? result.content : { categories: [] };
      setContent(next);
      setSelectedCategory(current => next.categories.some((category: Category) => category.id === current) ? current : next.categories[0]?.id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء تحميل المحتوى.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (!imageFile) { setImagePreview(""); return; }
    const previewUrl = URL.createObjectURL(imageFile);
    setImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [imageFile]);

  async function save(next: Content) {
    setSaving(true); setError(""); setNotice("");
    try {
      const accessToken = await token();
      if (!accessToken) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
      const response = await fetch("/api/admin/paragraph-content", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ paragraphNumber: 1, content: next })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ التعديلات.");
      setContent(next);
      setNotice("تم حفظ التعديلات بنجاح.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء الحفظ.");
    } finally { setSaving(false); }
  }

  const activeCategory = content.categories.find(category => category.id === selectedCategory);

  function addCategory() {
    const name = categoryName.trim();
    if (!name) return;
    const category = { id: makeId(), name, questions: [] };
    const next = { categories: [...content.categories, category] };
    setCategoryName(""); setSelectedCategory(category.id); void save(next);
  }

  async function addQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeCategory || !answer.trim() || uploadingImage) return;
    let finalImageUrl = imageUrl.trim();
    if (imageFile) {
      setUploadingImage(true); setError(""); setNotice("");
      try {
        const accessToken = await token();
        if (!accessToken) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
        const formData = new FormData();
        formData.append("file", imageFile);
        const uploadResponse = await fetch("/api/admin/upload-image", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: formData });
        const uploadResult = await uploadResponse.json();
        if (!uploadResponse.ok || !uploadResult.url) throw new Error(uploadResult.error || "تعذر رفع الصورة.");
        finalImageUrl = uploadResult.url;
      } catch (err) {
        setError(err instanceof Error ? err.message : "تعذر رفع الصورة.");
        setUploadingImage(false);
        return;
      }
      setUploadingImage(false);
    }
    const question: Question = {
      id: makeId(), prompt: questionPrompt.trim(), imageUrl: finalImageUrl, answer: answer.trim(),
      acceptedAnswers: acceptedAnswers.split("،").map(value => value.trim()).filter(Boolean)
    };
    const next = { categories: content.categories.map(category => category.id === activeCategory.id ? { ...category, questions: [...category.questions, question] } : category) };
    setQuestionPrompt(""); setImageUrl(""); setImageFile(null); setAnswer(""); setAcceptedAnswers("");
    void save(next);
  }

  function deleteQuestion(questionId: string) {
    if (!activeCategory || !window.confirm("هل تريد حذف هذا السؤال؟")) return;
    const next = { categories: content.categories.map(category => category.id === activeCategory.id ? { ...category, questions: category.questions.filter(question => question.id !== questionId) } : category) };
    void save(next);
  }

  function deleteCategory(categoryId: string) {
    if (!window.confirm("حذف الفئة سيحذف جميع الأسئلة الموجودة داخلها. هل تريد المتابعة؟")) return;
    const next = { categories: content.categories.filter(category => category.id !== categoryId) };
    setSelectedCategory(next.categories[0]?.id || "");
    void save(next);
  }

  if (loading) return <p className="admin-muted">جارٍ تحميل أسئلة الفقرة...</p>;

  return <div className="paragraph-content-editor">
    <p className="admin-muted">أضف فئات الفقرة، ثم أضف داخل كل فئة الأسئلة وإجاباتها والصورة المرتبطة بها. احفظ بعد كل إضافة أو حذف.</p>
    {error ? <p className="error-message" role="alert">{error}</p> : null}
    {notice ? <p className="admin-save-state" role="status">{notice}</p> : null}
    <div className="admin-content-add-category">
      <label className="field-label" htmlFor="category-name">1. إضافة فئة جديدة</label>
      <div className="admin-inline-fields">
        <input id="category-name" className="field" value={categoryName} onChange={event => setCategoryName(event.target.value)} placeholder="مثال: شعارات" maxLength={80} />
        <button type="button" className="primary" disabled={saving || !categoryName.trim()} onClick={addCategory}>إضافة الفئة</button>
      </div>
    </div>
    {content.categories.length ? <>
      <label className="field-label" htmlFor="content-category">2. اختر الفئة لإدارة أسئلتها</label>
      <select id="content-category" className="field" value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)}>
        {content.categories.map(category => <option key={category.id} value={category.id}>{category.name} ({category.questions.length} سؤال)</option>)}
      </select>
    </> : <div className="admin-coming-soon"><strong>لا توجد فئات حتى الآن</strong><p>ابدأ بإضافة أول فئة للفقرة.</p></div>}
    {activeCategory ? <>
      <div className="admin-content-category-head">
        <strong>{activeCategory.name}</strong>
        <button type="button" className="secondary" disabled={saving} onClick={() => deleteCategory(activeCategory.id)}>حذف الفئة</button>
      </div>
      <form className="admin-new-paragraph" onSubmit={addQuestion}>
        <h3>3. إضافة سؤال إلى {activeCategory.name}</h3>
        <label className="field-label" htmlFor="question-prompt">نص السؤال أو التلميح (اختياري)</label>
        <textarea id="question-prompt" className="field" rows={2} value={questionPrompt} onChange={event => setQuestionPrompt(event.target.value)} placeholder="اكتب نص السؤال أو اتركه فارغاً إذا كانت الصورة هي السؤال." />
        <label className="field-label" htmlFor="question-image-file">اختيار صورة من الجوال (اختياري)</label>
        <input id="question-image-file" className="field" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => { setImageFile(event.target.files?.[0] || null); setImageUrl(""); }} />
        {imageFile ? <><p className="admin-muted">الصورة المختارة: {imageFile.name}</p>{imagePreview ? <img src={imagePreview} alt="معاينة الصورة المختارة" style={{ maxWidth: "100%", maxHeight: 180, objectFit: "contain", borderRadius: 12 }} /> : null}</> : null}
        <p className="admin-muted">أو أضف رابط صورة:</p>
        <input className="field" type="url" dir="ltr" value={imageUrl} onChange={event => { setImageUrl(event.target.value); if (event.target.value) setImageFile(null); }} placeholder="https://..." />
        <label className="field-label" htmlFor="question-answer">الإجابة الصحيحة</label>
        <input id="question-answer" className="field" value={answer} onChange={event => setAnswer(event.target.value)} maxLength={1000} required placeholder="اكتب الإجابة الصحيحة" />
        <label className="field-label" htmlFor="question-alternatives">إجابات أخرى مقبولة (افصل بينها بفاصلة عربية)</label>
        <input id="question-alternatives" className="field" value={acceptedAnswers} onChange={event => setAcceptedAnswers(event.target.value)} placeholder="مثال: الاسم المختصر، الاسم بالإنجليزية" />
        <button type="submit" className="primary" disabled={saving || uploadingImage || !answer.trim()}>{uploadingImage ? "جارٍ رفع الصورة..." : saving ? "جارٍ الحفظ..." : "إضافة السؤال وحفظه"}</button>
      </form>
      <h3 className="admin-content-list-title">أسئلة الفئة ({activeCategory.questions.length})</h3>
      {activeCategory.questions.length ? <div className="admin-content-question-list">
        {activeCategory.questions.map((question, index) => <article className="admin-content-question" key={question.id}>
          <div className="admin-content-question-top"><strong>السؤال {index + 1}</strong><button type="button" className="secondary" disabled={saving} onClick={() => deleteQuestion(question.id)}>حذف السؤال</button></div>
          {question.prompt ? <p>{question.prompt}</p> : <p className="admin-muted">السؤال يعتمد على الصورة.</p>}
          {question.imageUrl ? <a href={question.imageUrl} target="_blank" rel="noreferrer" className="admin-content-image-link">فتح الصورة ↗</a> : <span className="admin-muted">لا توجد صورة مضافة</span>}
          <p><b>الإجابة:</b> {question.answer}</p>
          {question.acceptedAnswers?.length ? <p className="admin-muted">إجابات مقبولة: {question.acceptedAnswers.join("، ")}</p> : null}
        </article>)}
      </div> : <p className="admin-muted">ما أضفت أسئلة لهذه الفئة بعد.</p>}
    </> : null}
    {saving ? <p className="admin-muted">جارٍ حفظ التغييرات...</p> : null}
  </div>;
}
