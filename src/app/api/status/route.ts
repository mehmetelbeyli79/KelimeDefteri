import { NextResponse } from "next/server";
import { getAiProvider } from "@/lib/ai";
import { isAuthorized, isPinRequired } from "@/lib/server";
import { isSupabaseConfigured } from "@/lib/supabaseAdmin";
import type { AppStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Kilit ekranı için: PIN doğrulaması + çalışma modları. */
export async function GET(request: Request) {
  const status: AppStatus = {
    storage: isSupabaseConfigured() ? "supabase" : "local",
    ai: getAiProvider(),
    pinRequired: isPinRequired(),
    authorized: isAuthorized(request),
  };
  return NextResponse.json(status, { headers: { "cache-control": "no-store" } });
}
