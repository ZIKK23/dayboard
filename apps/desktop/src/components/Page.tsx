import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { Tone } from "@/lib/tones";
import { IconBubble } from "./IconBubble";

/** Header halaman: ikon + judul besar + subjudul, aksi di kanan (turun ke bawah kalau sempit). */
export function Page({
  title,
  subtitle,
  icon,
  tone = "sky",
  actions,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-10 sm:px-6">
      <header className="rise mb-6 flex flex-wrap items-end justify-between gap-4 pt-2">
        <div className="flex min-w-0 items-center gap-3">
          {icon && <IconBubble icon={icon} tone={tone} size="lg" />}
          <div className="min-w-0">
            <h1 className="truncate text-3xl font-normal tracking-tight sm:text-4xl">{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
