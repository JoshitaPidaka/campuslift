import { CircleCheck, CircleX, Clock3, Siren } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export type Status = "confirmed" | "waiting" | "cancelled" | "sos";

const styles: Record<Status, { className: string; Icon: typeof CircleCheck }> = {
  confirmed: { className: "border-go text-go", Icon: CircleCheck },
  waiting: { className: "border-wait text-wait", Icon: Clock3 },
  cancelled: { className: "border-stop text-stop", Icon: CircleX },
  sos: { className: "border-stop bg-stop text-white", Icon: Siren },
};

/** Status is always icon + word, never colour alone. */
export function StatusBadge({ status, label, className }: { status: Status; label?: string; className?: string }) {
  const { className: s, Icon } = styles[status];
  return (
    <span className={cn("sign inline-flex items-center gap-1.5 rounded-md border-2 bg-stone px-2.5 py-0.5 text-sm", s, className)}>
      <Icon className="size-4" strokeWidth={2.5} aria-hidden="true" />
      {label ?? t.status[status]}
    </span>
  );
}
