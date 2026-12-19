"use client";
import{useEffect,useState}from"react";
import{supabase}from"@/lib/supabase/client";
type Q={id:string;prompt:string};
type Category={id:string;name:string;questions:Q[]};
const uid=()=>crypto.randomUUID();
const blank=():Q=>({id:uid(),prompt:""});
const blankCategory=(n:number):Category=>({id:uid(),name:"فئة "+n,questions:Array.from({length:6},blank)});
export default function ParagraphElevenEditor(){
 const[categories,C]=useState<Category[]>([blankCategory(1)]),[loading,L]=useState(true),[busy,B]=useState(false),[error,E]=useState(""),[note,N]=useState("");
 async function token(){if(!supabase)throw Error("إعدادات الاتصال غير مكتملة.");const{data}=await supabase.auth.getSession();if(!data.session?.access_token)throw Error("سجّل الدخول مجدداً.");return data.session.access_token;}
 useEffect(()=>{(async()=>{try{const t=await token(),r=await fetch("/api/admin/paragraph-content?paragraph=11",{headers:{Authorization:"Bearer "+t}}),j=await r.json();if(!r.ok)throw Error(j.error||"تعذر التحميل.");if(Array.isArray(j.content?.categories))C(j.content.categories);else if(Array.isArray(j.content?.questions)&&j.content.questions.length)C([{id:uid(),name:"الفئة الأولى",questions:j.content.questions}]);}catch(e){E(e instanceof Error?e.message:"تعذر التحميل.");}finally{L(false);}})();},[]);
 function update(ci:number,qi:number,k:"name"|"prompt",v:string){C(a=>a.map((c,i)=>i!==ci?c:k==="name"?{...c,name:v}:{...c,questions:c.questions.map((q,n)=>n===qi?{...q,prompt:v}:q)}));}
 function addCategory(){C(a=>[...a,blankCategory(a.length+1)]);}
 async function save(){B(true);E("");N("");try{if(!categories.length||categories.some(c=>!c.name.trim()||c.questions.length!==6||c.questions.some(q=>!q.prompt.trim())))throw Error("كل فئة تحتاج اسماً وست كلمات أو عبارات مكتملة.");const t=await token(),r=await fetch("/api/admin/paragraph-content",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},body:JSON.stringify({paragraphNumber:11,content:{categories}})}),j=await r.json();if(!r.ok)throw Error(j.error||"تعذر الحفظ.");N("تم حفظ فئات الكلمات الست.");}catch(e){E(e instanceof Error?e.message:"تعذر الحفظ.");}finally{B(false);}}
 if(loading)return <p className="admin-muted">جارٍ تحميل الفئات...</p>;
 return <div className="paragraph-content-editor"><p className="admin-muted">كل فئة تحتوي ست كلمات أو عبارات للتمثيل. أضف فئات متعددة ليختار النظام منها عشوائياً عند بدء الفقرة.</p>{categories.map((c,ci)=><section className="session-box" key={c.id} style={{marginTop:14}}><label className="field-label">اسم الفئة</label><input className="field" value={c.name} onChange={e=>update(ci,0,"name",e.target.value)}/>{c.questions.map((q,qi)=><div key={q.id} style={{marginTop:12}}><strong>الكلمة أو العبارة {qi+1} من 6</strong><input className="field" value={q.prompt} onChange={e=>update(ci,qi,"prompt",e.target.value)} placeholder="اكتب الكلمة أو العبارة السرية"/></div>)}</section>)}<button type="button" className="secondary" style={{marginTop:14}} onClick={addCategory}>＋ إضافة فئة جديدة</button><button className="primary" style={{marginTop:14,marginInlineStart:8}} disabled={busy} onClick={save}>{busy?"جارٍ الحفظ...":"حفظ الفئات ←"}</button>{error&&<p className="error-message">{error}</p>}{note&&<p>{note}</p>}</div>;
}
