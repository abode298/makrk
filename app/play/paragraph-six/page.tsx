"use client";
import Link from "next/link";
import PlayerWaitButton from "../wait-button";
import {useEffect,useState} from "react";
export default function ParagraphSixPlayerPage(){
 const[code,setCode]=useState(""),[token,setToken]=useState(""),[data,setData]=useState<any>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[now,setNow]=useState(Date.now());
 async function load(c=code,t=token){if(!c||!t)return;const r=await fetch(`/api/rooms/${encodeURIComponent(c)}/player/paragraph-six`,{headers:{"x-player-token":t},cache:"no-store"});const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر تحميل الفقرة.");setData(j);}
 useEffect(()=>{const c=new URLSearchParams(location.search).get("code")?.toUpperCase()||"";let t="";try{t=JSON.parse(localStorage.getItem(`makrk-player-${c}`)||"{}").token||"";}catch{}setCode(c);setToken(t);if(c&&t)load(c,t).catch(e=>setError(e.message));else setError("ارجع لصفحة الانضمام وسجّل دخولك.");},[]);
 useEffect(()=>{if(!code||!token)return;const id=setInterval(()=>load().catch(e=>setError(e.message)),500);return()=>clearInterval(id);},[code,token]);
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),200);return()=>clearInterval(id);},[]);
 async function buzz(){setBusy(true);setError("");try{const r=await fetch(`/api/rooms/${encodeURIComponent(code)}/player/paragraph-six`,{method:"POST",headers:{"x-player-token":token}});const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر الضغط.");await load();}catch(e){setError(e instanceof Error?e.message:"تعذر الضغط.");}finally{setBusy(false);}}
 const g=data?.game,teamId=data?.player?.teamId,lockUntil=Number(g?.lockedUntilByTeam?.[teamId]||0),locked=lockUntil>now;
 return <main className="subpage"><header className="subnav"><Link href="/" className="brand">MAKRK<span>مكرك</span></Link></header><section className="panel join-panel"><span className="eyebrow">PARAGRAPH 06</span><h1>الجواب المستخبي</h1>
 {!g?<p>{error||"بانتظار بدء الفقرة..."}</p>:<><p className="muted">أنت: {data.player.name}</p><h2>الجولة {g.roundIndex+1} من 3</h2><h2 style={{fontSize:25}}>{g.prompt}</h2>
 {g.revealedClues?.length>0&&<div className="session-box"><strong>القرائن المكتشفة</strong>{g.revealedClues.map((c:any,i:number)=><p key={i}>{i+1}. {c.prompt}</p>)}</div>}
 {g.status==="round_complete"||g.status==="paragraph_complete"?<p className="muted">انتهت الجولة.</p>:<><p className="muted">القرينة {g.questionIndex+1} من 3 — حاولوا معرفة الجواب النهائي واضغطوا الجرس للإجابة.</p><button className="primary" style={{width:"100%",minHeight:76,fontSize:26,marginTop:16}} disabled={busy||locked||!!g.buzz} onClick={buzz}>{locked?"فريقك موقوف "+Math.ceil((lockUntil-now)/1000)+" ث":g.buzz?"سبقك "+g.buzz.playerName+" بالضغط":"🔔 اضغط الجرس أولاً"}</button>{g.buzz&&<p className="muted">أول من ضغط: {g.buzz.playerName} — {g.buzz.teamName}</p>}{locked&&<p className="muted">لا يمكن لفريقك الضغط حتى انتهاء العقوبة.</p>}</>}
 {g.lastMessage&&<p className="muted">{g.lastMessage}</p>}</>}
 {g?.status==="paragraph_complete"&&<PlayerWaitButton code={code}/ >}{error&&<p role="alert" className="error-message">{error}</p>}</section></main>;
}
