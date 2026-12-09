import { cn } from "@/lib/utils";

export function AixCanvasMark({
  size = 36,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="9.25"
        fill="#18181B"
        stroke="rgba(255,255,255,0.18)"
        strokeWidth="1.25"
      />
      <path
        d="M10.5 25.75L18 10L25.5 25.75"
        stroke="#FAFAFA"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="16" y="20.75" width="4" height="4" rx="1" fill="#FAFAFA" />
    </svg>
  );
}

export function AixCanvasWordmark({
  className,
  suffixClassName,
}: {
  className?: string;
  suffixClassName?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-baseline gap-0.5 tracking-tight text-zinc-100",
        className
      )}
    >
      <span className="font-semibold">Aix</span>
      <span className={cn("font-normal text-zinc-300", suffixClassName)}>
        画布
      </span>
    </span>
  );
}
