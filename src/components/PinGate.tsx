"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { UNAUTHORIZED_EVENT, apiFetch, clearPin, errorMessage, getStoredPin, storePin } from "@/lib/apiClient";
import type { AppStatus } from "@/lib/types";
import { Button, Spinner, cx } from "./ui";

const PIN_LENGTH = 4;

type GateState =
  | { phase: "loading" }
  | { phase: "locked"; status: AppStatus | null; error: string | null }
  | { phase: "open"; status: AppStatus };

export function PinGate({ children }: { children: (status: AppStatus) => ReactNode }) {
  const [state, setState] = useState<GateState>({ phase: "loading" });
  const [pin, setPin] = useState("");
  const [checking, setChecking] = useState(false);
  const [shake, setShake] = useState(false);

  const check = useCallback(async (candidate: string): Promise<AppStatus | null> => {
    try {
      return await apiFetch<AppStatus>("/api/status", { pin: candidate });
    } catch (error) {
      setState({ phase: "locked", status: null, error: errorMessage(error) });
      return null;
    }
  }, []);

  const boot = useCallback(async () => {
    const status = await check(getStoredPin());
    if (!status) return;
    if (status.authorized) setState({ phase: "open", status });
    else {
      clearPin();
      setState({ phase: "locked", status, error: null });
    }
  }, [check]);

  useEffect(() => {
    // İlk açılışta kayıtlı PIN'i sunucuyla doğrula (localStorage yalnızca tarayıcıda okunabilir).
    void boot();
    const onUnauthorized = () => {
      clearPin();
      setPin("");
      setState((s) => ({ phase: "locked", status: s.phase === "loading" ? null : s.status, error: "Oturum süresi doldu, şifreyi tekrar gir." }));
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [boot]);

  const submit = useCallback(
    async (candidate: string) => {
      setChecking(true);
      const status = await check(candidate);
      setChecking(false);
      if (status?.authorized) {
        storePin(candidate);
        setPin("");
        setState({ phase: "open", status });
        return;
      }
      setShake(true);
      window.setTimeout(() => setShake(false), 500);
      setPin("");
      if (status) setState({ phase: "locked", status, error: "Şifre yanlış, tekrar dene." });
    },
    [check],
  );

  const press = useCallback(
    (digit: string) => {
      if (checking || pin.length >= PIN_LENGTH) return;
      const next = pin + digit;
      setPin(next);
      if (next.length === PIN_LENGTH) void submit(next);
    },
    [checking, pin, submit],
  );

  const backspace = useCallback(() => setPin((p) => p.slice(0, -1)), []);

  useEffect(() => {
    if (state.phase !== "locked") return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") backspace();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.phase, press, backspace]);

  if (state.phase === "open") return <>{children(state.status)}</>;

  if (state.phase === "loading") {
    return (
      <div className="flex min-h-dvh items-center justify-center text-indigo-600">
        <Spinner className="h-10 w-10 border-4" />
      </div>
    );
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-linear-to-br from-indigo-50 via-slate-50 to-emerald-50 p-4">
      <div className="w-full max-w-sm rounded-4xl bg-white p-6 text-center shadow-xl shadow-indigo-100 ring-1 ring-slate-100 sm:p-8">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-100 text-4xl">📒</div>
        <h1 className="text-2xl font-extrabold text-slate-800">Hafıza Defteri</h1>
        <p className="mt-1 text-slate-500">Devam etmek için 4 haneli şifreni gir</p>

        <div className={cx("my-6 flex justify-center gap-3", shake && "animate-shake")} aria-live="polite">
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span
              key={i}
              className={cx(
                "h-5 w-5 rounded-full transition-colors",
                i < pin.length ? "bg-indigo-600" : "bg-slate-200",
              )}
            />
          ))}
        </div>

        {state.error && <p className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-600">{state.error}</p>}

        <div className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <KeyButton key={d} label={d} onClick={() => press(d)} disabled={checking} />
          ))}
          <span />
          <KeyButton label="0" onClick={() => press("0")} disabled={checking} />
          <KeyButton label="⌫" onClick={backspace} disabled={checking || pin.length === 0} ariaLabel="Sil" />
        </div>

        {checking && (
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Spinner className="h-4 w-4" /> Kontrol ediliyor…
          </p>
        )}
        {!state.status && (
          <Button variant="secondary" className="mt-4 w-full" onClick={() => void boot()}>
            Tekrar dene
          </Button>
        )}
      </div>
    </main>
  );
}

function KeyButton({
  label,
  onClick,
  disabled,
  ariaLabel,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel ?? label}
      className="h-16 rounded-2xl bg-slate-100 text-2xl font-extrabold text-slate-700 transition-colors hover:bg-indigo-100 active:bg-indigo-200 disabled:opacity-40"
    >
      {label}
    </button>
  );
}
