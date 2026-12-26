"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Team = { id: string; name: string };
type Game = { status: string; title: string; categoryName: string; teams: Team[]; startingTeamId: string; currentTeamId: string; clue: string; clueNumber: number; guessesLeft: number; words: { id: string; text: string; role: string; revealed: boolean }[]; winnerTeamId?: string | null; message: string };

export default function CodenamesHost() {
  const [code,setCode]=useState(""),[id,setId]=useState(""),[token,setToken]=useState("");
  const [title,setTitle]=useState("كود نيمز"),[words,setWords]=useState<string[]>([]),[categories,setCategories]=useState<any[]>([]);
  const [teams,setTeams]=useState<Team[]>([]),[categoryId,setCategoryId]=useState(""),[game,setGame]=useState<Game|null>(null);
  const [clue,setClue]=useState(""),[count,setCount]=useState("1"),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const builtin = !id;
  const load=useCallback(async()=>{
    if(!code||!token)return;
    const url=`/api/rooms/${encodeURIComponent(code)}/host/codenames${id?`?id=${encodeURIComponent(id)}`:""}`;
    const r=await fetch(url,{headers:{"x-host-token":token},cache:"no-store"});
    const d=await r.json();if(!r.ok)throw new Error(d.error||"تعذر التحميل");
    setTitle(d.title||"كود نيمز");setWords(Array.isArray(d.words)?d.words:[]);setCategories(d.categories||[]);
    setTeams(d.teams||[]);setCategoryId(v=>v||d.categories?.[0]?.id||"");setGame(d.game);
  },[code,id,token]);
  useEffect(()=>{const p=new URLSearchParams(location.search),c=(p.get("code")||"").toUpperCase(),i=p.get("id")||"";setCode(c);setId(i);setToken(sessionStorage.getItem(`makrk-host-${c}`)||"");},[]);
  useEffect(()=>{if(!code||!token)return;void load().catch(e=>setError(e.message));const t=setInterval(()=>void load().catch(e=>setError(e.message)),600);return()=>clearInterval(t);},[code,token,load]);
  async function act(action:string,extra:any={}){setBusy(true);setError("");try{const r=await fetch(`/api/rooms/${encodeURIComponent(code)}/host/codenames`,{method:"PATCH",headers:{"Content-Type":"application/json","x-host-token":token},body:JSON.stringify({action,builtin,paragraphId:id,categoryId,...extra})});const d=await r.json();if(!r.ok)throw new Error(d.error||"تعذر تنفيذ الأمر");setGame(d.game||null);}catch(e){setError(e instanceof Error?e.message:"حدث خطأ");}finally{setBusy(false);}}
  const current=game?.teams?.find(t=>t.id===game.currentTeamId);const colors:any={};if(game?.teams?.[0]){colors[game.teams[0].id]="#3288ff";colors[game.teams[1]?.id||""]="#20b56b";}
  const ready=builtin?words.length>=25:categories.some(c=>c.id===categoryId&&c.itemCount>=25);
  return <main className="subpage"><header className="subnav"><Link className="brand" href="/">MAKRK<span>مكرك</span></Link><Link className="back" href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`}>لوحة المضيف ←</Link></header><section className="panel" dir="rtl">
    <span className="eyebrow">PARAGRAPH 12 · CODENAMES</span><h1>{title}</h1>
    <p className="muted">المضيف يرى توزيع الألوان السري. شاشة التلفزيون تعرض الكلمات فقط، وتكشف لون كل كلمة عند اختيارها.</p>
    {error&&<p className="error-message">{error}</p>}
    {!game?<><div className="session-box"><strong>{builtin?"مكتبة الكلمات المعتمدة":"الفئة التي تحتوي الكلمات"}</strong>
      {builtin?<><p>الكلمات المحفوظة في إدارة الفقرة 12: <b>{words.length}</b> كلمة فريدة.</p><p className="muted">يلزم 25 كلمة على الأقل. يختار النظام 25 كلمة عشوائياً في كل مرة، ثم يوزعها: 9 للفريق البادئ، 8 للفريق الثاني، 7 محايدة، وكلمة قاتلة.</p><Link className="secondary" href="/admin/paragraph/12">إدارة الكلمات ←</Link></>:<><select className="field" value={categoryId} onChange={e=>setCategoryId(e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.name} · {c.itemCount} كلمة</option>)}</select><p className="muted">يلزم 25 كلمة على الأقل في الفئة.</p></>}
      <button className="primary" style={{marginTop:16}} disabled={busy||!ready} onClick={()=>void act("start",{builtin})}>ابدأ كود نيمز ←</button>
    </div></>:game.status!=="playing"?<div className="session-box"><h2>انتهت كود نيمز</h2><h3>الفائز: {game.teams.find(t=>t.id===game.winnerTeamId)?.name||"—"}</h3><p>{game.message}</p><Link className="secondary" href={`/host?code=${encodeURIComponent(code)}#paragraph-selection`}>العودة إلى لوحة المضيف</Link></div>:<>
      <div className="session-box"><h2>الدور الحالي: <span style={{color:colors[game.currentTeamId]}}>{current?.name}</span></h2><p>الفريق الذي يبدأ: {game.teams.find(t=>t.id===game.startingTeamId)?.name}</p>
      {game.clue?<><h3>التلميح: {game.clue} — {game.clueNumber}</h3><p>المحاولات المتبقية: {game.guessesLeft}</p></>:<p>أدخل تلميح قائد الفريق وعدد الكلمات قبل التخمين.</p>}
      <div style={{display:"grid",gridTemplateColumns:"repeat(5,minmax(0,1fr))",gap:7,marginTop:16}}>{game.words.map((w,i)=><div key={w.id} style={{minHeight:70,padding:5,borderRadius:9,display:"grid",placeItems:"center",textAlign:"center",fontWeight:800,fontSize:13,background:w.revealed?(w.role==="assassin"?"#252525":w.role==="neutral"?"#d8c59c":colors[w.role]):w.role==="assassin"?"#8b3030":w.role==="neutral"?"#d8c59c":colors[w.role],color:w.role==="neutral"?"#201a12":"white",border:w.revealed?"4px solid white":"1px solid rgba(255,255,255,.2)"}}>{w.text}<small style={{fontSize:9}}>{w.revealed?"مكشوف":w.role==="assassin"?"قاتلة":w.role==="neutral"?"محايد":game.teams.find(t=>t.id===w.role)?.name}</small></div>)}</div>
      {!game.clue?<div style={{marginTop:18,display:"grid",gap:9}}><label className="field-label">تلميح قائد الفريق</label><input className="field" value={clue} onChange={e=>setClue(e.target.value)} placeholder="مثال: بحر" maxLength={60}/><label className="field-label">عدد الكلمات المرتبطة</label><select className="field" value={count} onChange={e=>setCount(e.target.value)}>{Array.from({length:9},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}</select><button className="primary" disabled={busy||!clue.trim()} onClick={()=>{void act("clue",{clue,count:Number(count)});setClue("");}}>اعتماد التلميح وبدء التخمين</button></div>:<><strong>اضغط على الكلمة التي اختارها الفريق:</strong><div style={{display:"grid",gridTemplateColumns:"repeat(5,minmax(0,1fr))",gap:7,marginTop:12}}>{game.words.map((w,i)=><button key={w.id} className="secondary" disabled={busy||w.revealed} onClick={()=>void act("select",{index:i})} style={{padding:7,minHeight:52,fontSize:12,opacity: w.revealed ? 0.45 : 1}}>{w.text}</button>)}</div><button className="secondary" style={{marginTop:12}} disabled={busy} onClick={()=>void act("end_turn")}>إنهاء دور الفريق</button></>}
      <p className="muted">{game.message}</p></div>
    </>}
  </section></main>;
}
