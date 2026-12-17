import { NextResponse } from "next/server";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("إعدادات قاعدة البيانات غير مكتملة في الخادم.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
    const teamCount = Number(body.teamCount);
    const playersPerTeam = Number(body.playersPerTeam);
    const winTarget = Number(body.winTarget);

    if (!name) return NextResponse.json({ error: "اكتب اسم الجلسة أولاً." }, { status: 400 });
    if (!Number.isInteger(teamCount) || teamCount < 2 || teamCount > 10)
      return NextResponse.json({ error: "عدد الفرق يجب أن يكون بين 2 و10." }, { status: 400 });
    if (!Number.isInteger(playersPerTeam) || playersPerTeam < 1 || playersPerTeam > 20)
      return NextResponse.json({ error: "حدد سعة صحيحة لكل فريق." }, { status: 400 });
    if (![5, 6, 8].includes(winTarget))
      return NextResponse.json({ error: "هدف الفوز يجب أن يكون 5 أو 6 أو 8." }, { status: 400 });

    const supabase = db();
    const hostToken = randomBytes(32).toString("hex");
    const hostTokenHash = createHash("sha256").update(hostToken).digest("hex");

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = "MK-" + randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase();
      const { data: room, error } = await supabase
        .from("rooms")
        .insert({
          code,
          name,
          status: "waiting",
          host_token_hash: hostTokenHash,
          settings: { teamCount, playersPerTeam, winTarget, currentSegment: 1 },
          join_open: true
        })
        .select("id, code, name, status, settings, join_open")
        .single();

      if (error?.code === "23505") continue;
      if (error || !room) {
        console.error("Room creation failed:", error);
        return NextResponse.json({ error: "تعذر إنشاء الجلسة. تأكد من تشغيل تحديث قاعدة البيانات." }, { status: 500 });
      }

      const teams = Array.from({ length: teamCount }, (_, index) => ({
        room_id: room.id,
        name: `الفريق ${index + 1}`,
        capacity: playersPerTeam
      }));
      const { error: teamError } = await supabase.from("teams").insert(teams);
      if (teamError) {
        await supabase.from("rooms").delete().eq("id", room.id);
        console.error("Team creation failed:", teamError);
        return NextResponse.json({ error: "تم إنشاء الجلسة لكن تعذر تجهيز الفرق. تحقق من تحديث قاعدة البيانات." }, { status: 500 });
      }

      return NextResponse.json({ room, hostToken }, { status: 201 });
    }
    return NextResponse.json({ error: "تعذر إنشاء رمز جلسة فريد. حاول مرة أخرى." }, { status: 503 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "حدث خطأ غير متوقع.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
