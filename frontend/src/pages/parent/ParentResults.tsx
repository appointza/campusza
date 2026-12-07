import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ParentChildSelector } from "@/components/parent/ParentChildSelector";
import { useParentStudent } from "@/hooks/useParentStudent";
import { parentService } from "@/services/parent.service";
import { Button } from "@/components/ui/button";

export default function ParentResults() {
  const { children, studentId, loading: childLoading, selectStudent } = useParentStudent();
  const [series, setSeries] = useState<{ examseriesid: string; name: string }[]>([]);
  const [selectedSeries, setSelectedSeries] = useState("");
  const [result, setResult] = useState<{ percentage?: number; subjects: { subjectname: string; marksobtained?: number; maxmarks: number }[] } | null>(null);

  useEffect(() => {
    if (childLoading || !studentId) return;
    let cancelled = false;
    setSelectedSeries("");
    setResult(null);
    parentService.getResultsList(studentId).then((data) => {
      if (cancelled) return;
      const raw = data as Record<string, unknown>;
      const list = Array.isArray(raw.series)
        ? raw.series.map((s) => {
            const row = s as Record<string, unknown>;
            return { examseriesid: String(row.examseriesid ?? ""), name: String(row.name ?? "") };
          })
        : [];
      setSeries(list);
      if (list[0]) setSelectedSeries(list[0].examseriesid);
    }).catch(() => {
      if (!cancelled) setSeries([]);
    });
    return () => {
      cancelled = true;
    };
  }, [studentId, childLoading]);

  useEffect(() => {
    if (!studentId || !selectedSeries) return;
    parentService.getStudentResults(studentId, selectedSeries).then((data) => {
      const raw = data as Record<string, unknown>;
      setResult({
        percentage: raw.percentage != null ? Number(raw.percentage) : undefined,
        subjects: Array.isArray(raw.subjects)
          ? raw.subjects.map((s) => {
              const row = s as Record<string, unknown>;
              return {
                subjectname: String(row.subjectname ?? ""),
                marksobtained: row.marksobtained != null ? Number(row.marksobtained) : undefined,
                maxmarks: Number(row.maxmarks ?? 0),
              };
            })
          : [],
      });
    });
  }, [studentId, selectedSeries]);

  return (
    <DashboardLayout role="parent" userName="Parent">
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="text-xl font-bold">Published results</h1>
        <ParentChildSelector children={children} value={studentId} onChange={selectStudent} loading={childLoading} />
        {!childLoading && series.length === 0 ? (
          <Card>
            <CardContent className="pt-5 text-sm text-muted-foreground">
              No results published yet.
            </CardContent>
          </Card>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {series.map((s) => (
            <Button
              key={s.examseriesid}
              size="sm"
              variant={selectedSeries === s.examseriesid ? "default" : "outline"}
              onClick={() => setSelectedSeries(s.examseriesid)}
            >
              {s.name}
            </Button>
          ))}
        </div>
        {result?.percentage != null ? (
          <p className="text-lg font-semibold">Overall: {result.percentage.toFixed(1)}%</p>
        ) : null}
        <ul className="space-y-2">
          {result?.subjects.map((s, i) => (
            <li key={i} className="flex justify-between text-sm border-b py-2">
              <span>{s.subjectname}</span>
              <span>
                {s.marksobtained != null ? s.marksobtained : "—"} / {s.maxmarks}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </DashboardLayout>
  );
}
