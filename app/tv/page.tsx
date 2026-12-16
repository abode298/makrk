import Link from "next/link";

export default function TVPage() {
  return <main className="tv-screen">
    <Link href="/" className="tv-brand">MAKRK <span>مكرك</span></Link>
    <div className="tv-center"><span className="eyebrow">LET THE GAME BEGIN</span><h1>جاهزين<br /><em>للتحدي؟</em></h1><p>بانتظار المضيف لبدء الجولة</p><div className="tv-code">----</div><small>سيظهر رمز الانضمام هنا عند ربط الجلسة</small></div>
    <Link href="/" className="back">العودة</Link>
  </main>;
}