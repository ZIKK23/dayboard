import { Check, ClipboardCheck, GraduationCap, ListTodo, PartyPopper } from "lucide-react";
import { Card } from "@/components/Card";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ChecklistItem } from "./stats";

/** Kartu gelap: checklist hari ini (deadline hari ini/besok + task prioritas), bisa dicentang langsung. */
export function ChecklistCard({
  items,
  done,
  total,
  index,
  className,
  onToggle,
  onOpen,
}: {
  items: ChecklistItem[];
  done: number;
  total: number;
  index: number;
  className?: string;
  onToggle: (item: ChecklistItem) => void;
  onOpen: () => void;
}) {
  return (
    <Card
      title="Checklist hari ini"
      icon={ClipboardCheck}
      variant="night"
      index={index}
      className={className}
      onOpen={onOpen}
      openLabel="Buka Tasks"
      action={
        <span className="text-3xl font-light tabular-nums">
          {done}
          <span className="text-base text-slate-400">/{total}</span>
        </span>
      }
    >
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-white/10" aria-hidden>
        <div
          className="h-full rounded-full bg-sun transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${total ? (done / total) * 100 : 0}%` }}
        />
      </div>
      {total === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-white/10 text-sun">
            <PartyPopper className="size-6" />
          </span>
          <p className="font-medium">Hari ini santai</p>
          <p className="max-w-56 text-sm text-slate-400">Tidak ada deadline hari ini/besok atau task prioritas.</p>
        </div>
      ) : (
        <ul className="-mx-1 max-h-[26rem] flex-1 space-y-1 overflow-y-auto">
          {items.map((it) => {
            const Icon = it.kind === "deadline" ? GraduationCap : ListTodo;
            const locked = it.kind === "deadline" && it.row.submitted === 1;
            return (
              <li key={`${it.kind}-${it.id}`}>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => onToggle(it)}
                  aria-pressed={it.done}
                  title={locked ? "Sudah dikumpulkan di LMS" : it.done ? "Tandai belum selesai" : "Tandai selesai"}
                  className="group flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition hover:bg-white/5 disabled:cursor-default"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 text-slate-300">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm", it.done && "text-slate-400 line-through")}>{it.title}</span>
                    {it.at && <span className="block truncate text-xs text-slate-400">{formatDateTime(it.at)}</span>}
                  </span>
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full border-2 transition",
                      it.done ? "border-sun bg-sun text-night" : "border-slate-500 group-hover:border-sun",
                    )}
                  >
                    {it.done && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
