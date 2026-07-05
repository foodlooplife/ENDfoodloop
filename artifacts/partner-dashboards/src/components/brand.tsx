const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Shared FoodLoop logo mark — monochrome, inherits currentColor. */
export function LogoMark({
  className = "h-7 w-7",
  opacity,
}: {
  className?: string;
  opacity?: number;
}) {
  return (
    <img
      src={`${basePath}/logo.svg`}
      alt="FoodLoop"
      className={className}
      style={opacity !== undefined ? { opacity } : undefined}
    />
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
