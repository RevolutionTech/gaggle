import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

const VARIANTS = {
  primary: "bg-pine text-cream",
  secondary: "border-2 border-pine",
  danger: "border-2 border-red-700 text-red-700",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type="button"
      className={`min-h-12 rounded-xl px-5 py-2 font-bold text-lg active:scale-98 disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export function TextField({
  label,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex flex-col gap-1 text-left font-medium">
      {label}
      <input
        autoComplete="off"
        spellCheck={false}
        className={`min-h-12 w-full rounded-xl border-2 border-pine bg-white px-4 text-xl ${className}`}
        {...props}
      />
    </label>
  );
}

export function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {children}
    </main>
  );
}
