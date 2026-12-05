import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

const variants = {
  primary: "bg-stamp text-page hover:bg-navy",
  navy: "bg-navy text-page hover:bg-navy-2",
  ghost: "border border-line bg-page text-ink hover:border-ink",
  clay: "bg-clay text-page hover:bg-ink",
} as const;

export function buttonClass(variant: keyof typeof variants, className?: string) {
  return cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors duration-200 disabled:opacity-50",
    variants[variant],
    className,
  );
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-ink">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-line bg-page px-3 text-base text-ink outline-none focus:border-stamp";

export const textareaClass =
  "min-h-40 w-full rounded-lg border border-line bg-page px-3 py-2 text-base leading-relaxed text-ink outline-none focus:border-stamp";
