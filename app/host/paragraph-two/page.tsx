"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function ParagraphTwoHostPage() {
  const [code,setCode]=useState("");
  const [token,setToken]=useState("");
  const [game,setGame]=useState<any>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  async function load(c=code,t=token) {
    if(!c||!t)return;
    const r=await fetch(`/api/rooms/${encodeURIComponent(c)}/host/paragraph-two`,{headers:{"x-host-token":t},cache:"no-store"});
    const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر تحميل الفقرة.");
    setGame(j.gameState?.paragraphTwo||null);
  }
  useEffect(()=>{
    const c=new URLSearchParams(location.search).get("code")?.toUpperCase()||"";
    const t=sessionStorage.getItem(`makrk-host-${c}`)||"";
    setCode(c);setToken(t);
    if(c&&t)load(c,t).catch(e=>setError(e.message));else setError("افتح الصفحة من لوحة المضيف.");
  },[]);
  useEffect(()=>{if(!code||!token)return;const id=setInterval(()=>load().catch(e=>setError(e.message)),500);return()=>clearInterval(id);},[code,token]);
  async function action(name:string){
    setBusy(true);setError("");setNotice("");
    try{
      const r=await fetch(`/api/rooms/${encodeURIComponent(code)}/host/paragraph-two`,{method:"PATCH",headers:{"Content-Type":"application/json","x-host-token":token},body:JSON.stringify({action:name})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر تنفيذ الأمر.");
      setGame(j.gameState?.paragraphTwo||null);setNotice("تم تحديث الفقرة.");
    }catch(e){setError(e instanceof Error?e.message:"حدث خطأ.");}finally{setBusy(false);}
  }
  const team=game?.teams?.[game?.activeTeamIndex];
  const question=team?.questions?.[team?.questionIndex];
  const done=game?.status==="paragraph_complete";
  return <main className="subpage">
    <header className="subnav"><Link href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} className="brand">MAKRK<span>مكرك</span></Link><Link href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} className="back">لوحة المضيف ←</Link></header>
    <section className="panel">
      <span className="eyebrow">PARAGRAPH 02 · SCRATCH & LOSE</span><h1>إدارة فقرة اكشط وأخسر</h1>
      {!code||!token?<p className="error-message">{error||"صلاحية المضيف غير متاحة."}</p>:!game?
        <><p className="muted">كل فريق يجيب عن ثلاثة أسئلة. لكل سؤال 70 نقطة وثلاث محاولات وستة تلميحات.</p><button className="primary" disabled={busy} onClick={()=>action("start")}>{busy?"جارٍ التجهيز...":"ابدأ اكشط وأخسر ←"}</button></>:
        done?<div className="session-box"><h2>انتهت الفقرة!</h2><p>{game.message}</p>{game.finalScores?.map((s:any)=><p key={s.teamId}><strong>{s.teamName}:</strong> {s.total} نقطة</p>)}<Link className="primary" href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} style={{display:"inline-flex",justifyContent:"center",marginTop:18}}>العودة لاختيار الفقرة التالية ←</Link></div>:
        <div className="session-box">
          <span className="eyebrow">السؤال {team.questionIndex+1} من 3</span>
          <h2>{team.name}</h2><p>{question?.categoryName}</p>
          <h3 style={{fontSize:24,marginTop:16}}>{question?.prompt}</h3>
          <section className="paragraph-two-host-controls" aria-label="لوحة تحكم المضيف">
            <h3>التلميحات</h3>
            <div className="paragraph-two-hints">
              {question?.hints?.map((hint:string,i:number)=><div key={i} className="paragraph-two-hint" style={{opacity:team.revealedHints.includes(i)?1:.65}}>
                <strong>التلميح {i+1}:</strong> {team.revealedHints.includes(i)?hint:"مقفل"}
              </div>)}
            </div>
            <div className="paragraph-two-answer">
              <strong>الإجابة الصحيحة — للمضيف فقط</strong>
              <p>{question?.answer}</p>
            </div>
            <div className="paragraph-two-stats">
              <span>النقاط الحالية: <strong>{team.currentPoints} من {game.startedPoints ?? 70}</strong></span>
              <span>المحاولات المتبقية: <strong>{team.attemptsLeft} من {game.attemptsPerQuestion ?? 3}</strong></span>
              <span>مجموع الفريق: <strong>{team.total}</strong></span>
            </div>
            <div className="paragraph-two-actions">
              <button className="secondary" disabled={busy||team.revealedHints.length>=6} onClick={()=>action("reveal_hint")}>اكشف التلميح التالي (−{game.hintCost ?? 10})</button>
              <button className="primary" disabled={busy} onClick={()=>action("correct")}>صح ✓</button>
              <button className="secondary" disabled={busy} onClick={()=>action("wrong")}>خطأ ✕</button>
            </div>
          </section>
          <h3 style={{marginTop:20}}>نتائج الفرق</h3>
          {game.teams.map((t:any)=><p key={t.id}>{t.name}: {t.total} نقطة — {Math.min(t.questionIndex,3)}/3 أسئلة</p>)}
          <p className="muted">الإجابة شفهية، والمضيف وحده يسجل صح أو خطأ.</p>
        </div>}
      {error&&<p role="alert" className="error-message">{error}</p>}{notice&&<p role="status">{notice}</p>}
    </section>
  </main>;
}
