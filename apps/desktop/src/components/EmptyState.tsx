import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { IconBubble } from "./IconBubble";

/** State kosong yang ramah: ikon besar + teks, supaya kartu tidak terasa kosong. */
export function EmptyState({
  icon,
  tone = "sky",
  title,
  children,
  className,
}: {
  icon: LucideIcon;
  tone?: Tone;
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 py-6 text-center", className)}>
      <IconBubble icon={icon} tone={tone} size="lg" />
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-xs text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
