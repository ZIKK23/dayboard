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
      setStatus({ ok: true, text: `Name for ${code} saved.` });
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    }
  }

  return (
    <Section icon={GraduationCap} tone="violet" index={4} title="Course names" description="Names are filled in from the LMS (when using a WS token) and can be changed. Leave empty to fall back to the LMS name or class code.">
      {courses.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing yet. Courses show up automatically after LMS deadlines are fetched for the first time.</p>
      ) : (
        <div className="space-y-2">
          {courses.map((c) => (
            <div key={c.code} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-3">
              <code className="truncate text-xs text-muted-foreground" title={c.code}>{c.code}</code>
              <Input
                placeholder="Display name"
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
