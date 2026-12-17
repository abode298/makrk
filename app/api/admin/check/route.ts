import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/supabase/require-owner";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const result = await requireOwner(request);
  if (result.error) return result.error;
  return NextResponse.json({ authorized: true, email: result.user.email });
}
