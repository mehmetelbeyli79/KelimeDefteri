import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Yalnızca sunucu tarafında kullanılan Supabase istemcisi.
 * service_role anahtarı RLS'i atladığı için bu modül asla bir istemci
 * bileşeninden import edilmemelidir ("server-only" bunu derleme anında engeller).
 */

export const WORDS_TABLE = "vocabulary_words";

let adminClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error("SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY tanımlı değil.");
  }
  if (!adminClient) {
    adminClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return adminClient;
}
