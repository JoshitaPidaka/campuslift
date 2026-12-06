import { cn } from "@/lib/utils";

/** CampusLift wordmark. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center text-[1.3rem] leading-none font-extrabold tracking-[-0.04em]", className)}>
      CampusLift
    </span>
  );
}
