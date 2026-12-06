"use client";

import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "success" | "danger" | "warning" | "ghost";
type Size = "md" | "lg" | "sm";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800 shadow-sm shadow-indigo-200",
  secondary: "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 active:bg-slate-100",
  success: "bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 shadow-sm shadow-emerald-200",
  danger: "bg-rose-600 text-white hover:bg-rose-700 active:bg-rose-800",
  warning: "bg-amber-500 text-white hover:bg-amber-600 active:bg-amber-700",
  ghost: "bg-transparent text-slate-600 hover:bg-slate-100 active:bg-slate-200",
};

const SIZES: Record<Size, string> = {
  sm: "min-h-10 px-3 text-sm rounded-xl",
  md: "min-h-12 px-4 text-base rounded-2xl",
  lg: "min-h-14 px-6 text-lg rounded-2xl",
};

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

interface ButtonProps extends ComponentProps<"button"> {
  variant?: Variant;
  size?: Size;
}

export function Button({ variant = "primary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 font-semibold transition-colors",
        "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cx(
        "rounded-3xl p-4 shadow-sm ring-1 sm:p-6",
        !/(^|\s)bg-/.test(className ?? "") && "bg-white",
        !/(^|\s)ring-(?!\d)/.test(className ?? "") && "ring-slate-200/70",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function SectionTitle({ icon, title, subtitle }: { icon: string; title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-800 sm:text-2xl">
        <span aria-hidden>{icon}</span>
        {title}
      </h2>
      {subtitle && <p className="mt-1 text-sm text-slate-500 sm:text-base">{subtitle}</p>}
    </div>
  );
}

export const inputClass =
  "w-full min-h-12 rounded-2xl border-0 bg-slate-50 px-4 py-2 text-base text-slate-800 ring-1 ring-slate-200 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            "min-h-11 flex-1 rounded-xl px-3 text-sm font-bold transition-colors sm:text-base",
            value === o.value ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-700",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, text, children }: { icon: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-slate-200 bg-white px-6 py-12 text-center">
      <span className="text-5xl" aria-hidden>
        {icon}
      </span>
      <h3 className="text-lg font-extrabold text-slate-700">{title}</h3>
      {text && <p className="max-w-md text-slate-500">{text}</p>}
      {children}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cx("inline-block h-5 w-5 animate-spin rounded-full border-2 border-current border-r-transparent", className)}
      aria-hidden
    />
  );
}
