import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ParentChildSelector } from "@/components/parent/ParentChildSelector";
import { useParentStudent } from "@/hooks/useParentStudent";
import { parentService } from "@/services/parent.service";
import { localDateYmd } from "@/utils/date";

export default function ParentTimetable() {
  const { children, studentId, loading: childLoading, selectStudent } = useParentStudent();
  const [items, setItems] = useState<{ subject: string; time: string; staffname: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) {
      if (!childLoading) setLoading(false);
      return;
    }
    setLoading(true);
    parentService.getTimetablePage(studentId, localDateYmd()).then((data) => {
      const raw = data as Record<string, unknown>;
      setItems(
        Array.isArray(raw.todayitems)
          ? raw.todayitems.map((t) => {
              const row = t as Record<string, unknown>;
              return {
                subject: String(row.subject ?? ""),
                time: String(row.time ?? ""),
                staffname: String(row.staffname ?? ""),
              };
            })
          : [],
      );
    }).finally(() => setLoading(false));
  }, [studentId, childLoading]);

  return (
    <DashboardLayout role="parent" userName="Parent">
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="text-xl font-bold">Today&apos;s schedule</h1>
        <ParentChildSelector children={children} value={studentId} onChange={selectStudent} loading={childLoading} />
        <ul className="space-y-3">
          {loading || childLoading ? (
            <li className="h-16 animate-pulse rounded bg-muted" />
          ) : items.length === 0 ? (
            <li className="text-sm text-muted-foreground">No classes scheduled today.</li>
          ) : (
            items.map((item, i) => (
              <li key={i} className="rounded-lg border p-3 text-sm">
                <p className="font-medium">{item.subject}</p>
                <p className="text-muted-foreground text-xs">
                  {item.time}
                  {item.staffname ? ` · ${item.staffname}` : ""}
                </p>
              </li>
            ))
          )}
        </ul>
      </div>
    </DashboardLayout>
  );
}
