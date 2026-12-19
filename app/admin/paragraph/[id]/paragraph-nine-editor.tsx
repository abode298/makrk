"use client";
import {useEffect,useState} from "react";
import{supabase}from"@/lib/supabase/client";
type Q={id:string;prompt:string;answer:string};
const uid=()=>crypto.randomUUID();
const blank=():Q=>({id:uid(),prompt:"",answer:""});
export default function ParagraphNineEditor(){
 const[q,S]=useState<Q[]>(Array.from({length:5},blank));
 const[loading,L]=useState(true),[busy,B]=useState(false),[error,E]=useState(""),[note,N]=useState("");
 async function token(){if(!supabase)throw Error("إعدادات الاتصال غير مكتملة.");const{data}=await supabase.auth.getSession();if(!data.session?.access_token)throw Error("سجّل الدخول مجدداً.");return data.session.access_token;}
 useEffect(()=>{(async()=>{try{const t=await token(),r=await fetch("/api/admin/paragraph-content?paragraph=9",{headers:{Authorization:"Bearer "+t}}),j=await r.json();if(!r.ok)throw Error(j.error);if(Array.isArray(j.content?.questions))S(j.content.questions.map((x:any)=>({id:x.id||uid(),prompt:x.prompt||"",answer:String(x.answer??"")})));}catch(e){E(e instanceof Error?e.message:"تعذر التحميل.");}finally{L(false);}})();},[]);
 function set(i:number,k:"prompt"|"answer",v:string){S(a=>a.map((x,n)=>n===i?{...x,[k]:v}:x));}
 function add(){S(a=>[...a,blank()]);}
 function remove(i:number){S(a=>a.filter((_,n)=>n!==i));}
 async function save(){B(true);E("");N("");try{if(q.length<1||q.some(x=>!x.prompt.trim()||x.answer.trim()===""||!Number.isSafeInteger(Number(x.answer))||Math.abs(Number(x.answer))>1000000000))throw Error("أضف سؤالاً واحداً على الأقل، وأكمل نص كل سؤال وإجابته الرقمية الصحيحة.");const t=await token(),r=await fetch("/api/admin/paragraph-content",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},body:JSON.stringify({paragraphNumber:9,content:{questions:q.map(x=>({...x,answer:Number(x.answer)}))}})}),j=await r.json();if(!r.ok)throw Error(j.error);N("تم حفظ الأسئلة والإجابات السرية.");}catch(e){E(e instanceof Error?e.message:"تعذر الحفظ.");}finally{B(false);}}
 if(loading)return <p>جارٍ تحميل الأسئلة...</p>;
 return <div className="paragraph-content-editor"><p className="admin-muted">أضف العدد الذي تريده من الأسئلة الرقمية. لن تظهر الإجابة الصحيحة إلا بعد كشف المضيف.</p>{q.map((x,i)=><section className="session-box" key={x.id} style={{marginTop:12}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><strong>السؤال {i+1}</strong><button type="button" className="secondary" onClick={()=>remove(i)}>حذف السؤال</button></div><label className="field-label">السؤال</label><textarea className="field" rows={3} value={x.prompt} onChange={e=>set(i,"prompt",e.target.value)}/><label className="field-label">الإجابة الصحيحة (رقم)</label><input className="field" type="number" value={x.answer} onChange={e=>set(i,"answer",e.target.value)}/></section>)}<button type="button" className="secondary" style={{marginTop:14}} onClick={add}>＋ إضافة سؤال</button><button className="primary" style={{marginTop:14,marginInlineStart:8}} disabled={busy||q.length===0} onClick={save}>{busy?"جارٍ الحفظ...":"حفظ الأسئلة ←"}</button>{error&&<p className="error-message">{error}</p>}{note&&<p>{note}</p>}</div>;
}
