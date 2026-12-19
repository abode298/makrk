"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
export default function PlayPage(){
 const [code,setCode]=useState("");const [token,setToken]=useState("");const [game,setGame]=useState<any>(null);
 const [draft,setDraft]=useState("");const [error,setError]=useState("");const [seconds,setSeconds]=useState(30);const [busy,setBusy]=useState(false);
 const draftRef=useRef("");const activeRef=useRef(false);
 async function load(c=code,t=token){
  if(!c||!t)return;
  const response=await fetch(`/api/rooms/${encodeURIComponent(c)}/player/paragraph-four`,{headers:{"x-player-token":t},cache:"no-store"});
  const result=await response.json();if(!response.ok)throw new Error(result.error||"تعذر تحميل حالة اللاعب.");
  setGame(result.game);activeRef.current=!!result.isActivePlayer;
  if(result.isActivePlayer&&typeof result.game.draft==="string"&&result.game.draft!==draftRef.current){draftRef.current=result.game.draft;setDraft(result.game.draft);}
 }
 useEffect(()=>{
  const c=new URLSearchParams(window.location.search).get("code")?.toUpperCase()||"";
  let t="";try{t=JSON.parse(localStorage.getItem(`makrk-player-${c}`)||"{}").token||"";}catch{}
  setCode(c);setToken(t);if(c)fetch(`/api/rooms/${encodeURIComponent(c)}`,{cache:"no-store"}).then(r=>r.json()).then(j=>{if(j.room?.gameState?.currentParagraph===3)window.location.replace(`/play/paragraph-three?code=${encodeURIComponent(c)}`);else if(j.room?.gameState?.currentParagraph===5)window.location.replace(`/play/paragraph-five?code=${encodeURIComponent(c)}`);else if(j.room?.gameState?.currentParagraph===6)window.location.replace(`/play/paragraph-six?code=${encodeURIComponent(c)}`);else if(j.room?.gameState?.currentParagraph===7)window.location.replace(`/play/paragraph-seven?code=${encodeURIComponent(c)}`);else if(j.room?.gameState?.currentParagraph===8)window.location.replace(`/play/paragraph-eight?code=${encodeURIComponent(c)}`);else if(j.room?.gameState?.currentParagraph===9)window.location.replace(`/play/paragraph-nine?code=${encodeURIComponent(c)}`);else if(j.room?.gameState?.currentParagraph===10)window.location.replace(`/play/paragraph-ten?code=${encodeURIComponent(c)}`);else if(j.room?.gameState?.currentParagraph===11)window.location.replace(`/play/paragraph-eleven?code=${encodeURIComponent(c)}`);}).catch(()=>{});if(c&&t)load(c,t).catch(e=>setError(e.message));else setError("ما لقينا رمز دخولك. ارجع لصفحة الانضمام وسجّل دخولك للجلسة.");
 },[]);
 useEffect(()=>{if(!code||!token)return;const timer=window.setInterval(()=>load().catch(e=>setError(e.message)),1100);return()=>window.clearInterval(timer);},[code,token]);
 useEffect(()=>{
  if(game?.paused){setSeconds(Math.ceil((Number(game.remainingMs)||0)/1000));return;}
  if(!game?.deadlineAt){setSeconds(30);return;}
  const update=()=>setSeconds(Math.max(0,Math.ceil((new Date(game.deadlineAt).getTime()-Date.now())/1000)));
  update();const timer=window.setInterval(update,250);return()=>window.clearInterval(timer);
 },[game?.deadlineAt,game?.paused,game?.remainingMs]);
 useEffect(()=>{
  if(!activeRef.current||game?.status!=="writing"||!code||!token)return;
  const timer=window.setTimeout(async()=>{
   try{await fetch(`/api/rooms/${encodeURIComponent(code)}/player/paragraph-four`,{method:"PATCH",headers:{"Content-Type":"application/json","x-player-token":token},body:JSON.stringify({action:"draft",text:draft})});}
   catch{}
  },300);
  return()=>window.clearTimeout(timer);
 },[draft,game?.status,code,token]);
 async function submit(){
  setBusy(true);setError("");
  try{const response=await fetch(`/api/rooms/${encodeURIComponent(code)}/player/paragraph-four`,{method:"PATCH",headers:{"Content-Type":"application/json","x-player-token":token},body:JSON.stringify({action:"submit",text:draftRef.current})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"تعذر إرسال التلميح.");await load();
  }catch(e){setError(e instanceof Error?e.message:"تعذر الإرسال.");}finally{setBusy(false);}
 }
 const isActive=activeRef.current;
 return <main className="subpage"><header className="subnav"><Link href="/" className="brand">MAKRK<span>مكرك</span></Link><Link href="/" className="back">الرئيسية ←</Link></header>
 <section className="panel join-panel"><span className="eyebrow">PARAGRAPH 04</span><h1>الشفرة</h1>
 {!game?<p className="muted">{error||"بانتظار بدء الفقرة من المضيف..."}</p>:<>
 <h2>الجولة {game.round} من 5</h2>
 <p className="muted">{isActive?"أنت صاحب الدور. أعطِ زميلك تلميحاً دون كشف الكلمة.":"انتظر دور فريقك، وتابع التلميح المعروض."}</p>
 <p>الوقت المتبقي: <strong>{isActive?seconds:"—"}</strong> {isActive&&game.paused?"(المؤقت متوقف)":""}</p>
 {game.visibleClue&&<div className="session-box"><strong>التلميح المعتمد</strong><p>{game.visibleClue}</p></div>}
 {isActive&&game.status==="writing"?<>
 <label className="field-label" htmlFor="clue">اكتب تلميحك</label>
 <textarea id="clue" className="field" rows={4} maxLength={240} value={draft} onChange={e=>{draftRef.current=e.target.value;setDraft(e.target.value);}} placeholder="اكتب تلميحاً يساعد زميلك..." />
 <button className="primary" disabled={busy||!draft.trim()||seconds===0} onClick={submit}>{busy?"جارٍ الإرسال...":"إرسال للمضيف"}</button>
 <p className="muted">المضيف يشاهد كتابتك مباشرة، ولن يظهر التلميح للجميع إلا بعد موافقته.</p>
 </>:isActive&&game.status==="submitted"?<p className="muted">أرسلت التلميح. انتظر قرار المضيف؛ إذا رفضه تقدر تعدّله ضمن الوقت المتبقي.</p>:<p className="muted">بانتظار المضيف أو دور الفريق الآخر.</p>}
 </>}
 {error&&<p role="alert" className="error-message">{error}</p>}
 </section></main>;
}
