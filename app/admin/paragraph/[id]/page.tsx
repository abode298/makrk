"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import ParagraphOneEditor from "./content-editor";
import ParagraphTwoEditor from "./paragraph-two-editor";
import ParagraphThreeEditor from "./paragraph-three-editor";
import ParagraphFourEditor from "./paragraph-four-editor";
import ParagraphFiveEditor from "./paragraph-five-editor";
import ParagraphSixEditor from "./paragraph-six-editor";
import ParagraphSevenEditor from "./paragraph-seven-editor";
import ParagraphEightEditor from "./paragraph-eight-editor";
import ParagraphNineEditor from "./paragraph-nine-editor";
import ParagraphTenEditor from "./paragraph-ten-editor";
import ParagraphElevenEditor from "./paragraph-eleven-editor";
import ParagraphTwelveEditor from "./paragraph-twelve-editor";
import ParagraphMediaEditor from "./paragraph-media-editor";
import ParagraphSettingsEditor from "./paragraph-settings-editor";

const paragraphs = [
  { title: "شف الوقت ينقص ويزيد", summary: "مواجهات لاعب ضد لاعب، صور من فئات مختلفة، ووقت لكل لاعب.", overview: "تحدي سرعة وملاحظة يعتمد على عرض صور من فئات مختلفة. يتواجه لاعبان، ولكل لاعب وقت محدد. الإجابة الصحيحة تنقل اللعب للطرف الآخر مع صورة جديدة، أما التخطي فيخصم من الوقت. حاول تتعرف على أكبر عدد من الصور قبل انتهاء وقتك." },
  { title: "اكشط وأخسر", summary: "فئات وتلميحات مقفلة، مع رصيد ومحاولات للإجابة.", overview: "كل فريق يحاول حل الأسئلة وكشف الإجابات قبل نفاد محاولاته. اختر الفئة، ثم اكشف السؤال وحاول الوصول للإجابة الصحيحة. انتبه: الإجابات الخاطئة تستهلك المحاولات، لذلك ناقشوا الإجابة قبل اعتمادها." },
  { title: "ورط خويك", summary: "تحديات يحدد فيها اللاعبون قدرة زملائهم على تنفيذ المطلوب.", overview: "فقرة تحديات ومواقف ممتعة، الفكرة فيها أنك تورّط زميلك بتحدٍّ وتشوف هل يقدر ينفذه أو لا. اقرأوا التحدي، اختاروا الشخص المناسب، وخلو المضيف يتابع تنفيذ المطلوب ويحدد النتيجة حسب نظام الفقرة." },
  { title: "الشفرة", summary: "لاعب يعطي زميله تلميحات عن كلمة، مع موافقة المضيف.", overview: "لاعب من الفريق يعرف الكلمة ويحاول يوصلها لزميله عن طريق تلميحات ذكية، من غير ما يقول الكلمة نفسها. زميله يحاول يفك الشفرة ويخمن الإجابة، والمضيف يعتمد الإجابة ويتابع الجولة." },
  { title: "الأوسكاري بدون كلام", summary: "تمثيل كلمات بالتتابع ضمن وقت محدد.", overview: "اختبروا قدرتكم على توصيل المعنى بالحركات فقط. تظهر للاعب الذي عليه الدور كلمة سرية، ويمثلها بدون كلام أو أصوات، بينما يحاول فريقه تخمينها. المضيف يحدد الإجابة الصحيحة أو التخطي، وتستمر الكلمات بالتتابع حتى ينتهي الوقت." },
  { title: "الجواب المستخبي", summary: "أسئلة متتابعة تقود إلى إجابة نهائية مخفية.", overview: "تتكون الجولة من ثلاثة أسئلة مختلفة، وكلها تشير إلى إجابة نهائية واحدة مخفية لا تظهر للاعبين. يكشف المضيف الأسئلة واحداً بعد الآخر، ويحاول الفريقان ربط التلميحات واكتشاف الكلمة المشتركة. أول فريق يذكر الإجابة النهائية الصحيحة يفوز بالجولة. مثال: أسئلة عن صيد الطيور الصغيرة، وطائر يسيطر على السماء، وطائر مشهور عند السعوديين؛ والإجابة المخفية هي الصقر." },
  { title: "التخاطر", summary: "إجابات اللاعبين على سؤال واحد ومقارنة مدى توافقها.", overview: "هل تفكرون بنفس الطريقة؟ يُطرح سؤال واحد على اللاعبين، ويكتب كل لاعب إجابته بشكل مستقل. بعد كشف الإجابات، تتم مقارنة مدى تطابقها أو تقاربها لمعرفة الفريق الأكثر توافقاً." },
  { title: "وزع يا ذيبان", summary: "توزيع النقاط على خيارات السؤال قبل كشف الإجابة.", overview: "اقرأ السؤال والخيارات، ثم وزّع رصيدك أو نقاطك على الإجابات التي تتوقع أنها صحيحة. بعد اعتماد التوزيع تُكشف الإجابة، وتُحسب النتيجة بناءً على اختياراتك وتوزيعك للنقاط." },
  { title: "عون ولا فرعون", summary: "تقديران رقميان ومقارنة الأقرب للإجابة الصحيحة.", overview: "تحدي تقدير الأرقام: يُطرح سؤال إجابته رقم، ويقدم اللاعبون أو الفريقان تقديرهم. بعد كشف الرقم الصحيح، يفوز صاحب التقدير الأقرب. حاول تكون دقيقاً ولا تبالغ في تقديرك." },
  { title: "ازهلني", summary: "اختيار إجابة وتوزيع فرص الزميل على الخيارات.", overview: "اختبر ثقتك بزميلك! تظهر مجموعة خيارات للسؤال، ويختار اللاعب الإجابة التي يراها مناسبة ثم يوزع فرصة زميله على الخيارات وفق آلية الفقرة. الهدف هو اختيار الإجابة الصحيحة ومساعدة زميلك على الوصول لها." },
  { title: "اسكت بدون كلام", summary: "تمثيل كلمات مع وقت محدد وفرصة للسرقة والمخاطرة.", overview: "فقرة تمثيل صامت وتحدٍّ بين الفريقين. اللاعب يمثل الكلمة بالحركات فقط، وفريقه يحاول تخمينها قبل انتهاء الوقت. إذا لم ينجح الفريق، قد تتاح فرصة للفريق الآخر لسرقة الإجابة أو اختيار المخاطرة حسب خيارات الجولة." },
  { title: "كود نيمز", summary: "25 كلمة على اللوحة، تلميحات من قادة الفريقين، وكشف ألوان الكلمات حتى يعثر الفريق على كلماته ويتجنب الكلمة القاتلة.", overview: "لعبة كلمات واستنتاج بين الفريقين. تظهر 25 كلمة على اللوحة، ويعطي قائد كل فريق تلميحاً واحداً يساعد فريقه على معرفة عدة كلمات مرتبطة به. اختاروا الكلمات التي تخص لون فريقكم، وتجنبوا كلمات الفريق المنافس والكلمات المحايدة، واحذروا الكلمة القاتلة لأنها تنهي الجولة فوراً." }
];

const sections = [
  { id: "overview", title: "نظرة عامة", description: "تعريف الفقرة وطريقة لعبها." },
  { id: "content", title: "المحتوى والأسئلة", description: "إدارة الأسئلة والكلمات والتحديات والإجابات. في كود نيمز اكتب الكلمات مفصولة بفواصل." },
  { id: "media", title: "الصور والوسائط", description: "إضافة الصور وتغييرها وترتيبها." },
  { id: "settings", title: "إعدادات الفقرة", description: "الوقت والنقاط وعدد الجولات والخيارات." }
];

export default function AdminParagraphPage() {
  const params = useParams<{ id: string }>();
  const id = String(params.id || "");
  const index = Number(id) - 1;
  const paragraph = paragraphs[index];
  const storageKey = `makrk_admin_paragraph_${id}_section`;
  const [activeSection, setActiveSection] = useState("overview");

  useEffect(() => {
    if (!paragraph) return;
    window.localStorage.setItem("makrk_admin_last_paragraph", id);
    const savedSection = window.localStorage.getItem(storageKey);
    if (savedSection && sections.some((section) => section.id === savedSection)) {
      setActiveSection(savedSection);
    }
  }, [id, paragraph, storageKey]);

  function chooseSection(sectionId: string) {
    setActiveSection(sectionId);
    window.localStorage.setItem(storageKey, sectionId);
  }

  if (!paragraph) {
    return <main className="subpage"><section className="panel admin-panel"><h1>الفقرة غير موجودة</h1><Link className="primary" href="/admin">العودة إلى فهرس الفقرات</Link></section></main>;
  }

  const active = sections.find((section) => section.id === activeSection) || sections[0];

  return (
    <main className="subpage admin-page">
      <nav className="subnav">
        <Link className="brand" href="/">MAKRK<span>مكرك</span></Link>
        <Link className="back" href="/admin">← فهرس الفقرات</Link>
      </nav>
      <section className="admin-detail">
        <div className="admin-breadcrumb">إدارة مكرك / الفقرة {id} من 12</div>
        <div className="admin-detail-heading">
          <div>
            <div className="eyebrow">PARAGRAPH {String(index + 1).padStart(2, "0")}</div>
            <h1>{paragraph.title}</h1>
            <p className="admin-muted">{paragraph.summary}</p>
          </div>
          <div className="admin-detail-number">{String(index + 1).padStart(2, "0")}</div>
        </div>

        <div className="admin-section-layout">
          <aside className="admin-section-list" aria-label="أقسام الفقرة">
            <div className="admin-section-list-title">أقسام الفقرة</div>
            {sections.map((section, sectionIndex) => (
              <button
                type="button"
                key={section.id}
                className={`admin-section-button ${activeSection === section.id ? "active" : ""}`}
                onClick={() => chooseSection(section.id)}
              >
                <span className="admin-section-index">{sectionIndex + 1}</span>
                <span>{section.title}</span>
              </button>
            ))}
          </aside>
          <div className="admin-section-content">
            <div className="admin-section-content-top">
              <span>القسم {sections.findIndex((section) => section.id === activeSection) + 1} من {sections.length}</span>
              <span className="admin-save-state">يُحفظ مكانك تلقائياً</span>
            </div>
            <h2>{active.title}</h2>
            <p className="admin-muted">{active.description}</p>
            {activeSection === "overview" ? (
              <div className="admin-coming-soon">
                <strong>فكرة الفقرة وطريقة اللعب</strong>
                <p>{paragraph.overview}</p>
              </div>
            ) : activeSection === "settings" ? <ParagraphSettingsEditor key={"paragraph-settings-" + id} paragraph={Number(id)} /> : activeSection === "media" ? <ParagraphMediaEditor key={"paragraph-media-" + id} paragraph={Number(id)} /> : activeSection === "content" && Number(id) === 1 ? <ParagraphOneEditor key="paragraph-one-editor" /> : activeSection === "content" && Number(id) === 2 ? <ParagraphTwoEditor key="paragraph-two-editor" /> : activeSection === "content" && Number(id) === 3 ? <ParagraphThreeEditor key="paragraph-three-editor" /> : activeSection === "content" && Number(id) === 4 ? <ParagraphFourEditor key="paragraph-four-editor" /> : activeSection === "content" && Number(id) === 5 ? <ParagraphFiveEditor key="paragraph-five-editor" /> : activeSection === "content" && Number(id) === 6 ? <ParagraphSixEditor key="paragraph-six-editor" /> : activeSection === "content" && Number(id) === 7 ? <ParagraphSevenEditor key="paragraph-seven-editor" /> : activeSection === "content" && Number(id) === 8 ? <ParagraphEightEditor key="paragraph-eight-editor" /> : activeSection === "content" && Number(id) === 9 ? <ParagraphNineEditor key="paragraph-nine-editor" /> : activeSection === "content" && Number(id) === 10 ? <ParagraphTenEditor key="paragraph-ten-editor" /> : activeSection === "content" && Number(id) === 11 ? <ParagraphElevenEditor key="paragraph-eleven-editor" /> : activeSection === "content" && Number(id) === 12 ? <ParagraphTwelveEditor key="paragraph-twelve-editor" /> : (
              <div className="admin-coming-soon">
                <strong>مساحة إدارة {active.title}</strong>
                <p>{activeSection === "content" ? "محرر هذه الفقرة قيد التجهيز، وسيُضاف حسب طريقة لعبها الخاصة." : "هذا القسم سنبنيه في المرحلة التالية، مع حفظ جميع التغييرات في قاعدة البيانات."}</p>
              </div>
            )}
            <div className="admin-section-navigation">
              <button type="button" className="secondary" disabled={sections.findIndex((section) => section.id === activeSection) === 0} onClick={() => chooseSection(sections[Math.max(0, sections.findIndex((section) => section.id === activeSection) - 1)].id)}>القسم السابق</button>
              <button type="button" className="primary" disabled={sections.findIndex((section) => section.id === activeSection) === sections.length - 1} onClick={() => chooseSection(sections[Math.min(sections.length - 1, sections.findIndex((section) => section.id === activeSection) + 1)].id)}>القسم التالي ←</button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
