import { Page, Placeholder } from "@/components/Page";
import { formatDate, nowIso } from "@/lib/time";

export function TodayPage() {
  return (
    <Page title="Today" actions={<span className="text-sm text-muted-foreground">{formatDate(nowIso())}</span>}>
      <Placeholder task="P1.10">
        Agenda hari ini, deadline ≤ 7 hari, task prioritas, quick links, dan total fokus hari ini.
      </Placeholder>
    </Page>
  );
}
