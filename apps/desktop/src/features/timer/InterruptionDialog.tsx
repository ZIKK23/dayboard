import { useEffect } from "react";
import { Button } from "@/components/ui/button";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-lg border bg-background p-6 shadow-lg">
        <h2 className="text-lg font-semibold">Sesi terputus {gapMinutes} menit</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Timer tidak berjalan sejak {formatTime(lastTickAt)} (laptop sleep atau app tertutup). Waktu yang hilang mau
          diapakan?
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button autoFocus onClick={() => onChoose("cut")}>
            Potong di {formatTime(lastTickAt)}
          </Button>
          <Button variant="outline" onClick={() => onChoose("counted")}>
            Hitung sebagai fokus
          </Button>
          <Button variant="outline" onClick={() => onChoose("resume")}>
            Lanjutkan sisa waktu
          </Button>
        </div>
      </div>
    </div>
  );
}
