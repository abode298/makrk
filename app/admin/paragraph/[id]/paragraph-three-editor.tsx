"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Auction = { id: string; prompt: string; timeLimit: number };
type Data = { auctions: Auction[] };

const makeId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random());
const defaults: Data = { auctions: [1, 2, 3].map((n) => ({ id: String(n), prompt: "", timeLimit: 30 })) };

export default function ParagraphThreeEditor() {
  const [data, setData] = useState<Data>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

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
        const response = await fetch("/api/admin/paragraph-content?paragraph=3", {
          headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر تحميل محتوى الفقرة.");
        const saved = Array.isArray(result.content?.auctions) ? result.content.auctions : [];
        const auctions = [1, 2, 3].map((n) => {
          const item = saved.find((a: any) => Number(a.auctionNumber) === n) || saved[n - 1];
          return {
            id: item?.id || makeId(),
            prompt: typeof item?.prompt === "string" ? item.prompt : "",
            timeLimit: Math.min(600, Math.max(1, Number(item?.timeLimit) || 30))
          };
        });
        if (alive) setData({ auctions });
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "تعذر تحميل المحتوى.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => { alive = false; };
  }, []);

  async function save() {
    setSaving(true); setError(""); setNotice("");
    try {
      const accessToken = await getToken();
      const response = await fetch("/api/admin/paragraph-content", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          paragraphNumber: 3,
          content: { categories: [], auctions: data.auctions.map((a, i) => ({ ...a, auctionNumber: i + 1 })) }
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ التعديلات.");
      setNotice("تم حفظ المزادات الثلاثة بنجاح.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر الحفظ.");
    } finally {
      setSaving(false);
    }
  }

  function update(index: number, patch: Partial<Auction>) {
    setData((current) => ({
      auctions: current.auctions.map((auction, i) => i === index ? { ...auction, ...patch } : auction)
    }));
  }

  if (loading) return <p className="admin-muted">جارٍ تحميل مزادات «ورّط خويك»...</p>;

  return <div className="paragraph-content-editor">
    <p className="admin-muted">أدخل سؤالاً مستقلاً لكل مزاد، وحدد الوقت المتاح لزميل الفريق لتنفيذ التحدي بعد الفوز.</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    {notice && <p className="admin-save-state" role="status">{notice}</p>}
    {data.auctions.map((auction, index) => (
      <section className="admin-content-question" key={auction.id}>
        <h3>المزاد {index + 1}</h3>
        <label className="field-label">
          سؤال المزاد
          <textarea className="field" rows={3} maxLength={1000} value={auction.prompt}
            onChange={(e) => update(index, { prompt: e.target.value })}
            placeholder="مثال: كم فيلم تقدر تعدّد من ديزني؟" />
        </label>
        <label className="field-label">
          وقت تنفيذ التحدي (بالثواني)
          <input className="field" type="number" min="1" max="600" value={auction.timeLimit}
            onChange={(e) => update(index, { timeLimit: Math.min(600, Math.max(1, Number(e.target.value) || 1)) })} />
        </label>
      </section>
    ))}
    <button className="primary" type="button" disabled={saving || data.auctions.some((a) => !a.prompt.trim())} onClick={() => void save()}>
      {saving ? "جارٍ الحفظ..." : "حفظ المزادات الثلاثة"}
    </button>
    {data.auctions.some((a) => !a.prompt.trim()) && <p className="admin-muted">أكمل أسئلة المزادات الثلاثة قبل الحفظ.</p>}
  </div>;
}
