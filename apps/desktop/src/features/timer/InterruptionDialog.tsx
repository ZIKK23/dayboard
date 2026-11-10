import { useEffect } from "react";
import { CloudOff, Play, Scissors, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconBubble } from "@/components/IconBubble";
import { formatTime } from "@/lib/time";
import type { InterruptionChoice } from "./machine";

// Dialog D9: sesi fokus terputus (laptop sleep / app mati) lebih dari 2 menit.
// Default = Potong: tombol pertama yang fokus, dan Esc juga memilih Potong.
export function InterruptionDialog({
  lastTickAt,
  detectedAt,
  onChoose,
}: {
  lastTickAt: string;
  detectedAt: string;
  onChoose: (choice: InterruptionChoice) => void;
}) {
  const gapMinutes = Math.max(1, Math.round((Date.parse(detectedAt) - Date.parse(lastTickAt)) / 60_000));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onChoose("cut");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onChoose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/30 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="glass-strong rise w-full max-w-md rounded-[28px] p-6">
        <IconBubble icon={CloudOff} tone="amber" size="lg" />
        <h2 className="mt-3 text-xl font-medium">Session interrupted for {gapMinutes} min</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Timer hasn't been running since {formatTime(lastTickAt)} (laptop slept or the app was closed). What should
          happen to the missing time?
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button autoFocus size="lg" variant="night" onClick={() => onChoose("cut")}>
            <Scissors />
            Cut at {formatTime(lastTickAt)}
          </Button>
          <Button size="lg" variant="outline" onClick={() => onChoose("counted")}>
            <Timer />
            Count it as focus
          </Button>
          <Button size="lg" variant="outline" onClick={() => onChoose("resume")}>
            <Play />
            Resume remaining time
          </Button>
        </div>
      </div>
    </div>
  );
}
