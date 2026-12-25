"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Picture = { id: string; imageUrl: string; prompt?: string; answer?: string; acceptedAnswers?: string[] };
type Category = { id: string; name: string; questions: Picture[] };
type Content = { categories: Category[] };

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random());
}

export default function ParagraphOneEditor() {
  const [content, setContent] = useState<Content>({ categories: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [editCategoryName, setEditCategoryName] = useState("");
  const [editingCategory, setEditingCategory] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imageUrl, setImageUrl] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);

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
      const response = await fetch("/api/admin/paragraph-content?paragraph=1", { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تحميل المحتوى.");
      const next = result.content && Array.isArray(result.content.categories) ? result.content : { categories: [] };
      setContent(next);
      setSelectedCategory((current: string) => next.categories.some((category: Category) => category.id === current) ? current : next.categories[0]?.id || "");
    } catch (err) { setError(err instanceof Error ? err.message : "حدث خطأ أثناء تحميل المحتوى."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);
  async function save(next: Content) {
    setSaving(true); setError(""); setNotice("");
    try {
      const accessToken = await token();
      if (!accessToken) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
      const response = await fetch("/api/admin/paragraph-content", {
        method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ paragraphNumber: 1, content: next })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ التعديلات.");
      setContent(next); setNotice("تم حفظ التعديلات بنجاح."); return true;
    } catch (err) { setError(err instanceof Error ? err.message : "حدث خطأ أثناء الحفظ."); return false; }
    finally { setSaving(false); }
  }

  const active = content.categories.find(category => category.id === selectedCategory);
  const imageCount = (category: Category) => category.questions.filter(item => Boolean(item.imageUrl)).length;

  function addCategory() {
    const name = categoryName.trim(); if (!name) return;
    const category = { id: makeId(), name, questions: [] as Picture[] };
    setCategoryName(""); setSelectedCategory(category.id);
    void save({ categories: [...content.categories, category] });
  }

  async function upload(file: File) {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(file.type) || file.size <= 0 || file.size > 5 * 1024 * 1024)
      throw new Error("اختر صورة JPG أو PNG أو WEBP أو GIF بحجم لا يتجاوز 5 ميجابايت.");
    const accessToken = await token();
    if (!accessToken) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
    const form = new FormData(); form.append("file", file);
    const response = await fetch("/api/admin/upload-image", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: form });
    const result = await response.json();
    if (!response.ok || !result.url) throw new Error(result.error || "تعذر رفع الصورة.");
    return String(result.url);
  }

  async function addPicture(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || (!imageFiles.length && !imageUrl.trim()) || uploading) return;
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (imageFiles.some(file => !allowed.includes(file.type) || file.size <= 0 || file.size > 5 * 1024 * 1024)) {
      setError("تأكد أن كل الصور بصيغة JPG أو PNG أو WEBP أو GIF، وحجم كل صورة لا يتجاوز 5 ميجابايت.");
      return;
    }
    setUploading(true); setUploadProgress(0); setError(""); setNotice("");
    const uploadedUrls: string[] = [];
    try {
      const pictures: Picture[] = [];
      if (imageFiles.length) {
        for (let index = 0; index < imageFiles.length; index++) {
          const url = await upload(imageFiles[index]);
          uploadedUrls.push(url);
          pictures.push({ id: makeId(), imageUrl: url, prompt: "", answer: "", acceptedAnswers: [] });
          setUploadProgress(index + 1);
        }
      } else {
        pictures.push({ id: makeId(), imageUrl: imageUrl.trim(), prompt: "", answer: "", acceptedAnswers: [] });
      }
      const next = { categories: content.categories.map(category => category.id === active.id ? { ...category, questions: [...category.questions, ...pictures] } : category) };
      if (await save(next)) { setImageFiles([]); setImageUrl(""); setUploadProgress(0); }
      else {
        await Promise.all(uploadedUrls.map(url => deleteStoredImage(url)));
      }
    } catch (err) {
      await Promise.all(uploadedUrls.map(url => deleteStoredImage(url)));
      setError(err instanceof Error ? err.message : "تعذر إضافة الصور.");
    } finally { setUploading(false); }
  }

  async function replacePicture(picture: Picture, file?: File) {
    if (!active || !file) return;
    setUploading(true); setError(""); setNotice("");
    try {
      const url = await upload(file);
      const next = { categories: content.categories.map(category => category.id === active.id ? { ...category, questions: category.questions.map(item => item.id === picture.id ? { ...item, imageUrl: url } : item) } : category) };
      if (await save(next)) await deleteStoredImage(picture.imageUrl);
      else await deleteStoredImage(url);
    } catch (err) { setError(err instanceof Error ? err.message : "تعذر استبدال الصورة."); }
    finally { setUploading(false); }
  }

  async function deleteStoredImage(url: string) {
    if (!url) return;
    try {
      const accessToken = await token();
      await fetch("/api/admin/manage-image", { method: "DELETE", headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ url }) });
    } catch { /* The image is already removed from the category. */ }
  }

  async function removePicture(picture: Picture) {
    if (!active || !window.confirm("هل تريد حذف هذه الصورة؟")) return;
    const next = { categories: content.categories.map(category => category.id === active.id ? { ...category, questions: category.questions.filter(item => item.id !== picture.id) } : category) };
    if (await save(next)) await deleteStoredImage(picture.imageUrl);
  }

  async function savePictureText(picture: Picture, answer: string) {
    if (!active) return;
    const next = { categories: content.categories.map(category => category.id === active.id ? {
      ...category,
      questions: category.questions.map(item => item.id === picture.id ? { ...item, answer } : item)
    } : category) };
    await save(next);
  }

  async function renameCategory() {
    if (!active || !editCategoryName.trim()) return;
    if (await save({ categories: content.categories.map(category => category.id === active.id ? { ...category, name: editCategoryName.trim() } : category) })) setEditingCategory(false);
  }

  async function deleteCategory() {
    if (!active || !window.confirm("حذف الفئة سيحذف جميع الصور الموجودة داخلها. هل تريد المتابعة؟")) return;
    const next = { categories: content.categories.filter(category => category.id !== active.id) };
    if (await save(next)) setSelectedCategory(next.categories[0]?.id || "");
  }

  if (loading) return <p className="admin-muted">جارٍ تحميل صور الفقرة...</p>;

  return <div className="paragraph-content-editor">
    <p className="admin-muted">أضف اسم الفئة، ثم أضف الصور مباشرة. لا تحتاج إلى كتابة سؤال أو إجابة لكل صورة.</p>
    {error ? <p className="error-message" role="alert">{error}</p> : null}
    {notice ? <p className="admin-save-state" role="status">{notice}</p> : null}
    <div className="admin-content-add-category">
      <label className="field-label" htmlFor="category-name">1. إضافة فئة جديدة</label>
      <div className="admin-inline-fields">
        <input id="category-name" className="field" value={categoryName} onChange={event => setCategoryName(event.target.value)} placeholder="مثال: التطبيقات" maxLength={80} />
        <button type="button" className="primary" disabled={saving || !categoryName.trim()} onClick={addCategory}>إضافة الفئة</button>
      </div>
    </div>
    {content.categories.length ? <>
      <label className="field-label" htmlFor="content-category">2. اختر الفئة لإدارة صورها</label>
      <select id="content-category" className="field" value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)}>
        {content.categories.map(category => <option key={category.id} value={category.id}>{category.name} ({imageCount(category)} صورة)</option>)}
      </select>
    </> : <div className="admin-coming-soon"><strong>لا توجد فئات حتى الآن</strong><p>ابدأ بإضافة أول فئة للفقرة.</p></div>}
    {active ? <>
      <div className="admin-content-category-head">
        {editingCategory ? <div className="admin-inline-fields">
          <input className="field" value={editCategoryName} onChange={event => setEditCategoryName(event.target.value)} maxLength={80} aria-label="اسم الفئة الجديد" />
          <button type="button" className="primary" disabled={saving || !editCategoryName.trim()} onClick={() => void renameCategory()}>حفظ اسم الفئة</button>
          <button type="button" className="secondary" onClick={() => setEditingCategory(false)}>إلغاء</button>
        </div> : <>
          <strong>{active.name}</strong>
          <span className="admin-muted">الصور المضافة: {imageCount(active)} / يُفضّل 30 أو أكثر للمحتوى الطويل</span>
          <button type="button" className="secondary" disabled={saving} onClick={() => { setEditCategoryName(active.name); setEditingCategory(true); }}>تعديل اسم الفئة</button>
        </>}
        <button type="button" className="secondary" disabled={saving} onClick={() => void deleteCategory()}>حذف الفئة</button>
      </div>
      <form className="admin-new-paragraph" onSubmit={addPicture}>
        <h3>3. إضافة صورة إلى {active.name}</h3>
        <label className="field-label" htmlFor="picture-file">اختيار صورة واحدة أو عدة صور من الجوال</label>
        <input id="picture-file" className="field" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple disabled={uploading || saving} onChange={event => { setImageFiles(Array.from(event.target.files || [])); setImageUrl(""); }} />
        {imageFiles.length ? <div className="admin-muted">
          <strong>تم اختيار {imageFiles.length} صورة</strong>
          <p>سيتم رفع الصور وإضافتها كلها إلى فئة {active.name} تلقائياً.</p>
          <ul>{imageFiles.slice(0, 5).map((file, index) => <li key={index}>{file.name}</li>)}</ul>
          {imageFiles.length > 5 ? <p>و{imageFiles.length - 5} صور أخرى...</p> : null}
        </div> : null}
        <p className="admin-muted">يمكنك تحديد 30 صورة أو أكثر دفعة واحدة. الحد الأقصى لكل صورة 5 ميجابايت.</p>
        <p className="admin-muted">أو أضف رابط صورة واحدة:</p>
        <input className="field" type="url" dir="ltr" value={imageUrl} disabled={uploading || saving} onChange={event => { setImageUrl(event.target.value); if (event.target.value) setImageFiles([]); }} placeholder="https://..." />
        {uploading ? <p className="admin-muted">جارٍ رفع الصورة {uploadProgress} من {imageFiles.length}...</p> : null}
        <button type="submit" className="primary" disabled={saving || uploading || (!imageFiles.length && !imageUrl.trim())}>{uploading ? "جارٍ رفع الصور..." : saving ? "جارٍ الحفظ..." : imageFiles.length > 1 ? `إضافة ${imageFiles.length} صورة وحفظها` : "إضافة الصورة وحفظها"}</button>
      </form>
      <h3 className="admin-content-list-title">صور الفئة ({imageCount(active)})</h3>
      {active.questions.length ? <div className="admin-content-question-list">
        {active.questions.map((picture, index) => <article className="admin-content-question" key={picture.id}>
          <div className="admin-content-question-top">
            <strong>الصورة {index + 1}</strong>
            <button type="button" className="secondary" disabled={saving || uploading} onClick={() => void removePicture(picture)}>حذف الصورة</button>
          </div>
          {picture.imageUrl ? <div className="admin-content-image-manager">
            <a href={picture.imageUrl} target="_blank" rel="noreferrer" className="admin-content-image-link">
              <img src={picture.imageUrl} alt={`الصورة ${index + 1}`} style={{ display: "block", maxWidth: "100%", maxHeight: 180, objectFit: "contain", borderRadius: 10, marginBottom: 8 }} />
              فتح الصورة ↗
            </a>
            <label className="secondary" style={{ display: "inline-flex", alignItems: "center", cursor: uploading ? "wait" : "pointer", padding: "8px 12px" }}>
              استبدال الصورة
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading || saving} style={{ display: "none" }} onChange={event => { void replacePicture(picture, event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
            </label>
          </div> : <p className="admin-muted">لا توجد صورة مضافة.</p>}
          <div style={{ marginTop: 12 }}>
            <label className="field-label" htmlFor={`picture-answer-${picture.id}`}>اسم الصورة أو النص الخاص بها (يظهر للمضيف فقط)</label>
            <textarea id={`picture-answer-${picture.id}`} className="field" rows={2} maxLength={1000}
              value={picture.answer || ""}
              disabled={saving || uploading}
              placeholder="اكتب اسم الصورة أو المعلومة التي تريد أن تظهر للمضيف..."
              onChange={event => setContent(current => ({ ...current, categories: current.categories.map(category => category.id === active.id ? { ...category, questions: category.questions.map(item => item.id === picture.id ? { ...item, answer: event.target.value } : item) } : category) }))}
            />
            <button type="button" className="secondary" disabled={saving || uploading}
              onClick={() => void savePictureText(picture, picture.answer || "")}>حفظ نص هذه الصورة</button>
          </div>
        </article>)}
      </div> : <p className="admin-muted">ما أضفت صوراً لهذه الفئة بعد.</p>}
    </> : null}
    {saving ? <p className="admin-muted">جارٍ حفظ التغييرات...</p> : null}
  </div>;
}
