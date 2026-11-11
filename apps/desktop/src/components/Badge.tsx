import type { ReactNode } from "react";
import { AlarmClock, CalendarClock, CalendarDays, Flame, Hourglass, TriangleAlert, type LucideIcon } from "lucide-react";
import type { Urgency } from "@dayboard/shared";
import { cn } from "@/lib/utils";

/** Badge kecil membulat dengan ikon opsional. */
export function Badge({
  icon: Icon,
  className,
  title,
  children,
}: {
  icon?: LucideIcon;
  className?: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <span title={title} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", className)}>
      {Icon && <Icon aria-hidden className="size-3" />}
      {children}
    </span>
  );
}

export const URGENCY_STYLE: Record<Urgency, string> = {
  overdue: "bg-red-100 text-red-700",
  today: "bg-rose-100 text-rose-700",
  tomorrow: "bg-orange-100 text-orange-700",
  soon: "bg-amber-100 text-amber-800",
  week: "bg-sky-100 text-sky-800",
  later: "bg-slate-100 text-slate-700",
};

export const URGENCY_ICON: Record<Urgency, LucideIcon> = {
  overdue: TriangleAlert,
  today: Flame,
  tomorrow: AlarmClock,
  soon: Hourglass,
  week: CalendarClock,
  later: CalendarDays,
};
