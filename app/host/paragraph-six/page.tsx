"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
export default function ParagraphSixHostPage(){
 const[code,setCode]=useState(""),[token,setToken]=useState(""),[game,setGame]=useState<any>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function load(c=code,t=token){if(!c||!t)return;const r=await fetch(`/api/rooms/${encodeURIComponent(c)}/host/paragraph-six`,{headers:{"x-host-token":t},cache:"no-store"});const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر تحميل الفقرة.");setGame(j.game);}
 useEffect(()=>{const c=new URLSearchParams(location.search).get("code")?.toUpperCase()||"",t=sessionStorage.getItem(`makrk-host-${c}`)||"";setCode(c);setToken(t);if(c&&t)load(c,t).catch(e=>setError(e.message));else setError("افتح الصفحة من لوحة المضيف.");},[]);
 useEffect(()=>{if(!code||!token)return;const id=setInterval(()=>load().catch(e=>setError(e.message)),500);return()=>clearInterval(id);},[code,token]);
 async function action(name:string){setBusy(true);setError("");try{const r=await fetch(`/api/rooms/${encodeURIComponent(code)}/host/paragraph-six`,{method:"PATCH",headers:{"Content-Type":"application/json","x-host-token":token},body:JSON.stringify({action:name})});const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر تنفيذ الأمر.");setGame(j.game);}catch(e){setError(e instanceof Error?e.message:"حدث خطأ.");}finally{setBusy(false);}}
 const round=game?.rounds?.[game?.roundIndex],q=round?.questions?.[game?.questionIndex],finished=game?.status==="paragraph_complete";
 return <main className="subpage"><header className="subnav"><Link href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} className="brand">MAKRK<span>مكرك</span></Link><Link href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`} className="back">لوحة المضيف ←</Link></header><section className="panel"><span className="eyebrow">PARAGRAPH 06 · HIDDEN ANSWER</span><h1>الجواب المستخبي</h1>
 {!game?<><p className="muted">ثلاث جولات. اكشف القرائن الثلاث بالتتابع، والفريقان يحاولان معرفة الجواب النهائي.</p><button className="primary" disabled={busy||!token} onClick={()=>action("start")}>ابدأ الفقرة ←</button></>:<>
 <div className="session-box"><p>الجولة {game.roundIndex+1} من 3 — {round?.title}</p><h2 style={{fontSize:26}}>{game.status==="clue_question"?q?.prompt:game.status==="round_complete"?"انتهت الجولة":"انتهت الفقرة"}</h2>
 {game.status==="clue_question"&&<><p>القرينة {game.questionIndex+1} من 3</p></>}{game.revealedClues?.length>0&&<div className="session-box"><strong>القرائن المكتشفة</strong>{game.revealedClues.map((clue:any,index:number)=><p key={index}>{index+1}. {clue.prompt}</p>)}</div>}{(game.status==="round_complete"||game.status==="paragraph_complete")&&<><p className="eyebrow">الجواب النهائي المخفي</p><h2>{round?.finalAnswer}</h2><p>نقاط الجولة: {round?.points}</p></>}
 
 
 {game.buzz?<div style={{padding:14,border:"1px solid var(--cyan)",borderRadius:12,marginTop:14}}><strong>أول من ضغط الجرس</strong><h2>{game.buzz.playerName}</h2><p>{game.buzz.teamName}</p></div>:<p className="muted">بانتظار ضغط أحد اللاعبين على الجرس.</p>}
 <div className="tv-teams" style={{marginTop:16}}>{Object.entries(game.scores||{}).map(([id,score]:any)=><div className="tv-team" key={id}><strong>{game.history?.find((h:any)=>h.teamId===id)?.teamName||game.buzz?.teamName||"الفريق"}</strong><span>{score} نقطة</span></div>)}</div>
 {game.lastMessage&&<p className="muted">{game.lastMessage}</p>}</div>
 {game.status==="clue_question"&&!game.buzz&&game.questionIndex<2&&<button className="secondary" style={{marginTop:12}} disabled={busy} onClick={()=>action("reveal_next_clue")}>كشف القرينة التالية ←</button>}{game.buzz&&game.status==="clue_question"&&<div className="actions" style={{marginTop:16}}><button className="primary" disabled={busy} onClick={()=>action("mark_correct")}>الإجابة صحيحة ✓</button><button className="secondary" disabled={busy} onClick={()=>action("mark_wrong")}>الإجابة خطأ ✕ (إيقاف الفريق 10 ثوانٍ)</button></div>}
 {game.status==="round_complete"&&<><p>الفائز بالجولة: {game.history?.[game.history.length-1]?.teamName} — {game.history?.[game.history.length-1]?.points} نقطة</p><button className="primary" disabled={busy} onClick={()=>action("next_round")}>{game.roundIndex===2?"إنهاء الفقرة وعرض النتيجة":"ابدأ الجولة التالية ←"}</button></>}
 {finished&&<div className="session-box"><h2>النتيجة النهائية</h2>{Object.entries(game.scores||{}).map(([id,score]:any)=><p key={id}>{game.history?.find((h:any)=>h.teamId===id)?.teamName||"الفريق"}: {score} نقطة</p>)}<h3>{game.winnerTeamId?"انتهت الفقرة — الفائز":"انتهت الفقرة — تعادل"}</h3></div>}
 </>}
 {error&&<p role="alert" className="error-message">{error}</p>}</section></main>;
}
