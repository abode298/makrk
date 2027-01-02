import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("إعدادات قاعدة البيانات غير مكتملة في الخادم.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function tokenMatches(token: string, storedHash: string) {
  const actual = createHash("sha256").update(token).digest();
  const expected = Buffer.from(storedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function getHostRoom(request: Request, codeParam: string) {
  const code = decodeURIComponent(codeParam).trim().toUpperCase();
  const token = request.headers.get("x-host-token") || "";
  if (!token) return { error: NextResponse.json({ error: "تعذر التحقق من صلاحية المضيف." }, { status: 401 }) };
  const supabase = db();
  const { data: room, error } = await supabase
    .from("rooms")
    .select("id, code, name, status, join_open, settings, host_token_hash")
    .eq("code", code)
    .maybeSingle();
  if (error || !room) return { error: NextResponse.json({ error: "الجلسة غير موجودة." }, { status: 404 }) };
  if (!room.host_token_hash || !tokenMatches(token, room.host_token_hash))
    return { error: NextResponse.json({ error: "رمز المضيف غير صحيح." }, { status: 403 }) };
  return { supabase, room };
}

export async function GET(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await getHostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const { supabase, room } = auth;
    const [{ data: teams, error: teamsError }, { data: players, error: playersError }] = await Promise.all([
      supabase.from("teams").select("id, name, capacity").eq("room_id", room.id).order("name"),
      supabase.from("players").select("id, display_name, team_id").eq("room_id", room.id)
    ]);
    if (teamsError) throw teamsError;
    if (playersError) throw playersError;
    return NextResponse.json({
      room: { code: room.code, name: room.name, status: room.status, joinOpen: room.join_open, settings: room.settings },
      teams: (teams || []).map(team => ({
        ...team,
        players: (players || []).filter(player => player.team_id === team.id)
      }))
    });
  } catch (error) {
    console.error("Host lobby load failed:", error);
    return NextResponse.json({ error: "تعذر تحميل قائمة اللاعبين." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await getHostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const { supabase, room } = auth;
    const body = await request.json();

    if (body.action === "start") {
      if (room.status !== "waiting")
        return NextResponse.json({ error: "اللعبة بدأت بالفعل." }, { status: 409 });

      const [{ data: teams, error: teamsError }, { data: players, error: playersError }] = await Promise.all([
        supabase.from("teams").select("id, name, capacity").eq("room_id", room.id),
        supabase.from("players").select("id, team_id").eq("room_id", room.id)
      ]);
      if (teamsError) throw teamsError;
      if (playersError) throw playersError;
      if (!teams || teams.length !== 2)
        return NextResponse.json({ error: "يجب أن تحتوي الجلسة على فريقين بالضبط." }, { status: 409 });
      const { data: customParagraphRows, error: customParagraphError } = await supabase
        .from("game_paragraphs")
        .select("id,title,position,content,rules")
        .eq("is_active", true)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      if (customParagraphError) throw customParagraphError;
      const playableCustomParagraphRows = (customParagraphRows || []).filter((paragraph: any) => {
        let content = paragraph.content && typeof paragraph.content === "object" ? paragraph.content : {};
        const hasCurrentItems = Array.isArray(content.categories) && content.categories.some((category: any) =>
          Array.isArray(category?.items) && category.items.some((item: any) => typeof item?.text === "string" && item.text.trim())
        );
        if (!hasCurrentItems && typeof paragraph.rules === "string" && paragraph.rules.startsWith("__MAKRK_CUSTOM_PARAGRAPH_V1__")) {
          try { content = JSON.parse(paragraph.rules.slice("__MAKRK_CUSTOM_PARAGRAPH_V1__".length)).content || content; } catch {}
        }
        return Array.isArray(content.categories) && content.categories.some((category: any) =>
          Array.isArray(category?.items) && category.items.some((item: any) => typeof item?.text === "string" && item.text.trim())
        );
      });
      const customParagraphs = playableCustomParagraphRows.map((paragraph: any, index: number) => ({
        id: String(paragraph.id),
        title: String(paragraph.title || "فقرة إضافية"),
        position: Number(paragraph.position || 13 + index)
      }));
      const matchParagraphTotal = 12 + customParagraphs.length;
      const matchWinTarget = Math.floor(matchParagraphTotal / 2) + 1;

      const settings = {
        ...(room.settings || {}),
        currentSegment: 1,
        gameState: {
          phase: "ready",
          matchParagraphTotal,
          matchWinTarget,
          customParagraphs,
          currentParagraph: 1,
          currentRound: 1,
          scores: {},
          completedParagraphs: [],
          startedAt: new Date().toISOString()
        }
      };
      const { data: started, error } = await supabase.rpc("start_room_if_unchanged", {
        p_room_id: room.id,
        p_expected_settings: room.settings || {},
        p_new_settings: settings
      });
      if (error) throw error;
      if (!started) return NextResponse.json({ error: "تغيرت حالة الجلسة. حدّث الصفحة قبل بدء اللعبة." }, { status: 409 });
      return NextResponse.json({ success: true, status: "playing", gameState: settings.gameState });
    }

    if (body.action === "skip_paragraph_intro") {
      if (room.status !== "playing") return NextResponse.json({ error: "الجلسة ليست في وضع اللعب." }, { status: 409 });
      const settings = { ...(room.settings || {}) };
      const gameState = { ...(settings.gameState || {}) };
      const intro = { ...(gameState.paragraphIntro || {}) };
      if (intro.status !== "waiting") return NextResponse.json({ error: "لا توجد شاشة شرح بانتظار التخطي." }, { status: 409 });
      intro.status = "skipped";
      intro.skippedAt = new Date().toISOString();
      gameState.paragraphIntro = intro;
      if (intro.resumePhase) gameState.phase = intro.resumePhase;
      settings.gameState = gameState;
      const { data: saved, error: saveError } = await supabase.rpc("save_room_settings_if_unchanged", {
        p_room_id: room.id, p_expected_settings: room.settings || {}, p_new_settings: settings
      });
      if (saveError) throw saveError;
      if (!saved) return NextResponse.json({ error: "تغيرت حالة اللعبة. حدّث الصفحة وحاول مجدداً." }, { status: 409 });
      return NextResponse.json({ success: true, gameState });
    }

    if (room.status !== "waiting")
      return NextResponse.json({ error: "اللعبة بدأت بالفعل." }, { status: 409 });

    if (body.action === "close_join") {
      const { error } = await supabase.from("rooms").update({ join_open: false }).eq("id", room.id);
      if (error) throw error;
      return NextResponse.json({ success: true, joinOpen: false });
    }

    return NextResponse.json({ error: "الأمر غير معروف." }, { status: 400 });
  } catch (error) {
    console.error("Host room update failed:", error);
    return NextResponse.json({ error: "تعذر تنفيذ الأمر. حاول مرة أخرى." }, { status: 500 });
  }
}
