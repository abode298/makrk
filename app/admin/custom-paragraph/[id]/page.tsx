"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import CustomContentEditor from "@/app/admin/paragraph/[id]/custom-content-editor";

export default function CustomParagraphAdminPage() {
  const params = useParams<{ id: string }>();
  const id = String(params.id || "");

  return (
    <main className="subpage admin-page">
      <nav className="subnav">
        <Link className="brand" href="/">MAKRK<span>مكرك</span></Link>
        <Link className="back" href="/admin">← فهرس الفقرات</Link>
      </nav>
      <section className="admin-detail">
        <div className="admin-breadcrumb">إدارة مكرك / الفقرات الإضافية</div>
        <div className="admin-detail-heading">
          <div>
            <div className="eyebrow">CUSTOM PARAGRAPH</div>
            <h1>إدارة محتوى الفقرة</h1>
            <p className="admin-muted">أضف الفئات والكلمات والأسئلة الخاصة بالفقرة التي أنشأتها.</p>
          </div>
        </div>
        <div className="admin-section-layout">
          <div className="admin-section-content">
            <div className="admin-section-content-top">
              <span>المحتوى والأسئلة</span>
              <Link className="admin-resume" href="/admin">العودة للفقرات ←</Link>
            </div>
            <CustomContentEditor key={id} />
          </div>
        </div>
      </section>
    </main>
  );
}
