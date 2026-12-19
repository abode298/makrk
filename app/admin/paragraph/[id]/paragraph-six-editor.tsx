"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Question = { id: string; prompt: string; answer: string; imageUrl: string };
type Round = { id: string; title: string; questions: Question[]; finalAnswer: string; points: number };
type Content = { rounds: Round[] };
const makeId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()+Math.random());
const emptyRound = (n:number):Round => ({id:makeId(),title:"الجولة "+n,questions:[{id:makeId(),prompt:"",answer:"",imageUrl:""}],finalAnswer:"",points:10});

export default function ParagraphSixEditor(){
 const [content,setContent]=useState<Content>({rounds:[emptyRound(1),emptyRound(2),emptyRound(3)]});
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function accessToken(){if(!supabase)throw new Error("إعدادات الاتصال غير مكتملة.");const {data}=await supabase.auth.getSession();if(!data.session?.access_token)throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");return data.session.access_token;}
 async function load(){try{const t=await accessToken();const r=await fetch("/api/admin/paragraph-content?paragraph=6",{headers:{Authorization:"Bearer "+t},cache:"no-store"});const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر تحميل المحتوى.");if(Array.isArray(j.content?.rounds)&&j.content.rounds.length===3)setContent(j.content);}catch(e){setError(e instanceof Error?e.message:"تعذر تحميل المحتوى.");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 function patchRound(i:number,patch:Partial<Round>){setContent(c=>({...c,rounds:c.rounds.map((r,n)=>n===i?{...r,...patch}:r)}));}
 function patchQuestion(ri:number,qi:number,patch:Partial<Question>){setContent(c=>({...c,rounds:c.rounds.map((r,n)=>n!==ri?r:{...r,questions:r.questions.map((q,k)=>k===qi?{...q,...patch}:q)})}));}
 function addQuestion(ri:number){const r=content.rounds[ri];patchRound(ri,{questions:[...r.questions,{id:makeId(),prompt:"",answer:"",imageUrl:""}]});}
 function removeQuestion(ri:number,qi:number){const r=content.rounds[ri];if(r.questions.length===1)return;patchRound(ri,{questions:r.questions.filter((_,i)=>i!==qi)});}
 async function save(){setSaving(true);setError("");setNotice("");try{for(let i=0;i<3;i++){const r=content.rounds[i];if(!r.questions.length||r.questions.some(q=>!q.prompt.trim()||!q.answer.trim())||!r.finalAnswer.trim()||!Number.isFinite(r.points)||r.points<1)throw new Error("أكمل أسئلة القرائن وإجاباتها والجواب النهائي ونقاط كل جولة.");}const t=await accessToken();const r=await fetch("/api/admin/paragraph-content",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},body:JSON.stringify({paragraphNumber:6,content})});const j=await r.json();if(!r.ok)throw new Error(j.error||"تعذر الحفظ.");setNotice("تم حفظ الجولات الثلاث بنجاح.");}catch(e){setError(e instanceof Error?e.message:"تعذر الحفظ.");}finally{setSaving(false);}}
 if(loading)return <p className="admin-muted">جارٍ تحميل الجولات...</p>;
 return <div className="paragraph-content-editor"><p className="admin-muted">أنشئ 3 جولات. أضف في كل جولة أي عدد من أسئلة القرائن، ثم اكتب الجواب النهائي وحدد نقاط الجولة. إجابات القرائن تظهر للجميع بعد اعتمادها، أما الجواب النهائي فيبقى للمضيف.</p>
 {error&&<p className="error-message" role="alert">{error}</p>}{notice&&<p className="admin-save-state">{notice}</p>}
 {content.rounds.map((round,ri)=><section key={round.id} className="session-box" style={{marginTop:16}}><h3>الجولة {ri+1}</h3>
 <label className="field-label">اسم الجولة</label><input className="field" value={round.title} onChange={e=>patchRound(ri,{title:e.target.value})}/>
 <h4 style={{marginTop:16}}>أسئلة القرائن</h4>
 {round.questions.map((q,qi)=><div key={q.id} style={{padding:12,border:"1px solid rgba(255,255,255,.12)",borderRadius:12,marginTop:10}}><strong>السؤال {qi+1}</strong><label className="field-label">نص السؤال</label><textarea className="field" rows={2} value={q.prompt} onChange={e=>patchQuestion(ri,qi,{prompt:e.target.value})}/><label className="field-label">الإجابة التي ستظهر كقرينة</label><input className="field" value={q.answer} onChange={e=>patchQuestion(ri,qi,{answer:e.target.value})}/>{round.questions.length>1&&<button type="button" className="secondary" style={{marginTop:8}} onClick={()=>removeQuestion(ri,qi)}>حذف السؤال</button>}</div>)}
 <button type="button" className="secondary" style={{marginTop:10}} onClick={()=>addQuestion(ri)}>+ إضافة سؤال قرينة</button>
 <h4 style={{marginTop:18}}>تخمين الجواب النهائي</h4><label className="field-label">الجواب المخفي (للمضيف فقط)</label><input className="field" value={round.finalAnswer} onChange={e=>patchRound(ri,{finalAnswer:e.target.value})}/><label className="field-label">نقاط الجولة</label><input className="field" type="number" min="1" value={round.points} onChange={e=>patchRound(ri,{points:Number(e.target.value)})}/></section>)}
 <button className="primary" style={{marginTop:18}} disabled={saving} onClick={save}>{saving?"جارٍ الحفظ...":"حفظ محتوى الفقرة ←"}</button></div>;
}
