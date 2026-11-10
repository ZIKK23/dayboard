import type { CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { IconBubble } from "@/components/IconBubble";
import type { Tone } from "@/lib/tones";

export function Section({
  title,
  description,
  icon,
  tone = "sky",
  index = 0,
  children,
}: {
  title: string;
  description?: string;
  icon: LucideIcon;
  tone?: Tone;
  index?: number;
  children: ReactNode;
}) {
  return (
    <section style={{ "--i": index } as CSSProperties} className="glass rise rounded-[28px] p-5">
      <div className="flex items-start gap-3">
        <IconBubble icon={icon} tone={tone} size="lg" />
        <div className="min-w-0">
          <h2 className="text-lg font-medium">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Pesan status kecil di bawah form (sukses / gagal). */
export function StatusText({ status }: { status: { ok: boolean; text: string } | null }) {
  if (!status) return null;
  return <p className={status.ok ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>{status.text}</p>;
}
