import {NextResponse} from "next/server";
import {recordParagraphResult} from "../match-results";
import {createHash,timingSafeEqual} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
export const runtime="nodejs";
function db(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;if(!url||!key)throw new Error("إعدادات قاعدة البيانات غير مكتملة.");return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});}
function match(token:string,hash:string){const a=createHash("sha256").update(token).digest(),b=Buffer.from(hash,"hex");return a.length===b.length&&timingSafeEqual(a,b);}
async function auth(req:Request,param:string){const token=req.headers.get("x-host-token")||"";if(!token)return{error:NextResponse.json({error:"صلاحية المضيف مطلوبة."},{status:401})};const supabase=db(),code=decodeURIComponent(param).trim().toUpperCase();const{data:room,error}=await supabase.from("rooms").select("id,code,status,settings,host_token_hash").eq("code",code).maybeSingle();if(error||!room)return{error:NextResponse.json({error:"الجلسة غير موجودة."},{status:404})};if(!room.host_token_hash||!match(token,room.host_token_hash))return{error:NextResponse.json({error:"رمز المضيف غير صحيح."},{status:403})};return{supabase,room};}
export async function GET(req:Request,ctx:{params:{code:string}}){try{const a=await auth(req,ctx.params.code);if("error"in a)return a.error;const g=a.room.settings?.gameState?.paragraphEight||null;const{data:teams,error}=await a.supabase.from("teams").select("id,name").eq("room_id",a.room.id);if(error)throw error;return NextResponse.json({game:g,teams:teams||[]});}catch(e){console.error(e);return NextResponse.json({error:"تعذر تحميل الفقرة."},{status:500});}}
export async function PATCH(req:Request,ctx:{params:{code:string}}){try{
 const a=await auth(req,ctx.params.code);if("error"in a)return a.error;
 const{supabase,room}=a,body=await req.json(),settings={...(room.settings||{})},state={...(settings.gameState||{})};
 let g={...(state.paragraphEight||{})};
 if(body.action==="start"&&state.matchComplete)return NextResponse.json({error:"انتهت المباراة بالفعل."},{status:409});
 if(body.action==="start"){
  if(room.status!=="playing")return NextResponse.json({error:"ابدأ اللعبة أولاً."},{status:409});
  const continuing=state.currentParagraph===8&&g.status==="round_complete";
  if(state.currentParagraph===8&&g.status==="complete")return NextResponse.json({error:"اكتملت الجولات الخمس لهذه الفقرة."},{status:409});
  const round=continuing?Number(g.round||state.currentRound||1)+1:1;
  if(round>5)return NextResponse.json({error:"اكتملت الجولات الخمس لهذه الفقرة."},{status:409});
  const{data,error}=await supabase.from("paragraph_content").select("content").eq("paragraph_number",8).maybeSingle();if(error)throw error;
  const content=data?.content;
  const categories=Array.isArray(content?.categories)?content.categories:content?.questions?.length?[{id:"legacy",name:"الفئة الأولى",questions:content.questions}]:content?.prompt?[{id:"legacy",name:"الفئة الأولى",questions:[{id:"legacy-1",prompt:content.prompt,options:content.options,correctIndex:content.correctIndex}]}]:[];
  const valid=categories.filter((c:any)=>Array.isArray(c.questions)&&c.questions.length>0&&c.questions.every((q:any)=>typeof q.prompt==="string"&&q.prompt.trim()&&Array.isArray(q.options)&&q.options.length===7&&q.options.every((x:any)=>typeof x==="string"&&x.trim())&&Number.isInteger(q.correctIndex)&&q.correctIndex>=0&&q.correctIndex<=6));
  const existingCategoryId=state.currentParagraph===8&&g.categoryId?String(g.categoryId):null;
  const category=existingCategoryId?valid.find((item:any)=>String(item.id)===existingCategoryId)||null:(valid.length?valid[Math.floor(Math.random()*valid.length)]:null);
  const bank=category?.questions||[];
  if(!category||!bank.length)return NextResponse.json({error:"أضف فئة مكتملة تحتوي سؤالاً واحداً على الأقل."},{status:409});
  if(bank.some((q:any)=>typeof q.prompt!=="string"||!q.prompt.trim()||!Array.isArray(q.options)||q.options.length!==7||q.options.some((x:any)=>typeof x!=="string"||!x.trim())||!Number.isInteger(q.correctIndex)||q.correctIndex<0||q.correctIndex>6))return NextResponse.json({error:"تأكد من اكتمال السؤال وخياراته السبعة في لوحة الإدارة."},{status:409});
  const{data:teams,error:te}=await supabase.from("teams").select("id,name").eq("room_id",room.id);if(te)throw te;
  let used=Array.isArray(state.paragraphEightUsedQuestionIds)?state.paragraphEightUsedQuestionIds.filter((id:string)=>bank.some((q:any)=>q.id===id)):[];
  let available=bank.filter((q:any)=>!used.includes(q.id));
  if(!available.length){used=[];available=bank;}
  const chosen=available[Math.floor(Math.random()*available.length)];
  used=[...used,chosen.id];
  const shuffled:{text:string;originalIndex:number}[]=chosen.options.map((text:string,originalIndex:number)=>({text,originalIndex}));
  for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
  const shuffledCorrectIndex=shuffled.findIndex((option:{text:string;originalIndex:number})=>option.originalIndex===chosen.correctIndex);
  const displayedOptions=shuffled.map((option:{text:string;originalIndex:number})=>option.text);
  g={...g,status:"distributing",round,categoryId:String(category.id),categoryName:String(category.name||""),questionId:chosen.id,prompt:chosen.prompt,imageUrl:typeof chosen.imageUrl==="string"?chosen.imageUrl:"",options:displayedOptions,correctIndex:shuffledCorrectIndex,allocations:Object.fromEntries((teams||[]).map((t:any)=>[t.id,Array(7).fill(0)])),roundScores:{},scores:{},totalScores:g.totalScores||{},revealedAllocations:null,winnerTeamId:null,message:`الجولة ${round} من 5 — وزّعوا نقاطكم العشر من جوالاتكم.`};
  state.paragraphEightUsedQuestionIds=used;state.currentParagraph=8;state.currentRound=round;state.phase="paragraph8";state.paragraphEight=g;
 }else if(body.action==="reveal"){
  if(state.currentParagraph!==8||g.status!=="distributing")return NextResponse.json({error:"لا يوجد توزيع جارٍ كشفه."},{status:409});
  const{data:teams,error}=await supabase.from("teams").select("id,name").eq("room_id",room.id);if(error)throw error;
  const roundScores:Record<string,number>={};
  for(const team of teams||[]){const allocation=Array.isArray(g.allocations?.[team.id])?g.allocations[team.id]:Array(7).fill(0);if(allocation.reduce((s:number,n:number)=>s+n,0)!==10)return NextResponse.json({error:"يجب أن يوزع كل فريق نقاطه العشر كاملة قبل الكشف."},{status:409});roundScores[team.id]=Number(allocation[g.correctIndex]||0);}
  const totalScores:Record<string,number>={...(g.totalScores||{})};
  for(const team of teams||[])totalScores[team.id]=Number(totalScores[team.id]||0)+Number(roundScores[team.id]||0);
  const round=Number(g.round||state.currentRound||1),finalRound=round===5;
  const sorted=Object.entries(totalScores).sort((a,b)=>b[1]-a[1]);
  const winnerTeamId=finalRound&&sorted.length&&sorted[0][1]>(sorted[1]?.[1]??-1)?sorted[0][0]:null;
  g.status=finalRound?"complete":"round_complete";g.roundScores=roundScores;g.totalScores=totalScores;g.scores=finalRound?totalScores:roundScores;g.revealedAllocations=g.allocations;g.winnerTeamId=winnerTeamId;
  g.message=finalRound?(winnerTeamId?"اكتملت الجولات الخمس — تم إعلان الفائز بمجموع النقاط.":"اكتملت الجولات الخمس بالتعادل."):`انتهت الجولة ${round} من 5. مجموع النقاط حتى الآن: ${Object.entries(totalScores).map(([id,score])=>(teams||[]).find((t:any)=>t.id===id)?.name+": "+score).join(" — ")}.`;
  state.currentRound=round;
  state.paragraphEight=g;
  if(finalRound){const resultState=recordParagraphResult(state,8,g,Number(settings.winTarget)||5);settings.gameState=resultState;}else{settings.gameState=state;}
 }else return NextResponse.json({error:"الأمر غير معروف."},{status:400});
 if(body.action==="start"&&Number(state.currentRound||1)===1){const introSequence=Number(state.paragraphIntro?.sequence||0)+1;const resumePhase=state.phase||"paragraph8";state.paragraphIntro={paragraphNumber:8,title:"وزّع يا ذيبان",sequence:introSequence,status:"waiting",startedAt:new Date().toISOString(),resumePhase};state.phase="paragraph_intro";settings.gameState=state;}else if(body.action==="start"){settings.gameState=state;}if(state.paragraphIntro?.status==="waiting"&&body.action!=="start")return NextResponse.json({error:"تخطَّ شاشة الشرح أولاً."},{status:409});
 const{data:updated,error}=await supabase.rpc("save_room_settings_if_unchanged", { p_room_id: room.id, p_expected_settings: room.settings || {}, p_new_settings: settings });
 if(error)throw error;if(!updated)return NextResponse.json({error:"تغيرت حالة اللعبة. حدّث الصفحة وحاول مجدداً."},{status:409});
 return NextResponse.json({success:true,game:g});
 }catch(e){console.error("Paragraph eight host:",e);return NextResponse.json({error:"تعذر تحديث فقرة وزّع يا ذيبان."},{status:500});}}
