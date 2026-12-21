"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Entry = { key: string; label: string; imageUrl: string; path: number[] };

function readEntries(content: any, paragraph: number): Entry[] {
  const out: Entry[] = [];
  const add = (items: any[], path: number[], prefix: string) => {
    items.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const label = String(item.prompt || item.title || item.answer || "").trim();
      out.push({ key: path.concat(index).join("."), label: label || prefix + " " + (index + 1), imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : "", path: path.concat(index) });
    });
  };
  if (paragraph === 6) {
    (content?.categories || []).forEach((category: any, ci: number) => (category.rounds || []).forEach((round: any, ri: number) => add(round.questions || [], [ci, ri], category.name + " — الجولة " + (ri + 1))));
  } else if (paragraph === 3) {
    (content?.categories || []).forEach((category: any, ci: number) => add(category.auctions || [], [ci], category.name || "المزاد"));
  } else {
    (content?.categories || []).forEach((category: any, ci: number) => add(category.questions || [], [ci], category.name || "السؤال"));
  }
  return out;
}

function patchImage(content: any, paragraph: number, entry: Entry, url: string) {
  const next = structuredClone(content);
  if (paragraph === 6) next.categories[entry.path[0]].rounds[entry.path[1]].questions[entry.path[2]].imageUrl = url;
  else if (paragraph === 3) next.categories[entry.path[0]].auctions[entry.path[1]].imageUrl = url;
  else next.categories[entry.path[0]].questions[entry.path[1]].imageUrl = url;
  return next;
}

export default function ParagraphMediaEditor({ paragraph }: { paragraph: number }) {
  const [content, setContent] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function token() {
    if (!supabase) throw new Error("إعدادات الاتصال غير مكتملة.");
    const { data } = await supabase.auth.getSession();
    if (!data.session?.access_token) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
    return data.session.access_token;
  }
  async function save(next: any) {
    const access = await token();
    const response = await fetch("/api/admin/paragraph-content", { method: "PUT", headers: { "Content-Type": "application/json", Authorization: "Bearer " + access }, body: JSON.stringify({ paragraphNumber: paragraph, content: next }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "تعذر حفظ الصورة.");
    setContent(next);
  }
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const access = await token();
        const response = await fetch("/api/admin/paragraph-content?paragraph=" + paragraph, { headers: { Authorization: "Bearer " + access }, cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر تحميل المحتوى.");
        if (alive) setContent(result.content || {});
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : "تعذر تحميل الصور."); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [paragraph]);

  const entries = useMemo(() => readEntries(content, paragraph), [content, paragraph]);
  async function upload(entry: Entry, file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || file.size <= 0 || file.size > 5 * 1024 * 1024) {
      setError("اختر صورة JPG أو PNG أو WEBP أو GIF بحجم لا يتجاوز 5 ميجابايت."); return;
    }
    setBusy(entry.key); setError(""); setNotice("");
    let uploaded = "";
    try {
      const access = await token();
      const form = new FormData(); form.append("file", file); form.append("paragraphNumber", String(paragraph));
      const response = await fetch("/api/admin/upload-image", { method: "POST", headers: { Authorization: "Bearer " + access }, body: form });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.error || "تعذر رفع الصورة.");
      uploaded = result.url;
      const next = patchImage(content, paragraph, entry, uploaded);
      await save(next);
      if (entry.imageUrl) await fetch("/api/admin/manage-image", { method: "DELETE", headers: { "Content-Type": "application/json", Authorization: "Bearer " + access }, body: JSON.stringify({ url: entry.imageUrl }) });
      setNotice("تم حفظ الصورة وربطها بالمحتوى.");
    } catch (e) {
      if (uploaded) { const access = await token().catch(() => ""); if (access) await fetch("/api/admin/manage-image", { method: "DELETE", headers: { "Content-Type": "application/json", Authorization: "Bearer " + access }, body: JSON.stringify({ url: uploaded }) }); }
      setError(e instanceof Error ? e.message : "تعذر رفع الصورة.");
    } finally { setBusy(""); }
  }
  async function remove(entry: Entry) {
    if (!entry.imageUrl || !window.confirm("هل تريد حذف الصورة المرتبطة بهذا العنصر؟")) return;
    setBusy(entry.key); setError(""); setNotice("");
    try {
      const next = patchImage(content, paragraph, entry, "");
      await save(next);
      const access = await token();
      await fetch("/api/admin/manage-image", { method: "DELETE", headers: { "Content-Type": "application/json", Authorization: "Bearer " + access }, body: JSON.stringify({ url: entry.imageUrl }) });
      setNotice("تم حذف الصورة.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حذف الصورة."); }
    finally { setBusy(""); }
  }

  if (loading) return <p className="admin-muted">جارٍ تحميل الصور...</p>;
  if (paragraph === 11) return <div className="admin-coming-soon"><strong>هذه الفقرة تعتمد على كلمات مخفية</strong><p>لا نضيف صوراً للكلمات حتى لا تنكشف الإجابة قبل دور اللاعب.</p></div>;
  return <div className="paragraph-content-editor">
    <p className="admin-muted">اربط صورة بكل سؤال أو تحدٍ. الصور اختيارية، ويمكنك استبدالها أو حذفها في أي وقت. الحد الأقصى 5 ميجابايت للصورة.</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    {notice && <p className="admin-save-state" role="status">{notice}</p>}
    {!entries.length ? <div className="admin-coming-soon"><strong>لا يوجد محتوى لعرضه</strong><p>أضف الأسئلة أو التحديات أولاً من قسم المحتوى والأسئلة، ثم ارجع هنا لإرفاق الصور.</p></div> : entries.map(entry => <section className="admin-content-question" key={entry.key} style={{ marginTop: 14 }}>
      <strong>{entry.label}</strong>
      {entry.imageUrl ? <img src={entry.imageUrl} alt="معاينة الصورة المرتبطة" style={{ display: "block", width: "100%", maxHeight: 220, objectFit: "contain", borderRadius: 12, marginTop: 10, background: "rgba(0,0,0,.18)" }} /> : <p className="admin-muted">لا توجد صورة مرفقة.</p>}
      <div className="admin-inline-fields" style={{ marginTop: 10 }}>
        <label className="secondary" style={{ display: "inline-flex", alignItems: "center", cursor: "pointer", padding: "10px 14px" }}>
          {busy === entry.key ? "جارٍ الرفع..." : entry.imageUrl ? "استبدال الصورة" : "إضافة صورة"}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={Boolean(busy)} style={{ display: "none" }} onChange={e => { const file = e.target.files?.[0]; void upload(entry, file); e.currentTarget.value = ""; }} />
        </label>
        {entry.imageUrl && <button type="button" className="secondary" disabled={Boolean(busy)} onClick={() => void remove(entry)}>حذف الصورة</button>}
      </div>
    </section>)}
  </div>;
}
