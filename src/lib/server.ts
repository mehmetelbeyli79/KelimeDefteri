import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "./supabaseAdmin";

export const PIN_HEADER = "x-app-pin";

function configuredPin(): string | null {
  const pin = process.env.APP_ACCESS_PIN?.trim();
  return pin ? pin : null;
}

/**
 * PIN gerekiyor mu? PIN tanımlıysa evet. Tanımlı değilse yalnızca
 * geliştirme ortamında serbest geçiş vardır; production'da tüm istekler reddedilir.
 */
export function isPinRequired(): boolean {
  return configuredPin() !== null || process.env.NODE_ENV === "production";
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function isAuthorized(request: Request): boolean {
  const expected = configuredPin();
  if (!expected) return process.env.NODE_ENV !== "production";
  const provided = request.headers.get(PIN_HEADER) ?? "";
  return timingSafeEqual(digest(provided), digest(expected));
}

export function jsonError(status: number, message: string): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

/** Yetkisiz isteklerde 401 yanıtı döndürür, yetkiliyse null. */
export function requirePin(request: Request): NextResponse | null {
  if (isAuthorized(request)) return null;
  if (!configuredPin()) {
    return jsonError(401, "Sunucuda APP_ACCESS_PIN tanımlı değil. Lütfen ortam değişkenini ayarlayın.");
  }
  return jsonError(401, "Unauthorized: erişim şifresi hatalı.");
}

/** Supabase yapılandırılmamışsa istemciye yerel modda çalışmasını söyler. */
export function requireDatabase(): NextResponse | null {
  if (isSupabaseConfigured()) return null;
  return NextResponse.json(
    { error: "Veritabanı yapılandırılmamış; uygulama yerel (localStorage) modda çalışıyor.", storage: "local" },
    { status: 503 },
  );
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function dbError(error: { message: string }): NextResponse {
  console.error("[supabase]", error.message);
  return jsonError(500, "Veritabanı hatası: " + error.message);
}
