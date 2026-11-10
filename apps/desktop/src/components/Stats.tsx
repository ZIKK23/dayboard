import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/tones";
import { IconBubble } from "./IconBubble";

/** Angka besar tipis + satuan kecil + label berikon, seperti statistik di header referensi. */
export function StatNumber({
  icon,
  tone,
  value,
  unit,
  label,
  onClick,
}: {
  icon: LucideIcon;
  tone: Tone;
  value: string | number;
  unit?: string;
  label: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="flex items-baseline gap-1">
        <span className="text-5xl font-light tracking-tight tabular-nums">{value}</span>
        {unit && <span className="text-lg text-muted-foreground">{unit}</span>}
      </span>
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <IconBubble icon={icon} tone={tone} size="sm" />
        {label}
      </span>
    </>
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-start gap-1 rounded-2xl text-left transition hover:-translate-y-0.5 motion-reduce:transition-none"
    >
      {body}
    </button>
  ) : (
    <div className="flex flex-col items-start gap-1">{body}</div>
  );
}

export interface Segment {
  key: string;
  label: string;
  value: number;
  className: string;
}

/** Bar pill tersegmentasi: lebar tiap segmen sebanding nilainya; label + persen di atasnya. */
export function SegmentedBar({ segments, emptyLabel }: { segments: Segment[]; emptyLabel: string }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  if (total === 0) {
    return <div className="flex h-11 items-center rounded-full bg-white/50 px-4 text-sm text-muted-foreground">{emptyLabel}</div>;
  }
  const shown = segments.filter((s) => s.value > 0);
  return (
    <div className="flex w-full gap-1.5" role="img" aria-label={shown.map((s) => `${s.label} ${s.value}`).join(", ")}>
      {shown.map((s, i) => (
        <div key={s.key} className="rise min-w-20" style={{ flexGrow: s.value, flexBasis: 0, "--i": i + 2 } as CSSProperties}>
          <p className="mb-1.5 truncate text-xs text-muted-foreground">{s.label}</p>
          <div className={cn("flex h-11 items-center rounded-full px-4 text-sm font-medium tabular-nums", s.className)}>
            {s.value}
            <span className="ml-1 hidden text-xs opacity-75 sm:inline">· {Math.round((s.value / total) * 100)}%</span>
          </div>
        </div>
      ))}
    </div>
  );
}
