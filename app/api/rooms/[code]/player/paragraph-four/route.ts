import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("إعدادات قاعدة البيانات غير مكتملة.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function matches(token: string, hash: string) {
  const actual = createHash("sha256").update(token).digest();
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
async function playerRoom(request: Request, param: string) {
  const token = request.headers.get("x-player-token") || "";
  if (!token) return { error: NextResponse.json({ error: "صلاحية اللاعب مطلوبة." }, { status: 401 }) };
  const supabase = db();
  const code = decodeURIComponent(param).trim().toUpperCase();
  const { data: room, error } = await supabase.from("rooms").select("id,settings,status").eq("code", code).maybeSingle();
  if (error || !room) return { error: NextResponse.json({ error: "الجلسة غير موجودة." }, { status: 404 }) };
  const hash = createHash("sha256").update(token).digest("hex");
  const { data: player, error: playerError } = await supabase.from("players")
    .select("id,display_name,team_id,player_token_hash").eq("room_id", room.id).eq("player_token_hash", hash).maybeSingle();
  if (playerError || !player || !player.player_token_hash || !matches(token, player.player_token_hash))
    return { error: NextResponse.json({ error: "صلاحية اللاعب غير صحيحة." }, { status: 403 }) };
  return { supabase, room, player };
}
export async function GET(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await playerRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    if(auth.room.settings?.gameState?.paragraphIntro?.status==="waiting")return NextResponse.json({error:"انتظر حتى ينتهي شرح الفقرة."},{status:409});if(auth.room.settings?.gameState?.paragraphIntro?.status==="waiting")return NextResponse.json({error:"انتظر حتى ينتهي شرح الفقرة."},{status:409});const game = auth.room.settings?.gameState?.paragraphFour;
    if (!game) return NextResponse.json({ error: "فقرة الشفرة لم تبدأ." }, { status: 409 });
    const active = game.participants?.[game.activeTeamIndex];
    const isActivePlayer = active?.playerId === auth.player.id;
    return NextResponse.json({
      player: { id: auth.player.id, displayName: auth.player.display_name, teamId: auth.player.team_id },
      isActivePlayer, game: {
        round: game.round, status: game.status, activeTeamIndex: game.activeTeamIndex,
        participants: game.participants?.map((p: any) => ({ teamId: p.teamId, teamName: p.teamName, playerId: p.playerId, playerName: p.playerName })),
        deadlineAt: isActivePlayer ? game.deadlineAt : null,
        paused: Boolean(game.paused),
        remainingMs: isActivePlayer && game.paused ? Number(game.remainingMs) || 0 : null,
        draft: isActivePlayer ? game.draft : "",
        visibleClue: game.visibleClue || "",
        wins: game.wins || {}
      }
    });
  } catch (error) {
    console.error("Paragraph four player GET:", error);
    return NextResponse.json({ error: "تعذر تحميل حالة اللاعب." }, { status: 500 });
  }
}
export async function PATCH(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await playerRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const body = await request.json();
    let action: "draft" | "submit";
    let textValue = "";
    if (body.action === "draft") {
      action = "draft";
      textValue = typeof body.text === "string" ? body.text.slice(0, 240) : "";
    } else if (body.action === "submit") {
      action = "submit";
      textValue = typeof body.text === "string" ? body.text.trim().slice(0, 240) : "";
      if (!textValue) return NextResponse.json({ error: "اكتب التلميح أولاً." }, { status: 400 });
    } else {
      return NextResponse.json({ error: "الأمر غير معروف." }, { status: 400 });
    }

    for (let attempt = 0; attempt < 6; attempt++) {
      const { data: latest, error: readError } = await auth.supabase
        .from("rooms").select("settings").eq("id", auth.room.id).maybeSingle();
      if (readError) throw readError;
      if (!latest) return NextResponse.json({ error: "الجلسة غير موجودة." }, { status: 404 });

      const settings = { ...(latest.settings || {}) };
      const gameState = { ...(settings.gameState || {}) };
      if (gameState.paragraphIntro?.status === "waiting") return NextResponse.json({ error: "انتظر حتى ينتهي شرح الفقرة." }, { status: 409 });
      const game = gameState.paragraphFour;
      if (!game) return NextResponse.json({ error: "فقرة الشفرة لم تبدأ." }, { status: 409 });
      const active = game.participants?.[game.activeTeamIndex];
      if (active?.playerId !== auth.player.id)
        return NextResponse.json({ error: "ليس دورك الحالي في إعطاء التلميح." }, { status: 403 });
      if (game.paused) return NextResponse.json({ error: "المؤقت متوقف مؤقتاً." }, { status: 409 });
      if (!game.deadlineAt || Date.now() >= new Date(game.deadlineAt).getTime())
        return NextResponse.json({ error: "انتهى وقت التلميح." }, { status: 409 });
      if (game.status !== "writing")
        return NextResponse.json({ error: "لا يمكن تعديل التلميح في هذه المرحلة." }, { status: 409 });

      const nextGame = { ...game, draft: textValue };
      if (action === "submit") {
        nextGame.submittedClue = textValue;
        nextGame.status = "submitted";
      }
      settings.gameState = { ...gameState, paragraphFour: nextGame };
      const { data: updated, error: updateError } = await auth.supabase
        .rpc("save_room_settings_if_unchanged", {
          p_room_id: auth.room.id,
          p_expected_settings: latest.settings || {},
          p_new_settings: settings
        });
      if (updateError) throw updateError;
      if (updated) return NextResponse.json({ success: true, status: nextGame.status });
    }
    return NextResponse.json({ error: "تُحدّث حالة الفقرة في اللحظة نفسها. حاول مرة أخرى." }, { status: 409 });
  } catch (error) {
    console.error("Paragraph four player PATCH:", error);
    return NextResponse.json({ error: "تعذر إرسال التلميح." }, { status: 500 });
  }
}
