"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import PlayerWaitButton from "./wait-button";
export default function PlayPage(){
 const [code,setCode]=useState("");const [token,setToken]=useState("");const [game,setGame]=useState<any>(null);
 const [draft,setDraft]=useState("");const [error,setError]=useState("");const [waitForParagraph,setWaitForParagraph]=useState<number|null>(null);const [waitingForIntro,setWaitingForIntro]=useState(false);const [seconds,setSeconds]=useState(30);const [busy,setBusy]=useState(false);
 const draftRef=useRef("");const activeRef=useRef(false);
 async function load(c=code,t=token){
  if(!c||!t)return;
  const response=await fetch(`/api/rooms/${encodeURIComponent(c)}/player/paragraph-four`,{headers:{"x-player-token":t},cache:"no-store"});
  const result=await response.json();if(!response.ok)throw new Error(result.error||"تعذر تحميل حالة اللاعب.");
  setGame(result.game);activeRef.current=!!result.isActivePlayer;
  if(result.isActivePlayer&&typeof result.game.draft==="string"&&result.game.draft!==draftRef.current){draftRef.current=result.game.draft;setDraft(result.game.draft);}
 }
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);const c=params.get("code")?.toUpperCase()||"";const waiting=params.get("wait")==="1";
  let t="";try{t=JSON.parse(localStorage.getItem(`makrk-player-${c}`)||"{}").token||"";}catch{}
  setCode(c);setToken(t);
  if(!c||!t){setError("ما لقينا رمز دخولك. ارجع لصفحة الانضمام وسجّل دخولك للجلسة.");return;}
  fetch(`/api/rooms/${encodeURIComponent(c)}`,{cache:"no-store"}).then(r=>r.json()).then(j=>{
   const paragraph=Number(j.room?.gameState?.currentParagraph||0);
   if(j.room?.gameState?.paragraphIntro?.status==="waiting"){setWaitForParagraph(paragraph);setWaitingForIntro(true);setGame({status:"spectating",currentParagraph:paragraph,title:"شرح الفقرة على شاشة التلفزيون",waitingForIntro:true});return;}
   if(waiting){setWaitForParagraph(paragraph);setGame({status:"spectating",currentParagraph:paragraph,title:"بانتظار الفقرة التالية"});return;}
   const routes:Record<number,string>={3:"three",5:"five",6:"six",7:"seven",8:"eight",9:"nine",10:"ten",11:"eleven"};
   if(paragraph===12||Number(j.room?.gameState?.codenames?.paragraphNumber||12)===paragraph){window.location.replace(`/play/codenames?code=${encodeURIComponent(c)}`);return;}
   if(routes[paragraph]){window.location.replace(`/play/paragraph-${routes[paragraph]}?code=${encodeURIComponent(c)}`);return;}
   if(paragraph===1||paragraph===2){setGame({status:"spectating",currentParagraph:paragraph});return;}
   if(paragraph===4){load(c,t).catch(e=>setError(e.message));return;}
   if(paragraph>11){setGame({status:"spectating",currentParagraph:paragraph,title:j.room?.gameState?.customParagraph?.title||"فقرة إضافية",paragraphComplete:j.room?.gameState?.customParagraph?.status==="paragraph_complete"});return;}
   setError("الفقرة لم تبدأ بعد.");
  }).catch(()=>setError("تعذر تحميل حالة الجلسة."));
 },[]);
 useEffect(()=>{
  if(game?.status!=="spectating"||!code||!token)return;
  const timer=window.setInterval(async()=>{
   try{
    const response=await fetch(`/api/rooms/${encodeURIComponent(code)}`,{cache:"no-store"});
    const result=await response.json();
    const paragraph=Number(result.room?.gameState?.currentParagraph||0);
    if(result.room?.gameState?.paragraphIntro?.status==="waiting"){setWaitingForIntro(true);setWaitForParagraph(paragraph);setGame({status:"spectating",currentParagraph:paragraph,title:"شرح الفقرة على شاشة التلفزيون",waitingForIntro:true});return;}
    if(waitingForIntro){setWaitingForIntro(false);setWaitForParagraph(null);}
    else if(waitForParagraph!==null){if(paragraph===waitForParagraph||paragraph===0)return;setWaitForParagraph(null);}
    if(paragraph===1||paragraph===2){setGame({status:"spectating",currentParagraph:paragraph});return;}
    const routes:Record<number,string>={3:"three",5:"five",6:"six",7:"seven",8:"eight",9:"nine",10:"ten",11:"eleven"};
    if(paragraph===12||Number(result.room?.gameState?.codenames?.paragraphNumber||12)===paragraph){window.location.replace(`/play/codenames?code=${encodeURIComponent(code)}`);return;}
    if(routes[paragraph])window.location.replace(`/play/paragraph-${routes[paragraph]}?code=${encodeURIComponent(code)}`);
    else if(paragraph===4)await load(code,token);
    else if(paragraph>11)setGame({status:"spectating",currentParagraph:paragraph,title:result.room?.gameState?.customParagraph?.title||"فقرة إضافية",paragraphComplete:result.room?.gameState?.customParagraph?.status==="paragraph_complete"});
   }catch{}
  },1000);
  return()=>window.clearInterval(timer);
 },[game?.status,code,token,waitForParagraph,waitingForIntro]);
 useEffect(()=>{if(!code||!token||game?.status==="spectating")return;const timer=window.setInterval(()=>load().catch(e=>setError(e.message)),500);return()=>window.clearInterval(timer);},[code,token,game?.status]);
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
 <section className="panel join-panel"><span className="eyebrow">{game?.status==="spectating"?`PARAGRAPH ${String(game.currentParagraph).padStart(2,"0")}`:"PARAGRAPH 04"}</span><h1>{game?.status==="spectating"?(game.title || (game.currentParagraph===1?"شف الوقت ينقص ويزيد":"اكشط وأخسر")):"الشفرة"}</h1>
 {game?.status==="spectating"?<div className="session-box"><h2>الفقرة {game.currentParagraph}</h2><p>{game.waitingForIntro?"اقرؤوا شرح الفقرة على شاشة التلفزيون وانتظروا المضيف حتى يتخطى الشرح.":"هذه الفقرة يديرها المضيف مباشرة. تابعوا شاشة التلفزيون وانتظروا انتقال الفقرة التالية."}</p>{game.paragraphComplete&&<PlayerWaitButton code={code}/ >}{game.waitingForIntro&&<p className="muted">ستفتح واجهة اللعب تلقائياً بعد تخطي الشرح.</p>}{!game.waitingForIntro&&waitForParagraph!==null&&<p className="muted">ستنتقل تلقائياً عند بدء الفقرة التالية.</p>}</div>:!game?<p className="muted">{error||"بانتظار بدء الفقرة من المضيف..."}</p>:<>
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
 {game?.status==="paragraph_complete"&&<PlayerWaitButton code={code}/ >}
 {error&&<p role="alert" className="error-message">{error}</p>}
 </section></main>;
}
