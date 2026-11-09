import { useState } from "react";
import { Page, Placeholder } from "@/components/Page";
import { formatDate, nowIso } from "@/lib/time";
import { AgendaList } from "@/features/agenda/AgendaList";

export function TodayPage() {
  const [week, setWeek] = useState(false);
  return (
    <Page title="Today" actions={<span className="text-sm text-muted-foreground">{formatDate(nowIso())}</span>}>
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="rounded-lg border p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Agenda</h2>
            <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setWeek((w) => !w)}>
              {week ? "Hari ini & besok" : "7 hari ke depan"}
            </button>
          </div>
          <AgendaList days={week ? 7 : 2} />
        </section>
        <Placeholder task="P1.10">Deadline ≤ 7 hari, task prioritas, quick links, dan total fokus hari ini.</Placeholder>
      </div>
    </Page>
  );
}
