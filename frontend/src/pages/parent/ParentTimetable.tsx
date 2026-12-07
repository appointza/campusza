import { useEffect, useState } from "react";
import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CalendarDays } from "lucide-react";
import { useParentStudent } from "@/hooks/useParentStudent";
import { pageService } from "@/services/page.service";
import { ParentChildSelector } from "@/components/parent/ParentChildSelector";
import { useParentStudent } from "@/hooks/useParentStudent";
import { parentService } from "@/services/parent.service";
import { localDateYmd } from "@/utils/date";

export default function ParentTimetable() {
  const { children, studentId, activeChild, loading: childLoading, selectStudent } = useParentStudent();
  const [items, setItems] = useState<{ subject: string; time: string; staffname: string; day?: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [timetableConfigured, setTimetableConfigured] = useState(true);

  useEffect(() => {
    if (!studentId) {
      if (!childLoading) setLoading(false);
      return;
    }
    setLoading(true);
    parentService
      .getTimetablePage(studentId, localDateYmd())
      .then((data) => {
        const raw = data as Record<string, unknown>;
        const today = Array.isArray(raw.todayitems) ? raw.todayitems : [];
        const week = Array.isArray(raw.weekitems)
          ? raw.weekitems
          : Array.isArray(raw.schedule)
            ? raw.schedule
            : Array.isArray(raw.items)
              ? raw.items
              : [];
        const source = today.length > 0 ? today : week;
        setTimetableConfigured(source.length > 0 || Boolean(raw.hasSchedule) || Boolean(raw.hasschedule));
        setItems(
          source.map((t) => {
            const row = t as Record<string, unknown>;
            return {
              subject: String(row.subject ?? row.subjectname ?? ""),
              time: String(row.time ?? row.starttime ?? ""),
              staffname: String(row.staffname ?? row.teacher ?? ""),
              day: String(row.day ?? ""),
            };
          })
        );
        if (today.length === 0 && week.length === 0) {
          setTimetableConfigured(false);
        }
      })
      .catch(() => {
        setItems([]);
        setTimetableConfigured(false);
      })
      .finally(() => setLoading(false));
  }, [studentId, childLoading]);

  const childName = activeChild?.studentname || "your child";

  return (
    <DashboardLayout role="parent" userName="Parent">
      <div className="mx-auto max-w-lg space-y-4">
        <div>
          <h1 className="text-xl font-bold">Schedule</h1>
          <p className="text-sm text-muted-foreground">Timetable for {childName}</p>
        </div>
        <ParentChildSelector children={children} value={studentId} onChange={selectStudent} loading={childLoading} />
        <ul className="space-y-3">
          {loading || childLoading ? (
            <>
              <li className="h-16 animate-pulse rounded bg-muted" />
              <li className="h-16 animate-pulse rounded bg-muted" />
            </>
          ) : items.length === 0 ? (
            <li className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              {timetableConfigured
                ? "No classes scheduled for today."
                : "Timetable not set up yet. Ask the school office when the class schedule will be published."}
            </li>
          ) : (
            items.map((item, i) => (
              <li key={i} className="rounded-lg border p-3 text-sm">
                <p className="font-medium">{item.subject}</p>
                <p className="text-muted-foreground text-xs">
                  {[item.day, item.time].filter(Boolean).join(" · ")}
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
