import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Tombol hapus dua langkah: klik pertama minta konfirmasi, klik kedua (≤ 3 detik) menjalankan aksi. */
export function ConfirmButton({ title, onConfirm, children }: { title: string; onConfirm: () => void; children: ReactNode }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);

  return armed ? (
    <Button
      size="sm"
      variant="destructive"
      className="h-8"
      onClick={() => {
        setArmed(false);
        onConfirm();
      }}
    >
      Delete for real?
    </Button>
  ) : (
    <Button size="icon-sm" variant="ghost" title={title} onClick={() => setArmed(true)}>
      {children}
    </Button>
  );
}
