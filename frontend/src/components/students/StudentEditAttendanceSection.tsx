import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Attendance } from "@/models/attendance.model";
import { ReferenceValueCategory, getReferenceValuesByCategory } from "@/models/referencevalue.model";
import { attendanceService } from "@/services/attendance.service";
import { referenceValueService } from "@/services/reference-value.service";
import { academicYearLabel, yearNameMap } from "@/utils/student-history";
import { formatShortDate } from "@/utils/date";
import { orgTerms } from "@/utils/org-terminology";

type Props = {
  studentId: string;
  enabled: boolean;
  isCollege?: boolean;
};

export function StudentEditAttendanceSection({ studentId, enabled, isCollege = false }: Props) {
  const termsMap = orgTerms(isCollege);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<Attendance[]>([]);
  const [yearNames, setYearNames] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!enabled || !studentId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [att, refs] = await Promise.all([
          attendanceService.selectByStudent(studentId),
          referenceValueService.getByCategory(ReferenceValueCategory.ACADEMIC_YEAR),
        ]);
        if (cancelled) return;
        setRows(
          [...att].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
        );
        setYearNames(yearNameMap(getReferenceValuesByCategory(refs, ReferenceValueCategory.ACADEMIC_YEAR)));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [enabled, studentId]);

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let recorded = 0;
    for (const row of rows) {
      const s = (row.status || "").trim().toLowerCase();
      if (!s) continue;
      recorded += 1;
      if (s === "late" || s === "ref_att_stat_003") late += 1;
      else if (s === "absent" || s === "ref_att_stat_002") absent += 1;
      else if (s === "present" || s === "ref_att_stat_001" || s === "half_day" || s === "half-day") present += 1;
    }
    const rate = recorded > 0 ? Math.round(((present + late) / recorded) * 100) : 0;
    return { present, absent, late, total: recorded, rate };
  }, [rows]);

  const displayStatusLabel = (raw?: string) => {
    const s = (raw || "").trim().toLowerCase();
    if (s === "ref_att_stat_001") return "present";
    if (s === "ref_att_stat_002") return "absent";
    if (s === "ref_att_stat_003") return "late";
    if (s === "ref_att_stat_004") return "excused";
    return raw || "—";
  };

  if (loading) {
    return <p className="text-sm text-muted-foreground py-6 text-center">Loading attendance…</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground rounded-md border bg-muted/40 p-3">
        All attendance days for this student across academic years (not limited to the sidebar year).
      </p>
      <p className="text-sm">
        Present {summary.present} · Absent {summary.absent} · Late {summary.late}
        {summary.total > 0 ? (
          <>
            {" "}
            · Overall <span className="font-medium">{summary.rate}%</span>
          </>
        ) : null}
      </p>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Year</TableHead>
              <TableHead>{termsMap.classNoun}</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground text-sm py-6">
                  No attendance records.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id || `${row.date}-${row.classId}`}>
                  <TableCell className="text-sm whitespace-nowrap">
                    {row.date ? formatShortDate(row.date) : "—"}
                  </TableCell>
                  <TableCell className="text-sm">
                    {academicYearLabel(row.academicYear, yearNames)}
                  </TableCell>
                  <TableCell className="text-sm">{row.className || "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize text-xs">
                      {displayStatusLabel(row.status)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
