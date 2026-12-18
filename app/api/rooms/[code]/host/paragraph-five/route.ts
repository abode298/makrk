import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
export const runtime = "nodejs";
type AnyState = Record<string, any>;
type Word = { id: string; answer: string; categoryName: string };
function db(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.SUPABASE_SECRET_KEY;if(!url||!key)throw new Error("إعدادات قاعدة البيانات غير مكتملة.");return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});}
function matches(token:string,hash:string){const a=createHash("sha256").update(token).digest();const b=Buffer.from(hash,"hex");return a.length===b.length&&timingSafeEqual(a,b);}
async function auth(request:Request,param:string){const token=request.headers.get("x-host-token")||"";if(!token)return{error:NextResponse.json({error:"صلاحية المضيف مطلوبة."},{status:401})};const supabase=db();const code=decodeURIComponent(param).trim().toUpperCase();const {data:room,error}=await supabase.from("rooms").select("id,code,status,settings,host_token_hash").eq("code",code).maybeSingle();if(error||!room)return{error:NextResponse.json({error:"الجلسة غير موجودة."},{status:404})};if(!room.host_token_hash||!matches(token,room.host_token_hash))return{error:NextResponse.json({error:"رمز المضيف غير صحيح."},{status:403})};return{supabase,room};}
function pick<T>(items:T[]):T|null{return items.length?items[Math.floor(Math.random()*items.length)]:null;}
function deadline(){return new Date(Date.now()+60000).toISOString();}
function nextWord(game:AnyState):Word|null{const next=game.remainingWords?.shift()||game.skippedWords?.shift()||null;return next;}
export async function GET(request:Request,context:{params:{code:string}}){try{const a=await auth(request,context.params.code);if("error"in a)return a.error;return NextResponse.json({gameState:a.room.settings?.gameState||null});}catch{return NextResponse.json({error:"تعذر تحميل حالة الفقرة."},{status:500});}}
export async function PATCH(request:Request,context:{params:{code:string}}){try{const a=await auth(request,context.params.code);if("error"in a)return a.error;const {supabase,room}=a;const body=await request.json();const settings:AnyState={...(room.settings||{})};let state:AnyState={...(settings.gameState||{})};let game:AnyState={...(state.paragraphFive||{})};
if(body.action==="start"){if(room.status!=="playing")return NextResponse.json({error:"ابدأ الجلسة أولاً."},{status:409});
const [{data:row,error:ce},{data:teams,error:te},{data:players,error:pe}]=await Promise.all([supabase.from("paragraph_content").select("content").eq("paragraph_number",5).maybeSingle(),supabase.from("teams").select("id,name").eq("room_id",room.id).order("name"),supabase.from("players").select("id,display_name,team_id").eq("room_id",room.id)]);
if(ce)throw ce;if(te)throw te;if(pe)throw pe;if(!teams||teams.length<2)return NextResponse.json({error:"تحتاج الفقرة إلى فريقين على الأقل."},{status:409});
const participants=teams.slice(0,2).map(team=>{const p=pick((players||[]).filter(x=>x.team_id===team.id));return p?{teamId:team.id,teamName:team.name,playerId:p.id,playerName:p.display_name}:null;});
if(participants.some(x=>!x))return NextResponse.json({error:"يجب وجود لاعب واحد على الأقل في كل فريق."},{status:409});
const words:Word[]=(row?.content?.categories||[]).flatMap((c:any)=>(Array.isArray(c.questions)?c.questions:[]).map((q:any)=>({id:String(q.id||q.prompt||q.answer||""),answer:String(q.answer||q.prompt||"").trim(),categoryName:String(c.name||"")})).filter((w:Word)=>w.id&&w.answer));
if(!words.length)return NextResponse.json({error:"أضف كلمات في إدارة الفقرة الخامسة أولاً."},{status:409});
const first=pick(words)!;const remaining=words.filter(w=>w.id!==first.id);
game={status:"playing",activeTeamIndex:0,participants,scores:{},deadlineAt:deadline(),currentWord:first,remainingWords:remaining,skippedWords:[],skippedWordIds:[],usedWordIds:[first.id],startedAt:new Date().toISOString()};
state={...state,phase:"paragraph5",currentParagraph:5,currentRound:1,paragraphFive:game};
}else{
if(state.currentParagraph!==5||!game.participants)return NextResponse.json({error:"فقرة الأوسكاري لم تبدأ."},{status:409});
if(game.status!=="playing"&&!(game.status==="words_complete"&&(body.action==="next_team"||body.action==="finish_turn")))return NextResponse.json({error:"انتهت الفقرة."},{status:409});
if(body.action==="correct"||body.action==="pass"){
if(game.status!=="playing")return NextResponse.json({error:"لا توجد كلمات متبقية."},{status:409});
if(Date.now()>=new Date(game.deadlineAt).getTime())return NextResponse.json({error:"انتهى وقت الفريق."},{status:409});
if(body.action==="correct")game.scores={...game.scores,[game.participants[game.activeTeamIndex].teamId]:Number(game.scores?.[game.participants[game.activeTeamIndex].teamId]||0)+1};
if(body.action==="pass"){if(game.currentWord&&!(game.skippedWordIds||[]).includes(game.currentWord.id)){game.skippedWords=[...(game.skippedWords||[]),game.currentWord];game.skippedWordIds=[...(game.skippedWordIds||[]),game.currentWord.id];}const n=game.remainingWords?.length?game.remainingWords.shift():null;if(n){game.currentWord=n;game.usedWordIds=[...(game.usedWordIds||[]),n.id];}else{game.currentWord=null;game.status="words_complete";}}
else{const n=nextWord(game);if(n){game.currentWord=n;game.usedWordIds=[...(game.usedWordIds||[]),n.id];}else{game.currentWord=null;game.status="words_complete";}}
}else if(body.action==="next_team"||body.action==="finish_turn"){
if(Date.now()<new Date(game.deadlineAt).getTime()&&body.action==="next_team"&&game.status!=="words_complete")return NextResponse.json({error:"لم ينته الوقت بعد."},{status:409});
if(game.activeTeamIndex===0){const n=nextWord(game);if(n){game.activeTeamIndex=1;game.deadlineAt=deadline();game.currentWord=n;game.usedWordIds=[...(game.usedWordIds||[]),n.id];game.status="playing";}else{game.status="paragraph_complete";game.currentWord=null;}}
else{game.status="paragraph_complete";game.currentWord=null;}
}else return NextResponse.json({error:"الأمر غير معروف."},{status:400});
}
state={...state,paragraphFive:game};settings.gameState=state;const {error}=await supabase.from("rooms").update({settings}).eq("id",room.id);if(error)throw error;return NextResponse.json({success:true,gameState:state});
}catch(error){console.error("Paragraph five host PATCH:",error);return NextResponse.json({error:"تعذر تحديث فقرة الأوسكاري."},{status:500});}}
