import { NextResponse } from "next/server";
import { recordParagraphResult } from "../match-results";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
export const runtime = "nodejs";
type AnyState = Record<string, any>;
type Word = { id: string; answer: string; categoryName: string };
type Player = { id: string; display_name: string; team_id: string };
function db(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.SUPABASE_SECRET_KEY;if(!url||!key)throw new Error("إعدادات قاعدة البيانات غير مكتملة.");return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});}
function matches(token:string,hash:string){const a=createHash("sha256").update(token).digest();const b=Buffer.from(hash,"hex");return a.length===b.length&&timingSafeEqual(a,b);}
async function auth(request:Request,param:string){const token=request.headers.get("x-host-token")||"";if(!token)return{error:NextResponse.json({error:"صلاحية المضيف مطلوبة."},{status:401})};const supabase=db();const code=decodeURIComponent(param).trim().toUpperCase();const {data:room,error}=await supabase.from("rooms").select("id,code,status,settings,host_token_hash").eq("code",code).maybeSingle();if(error||!room)return{error:NextResponse.json({error:"الجلسة غير موجودة."},{status:404})};if(!room.host_token_hash||!matches(token,room.host_token_hash))return{error:NextResponse.json({error:"رمز المضيف غير صحيح."},{status:403})};return{supabase,room};}
function shuffle<T>(items:T[]):T[]{const result=[...items];for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;}
function deadline(seconds=50){return new Date(Date.now()+seconds*1000).toISOString();}
function wordsFrom(content:any):Word[]{return(content?.categories||[]).flatMap((c:any)=>(Array.isArray(c.questions)?c.questions:[]).map((q:any)=>({id:String(q.id||q.prompt||q.answer||""),answer:String(q.answer||q.prompt||"").trim(),categoryName:String(c.name||"")})).filter((w:Word)=>w.id&&w.answer));}
function activateTurn(game:AnyState,index:number){const turn=game.turns[index];if(!turn){game.status="paragraph_complete";game.currentWord=null;game.activePlayer=null;game.deadlineAt=null;const [a,b]=game.teamInfo;const sa=Number(game.scores?.[a.id]||0),sb=Number(game.scores?.[b.id]||0);game.winnerTeamId=sa===sb?null:sa>sb?a.id:b.id;return;}game.turnIndex=index;game.turnNumber=index+1;game.turnPairIndex=turn.pairIndex;game.activeTeamIndex=turn.teamIndex;game.participants=game.pairs[turn.pairIndex].participants;game.activePlayer={teamId:turn.teamId,teamName:turn.teamName,playerId:turn.playerId,playerName:turn.playerName};game.wordIndex=0;game.currentWord=turn.words[0]||null;game.deadlineAt=null;game.status="turn_ready";}
export async function GET(request:Request,context:{params:{code:string}}){try{const a=await auth(request,context.params.code);if("error"in a)return a.error;return NextResponse.json({gameState:a.room.settings?.gameState||null});}catch{return NextResponse.json({error:"تعذر تحميل حالة الفقرة."},{status:500});}}
export async function PATCH(request:Request,context:{params:{code:string}}){try{const a=await auth(request,context.params.code);if("error"in a)return a.error;const{supabase,room}=a;const body=await request.json();
const forceStart = body.action === "force_start";
if (forceStart) body.action = "start";const settings:AnyState={...(room.settings||{})};let state:AnyState={...(settings.gameState||{})};let game:AnyState={...(state.paragraphFive||{})};if(body.action==="start"&&state.matchComplete)return NextResponse.json({error:"انتهت المباراة بالفعل."},{status:409});
if(body.action==="start"){
 if(room.status!=="playing")return NextResponse.json({error:"ابدأ الجلسة أولاً."},{status:409});
 const [{data:row,error:ce},{data:teams,error:te},{data:players,error:pe}]=await Promise.all([supabase.from("paragraph_content").select("content").eq("paragraph_number",5).maybeSingle(),supabase.from("teams").select("id,name").eq("room_id",room.id).order("name"),supabase.from("players").select("id,display_name,team_id").eq("room_id",room.id)]);
 if(ce)throw ce;if(te)throw te;if(pe)throw pe;if(!teams||teams.length<2)return NextResponse.json({error:"تحتاج الفقرة إلى فريقين على الأقل."},{status:409});
 const selectedTeams=teams.slice(0,2);const allPlayers=(players||[]) as Player[];const rosters=selectedTeams.map(team=>{const members=shuffle(allPlayers.filter(p=>p.team_id===team.id));return members.length?members:(forceStart?[{id:`test-${team.id}`,display_name:"لاعب تجريبي",team_id:team.id} as Player]:[]);});
 if(!forceStart&&rosters.some(list=>!list.length))return NextResponse.json({error:"يجب وجود لاعب واحد على الأقل في كل فريق."},{status:409});
 const categories=Array.isArray(row?.content?.categories)?row.content.categories.filter((c:any)=>Array.isArray(c.questions)&&c.questions.filter((q:any)=>String(q.answer||q.prompt||"").trim()).length===5):[];const category=categories.length?categories[Math.floor(Math.random()*categories.length)]:null;const pool=category?wordsFrom({categories:[category]}):[];if(!category||pool.length!==5)return NextResponse.json({error:"كل فئة في فقرة الأوسكاري يجب أن تحتوي على خمس كلمات بالضبط."},{status:409});
 const turnSeconds=Math.min(300,Math.max(10,Number(row?.content?.settings?.turnSeconds)||50));const pairCount=Math.max(rosters[0].length,rosters[1].length);const pairs=Array.from({length:pairCount},(_,i)=>({participants:selectedTeams.map((team,teamIndex)=>{const p=rosters[teamIndex][i];return p?{teamId:team.id,teamName:team.name,playerId:p.id,playerName:p.display_name}:null;})}));
 const turns:any[]=[];for(let i=0;i<pairCount;i++){for(let teamIndex=0;teamIndex<2;teamIndex++){const player=rosters[teamIndex][i];if(!player)continue;turns.push({pairIndex:i,teamIndex,teamId:selectedTeams[teamIndex].id,teamName:selectedTeams[teamIndex].name,playerId:player.id,playerName:player.display_name,words:shuffle(pool).slice(0,5)});}}
 game={status:"playing",categoryId:String(category.id),categoryName:String(category.name||""),pairs,turns,turnIndex:0,turnNumber:1,turnPairIndex:0,selectionCycle:1,teamInfo:selectedTeams.map(t=>({id:t.id,name:t.name})),scores:Object.fromEntries(selectedTeams.map(t=>[t.id,0])),turnSeconds,startedAt:new Date().toISOString(),deadlineAt:null,currentWord:null,wordIndex:0};
 activateTurn(game,0);state={...state,phase:"paragraph5",currentParagraph:5,currentRound:1,paragraphFive:game};
}else{
 if(state.currentParagraph!==5||!Array.isArray(game.turns))return NextResponse.json({error:"فقرة الأوسكاري لم تبدأ."},{status:409});
 if(!["playing","turn_ready"].includes(game.status))return NextResponse.json({error:"انتهت الفقرة."},{status:409});
 if(body.action==="start_turn"){if(game.status!=="turn_ready")return NextResponse.json({error:"الدور بدأ بالفعل."},{status:409});game.status="playing";game.deadlineAt=deadline(Number(game.turnSeconds)||50);}
 else if(game.status!=="playing")return NextResponse.json({error:"اضغط ابدأ الوقت أولاً."},{status:409});
 const current=game.turns[game.turnIndex];if(!current)return NextResponse.json({error:"لا يوجد دور نشط."},{status:409});
 if(body.action!=="finish_turn"&&body.action!=="start_turn"&&Date.now()>=new Date(game.deadlineAt).getTime())return NextResponse.json({error:"انتهى وقت اللاعب. أنهِ دوره للانتقال إلى اللاعب التالي."},{status:409});
 if(body.action==="correct"||body.action==="pass"){
  if(body.action==="correct")game.scores={...game.scores,[current.teamId]:Number(game.scores?.[current.teamId]||0)+1};
  game.wordIndex=Number(game.wordIndex||0)+1;
  if(game.wordIndex>=5){const oldPair=game.turnPairIndex;activateTurn(game,game.turnIndex+1);if(game.status==="turn_ready"&&game.turnPairIndex!==oldPair)game.selectionCycle=Number(game.selectionCycle||0)+1;}
  else game.currentWord=current.words[game.wordIndex]||null;
 }else if(body.action==="finish_turn"){
  const oldPair=game.turnPairIndex;activateTurn(game,game.turnIndex+1);if(game.status==="turn_ready"&&game.turnPairIndex!==oldPair)game.selectionCycle=Number(game.selectionCycle||0)+1;
 }else if(body.action==="start_turn"){
  // The host explicitly started this turn; keep the newly assigned deadline.
 }else return NextResponse.json({error:"الأمر غير معروف."},{status:400});
}
state={...state,paragraphFive:game,currentRound:Number(game.turnNumber||1)};if(body.action==="start"){const introSequence=Number(state.paragraphIntro?.sequence||0)+1;const resumePhase=state.phase||"paragraph5";state.paragraphIntro={paragraphNumber:5,title:"الأوسكاري بدون كلام",sequence:introSequence,status:"waiting",startedAt:new Date().toISOString(),resumePhase};state.phase="paragraph_intro";}if(state.paragraphIntro?.status==="waiting"&&body.action!=="start")return NextResponse.json({error:"تخطَّ شاشة الشرح أولاً."},{status:409});state=recordParagraphResult(state,5,game,Number(settings.winTarget)||5);settings.gameState=state;const{data:updated,error}=await supabase.rpc("save_room_settings_if_unchanged", { p_room_id: room.id, p_expected_settings: room.settings || {}, p_new_settings: settings });if(error)throw error;if(!updated)return NextResponse.json({error:"تغيرت حالة اللعبة. حدّث الصفحة وحاول مجدداً."},{status:409});return NextResponse.json({success:true,gameState:state});
}catch(error){console.error("Paragraph five host PATCH:",error);return NextResponse.json({error:"تعذر تحديث فقرة الأوسكاري."},{status:500});}}
