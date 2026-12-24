"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

type ItemType = "question" | "word" | "text" | "image" | "video";
type Item = { id: string; text: string; answer?: string; imageUrl?: string; mediaUrl?: string; type?: ItemType };
type Category = { id: string; name: string; items: Item[] };
type Content = { categories: Category[] };

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `item-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function CustomContentEditor() {
  const params = useParams<{ id: string }>();
  const id = String(params.id || "");
  const [content, setContent] = useState<Content>({ categories: [] });
  const [selectedId, setSelectedId] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [itemText, setItemText] = useState("");
  const [itemAnswer, setItemAnswer] = useState("");
  const [itemType, setItemType] = useState<ItemType>("question");
  const [pendingMedia, setPendingMedia] = useState<{ url: string; type: "image" | "video" } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const active = useMemo(() => content.categories.find(category => category.id === selectedId) || null, [content.categories, selectedId]);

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
        const response = await fetch(`/api/admin/paragraphs?id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر تحميل الفقرة.");
        const categories = Array.isArray(result.paragraph?.content?.categories) ? result.paragraph.content.categories : [];
        if (alive) { setContent({ categories }); setSelectedId(categories[0]?.id || ""); }
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : "تعذر تحميل المحتوى."); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [id]);

  function updateCategory(categoryId: string, patch: Partial<Category>) {
    setContent(old => ({ ...old, categories: old.categories.map(category => category.id === categoryId ? { ...category, ...patch } : category) }));
  }

  function addCategory() {
    const name = categoryName.trim();
    if (!name) return;
    const category = { id: newId(), name, items: [] as Item[] };
    setContent(old => ({ ...old, categories: [...old.categories, category] }));
    setSelectedId(category.id); setCategoryName(""); setNotice("");
  }

  function removeCategory(categoryId: string) {
    if (!window.confirm("حذف الفئة سيحذف جميع عناصرها. هل تريد المتابعة؟")) return;
    const categories = content.categories.filter(category => category.id !== categoryId);
    setContent(old => ({ ...old, categories })); setSelectedId(categories[0]?.id || "");
  }

  async function uploadFile(file: File, replaceItemId?: string) {
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    const limit = (isVideo ? 50 : 15) * 1024 * 1024;
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    if (!isVideo && !isImage) {
      setError("نوع الملف غير مدعوم. اختر صورة أو فيديو.");
      setNotice("");
      return;
    }
    if (file.size > limit) {
      setError(`حجم الملف ${sizeMb} MB، والحد الأقصى المسموح ${isVideo ? "50" : "15"} MB. اختر ملفاً أصغر.`);
      setNotice("");
      return;
    }
    setUploading(true); setError(""); setNotice("");
    try {
      const access = await token();
      const response = await fetch("/api/admin/paragraph-media", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` }, body: JSON.stringify({ paragraphId: id, mimeType: file.type, fileName: file.name, size: file.size }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تجهيز رفع الملف.");
      const { error: uploadError } = await supabase!.storage.from(result.bucket).uploadToSignedUrl(result.path, result.token, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabase!.storage.from(result.bucket).getPublicUrl(result.path);
      result.url = publicData.publicUrl;
      const mediaType = result.type as "image" | "video";
      if (replaceItemId && active) {
        updateCategory(active.id, { items: active.items.map(item => item.id === replaceItemId ? (mediaType === "video" ? { ...item, mediaUrl: result.url, imageUrl: undefined, type: "video" } : { ...item, imageUrl: result.url, mediaUrl: undefined, type: "image" }) : item) });
      } else {
        setPendingMedia({ url: result.url, type: mediaType });
        setItemType(mediaType);
      }
      setNotice("تم رفع الملف بنجاح. لا تنس حفظ محتوى الفقرة.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر رفع الملف."); }
    finally { setUploading(false); }
  }

  function addItem() {
    if (!active || (!itemText.trim() && !pendingMedia)) return;
    const item: Item = { id: newId(), text: itemText.trim() || (pendingMedia?.type === "video" ? "مقطع فيديو" : "صورة"), type: pendingMedia?.type || itemType };
    if (itemAnswer.trim()) item.answer = itemAnswer.trim();
    if (pendingMedia?.type === "image") item.imageUrl = pendingMedia.url;
    if (pendingMedia?.type === "video") item.mediaUrl = pendingMedia.url;
    updateCategory(active.id, { items: [...active.items, item] });
    setItemText(""); setItemAnswer(""); setPendingMedia(null); setItemType("question"); setNotice("");
  }

  function updateItem(itemId: string, patch: Partial<Item>) {
    if (!active) return;
    updateCategory(active.id, { items: active.items.map(item => item.id === itemId ? { ...item, ...patch } : item) });
  }

  function removeItem(itemId: string) {
    if (active) updateCategory(active.id, { items: active.items.filter(item => item.id !== itemId) });
  }

  async function save() {
    setSaving(true); setError(""); setNotice("");
    try {
      if (content.categories.some(category => !category.name.trim() || category.items.some(item => !item.text.trim())))
        throw new Error("تأكد من كتابة اسم كل فئة ونص كل عنصر.");
      const access = await token();
      const response = await fetch("/api/admin/paragraphs", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` }, body: JSON.stringify({ id, content }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ المحتوى.");
      setNotice("تم حفظ محتوى الفقرة بنجاح.");
    } catch (e) { setError(e instanceof Error ? e.message : "حدث خطأ أثناء الحفظ."); }
    finally { setSaving(false); }
  }

  if (loading) return <p className="admin-muted">جارٍ تحميل محتوى الفقرة...</p>;

  return <div className="paragraph-content-editor">
    <p className="admin-muted">أنشئ الفقرة بحرية: أسئلة، كلمات، نصوص، صور وفيديوهات مباشرة من ألبوم الآيفون. يمكنك خلط الأنواع داخل الفئة الواحدة وإضافة فئات وعناصر متعددة.</p>
    {error ? <p className="error-message" role="alert">{error}</p> : null}
    {notice ? <p className="admin-save-state" role="status">{notice}</p> : null}
    <section className="admin-content-add-category">
      <label className="field-label" htmlFor="custom-category-name">إضافة فئة جديدة</label>
      <div className="admin-inline-fields">
        <input id="custom-category-name" className="field" value={categoryName} maxLength={80} onChange={event => setCategoryName(event.target.value)} placeholder="اسم الفئة" />
        <button type="button" className="primary" onClick={addCategory} disabled={!categoryName.trim() || saving}>إضافة الفئة</button>
      </div>
    </section>
    {content.categories.length ? <>
      <label className="field-label" htmlFor="custom-category-select">الفئات ({content.categories.length})</label>
      <select id="custom-category-select" className="field" value={selectedId} onChange={event => setSelectedId(event.target.value)}>
        {content.categories.map(category => <option key={category.id} value={category.id}>{category.name} · {category.items.length} عنصر</option>)}
      </select>
    </> : <div className="admin-coming-soon"><strong>لا توجد فئات بعد</strong><p>أضف أول فئة للبدء.</p></div>}
    {active ? <>
      <div className="admin-content-category-head">
        <input className="field" aria-label="اسم الفئة" value={active.name} maxLength={80} onChange={event => updateCategory(active.id, { name: event.target.value })} />
        <span className="admin-muted">{active.items.length} عنصر</span>
        <button type="button" className="secondary" disabled={saving} onClick={() => removeCategory(active.id)}>حذف الفئة</button>
      </div>
      <form className="admin-new-paragraph" onSubmit={event => { event.preventDefault(); addItem(); }}>
        <h3>إضافة عنصر جديد</h3>
        <label className="field-label">نوع العنصر</label>
        <select className="field" value={itemType} onChange={event => setItemType(event.target.value as ItemType)}>
          <option value="question">سؤال</option><option value="word">كلمة</option><option value="text">نص / تعليمات</option><option value="image">صورة</option><option value="video">فيديو</option>
        </select>
        <label className="field-label">النص أو السؤال أو الكلمة</label>
        <textarea className="field" rows={2} value={itemText} maxLength={1000} onChange={event => setItemText(event.target.value)} placeholder="اكتب المحتوى هنا (اختياري إذا أضفت صورة أو فيديو)" />
        <label className="field-label">الإجابة أو الملاحظة (اختياري)</label>
        <textarea className="field" rows={2} value={itemAnswer} maxLength={1000} onChange={event => setItemAnswer(event.target.value)} placeholder="تظهر بعد كشف المضيف" />
        <label className="field-label">اختيار صورة أو فيديو من ألبوم الآيفون</label>
        <input className="field" type="file" accept="image/*,video/*" disabled={uploading || saving} onChange={event => { const file = event.target.files?.[0]; if (file) void uploadFile(file); event.currentTarget.value = ""; }} />
        <p className="admin-muted">{uploading ? "جارٍ رفع الملف..." : pendingMedia ? (pendingMedia.type === "video" ? "تم تجهيز الفيديو" : "تم تجهيز الصورة") : "الصور حتى 15MB والفيديو حتى 50MB."}</p>
        <button type="submit" className="primary" disabled={uploading || saving || (!itemText.trim() && !pendingMedia)}>إضافة العنصر</button>
      </form>
      <h3 className="admin-content-list-title">محتوى الفئة ({active.items.length})</h3>
      {active.items.length ? <div className="admin-content-question-list">
        {active.items.map((item, index) => <article className="admin-content-question" key={item.id}>
          <div className="admin-content-question-top"><strong>العنصر {index + 1}</strong><button type="button" className="secondary" disabled={saving} onClick={() => removeItem(item.id)}>حذف</button></div>
          <label className="field-label">النوع</label>
          <select className="field" value={item.type || "question"} onChange={event => updateItem(item.id, { type: event.target.value as ItemType })}>
            <option value="question">سؤال</option><option value="word">كلمة</option><option value="text">نص</option><option value="image">صورة</option><option value="video">فيديو</option>
          </select>
          <label className="field-label">النص</label>
          <textarea className="field" rows={2} value={item.text} maxLength={1000} onChange={event => updateItem(item.id, { text: event.target.value })} />
          <label className="field-label">الإجابة / الملاحظة</label>
          <textarea className="field" rows={2} value={item.answer || ""} maxLength={1000} onChange={event => updateItem(item.id, { answer: event.target.value })} />
          {item.imageUrl ? <img src={item.imageUrl} alt="معاينة الصورة" style={{ width: "100%", maxHeight: 180, objectFit: "contain" }} /> : null}
          {item.mediaUrl ? <video src={item.mediaUrl} controls playsInline style={{ width: "100%", maxHeight: 220 }} /> : null}
          <label className="field-label">تغيير أو إضافة صورة / فيديو من الألبوم</label>
          <input className="field" type="file" accept="image/*,video/*" disabled={uploading || saving} onChange={event => { const file = event.target.files?.[0]; if (file) void uploadFile(file, item.id); event.currentTarget.value = ""; }} />
        </article>)}
      </div> : <p className="admin-muted">هذه الفئة فارغة. أضف أول عنصر أعلاه.</p>}
    </> : null}
    <div className="admin-section-navigation">
      <span className="admin-muted">الفئات: {content.categories.length} · إجمالي العناصر: {content.categories.reduce((sum, category) => sum + category.items.length, 0)}</span>
      <button type="button" className="primary" onClick={() => void save()} disabled={saving || uploading}>{saving ? "جارٍ الحفظ..." : "حفظ محتوى الفقرة ←"}</button>
    </div>
  </div>;
}
