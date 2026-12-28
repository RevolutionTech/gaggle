export function Tag({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-full bg-teal/25 px-3 py-1 font-medium text-sm">
      {children}
    </span>
  );
}
