import { cn } from "@/lib/utils";

/** CampusLift mark: a roadside milestone, porcelain stone with a mauve dome. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 32" aria-hidden="true" className={cn("h-8 w-7", className)}>
      <path d="M3 13a11 11 0 0 1 22 0v17H3Z" className="fill-porcelain stroke-navy" strokeWidth="2" />
      <path d="M3 13a11 11 0 0 1 22 0Z" className="fill-mauve stroke-navy" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8 21h12M8 25.5h8" className="stroke-navy" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, showWordmark = true }: { className?: string; showWordmark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      {showWordmark ? (
        <span className="text-[1.3rem] leading-none font-extrabold tracking-[-0.04em]">CampusLift</span>
      ) : (
        <span className="sr-only">CampusLift</span>
      )}
    </span>
  );
}
