import { cn } from "@/lib/utils";

/** CampusLift mark: a roadside milestone, white stone with a yellow dome. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 32" aria-hidden="true" className={cn("h-8 w-7", className)}>
      <path d="M3 13a11 11 0 0 1 22 0v17H3Z" className="fill-stone stroke-asphalt" strokeWidth="2" />
      <path d="M3 13a11 11 0 0 1 22 0Z" className="fill-sign stroke-asphalt" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8 21h12M8 25.5h8" className="stroke-asphalt" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, showWordmark = true }: { className?: string; showWordmark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      {showWordmark ? (
        <span className="sign text-[1.6rem] leading-none tracking-tight">CampusLift</span>
      ) : (
        <span className="sr-only">CampusLift</span>
      )}
    </span>
  );
}
