"use client";

const PIN_KEY = "hafiza-defteri.pin";
export const UNAUTHORIZED_EVENT = "hafiza-defteri:unauthorized";

export function getStoredPin(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(PIN_KEY) ?? "";
}

export function storePin(pin: string): void {
  window.localStorage.setItem(PIN_KEY, pin);
}

export function clearPin(): void {
  window.localStorage.removeItem(PIN_KEY);
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

interface ApiOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  /** Kayıtlı PIN yerine bunu gönder (kilit ekranında deneme için). */
  pin?: string;
}

/** Tüm /api/* isteklerine x-app-pin başlığını ekleyen fetch sarmalayıcısı. */
export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = { "x-app-pin": options.pin ?? getStoredPin() };
  if (options.body !== undefined) headers["content-type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError("Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.", 0);
  }

  const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) {
    if (response.status === 401 && options.pin === undefined) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    throw new ApiError(payload?.error ?? `İstek başarısız oldu (${response.status}).`, response.status);
  }
  return payload as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.";
}
