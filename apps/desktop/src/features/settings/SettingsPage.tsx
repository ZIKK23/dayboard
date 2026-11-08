import { Page, Placeholder } from "@/components/Page";
import { SpikePanel } from "./SpikePanel";

export function SettingsPage() {
  return (
    <Page title="Settings">
      <div className="space-y-6">
        <Placeholder task="P1.3">URL iCal, token WS, durasi fokus/break, pinned paths, dan alias mata kuliah.</Placeholder>
        <SpikePanel />
      </div>
    </Page>
  );
}
