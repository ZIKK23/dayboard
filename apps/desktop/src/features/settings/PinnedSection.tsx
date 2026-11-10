import { useEffect, useState } from "react";
import { IconBubble } from "@/components/IconBubble";
import { toneFor } from "@/lib/tones";
import { selectClass } from "@/features/tasks/TaskEditor";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { ArrowDown, ArrowUp, ExternalLink, File, Folder, Globe, Pin, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PinnedPathRow } from "@/lib/db";
import { swapOrder, validatePinned, type PinnedKind } from "./settings";
import { addPinned, applyPinnedOrder, deletePinned, listPinned } from "./queries";
import { Section, StatusText } from "./Section";

const KIND_ICON = { file: File, folder: Folder, url: Globe } as const;

/** Buka pinned path dengan app default (Word untuk .docx, Explorer untuk folder, browser untuk URL). */
export function openPinned(p: Pick<PinnedPathRow, "kind" | "value">): Promise<void> {
  return p.kind === "url" ? openUrl(p.value) : openPath(p.value);
}

/** `onChanged` dipanggil setelah daftar berubah (dipakai section Sesi TA). */
export function PinnedSection({ onChanged }: { onChanged?: () => void }) {
  const [items, setItems] = useState<PinnedPathRow[]>([]);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<PinnedKind>("file");
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = () =>
    listPinned()
      .then((rows) => {
        setItems(rows);
        onChanged?.();
      })
      .catch((e) => setStatus({ ok: false, text: String(e) }));

  useEffect(() => {
    void reload();
  }, []);

  async function guard(fn: () => Promise<unknown>) {
    try {
      setStatus(null);
      await fn();
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    }
  }

  async function browse() {
    const picked = await open({ directory: kind === "folder", title: kind === "folder" ? "Pick folder" : "Pick file" });
    if (typeof picked !== "string") return;
    setValue(picked);
    // Isi label otomatis dari nama file/folder kalau masih kosong
    if (!label.trim()) setLabel(picked.split(/[\\/]/).filter(Boolean).pop() ?? "");
  }

  async function add() {
    const input = { label, kind, value };
    const error = validatePinned(input);
    if (error) return setStatus({ ok: false, text: error });
    await guard(async () => {
      await addPinned(input);
      setLabel("");
      setValue("");
      await reload();
    });
  }

  async function move(id: string, direction: "up" | "down") {
    const pair = swapOrder(items, id, direction);
    if (pair) await guard(async () => {
      await applyPinnedOrder(pair);
      await reload();
    });
  }

  return (
    <Section icon={Pin} tone="teal" index={2} title="Quick access" description="Files, folders, or links you open a lot (TA file, journal folder, advisor folder).">
      <ul className="space-y-1">
        {items.length === 0 && <li className="rounded-2xl bg-white/50 p-3 text-sm text-muted-foreground">Nothing yet.</li>}
        {items.map((p, i) => {
          const Icon = KIND_ICON[p.kind];
          return (
            <li key={p.id} className="flex items-center gap-2 rounded-2xl bg-white/50 p-2">
              <IconBubble icon={Icon} tone={toneFor(p.id)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{p.label}</p>
                <p className="truncate text-xs text-muted-foreground">{p.value}</p>
              </div>
              <Button size="icon-sm" variant="ghost" title="Open" onClick={() => void guard(() => openPinned(p))}>
                <ExternalLink />
              </Button>
              <Button size="icon-sm" variant="ghost" title="Move up" disabled={i === 0} onClick={() => void move(p.id, "up")}>
                <ArrowUp />
              </Button>
              <Button size="icon-sm" variant="ghost" title="Move down" disabled={i === items.length - 1} onClick={() => void move(p.id, "down")}>
                <ArrowDown />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                title="Delete"
                onClick={() => void guard(async () => {
                  await deletePinned(p.id);
                  await reload();
                })}
              >
                <Trash2 />
              </Button>
            </li>
          );
        })}
      </ul>

      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <select
          aria-label="Type"
          className={selectClass}
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as PinnedKind);
            setValue("");
          }}
        >
          <option value="file">File</option>
          <option value="folder">Folder</option>
          <option value="url">URL</option>
        </select>
        <Input className="w-44" aria-label="Label" placeholder="Label" value={label} onChange={(e) => setLabel(e.target.value)} />
        {kind === "url" ? (
          <Input className="min-w-48 flex-1" aria-label="URL" placeholder="https://…" value={value} onChange={(e) => setValue(e.target.value)} />
        ) : (
          <>
            <span className="min-w-48 flex-1 truncate rounded-xl border border-white/80 bg-white/60 px-3 py-2 text-sm">
              {value || <span className="text-muted-foreground">not picked yet</span>}
            </span>
            <Button type="button" variant="outline" onClick={() => void browse()}>Browse…</Button>
          </>
        )}
        <Button type="submit">Add</Button>
      </form>
      <div className="mt-1">
        <StatusText status={status} />
      </div>
    </Section>
  );
}
