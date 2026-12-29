"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Game = any;
export default function ParagraphFourHostPage() {
  const [code,setCode]=useState(""); const [token,setToken]=useState("");
  const [game,setGame]=useState<Game>(null); const [busy,setBusy]=useState(false);
  const [error,setError]=useState(""); const [notice,setNotice]=useState(""); const [seconds,setSeconds]=useState(30);
  async function load(c=code,t=token) {
    if(!c||!t)return;
    const response=await fetch(`/api/rooms/${encodeURIComponent(c)}/host/paragraph-four`,{headers:{"x-host-token":t},cache:"no-store"});
    const result=await response.json(); if(!response.ok)throw new Error(result.error||"تعذر تحميل الفقرة.");
    setGame(result.gameState?.paragraphFour||null);
  }
  useEffect(()=>{
    const c=new URLSearchParams(window.location.search).get("code")?.toUpperCase()||"";
    const t=sessionStorage.getItem(`makrk-host-${c}`)||"";
    setCode(c);setToken(t); if(c&&t)load(c,t).catch(e=>setError(e.message));
    else setError("تعذر العثور على صلاحية المضيف. افتح الصفحة من لوحة المضيف.");
  },[]);
  useEffect(()=>{if(!code||!token)return;const timer=window.setInterval(()=>load().catch(e=>setError(e.message)),500);return()=>window.clearInterval(timer);},[code,token]);
  useEffect(()=>{
    if(game?.paused){setSeconds(Math.ceil((Number(game.remainingMs)||0)/1000));return;}
    if(!game?.deadlineAt){setSeconds(30);return;}
    const update=()=>setSeconds(Math.max(0,Math.ceil((new Date(game.deadlineAt).getTime()-Date.now())/1000)));
    update();const timer=window.setInterval(update,250);return()=>window.clearInterval(timer);
  },[game?.deadlineAt,game?.paused,game?.remainingMs]);
  async function action(actionName:string,extra:any={}) {
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch(`/api/rooms/${encodeURIComponent(code)}/host/paragraph-four`,{
        method:"PATCH",headers:{"Content-Type":"application/json","x-host-token":token},
        body:JSON.stringify({action:actionName,...extra})
      });
      const result=await response.json();if(!response.ok)throw new Error(result.error||"تعذر تنفيذ الأمر.");
      setGame(result.gameState?.paragraphFour||null);setNotice("تم تحديث الفقرة.");
    }catch(e){setError(e instanceof Error?e.message:"حدث خطأ.");}finally{setBusy(false);}
  }
  const participants=game?.participants||[]; const active=participants[game?.activeTeamIndex||0];
  const finished=game?.status==="paragraph_complete";
  return <main className="subpage">
    <header className="subnav"><Link href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} className="brand">MAKRK<span>مكرك</span></Link><Link href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} className="back">لوحة المضيف ←</Link></header>
    <section className="panel">
      <span className="eyebrow">PARAGRAPH 04 · THE CODE</span><h1>إدارة فقرة الشفرة</h1>
      {!code||!token?<p className="error-message">{error||"صلاحية المضيف غير متاحة."}</p>:!game?
        <><p className="muted">أضف خمس كلمات سرية على الأقل من إدارة الفقرة، ثم ابدأ.</p><button className="primary" disabled={busy} onClick={()=>action("start")}>{busy?"جارٍ التجهيز...":"ابدأ الشفرة ←"}</button><button className="secondary" style={{marginTop:10}} disabled={busy||!token} onClick={()=>action("force_start")}>ابدأ غصب للتجربة ←</button></>:
        <>
          <div className="session-box">
            <span className="eyebrow">الكلمة السرية — للمضيف فقط</span><h2 style={{fontSize:30}}>{game.word?.answer}</h2>
            <p>الفئة: {game.word?.categoryName}</p><p>الكلمة {game.round} من 5 · التلميح رقم {game.clueNumber||1}</p>
            <p>الفريق صاحب الدور: <strong>{active?.teamName}</strong> — اللاعب: <strong>{active?.playerName}</strong></p>
            <p>الوقت المتبقي: <strong>{seconds}</strong> ثانية {game.paused?"(متوقف)":""}</p>{game.status==="ready"&&<p className="muted">التلميح جاهز — ابدأ الوقت عندما يستعد اللاعب.</p>}
            <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10,marginTop:14}}>
              {participants.map((p:any)=><div key={p.teamId} style={{padding:12,border:"1px solid rgba(255,255,255,.14)",borderRadius:12}}>
                <strong>{p.teamName}</strong><p>{p.playerName}</p><span>انتصارات: {game.wins?.[p.teamId]||0}</span>
                {Number(game.bonusCluesByTeam?.[p.teamId]||0)>0&&<p>تلميحان إضافيان: {game.bonusCluesByTeam[p.teamId]}</p>}
              </div>)}
            </div>
          </div>
          <div style={{marginTop:20,padding:16,border:"1px solid rgba(255,255,255,.14)",borderRadius:14}}>
            <strong>التلميح المباشر (يظهر لك وحدك أثناء الكتابة)</strong>
            <p style={{whiteSpace:"pre-wrap",minHeight:34,marginTop:10}}>{game.draft||"بانتظار كتابة اللاعب..."}</p>
            {game.status==="ready"&&<button className="primary" disabled={busy} onClick={()=>action("start_timer")}>ابدأ وقت التلميح — {game.clueSeconds||30} ثانية ▶</button>}
            {game.status==="submitted"&&<div className="actions">
              <button className="primary" disabled={busy} onClick={()=>action("approve")}>قبول التلميح وبدء {game.guessSeconds ?? 30} ثانية للتخمين</button>
              <button className="secondary" disabled={busy} onClick={()=>action("reject")}>رفض وإعادته للتعديل</button>
            </div>}
            {game.status==="guessing"&&<div className="actions">
              {participants.map((p:any)=><button key={p.teamId} className="primary" disabled={busy} onClick={()=>action("award_round",{winnerTeamId:p.teamId})}>الفائز: {p.teamName}</button>)}
              <button className="secondary" disabled={busy} onClick={()=>action("next_clue")}>لم تُعرف الكلمة — تلميح جديد</button>
              <button className="secondary" disabled={busy} onClick={()=>action("next_turn")}>انتقل للفريق الآخر</button>
            </div>}
            {game.status==="writing"&&seconds===0&&!game.paused&&<button className="primary" disabled={busy} onClick={()=>action("next_turn")}>انتهى الوقت — الفريق الآخر يحصل على تلميحين إضافيين</button>}
            {(game.status==="writing"||game.status==="guessing")&&seconds>0&&!game.paused&&<button className="secondary" disabled={busy} onClick={()=>action("pause")}>إيقاف المؤقت مؤقتاً</button>}
            {game.paused&&<button className="primary" disabled={busy} onClick={()=>action("resume")}>استئناف المؤقت</button>}
            {game.status==="round_complete"&&!finished&&<button className="primary" disabled={busy} onClick={()=>action("next_turn")}>ابدأ الكلمة التالية ←</button>}
            {finished&&<p className="muted">انتهت الكلمات الخمس. الفائز بالفقرة: {game.paragraphWinner?participants.find((p:any)=>p.teamId===game.paragraphWinner)?.teamName:"تعادل"}.</p>}
          </div>
        </>}
      {error&&<p role="alert" className="error-message">{error}</p>}{notice&&<p role="status">{notice}</p>}
    </section>
  </main>;
}
