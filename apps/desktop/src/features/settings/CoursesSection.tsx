import { GraduationCap } from "lucide-react";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import type { CourseRow } from "@/lib/db";
import { listCourses, setCourseName } from "./queries";
import { Section, StatusText } from "./Section";

// Kode kelas dari CATEGORIES iCal tidak ramah dibaca; di sini user memberi nama tampilan.
// Baris di tabel courses dibuat otomatis oleh fetcher LMS (P1.6); nama awal dari course.fullname WS.
export function CoursesSection() {
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    listCourses()
      .then(setCourses)
      .catch((e) => setStatus({ ok: false, text: String(e) }));
  }, []);

  // Simpan saat input kehilangan fokus, hanya kalau berubah
  async function save(code: string, name: string, previous: string | null) {
    if (name.trim() === (previous ?? "")) return;
    try {
      await setCourseName(code, name);
      setCourses((cs) => cs.map((c) => (c.code === code ? { ...c, name: name.trim() || null } : c)));
      setStatus({ ok: true, text: `Nama ${code} tersimpan.` });
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    }
  }

  return (
    <Section icon={GraduationCap} tone="violet" index={4} title="Nama mata kuliah" description="Nama diisi otomatis dari LMS (kalau pakai token WS) dan bisa diubah. Kosongkan untuk kembali ke nama dari LMS atau kode kelas.">
      {courses.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada. Mata kuliah muncul otomatis setelah deadline LMS pertama kali diambil.</p>
      ) : (
        <div className="space-y-2">
          {courses.map((c) => (
            <div key={c.code} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-3">
              <code className="truncate text-xs text-muted-foreground" title={c.code}>{c.code}</code>
              <Input
                placeholder="Nama tampilan"
                defaultValue={c.name ?? ""}
                onBlur={(e) => void save(c.code, e.target.value, c.name)}
              />
            </div>
          ))}
        </div>
      )}
      <div className="mt-2">
        <StatusText status={status} />
      </div>
    </Section>
  );
}
