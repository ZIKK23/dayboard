import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_CLASS, type Tone } from "@/lib/tones";

const SIZE = {
  sm: "size-7 rounded-lg [&_svg]:size-3.5",
  md: "size-9 rounded-xl [&_svg]:size-[18px]",
  lg: "size-12 rounded-2xl [&_svg]:size-6",
} as const;

/** Ikon lucide di dalam "bubble" berwarna. Dekoratif (aria-hidden); teks di sebelahnya yang dibaca. */
export function IconBubble({
  icon: Icon,
  tone = "sky",
  size = "md",
  className,
}: {
  icon: LucideIcon;
  tone?: Tone;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center", SIZE[size], TONE_CLASS[tone].bubble, className)}>
      <Icon />
    </span>
  );
}
