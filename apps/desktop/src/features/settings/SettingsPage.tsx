import { useState } from "react";
import { Settings } from "lucide-react";
import { Page } from "@/components/Page";
import { CoursesSection } from "./CoursesSection";
import { GeneralSection } from "./GeneralSection";
import { PinnedSection } from "./PinnedSection";
import { SecretsSection } from "./SecretsSection";
import { TaSection } from "./TaSection";
import { WeatherSection } from "./WeatherSection";

export function SettingsPage() {
  const [pinnedVersion, setPinnedVersion] = useState(0);
  return (
    <Page title="Settings" icon={Settings} tone="indigo" subtitle="Data sources, timer, quick access, and courses">
      <div className="mx-auto max-w-4xl space-y-4">
        <SecretsSection />
        <GeneralSection />
        <WeatherSection />
        <PinnedSection onChanged={() => setPinnedVersion((v) => v + 1)} />
        <TaSection pinnedVersion={pinnedVersion} />
        <CoursesSection />
      </div>
    </Page>
  );
}
