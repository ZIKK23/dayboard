import { BookOpen } from "lucide-react";
import { useEffect, useState } from "react";
import type { PinnedPathRow, ProjectRow } from "@/lib/db";
import { listProjects } from "@/features/tasks/queries";
import { selectClass } from "@/features/tasks/TaskEditor";
import { normalizeSettings } from "./settings";
import { listPinned, loadSettings, saveSettings } from "./queries";
import { Section, StatusText } from "./Section";

/** Pilih file TA utama (dari Quick access) dan project untuk tombol "Mulai sesi TA" di Today. */
export function TaSection({ pinnedVersion = 0 }: { pinnedVersion?: number }) {
  const [files, setFiles] = useState<PinnedPathRow[]>([]);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = () =>
    Promise.all([listPinned(), listProjects(), loadSettings()])
      .then(([pinned, projs, s]) => {
        setFiles(pinned.filter((p) => p.kind === "file"));
        setProjects(projs.filter((p) => !p.archived || p.id === s.taProjectId));
        setPinnedId(s.taPinnedId);
        setProjectId(s.taProjectId);
      })
      .catch((e) => setStatus({ ok: false, text: String(e) }));

  // Muat ulang saat daftar Quick access berubah di halaman yang sama.
  useEffect(() => {
    void reload();
  }, [pinnedVersion]);

  async function save(patch: { taPinnedId?: string | null; taProjectId?: string | null }) {
    try {
      await saveSettings(normalizeSettings({ ...(await loadSettings()), ...patch }));
      setStatus({ ok: true, text: "Saved." });
      await reload();
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    }
  }

  return (
    <Section icon={BookOpen} tone="orange" index={3} title="TA session" description="The “Start TA session” button on Today opens this file, then starts a timer labeled TA.">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Main TA file</span>
          <select
            aria-label="Main TA file"
            className={selectClass}
            value={pinnedId ?? ""}
            onChange={(e) => void save({ taPinnedId: e.target.value || null })}
          >
            <option value="">{files.length ? "Pick a file…" : "Add a file in Quick access first"}</option>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Project</span>
          <select
            aria-label="TA project"
            className={selectClass}
            value={projectId ?? ""}
            onChange={(e) => void save({ taProjectId: e.target.value || null })}
          >
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <StatusText status={status} />
      </div>
    </Section>
  );
}
