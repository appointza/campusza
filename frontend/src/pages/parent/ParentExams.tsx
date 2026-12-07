import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ParentChildSelector } from "@/components/parent/ParentChildSelector";
import { useParentStudent } from "@/hooks/useParentStudent";
import { parentService } from "@/services/parent.service";

export default function ParentExams() {
  const { children, studentId, loading: childLoading, selectStudent } = useParentStudent();
  const [exams, setExams] = useState<{ subjectname: string; examdate: string; seriesname: string }[]>([]);

  useEffect(() => {
    if (childLoading || !studentId) return;
    let cancelled = false;
    parentService.getExamTimetablePage(studentId).then((data) => {
      if (cancelled) return;
      const raw = data as Record<string, unknown>;
      setExams(
        Array.isArray(raw.exams)
          ? raw.exams.map((e) => {
              const row = e as Record<string, unknown>;
              return {
                subjectname: String(row.subjectname ?? ""),
                examdate: String(row.examdate ?? ""),
                seriesname: String(row.seriesname ?? ""),
              };
            })
          : [],
      );
    }).catch(() => {
      if (!cancelled) setExams([]);
    });
    return () => {
      cancelled = true;
    };
  }, [studentId, childLoading]);

  return (
    <DashboardLayout role="parent" userName="Parent">
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="text-xl font-bold">Exam schedule</h1>
        <ParentChildSelector children={children} value={studentId} onChange={selectStudent} loading={childLoading} />
        <ul className="space-y-3">
          {exams.length === 0 ? (
            <li className="text-sm text-muted-foreground">No upcoming published exams.</li>
          ) : (
            exams.map((e, i) => (
              <li key={i} className="rounded-lg border p-3 text-sm">
                <p className="font-medium">{e.subjectname}</p>
                <p className="text-muted-foreground text-xs">
                  {e.seriesname} · {e.examdate}
                </p>
              </li>
            ))
          )}
        </ul>
      </div>
    </DashboardLayout>
  );
}
