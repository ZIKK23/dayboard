import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { ArrowDown, ArrowUp, ExternalLink, File, Folder, Globe, Trash2 } from "lucide-react";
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
    const picked = await open({ directory: kind === "folder", title: kind === "folder" ? "Pilih folder" : "Pilih file" });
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
    <Section title="Quick access" description="File, folder, atau link yang sering dibuka (file TA, folder jurnal, folder bimbingan).">
      <ul className="divide-y rounded-md border">
        {items.length === 0 && <li className="p-3 text-sm text-muted-foreground">Belum ada.</li>}
        {items.map((p, i) => {
          const Icon = KIND_ICON[p.kind];
          return (
            <li key={p.id} className="flex items-center gap-2 p-2">
              <Icon className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{p.label}</p>
                <p className="truncate text-xs text-muted-foreground">{p.value}</p>
              </div>
              <Button size="icon-sm" variant="ghost" title="Buka" onClick={() => void guard(() => openPinned(p))}>
                <ExternalLink />
              </Button>
              <Button size="icon-sm" variant="ghost" title="Naik" disabled={i === 0} onClick={() => void move(p.id, "up")}>
                <ArrowUp />
              </Button>
              <Button size="icon-sm" variant="ghost" title="Turun" disabled={i === items.length - 1} onClick={() => void move(p.id, "down")}>
                <ArrowDown />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                title="Hapus"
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
          className="h-8 rounded-md border bg-background px-2 text-sm"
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
        <Input className="h-8 w-44" placeholder="Label" value={label} onChange={(e) => setLabel(e.target.value)} />
        {kind === "url" ? (
          <Input className="h-8 min-w-48 flex-1" placeholder="https://…" value={value} onChange={(e) => setValue(e.target.value)} />
        ) : (
          <>
            <span className="min-w-48 flex-1 truncate rounded-md border px-2 py-1.5 text-sm">
              {value || <span className="text-muted-foreground">belum dipilih</span>}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={() => void browse()}>Pilih…</Button>
          </>
        )}
        <Button type="submit" size="sm">Tambah</Button>
      </form>
      <div className="mt-1">
        <StatusText status={status} />
      </div>
    </Section>
  );
}
