import type { ButtonHTMLAttributes, InputHTMLAttributes } from "react";

const VARIANTS = {
  primary: "bg-yellow",
  secondary: "bg-white",
  danger: "bg-coral",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type="button"
      className={`min-h-12 rounded-xl border-2 border-navy px-5 py-2 font-bold text-lg active:scale-98 disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export function TextField({
  label,
  labelPosition = "above",
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; labelPosition?: "above" | "beside" }) {
  const beside = labelPosition === "beside";
  return (
    <label
      className={`flex text-left font-medium ${beside ? "flex-wrap items-center gap-x-2 gap-y-1" : "flex-col gap-1"}`}
    >
      {label}
      <input
        autoComplete="off"
        spellCheck={false}
        className={`min-h-12 ${beside ? "min-w-0 flex-1 basis-36" : "w-full"} rounded-xl border-2 border-navy bg-white px-4 text-xl ${className}`}
        {...props}
      />
    </label>
  );
}
