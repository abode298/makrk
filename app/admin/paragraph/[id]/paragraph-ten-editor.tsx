"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase/client";
type Q={id:string;prompt:string;options:string[]};
const uid=()=>crypto.randomUUID();
const blank=():Q=>({id:uid(),prompt:"",options:["","","","",""]});
export default function ParagraphTenEditor(){
 const[questions,S]=useState<Q[]>([blank(),blank(),blank()]);
 const[loading,L]=useState(true),[busy,B]=useState(false),[error,E]=useState(""),[note,N]=useState("");
 async function token(){if(!supabase)throw Error("إعدادات الاتصال غير مكتملة.");const{data}=await supabase.auth.getSession();if(!data.session?.access_token)throw Error("سجّل الدخول مجدداً.");return data.session.access_token;}
 useEffect(()=>{(async()=>{try{const t=await token(),r=await fetch("/api/admin/paragraph-content?paragraph=10",{headers:{Authorization:"Bearer "+t}}),j=await r.json();if(!r.ok)throw Error(j.error);if(Array.isArray(j.content?.questions)&&j.content.questions.length===3)S(j.content.questions.map((q:Q)=>({...q,options:Array.from({length:5},(_,i)=>q.options?.[i]||"")})));}catch(e){E(e instanceof Error?e.message:"تعذر التحميل.");}finally{L(false);}})();},[]);
 function setQ(i:number,k:"prompt"|"options",v:string,oi?:number){S(a=>a.map((q,n)=>n!==i?q:k==="prompt"?{...q,prompt:v}:{...q,options:q.options.map((x,j)=>j===oi?v:x)}));}
 async function save(){B(true);E("");N("");try{if(questions.length!==3||questions.some(q=>!q.prompt.trim()||q.options.length!==5||q.options.some(x=>!x.trim())))throw Error("أكمل الأسئلة الثلاثة والخيارات الخمسة لكل سؤال.");const t=await token(),r=await fetch("/api/admin/paragraph-content",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},body:JSON.stringify({paragraphNumber:10,content:{questions}})}),j=await r.json();if(!r.ok)throw Error(j.error);N("تم حفظ الأسئلة الثلاثة.");}catch(e){E(e instanceof Error?e.message:"تعذر الحفظ.");}finally{B(false);}}
 if(loading)return <p>جارٍ تحميل الأسئلة...</p>;
 return <div className="paragraph-content-editor"><p className="admin-muted">أضف ثلاثة أسئلة شخصية، ولكل سؤال خمسة خيارات. اختيار اللاعب الأول هو الإجابة المرجعية لفريقه.</p>{questions.map((q,i)=><section className="session-box" key={q.id} style={{marginTop:14}}><strong>السؤال {i+1} من 3</strong><label className="field-label">نص السؤال</label><textarea className="field" rows={2} value={q.prompt} onChange={e=>setQ(i,"prompt",e.target.value)}/>{q.options.map((v,n)=><div key={n}><label className="field-label">الخيار {n+1}</label><input className="field" value={v} onChange={e=>setQ(i,"options",e.target.value,n)} placeholder={"الخيار "+(n+1)}/></div>)}</section>)}<button className="primary" style={{marginTop:16}} disabled={busy} onClick={save}>{busy?"جارٍ الحفظ...":"حفظ الأسئلة ←"}</button>{error&&<p className="error-message">{error}</p>}{note&&<p>{note}</p>}</div>;
}