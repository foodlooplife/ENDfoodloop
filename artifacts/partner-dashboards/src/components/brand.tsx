/** Shared FoodLoop logo mark — monochrome, inline SVG so it truly inherits currentColor from Tailwind text-* classes. */
export function LogoMark({
  className = "h-7 w-7",
  opacity,
}: {
  className?: string;
  opacity?: number;
}) {
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={opacity !== undefined ? { opacity } : undefined}
      aria-label="FoodLoop"
      role="img"
    >
      <circle cx="48" cy="48" r="30" stroke="currentColor" strokeWidth="4" fill="none" />
      <circle cx="48" cy="48" r="20" stroke="currentColor" strokeWidth="2" fill="none" opacity="0.45" />
      <g stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        <line x1="18" y1="20" x2="18" y2="42" />
        <line x1="13" y1="20" x2="13" y2="32" />
        <line x1="23" y1="20" x2="23" y2="32" />
        <line x1="18" y1="42" x2="18" y2="78" />
      </g>
      <g stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        <path d="M78 20 C 70 20, 70 38, 78 38" fill="none" />
        <line x1="78" y1="38" x2="78" y2="78" />
      </g>
    </svg>
  );
}

/** Full-bleed branded loading state — replaces ad hoc spinners/text on page-level loads. */
export function BrandLoading({ label = "Wird geladen …" }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] w-full flex-col items-center justify-center gap-4">
      <div className="animate-pulse">
        <LogoMark className="h-10 w-10 text-foreground/25" />
      </div>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
