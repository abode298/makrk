"use client";
import {useEffect,useState} from "react";
import{supabase}from"@/lib/supabase/client";
type Q={id:string;prompt:string;answer:string};
type Category={id:string;name:string;questions:Q[]};
const uid=()=>crypto.randomUUID();
const blank=():Q=>({id:uid(),prompt:"",answer:""});
const blankCategory=(n:number):Category=>({id:uid(),name:"فئة "+n,questions:Array.from({length:5},blank)});
function normalize(content:any):Category[]{
 if(Array.isArray(content?.categories))return content.categories.map((c:any,i:number)=>({id:c.id||uid(),name:c.name||"فئة "+(i+1),questions:Array.from({length:5},(_,n)=>{const q=c.questions?.[n];return q?{id:q.id||uid(),prompt:q.prompt||"",answer:String(q.answer??"")}:blank();})}));
 if(Array.isArray(content?.questions)&&content.questions.length){const groups:Category[]=[];for(let i=0;i<content.questions.length;i+=5){groups.push({id:uid(),name:"فئة "+(groups.length+1),questions:Array.from({length:5},(_,n)=>{const q=content.questions[i+n];return q?{id:q.id||uid(),prompt:q.prompt||"",answer:String(q.answer??"")}:blank();})});}return groups;}
 return [blankCategory(1)];
}
export default function ParagraphNineEditor(){
 const[categories,C]=useState<Category[]>([blankCategory(1)]);
 const[loading,L]=useState(true),[busy,B]=useState(false),[error,E]=useState(""),[note,N]=useState("");
 async function token(){if(!supabase)throw Error("إعدادات الاتصال غير مكتملة.");const{data}=await supabase.auth.getSession();if(!data.session?.access_token)throw Error("سجّل الدخول مجدداً.");return data.session.access_token;}
 useEffect(()=>{(async()=>{try{const t=await token(),r=await fetch("/api/admin/paragraph-content?paragraph=9",{headers:{Authorization:"Bearer "+t}}),j=await r.json();if(!r.ok)throw Error(j.error);C(normalize(j.content));}catch(e){E(e instanceof Error?e.message:"تعذر التحميل.");}finally{L(false);}})();},[]);
 function setCategory(i:number,v:string){C(a=>a.map((x,n)=>n===i?{...x,name:v}:x));}
 function setQuestion(ci:number,qi:number,k:"prompt"|"answer",v:string){C(a=>a.map((cat,i)=>i===ci?{...cat,questions:cat.questions.map((q,n)=>n===qi?{...q,[k]:v}:q)}:cat));}
 function addCategory(){C(a=>[...a,blankCategory(a.length+1)]);}
 function removeCategory(i:number){C(a=>a.filter((_,n)=>n!==i));}
 async function save(){B(true);E("");N("");try{if(!categories.length||categories.some(c=>!c.name.trim()||c.questions.length!==5||c.questions.some(q=>!q.prompt.trim()||q.answer.trim()===""||!Number.isSafeInteger(Number(q.answer))||Math.abs(Number(q.answer))>1000000000)))throw Error("كل فئة تحتاج اسماً وخمسة أسئلة مكتملة بإجابات رقمية صحيحة.");const t=await token(),r=await fetch("/api/admin/paragraph-content",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},body:JSON.stringify({paragraphNumber:9,content:{categories:categories.map(c=>({...c,questions:c.questions.map(q=>({...q,answer:Number(q.answer)}))}))}})}),j=await r.json();if(!r.ok)throw Error(j.error);N("تم حفظ الفئات والأسئلة والإجابات السرية.");}catch(e){E(e instanceof Error?e.message:"تعذر الحفظ.");}finally{B(false);}}
 if(loading)return <p>جارٍ تحميل الفئات...</p>;
 return <div className="paragraph-content-editor"><p className="admin-muted">قسّم الأسئلة إلى فئات. كل فئة تحتوي خمسة أسئلة، ويمكنك إضافة أي عدد من الفئات.</p>{categories.map((cat,ci)=><details className="session-box" key={cat.id} style={{marginTop:14}}><summary style={{cursor:"pointer",fontWeight:700,padding:"4px 0"}}><span>الفئة {ci+1} · {cat.name || "بدون اسم"}</span><span className="admin-muted">5 أسئلة</span></summary><div style={{paddingTop:12}}> <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><strong>الفئة {ci+1}</strong><button type="button" className="secondary" onClick={()=>removeCategory(ci)} disabled={categories.length===1}>حذف الفئة</button></div><label className="field-label">اسم الفئة</label><input className="field" value={cat.name} onChange={e=>setCategory(ci,e.target.value)} placeholder="مثلاً: معلومات عامة"/>{cat.questions.map((q,qi)=><div key={q.id} style={{marginTop:14,paddingTop:12,borderTop:"1px solid rgba(255,255,255,.12)"}}><strong>السؤال {qi+1}</strong><label className="field-label">نص السؤال</label><textarea className="field" rows={3} value={q.prompt} onChange={e=>setQuestion(ci,qi,"prompt",e.target.value)}/><label className="field-label">الإجابة الصحيحة (رقم)</label><input className="field" type="number" value={q.answer} onChange={e=>setQuestion(ci,qi,"answer",e.target.value)}/></div>)}</div></details>)}<button type="button" className="secondary" style={{marginTop:14}} onClick={addCategory}>＋ إضافة فئة جديدة</button><button className="primary" style={{marginTop:14,marginInlineStart:8}} disabled={busy||categories.length===0} onClick={save}>{busy?"جارٍ الحفظ...":"حفظ الفئات ←"}</button>{error&&<p className="error-message">{error}</p>}{note&&<p>{note}</p>}</div>;
}
