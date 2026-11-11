import { CalendarDays } from "lucide-react";
import { Card } from "@/components/Card";
import type { CalendarEventRow } from "@/lib/db";
import { AgendaList } from "@/features/agenda/AgendaList";
import { TimeGrid } from "@/features/calendar/TimeGrid";
import type { DeadlineListRow } from "@/features/deadlines/queries";

/** Kalender minggu Senin–Minggu: blok kuliah per jam + penanda deadline + garis "sekarang". Di layar sempit jadi daftar. */
export function WeekCalendarCard({
  events,
  deadlines,
  weekStart,
  now,
  index,
  className,
  onOpen,
}: {
  events: CalendarEventRow[];
  deadlines: DeadlineListRow[];
  weekStart: string;
  now: string;
  index: number;
  className?: string;
  onOpen: () => void;
}) {
  return (
    <Card title="This week" icon={CalendarDays} tone="teal" index={index} className={className} onOpen={onOpen} openLabel="Open Calendar">
      <div className="md:hidden">
        <AgendaList days={7} />
      </div>
      <div className="hidden md:block">
        <TimeGrid events={events} deadlines={deadlines} start={weekStart} days={7} now={now} />
      </div>
    </Card>
  );
}
