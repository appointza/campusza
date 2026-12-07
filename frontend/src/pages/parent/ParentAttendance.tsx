import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ParentChildSelector } from "@/components/parent/ParentChildSelector";
import { useParentStudent } from "@/hooks/useParentStudent";
import { parentService } from "@/services/parent.service";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatShortDate, localDateYmd } from "@/utils/date";

export default function ParentAttendance() {
  const { children, studentId, loading: childLoading, selectStudent } = useParentStudent();
  const [rows, setRows] = useState<{ date: string; label: string }[]>([]);
  const [summary, setSummary] = useState("—");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (childLoading || !studentId) {
      if (!childLoading) setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const to = localDateYmd();
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - 29);
    const from = fromDate.toISOString().slice(0, 10);
    parentService
      .getAttendancePage(studentId, from, to)
      .then((data) => {
        if (cancelled) return;
        const raw = data as Record<string, unknown>;
        setSummary(String(raw.attendancepercent30d ?? "—"));
        setRows(
          Array.isArray(raw.days)
            ? raw.days.map((d) => {
                const row = d as Record<string, unknown>;
                return { date: String(row.date ?? ""), label: String(row.label ?? row.status ?? "") };
              })
            : [],
        );
      })
      .catch(() => {
        if (!cancelled) {
          setSummary("—");
          setRows([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, childLoading]);

  return (
    <DashboardLayout role="parent" userName="Parent">
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="text-xl font-bold">Attendance</h1>
        <ParentChildSelector children={children} value={studentId} onChange={selectStudent} loading={childLoading} />
        <Card>
          <CardHeader>
            <CardTitle className="text-base">30-day rate</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{loading ? "—" : summary}</p>
          </CardContent>
        </Card>
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.date} className="flex justify-between text-sm border-b border-border/50 py-2">
              <span>{formatShortDate(r.date)}</span>
              <span className="font-medium">{r.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </DashboardLayout>
  );
}
