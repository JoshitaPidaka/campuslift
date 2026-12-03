import { cn } from "@/lib/utils";

/**
 * Roadside milestone stone. Used as a map pin and in lists.
 * Dome colour follows the route; body is white stone with black lettering.
 */
export function Milestone({
  place,
  eta,
  dome = "var(--color-sign)",
  active = false,
  className,
}: {
  place: string;
  eta?: string;
  dome?: string;
  active?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex min-w-[4.5rem] max-w-[8rem] flex-col items-center overflow-hidden rounded-t-[2.4rem] rounded-b-[3px] border-2 border-asphalt bg-stone text-asphalt transition-transform duration-200 ease-out-strong",
        active && "-translate-y-1 shadow-[0_6px_0_var(--color-asphalt)]",
        className,
      )}
    >
      <span className="block h-[1.35rem] w-full border-b-2 border-asphalt" style={{ background: dome }} />
      <span className="sign block w-full truncate px-2 pt-1 text-center text-[0.8rem] leading-none">{place}</span>
      {eta && <span className="sign figures block pt-0.5 pb-1.5 text-[1.05rem] leading-none">{eta}</span>}
    </span>
  );
}
