import { useState } from "react";
import { Page } from "@/components/Page";
import { CoursesSection } from "./CoursesSection";
import { GeneralSection } from "./GeneralSection";
import { PinnedSection } from "./PinnedSection";
import { SecretsSection } from "./SecretsSection";
import { TaSection } from "./TaSection";

export function SettingsPage() {
  const [pinnedVersion, setPinnedVersion] = useState(0);
  return (
    <Page title="Settings">
      <div className="mx-auto max-w-3xl space-y-6">
        <SecretsSection />
        <GeneralSection />
        <PinnedSection onChanged={() => setPinnedVersion((v) => v + 1)} />
        <TaSection pinnedVersion={pinnedVersion} />
        <CoursesSection />
      </div>
    </Page>
  );
}
