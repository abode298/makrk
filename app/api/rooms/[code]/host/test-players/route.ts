import { NextResponse } from "next/server";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("إعدادات قاعدة البيانات غير مكتملة.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function matches(token: string, storedHash: string) {
  const actual = createHash("sha256").update(token).digest();
  const expected = Buffer.from(storedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function hostRoom(request: Request, param: string) {
  const token = request.headers.get("x-host-token") || "";
  if (!token) return { error: NextResponse.json({ error: "صلاحية المضيف مطلوبة." }, { status: 401 }) };
  const supabase = db();
  const code = decodeURIComponent(param).trim().toUpperCase();
  const { data: room, error } = await supabase.from("rooms")
    .select("id,code,status,host_token_hash").eq("code", code).maybeSingle();
  if (error || !room) return { error: NextResponse.json({ error: "الجلسة غير موجودة." }, { status: 404 }) };
  if (!room.host_token_hash || !matches(token, room.host_token_hash))
    return { error: NextResponse.json({ error: "صلاحية المضيف غير صحيحة." }, { status: 403 }) };
  return { supabase, room };
}

export async function POST(request: Request, context: { params: { code: string } }) {
  try {
    const auth = await hostRoom(request, context.params.code);
    if ("error" in auth) return auth.error;
    const { data: teams, error: teamsError } = await auth.supabase
      .from("teams").select("id,name,capacity").eq("room_id", auth.room.id).order("name");
    if (teamsError) throw teamsError;
    if (!teams || teams.length !== 2)
      return NextResponse.json({ error: "يجب أن تحتوي الجلسة على فريقين." }, { status: 409 });

    const { data: existing, error: playersError } = await auth.supabase
      .from("players").select("id,display_name,team_id").eq("room_id", auth.room.id);
    if (playersError) throw playersError;

    const credentials: Array<{ id: string; displayName: string; teamId: string; teamName: string; token: string }> = [];
    for (const team of teams) {
      const current = (existing || []).filter(player => player.team_id === team.id).length;
      const missing = Math.max(0, Number(team.capacity) - current);
      for (let i = 0; i < missing; i++) {
        const displayName = `تجريبي ${current + i + 1}`;
        const token = randomBytes(32).toString("hex");
        const tokenHash = createHash("sha256").update(token).digest("hex");
        const { data: player, error } = await auth.supabase.from("players")
          .insert({ room_id: auth.room.id, team_id: team.id, display_name: displayName, player_token_hash: tokenHash })
          .select("id,display_name,team_id").single();
        if (error || !player) throw error || new Error("تعذر إنشاء لاعب تجريبي.");
        credentials.push({ id: player.id, displayName: player.display_name, teamId: player.team_id, teamName: team.name, token });
      }
    }

    const { data: allPlayers, error: refreshError } = await auth.supabase
      .from("players").select("id,display_name,team_id").eq("room_id", auth.room.id);
    if (refreshError) throw refreshError;
    return NextResponse.json({
      created: credentials,
      teams: teams.map(team => ({
        id: team.id, name: team.name, capacity: team.capacity,
        players: (allPlayers || []).filter(player => player.team_id === team.id)
      }))
    }, { status: 201 });
  } catch (error) {
    console.error("Test players creation failed:", error);
    return NextResponse.json({ error: "تعذر إنشاء اللاعبين التجريبيين." }, { status: 500 });
  }
}
