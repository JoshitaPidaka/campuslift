import Image from "next/image";
import { cn } from "@/lib/utils";
import bike from "./bike.png";

/** CampusLift mark: a classic motorcycle seen from the side. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <Image
      src={bike}
      alt=""
      aria-hidden
      loading="eager"
      sizes="60px"
      className={cn(
        "h-[1.85rem] w-auto shrink-0 select-none",
        // a faint rim of light keeps the black bike readable on dark backgrounds
        "dark:drop-shadow-[0_0_0.6px_rgb(255_255_255_/_0.55)]",
        className,
      )}
      draggable={false}
    />
  );
}

export function Logo({ className, showWordmark = true }: { className?: string; showWordmark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {showWordmark ? (
        <span className="text-[1.3rem] leading-none font-extrabold tracking-[-0.04em]">CampusLift</span>
      ) : (
        <span className="sr-only">CampusLift</span>
      )}
    </span>
  );
}
