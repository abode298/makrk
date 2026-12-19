"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
export default function ParagraphThreeHostPage(){
 const [code,setCode]=useState("");const [token,setToken]=useState("");const [game,setGame]=useState<any>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [seconds,setSeconds]=useState(0);
 async function load(c=code,t=token){if(!c||!t)return;const r=await fetch(`/api/rooms/${encodeURIComponent(c)}/host/paragraph-three`,{headers:{"x-host-token":t},cache:"no-store"});const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر تحميل الفقرة.");setGame(j.gameState?.paragraphThree||null);}
 useEffect(()=>{const c=new URLSearchParams(location.search).get("code")?.toUpperCase()||"";const t=sessionStorage.getItem(`makrk-host-${c}`)||"";setCode(c);setToken(t);if(c&&t)load(c,t).catch(e=>setError(e.message));else setError("افتح الفقرة من لوحة المضيف.");},[]);
 useEffect(()=>{if(!code||!token)return;const id=setInterval(()=>load().catch(e=>setError(e.message)),1100);return()=>clearInterval(id);},[code,token]);
 useEffect(()=>{if(!game?.deadlineAt){setSeconds(0);return;}const tick=()=>setSeconds(Math.max(0,Math.ceil((new Date(game.deadlineAt).getTime()-Date.now())/1000)));tick();const id=setInterval(tick,200);return()=>clearInterval(id);},[game?.deadlineAt]);
 useEffect(()=>{if(game?.status==="challenge"&&game?.deadlineAt&&Date.now()>=new Date(game.deadlineAt).getTime()&&!busy)void action("finish_challenge");},[game?.status,seconds]);
 async function action(name:string){setBusy(true);setError("");try{const r=await fetch(`/api/rooms/${encodeURIComponent(code)}/host/paragraph-three`,{method:"PATCH",headers:{"Content-Type":"application/json","x-host-token":token},body:JSON.stringify({action:name})});const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر تنفيذ الأمر.");setGame(j.gameState?.paragraphThree||null);}catch(e){setError(e instanceof Error?e.message:"حدث خطأ.");}finally{setBusy(false);}}
 const active=game?.participants?.[game?.activeBidderIndex];const high=game?.participants?.find((p:any)=>p.teamId===game?.highBidTeamId);
 return <main className="subpage"><header className="subnav"><Link className="brand" href={`/host?code=${encodeURIComponent(code)}`}>MAKRK<span>مكرك</span></Link><Link className="back" href={`/host?code=${encodeURIComponent(code)}`}>لوحة المضيف ←</Link></header><section className="panel">
 <span className="eyebrow">PARAGRAPH 03</span><h1>إدارة ورّط خويك</h1>
 {!game?<><p className="muted">مواجهة بين فريقين، خمسة مزادات، ومشارك عشوائي من كل فريق.</p><button className="primary" disabled={busy||!token} onClick={()=>action("start")}>ابدأ ورّط خويك ←</button></>:<>
 <div className="session-box"><p>السؤال {game.round} من 5</p><h2>{game.currentAuction?.prompt||game.auctions?.[game.round-1]?.prompt}</h2><p>الفئة: {game.currentAuction?.categoryName||game.auctions?.[game.round-1]?.categoryName}</p>
 <div className="tv-teams">{game.participants?.map((p:any)=><div className="tv-team" key={p.teamId}><strong>{p.teamName}</strong><span>{p.playerName}</span><small>{game.bids?.[p.teamId]?(`المزايدة: ${game.bids[p.teamId]}`):"بانتظار المزايدة"}</small></div>)}</div></div>
 {game.status==="bidding"&&<div className="session-box"><h2>المزاد</h2><p>أعلى رقم: <strong>{game.highBid}</strong> — {high?.teamName}</p><p>الدور الآن: <strong>{active?.teamName}</strong> ({active?.playerName})</p><p>{game.highBid>0?"ارفع الرقم أو انسحب إذا كنت الفريق المنافس.":"هذا الفريق يبدأ بطرح أول رقم."}</p><p className="muted">المشارك يرفع الرقم من جواله أو ينسحب. الفريق الذي ينسحب يخسر المزاد.</p></div>}
 {game.status==="challenge"&&<div className="session-box"><h2>وقت التحدي</h2><p>الفريق المنفذ: <strong>{high?.teamName}</strong></p><p>المطلوب: {game.highBid} إجابة صحيحة</p><h2 style={{fontSize:42}}>{seconds} ثانية</h2><h3>{game.challengeCount} / {game.highBid}</h3><button className="primary" disabled={busy||seconds===0||game.challengeCount>=game.highBid} onClick={()=>action("count_answer")}>+ إجابة صحيحة</button><button className="secondary" disabled={busy} onClick={()=>action("finish_challenge")}>إنهاء التحدي</button></div>}
 {game.status==="round_complete"&&<div className="session-box"><h2>{game.message}</h2><p>النتيجة: {game.challengeCount} / {game.highBid}</p><p>الفائز بالسؤال: {game.participants?.find((p:any)=>p.teamId===game.roundWinnerTeamId)?.teamName||"—"}</p><button className="primary" disabled={busy} onClick={()=>action("next_question")}>{game.round===5?"عرض النتيجة النهائية":"السؤال التالي ←"}</button></div>}
 {game.status==="paragraph_complete"&&<div className="session-box"><h2>انتهت الفقرة</h2><p>الفائز: {game.participants?.find((p:any)=>p.teamId===game.winnerTeamId)?.teamName||"تعادل"}</p><p>{game.history?.map((h:any)=>`س${h.round}: ${h.challengeCount}/${h.highBid}`).join(" — ")}</p></div>}
 </>}
 {error&&<p className="error-message" role="alert">{error}</p>}
 </section></main>;
}
