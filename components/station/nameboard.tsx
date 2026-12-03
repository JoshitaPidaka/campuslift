import { cn } from "@/lib/utils";

type Lines = { te: string; hi: string; en: string };

/**
 * Indian Railways style nameboard: yellow enamel plate, black border,
 * Telugu over Hindi over English. Decorative duplicates are hidden from
 * screen readers; the English line carries the name.
 */
export function Nameboard({
  lines,
  size = "md",
  posts = false,
  className,
}: {
  lines: Lines;
  size?: "sm" | "md" | "lg";
  posts?: boolean;
  className?: string;
}) {
  const sizes = {
    sm: { te: "text-base", hi: "text-base", en: "text-2xl", pad: "px-4 py-2" },
    md: { te: "text-xl", hi: "text-xl", en: "text-4xl", pad: "px-6 py-3" },
    lg: { te: "text-[clamp(1.25rem,2.6vw,2rem)]", hi: "text-[clamp(1.25rem,2.6vw,2rem)]", en: "text-[clamp(4rem,11vw,8.5rem)]", pad: "px-10 pt-4 pb-2 sm:px-16" },
  }[size];
  return (
    <div className={cn("inline-flex flex-col items-stretch", className)}>
      <div
        className={cn(
          "relative rounded-md border-[3px] border-asphalt bg-sign text-center text-asphalt shadow-plate",
          sizes.pad,
        )}
      >
        <span aria-hidden="true" className={cn("block font-telugu leading-tight font-semibold", sizes.te)}>
          {lines.te}
        </span>
        <span aria-hidden="true" className={cn("block font-deva leading-tight font-semibold", sizes.hi)}>
          {lines.hi}
        </span>
        <span className={cn("sign block leading-[0.9]", sizes.en)}>{lines.en}</span>
      </div>
      {posts && (
        <div aria-hidden="true" className="flex justify-between px-[12%]">
          <span className="h-6 w-2.5 bg-asphalt" />
          <span className="h-6 w-2.5 bg-asphalt" />
        </div>
      )}
    </div>
  );
}
