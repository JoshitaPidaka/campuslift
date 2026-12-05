"use client";

import { BadgeCheck, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { BookingStatus, PublicUser } from "@/lib/client/types";

/* Small shared pieces for the signed-in app, so every screen speaks the same visual language. */

export function PageTitle({ eyebrow, title, children }: { eyebrow?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-8 sm:mb-10">
      {eyebrow && <p className="mb-2 text-sm font-semibold text-mauve">{eyebrow}</p>}
      <h1 className="text-[2rem] sm:text-[2.6rem]">{title}</h1>
      {children && <div className="mt-3 max-w-[38rem] text-[1.02rem] leading-relaxed text-porcelain/70">{children}</div>}
    </header>
  );
}

export function Panel({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("rounded-[1.5rem] border border-porcelain/[0.07] bg-espresso/70 p-5 shadow-plate sm:p-6", className)}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-2", className)}>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-porcelain/85">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-[#e6a5a0]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-porcelain/50">{hint}</p>
      ) : null}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, ComponentProps<"input">>(function TextInput(
  { className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        "h-12 w-full rounded-xl border border-porcelain/10 bg-navy-2 px-4 text-[16px] text-porcelain transition-[border-color,box-shadow] outline-none placeholder:text-porcelain/35",
        "focus:border-smoky focus:shadow-[0_0_0_3px_rgb(115_137_171/0.25)] aria-invalid:border-[#e6a5a0]",
        "[color-scheme:dark] disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
});

export function TextArea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "min-h-24 w-full resize-none rounded-xl border border-porcelain/10 bg-navy-2 px-4 py-3 text-[16px] text-porcelain outline-none placeholder:text-porcelain/35",
        "focus:border-smoky focus:shadow-[0_0_0_3px_rgb(115_137_171/0.25)]",
        className,
      )}
      {...props}
    />
  );
}

/** A row of mutually exclusive options with a sliding highlight. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  id,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  id: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" className={cn("flex rounded-full bg-navy-2 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative h-10 flex-1 rounded-full px-3 text-sm font-semibold transition-colors",
            value === o.value ? "text-navy" : "text-porcelain/70 hover:text-porcelain",
          )}
        >
          {value === o.value && (
            <motion.span
              layoutId={`seg-${id}`}
              className="absolute inset-0 rounded-full bg-porcelain"
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
            />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Chip({
  active,
  className,
  ...props
}: ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-[background-color,border-color,color,transform] active:scale-[0.97]",
        active
          ? "border-mauve bg-mauve text-navy"
          : "border-porcelain/15 text-porcelain/80 hover:border-porcelain/35 hover:text-porcelain",
        className,
      )}
      {...props}
    />
  );
}

export function Avatar({ user, size = 44, className }: { user: Pick<PublicUser, "initials" | "name">; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-smoky to-mauve-deep font-bold text-navy",
        className,
      )}
    >
      {user.initials}
    </span>
  );
}

export function Verified({ ok, label }: { ok: boolean; label?: string }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9cc5a9]">
      <BadgeCheck className="size-3.5" aria-hidden />
      {label ?? "Verified"}
    </span>
  ) : (
    <span className="text-xs font-semibold text-porcelain/45">{label ? `${label}: no` : "Not verified"}</span>
  );
}

export function SampleTag() {
  return (
    <span
      title="Sample ride to try the app. It does not run in real life."
      className="rounded-full border border-porcelain/20 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-porcelain/60 uppercase"
    >
      Sample
    </span>
  );
}

const STATUS: Record<BookingStatus, { label: string; cls: string }> = {
  requested: { label: "Waiting for driver", cls: "bg-smoky/20 text-[#b9c6dc]" },
  confirmed: { label: "Confirmed", cls: "bg-[#8fae9a]/20 text-[#b6d3bf]" },
  riding: { label: "On the way", cls: "bg-mauve/25 text-[#e2c9da]" },
  completed: { label: "Checked out", cls: "bg-porcelain/10 text-porcelain/70" },
  declined: { label: "Declined", cls: "bg-porcelain/10 text-porcelain/55" },
  cancelled: { label: "Cancelled", cls: "bg-porcelain/10 text-porcelain/55" },
};

export function StatusPill({ status, className }: { status: BookingStatus; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex h-7 items-center rounded-full px-3 text-xs font-bold", s.cls, className)}>
      {status === "riding" && <span className="mr-1.5 size-1.5 animate-pulse rounded-full bg-mauve" />}
      {s.label}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 animate-spin", className)} aria-hidden />;
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: { href: string; label: string } }) {
  return (
    <div className="rounded-[1.5rem] border border-dashed border-porcelain/15 px-6 py-10 text-center">
      <p className="text-lg font-bold">{title}</p>
      {body && <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-porcelain/60">{body}</p>}
      {action && (
        <Link
          href={action.href}
          className="mt-5 inline-flex h-10 items-center rounded-full bg-mauve px-5 text-sm font-semibold text-navy transition-colors hover:bg-mauve-deep"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-porcelain/[0.06]", className)} aria-hidden />;
}

/** Stagger children in on mount. */
export const listMotion = {
  container: { hidden: {}, show: { transition: { staggerChildren: 0.05 } } },
  item: {
    hidden: { opacity: 0, y: 14 },
    show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.23, 1, 0.32, 1] as const } },
  },
};
