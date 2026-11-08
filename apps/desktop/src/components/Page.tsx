import type { ReactNode } from "react";

// Kerangka halaman: judul + isi yang bisa di-scroll.
export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b px-6">
        <h1 className="text-lg font-semibold">{title}</h1>
        {actions}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
    </div>
  );
}

/** Penanda halaman yang isinya dibangun di task berikutnya. */
export function Placeholder({ task, children }: { task: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
      <p>{children}</p>
      <p className="mt-2 text-xs">Dibangun di {task}.</p>
    </div>
  );
}
