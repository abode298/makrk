import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export async function requireOwner(request: NextRequest) {
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";

  if (!ownerEmail || !supabaseUrl || !anonKey || !token) {
    return { error: NextResponse.json({ error: "غير مصرح بالدخول" }, { status: 401 }) };
  }

  const client = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  const email = data.user?.email?.trim().toLowerCase();

  if (error || !email || email !== ownerEmail) {
    return { error: NextResponse.json({ error: "هذا الحساب غير مصرح له" }, { status: 403 }) };
  }

  return { user: data.user };
}
