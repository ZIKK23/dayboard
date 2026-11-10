import type { CSSProperties, ReactNode } from "react";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/tones";
import { IconBubble } from "./IconBubble";

/**
 * Kartu bento: kaca (default) atau gelap (`night`). `index` mengatur jeda animasi masuk (stagger),
 * `onOpen` menampilkan tombol ↗ di pojok untuk pindah ke halaman terkait.
 */
export function Card({
  title,
  icon,
  tone = "sky",
  action,
  onOpen,
  openLabel,
  variant = "glass",
  index = 0,
  className,
  children,
}: {
  title?: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  action?: ReactNode;
  onOpen?: () => void;
  openLabel?: string;
  variant?: "glass" | "night";
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  const night = variant === "night";
  return (
    <section
      style={{ "--i": index } as CSSProperties}
      className={cn("rise flex min-w-0 flex-col rounded-[28px] p-5", night ? "glass-night" : "glass", className)}
    >
      {(title || action || onOpen) && (
        <header className="mb-4 flex items-center gap-3">
          {icon && <IconBubble icon={icon} tone={tone} className={night ? "bg-white/10 text-sun" : undefined} />}
          {title && <h2 className="min-w-0 flex-1 truncate text-lg font-medium">{title}</h2>}
          {action}
          {onOpen && (
            <button
              type="button"
              onClick={onOpen}
              aria-label={openLabel ?? "Open"}
              title={openLabel ?? "Open"}
              className={cn(
                "inline-flex size-9 shrink-0 items-center justify-center rounded-full transition hover:-translate-y-0.5 motion-reduce:transition-none",
                night ? "bg-white/10 hover:bg-white/20" : "bg-white/80 shadow-xs hover:bg-white",
              )}
            >
              <ArrowUpRight className="size-4" />
            </button>
          )}
        </header>
      )}
      {children}
    </section>
  );
}
