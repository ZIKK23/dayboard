import { useState } from "react";
import { Archive, ArchiveRestore, FolderKanban, Trash2 } from "lucide-react";
import { IconBubble } from "@/components/IconBubble";
import type { ProjectRow } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Input } from "@/components/ui/input";
import { nowIso } from "@/lib/time";
import { createProject, deleteProject, updateProject } from "./queries";

const DEFAULT_COLOR = "#3b82f6";

/** Kelola project: tambah, ganti nama/warna, arsip, hapus. */
export function ProjectsPanel({ projects, onChanged }: { projects: ProjectRow[]; onChanged: () => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    try {
      setError(null);
      await fn();
      onChanged();
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <section className="glass rise space-y-3 rounded-[28px] p-5">
      <h2 className="flex items-center gap-2 text-lg font-medium">
        <IconBubble icon={FolderKanban} tone="indigo" /> Project
      </h2>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return setError("Nama project wajib diisi.");
          void run(async () => {
            await createProject(name, color, nowIso());
            setName("");
          });
        }}
      >
        <input type="color" aria-label="Warna project baru" className="h-10 w-11 cursor-pointer rounded-xl border border-white/80 bg-white/70 p-1" value={color} onChange={(e) => setColor(e.target.value)} />
        <Input placeholder="Nama project baru, mis. TA" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit">
          Tambah
        </Button>
      </form>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {projects.length > 0 && (
        <ul className="space-y-1">
          {projects.map((p) => (
            <ProjectItem key={`${p.id}-${p.updated_at}`} project={p} run={run} />
          ))}
        </ul>
      )}
    </section>
  );
}

function ProjectItem({ project: p, run }: { project: ProjectRow; run: (fn: () => Promise<void>) => Promise<void> }) {
  const [name, setName] = useState(p.name);
  const save = (patch: Partial<Pick<ProjectRow, "name" | "color" | "archived">>) =>
    run(() => updateProject({ ...p, ...patch }, nowIso()));

  return (
    <li className={p.archived ? "flex items-center gap-2 rounded-2xl bg-white/50 p-2 opacity-60" : "flex items-center gap-2 rounded-2xl bg-white/50 p-2"}>
      <input
        type="color"
        aria-label={`Warna ${p.name}`}
        className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-white/80 bg-white/70 p-0.5"
        value={p.color ?? DEFAULT_COLOR}
        onChange={(e) => void save({ color: e.target.value })}
      />
      <Input
        aria-label={`Nama ${p.name}`}
        className="h-8"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() && name.trim() !== p.name && void save({ name })}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <Button
        size="icon-sm"
        variant="ghost"
        title={p.archived ? "Keluarkan dari arsip" : "Arsipkan"}
        onClick={() => void save({ archived: p.archived ? 0 : 1 })}
      >
        {p.archived ? <ArchiveRestore /> : <Archive />}
      </Button>
      <ConfirmButton title="Hapus project (task tetap ada, jadi tanpa project)" onConfirm={() => void run(() => deleteProject(p.id))}>
        <Trash2 />
      </ConfirmButton>
    </li>
  );
}
