"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Auction = { id: string; prompt: string; timeLimit: number };
type AuctionCategory = { id: string; name: string; auctions: Auction[] };
type Data = { categories: AuctionCategory[] };

const makeId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random());
const makeAuctions = (): Auction[] => [1, 2, 3, 4, 5].map(() => ({ id: makeId(), prompt: "", timeLimit: 30 }));
const defaults: Data = { categories: [{ id: makeId(), name: "الفئة الأولى", auctions: makeAuctions() }] };

function normalizeCategory(item: any, index: number): AuctionCategory {
  const savedAuctions = Array.isArray(item?.auctions) ? item.auctions : [];
  const auctions = [0, 1, 2, 3, 4].map((n) => {
    const auction = savedAuctions[n] || {};
    return {
      id: typeof auction.id === "string" ? auction.id : makeId(),
      prompt: typeof auction.prompt === "string" ? auction.prompt : "",
      timeLimit: Math.min(600, Math.max(1, Number(auction.timeLimit) || 30))
    };
  });
  return {
    id: typeof item?.id === "string" ? item.id : makeId(),
    name: typeof item?.name === "string" && item.name.trim() ? item.name : `الفئة ${index + 1}`,
    auctions
  };
}

export default function ParagraphThreeEditor() {
  const [data, setData] = useState<Data>(defaults);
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
        const response = await fetch("/api/admin/paragraph-content?paragraph=3", {
          headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر تحميل محتوى الفقرة.");
        const content = result.content || {};
        let categories: AuctionCategory[];
        if (Array.isArray(content.categories) && content.categories.length > 0 && content.categories.some((c: any) => Array.isArray(c?.auctions))) {
          categories = content.categories.map(normalizeCategory);
        } else {
          const legacy = Array.isArray(content.auctions) ? content.auctions : [];
          const oldAuctions = [0, 1, 2, 3, 4].map((n) => legacy.find((a: any) => Number(a.auctionNumber) === n + 1) || legacy[n] || {});
          categories = [normalizeCategory({ id: makeId(), name: "الفئة الأولى", auctions: oldAuctions }, 0)];
        }
        if (alive) setData({ categories: categories.length ? categories : defaults.categories });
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
      const categories = data.categories.map((category) => ({
        id: category.id,
        name: category.name.trim(),
        questions: [],
        auctions: category.auctions.map((auction, index) => ({ ...auction, auctionNumber: index + 1 }))
      }));
      const response = await fetch("/api/admin/paragraph-content", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          paragraphNumber: 3,
          content: { categories, auctions: categories.flatMap((category) => category.auctions) }
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ التعديلات.");
      setNotice("تم حفظ الفئات ومزاداتها بنجاح.");
      setEditingCategoryId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر الحفظ.");
    } finally {
      setSaving(false);
    }
  }

  function updateCategory(categoryIndex: number, patch: Partial<AuctionCategory>) {
    setData((current) => ({ categories: current.categories.map((category, i) => i === categoryIndex ? { ...category, ...patch } : category) }));
  }

  function updateAuction(categoryIndex: number, auctionIndex: number, patch: Partial<Auction>) {
    setData((current) => ({
      categories: current.categories.map((category, i) => i !== categoryIndex ? category : ({
        ...category,
        auctions: category.auctions.map((auction, j) => j === auctionIndex ? { ...auction, ...patch } : auction)
      }))
    }));
  }

  function addCategory() {
    const category = { id: makeId(), name: `الفئة ${data.categories.length + 1}`, auctions: makeAuctions() };
    setData((current) => ({ categories: [...current.categories, category] }));
    setEditingCategoryId(category.id);
    setNotice("");
  }

  function deleteCategory(index: number) {
    if (!window.confirm("هل أنت متأكد من حذف هذه الفئة ومزاداتها الخمسة؟")) return;
    const deletedId = data.categories[index]?.id;
    setData((current) => ({ categories: current.categories.filter((_, i) => i !== index) }));
    if (editingCategoryId === deletedId) setEditingCategoryId(null);
    setNotice("");
  }

  if (loading) return <p className="admin-muted">جارٍ تحميل فئات «ورّط خويك»...</p>;

  const hasInvalid = data.categories.length === 0 || data.categories.some((category) => !category.name.trim() || category.auctions.length !== 5 || category.auctions.some((auction) => !auction.prompt.trim()));

  return <div className="paragraph-content-editor">
    <p className="admin-muted">أضف أي عدد من الفئات. كل فئة تحتوي خمسة مزادات، وتقدر تفتحها للتعديل وقت ما تحتاج.</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    {notice && <p className="admin-save-state" role="status">{notice}</p>}

    <div className="paragraph-three-category-list">
      {data.categories.map((category, categoryIndex) => {
        const isEditing = editingCategoryId === category.id;
        const completed = category.auctions.filter((auction) => auction.prompt.trim()).length;
        return <section className="admin-content-question paragraph-three-category" key={category.id}>
          <div className="admin-detail-heading">
            <div>
              <h3>{category.name.trim() || `الفئة ${categoryIndex + 1}`}</h3>
              <p className="admin-muted">{completed} من 5 مزادات مكتملة</p>
            </div>
            <div className="paragraph-three-category-actions">
              <button className="secondary" type="button" onClick={() => { setEditingCategoryId(isEditing ? null : category.id); setNotice(""); }}>
                {isEditing ? "إغلاق" : "تعديل"}
              </button>
              <button className="secondary" type="button" onClick={() => deleteCategory(categoryIndex)}>حذف</button>
            </div>
          </div>

          {isEditing && <div className="paragraph-three-category-editor">
            <label className="field-label">
              اسم الفئة
              <input className="field" maxLength={80} value={category.name}
                onChange={(e) => updateCategory(categoryIndex, { name: e.target.value })} placeholder="اكتب اسم الفئة" />
            </label>
            {category.auctions.map((auction, auctionIndex) => (
              <div className="admin-content-question" key={auction.id}>
                <h4>المزاد {auctionIndex + 1}</h4>
                <label className="field-label">
                  سؤال المزاد
                  <textarea className="field" rows={3} maxLength={1000} value={auction.prompt}
                    onChange={(e) => updateAuction(categoryIndex, auctionIndex, { prompt: e.target.value })}
                    placeholder="مثال: كم فيلم تقدر تعدّد من ديزني؟" />
                </label>
                <label className="field-label">
                  وقت تنفيذ التحدي (بالثواني)
                  <input className="field" type="number" min="1" max="600" value={auction.timeLimit}
                    onChange={(e) => updateAuction(categoryIndex, auctionIndex, { timeLimit: Math.min(600, Math.max(1, Number(e.target.value) || 1)) })} />
                </label>
              </div>
            ))}
          </div>}
        </section>;
      })}
    </div>

    <div className="admin-section-navigation">
      <button className="secondary" type="button" onClick={addCategory}>+ إضافة فئة</button>
      <button className="primary" type="button" disabled={saving || hasInvalid} onClick={() => void save()}>
        {saving ? "جارٍ الحفظ..." : "حفظ الفئات والمزادات"}
      </button>
    </div>
    {hasInvalid && <p className="admin-muted">أكمل اسم كل فئة وأسئلة مزاداتها الخمسة قبل الحفظ.</p>}
    <p className="admin-muted">اختيار المزادات عشوائياً ومنع تكرارها، وعلامة «ملعوبة» بعد اكتمال المزادات الخمسة، سيتم ربطها بشاشة اللعب عند تنفيذ اللعبة الحية.</p>
  </div>;
}
