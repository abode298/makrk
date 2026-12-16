import Link from "next/link";

const destinations = [
  { href: "/host", number: "01", title: "لوحة المضيف", desc: "أنشئ جلسة، اختر الألعاب، وتحكم بالجولات والنقاط.", icon: "🎙️" },
  { href: "/tv", number: "02", title: "شاشة العرض", desc: "واجهة تلفزيونية تعرض السؤال والفرق والنتائج.", icon: "📺" },
  { href: "/join", number: "03", title: "دخول اللاعبين", desc: "انضم من جوالك باستخدام رمز الجلسة.", icon: "📱" },
];

export default function Home() {
  return (
    <main className="shell">
      <nav className="topbar"><Link className="brand" href="/">MAKRK<span>مكرك</span></Link><span className="live"><i /> منصة تجريبية</span></nav>
      <section className="hero">
        <div className="eyebrow">THE GAME STARTS HERE</div>
        <h1>خلّ التحدي<br /><em>يبدأ.</em></h1>
        <p>منصة ألعاب جماعية تجمعكم في مكان واحد. المضيف يتحكم، الشاشة تعرض، واللاعبون يشاركون من جوالاتهم.</p>
        <Link href="/host" className="primary">ابدأ جلسة جديدة <span>←</span></Link>
        <div className="hero-mark">م</div>
      </section>
      <section className="portals">
        <div className="section-head"><div><span className="eyebrow">CHOOSE YOUR ROLE</span><h2>ادخل من هنا</h2></div><span className="muted">01 — 03</span></div>
        <div className="portal-grid">
          {destinations.map((item) => <Link href={item.href} className="portal" key={item.href}>
            <div className="portal-top"><span>{item.number}</span><b>{item.icon}</b></div>
            <h3>{item.title}</h3><p>{item.desc}</p><span className="portal-arrow">←</span>
          </Link>)}
        </div>
      </section>
      <footer><span>MAKRK © 2026</span><span>صُممت للّعب الجماعي</span></footer>
    </main>
  );
}