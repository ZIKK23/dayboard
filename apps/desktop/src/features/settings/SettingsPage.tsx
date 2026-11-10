import { useState } from "react";
import { Settings } from "lucide-react";
import { Page } from "@/components/Page";
import { CoursesSection } from "./CoursesSection";
import { GeneralSection } from "./GeneralSection";
import { PinnedSection } from "./PinnedSection";
import { SecretsSection } from "./SecretsSection";
import { TaSection } from "./TaSection";

export function SettingsPage() {
  const [pinnedVersion, setPinnedVersion] = useState(0);
  return (
    <Page title="Settings" icon={Settings} tone="indigo" subtitle="Sumber data, timer, quick access, dan mata kuliah">
      <div className="mx-auto max-w-4xl space-y-4">
        <SecretsSection />
        <GeneralSection />
        <PinnedSection onChanged={() => setPinnedVersion((v) => v + 1)} />
        <TaSection pinnedVersion={pinnedVersion} />
        <CoursesSection />
      </div>
    </Page>
  );
}
