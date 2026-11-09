import type { ReactNode } from "react";

export function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border p-4">
      <h2 className="font-medium">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Pesan status kecil di bawah form (sukses / gagal). */
export function StatusText({ status }: { status: { ok: boolean; text: string } | null }) {
  if (!status) return null;
  return <p className={status.ok ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>{status.text}</p>;
}
