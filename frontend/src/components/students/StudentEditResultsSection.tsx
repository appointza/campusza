import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ExamStudentHistoryRow } from "@/models/exam.model";
import { ReferenceValueCategory, getReferenceValuesByCategory } from "@/models/referencevalue.model";
import { examService } from "@/services/exam.service";
import { referenceValueService } from "@/services/reference-value.service";
import { academicYearLabel, yearNameMap } from "@/utils/student-history";
import { orgTerms } from "@/utils/org-terminology";

type Props = {
  studentId: string;
  enabled: boolean;
  isCollege?: boolean;
};

export function StudentEditResultsSection({ studentId, enabled, isCollege = false }: Props) {
  const termsMap = orgTerms(isCollege);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<ExamStudentHistoryRow[]>([]);
  const [yearNames, setYearNames] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!enabled || !studentId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [examRows, refs] = await Promise.all([
          examService.getStudentHistory(studentId),
          referenceValueService.getByCategory(ReferenceValueCategory.ACADEMIC_YEAR),
        ]);
        if (cancelled) return;
        setRows(examRows);
        setYearNames(yearNameMap(getReferenceValuesByCategory(refs, ReferenceValueCategory.ACADEMIC_YEAR)));
      } catch {
        if (!cancelled) setRows([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [enabled, studentId]);

  if (loading) {
    return <p className="text-sm text-muted-foreground py-6 text-center">Loading exam results…</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground rounded-md border bg-muted/40 p-3">
        Exam marks for every year and enrollment. Unpublished series are labeled so prior years never
        disappear after promotion.
      </p>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Year</TableHead>
              <TableHead>Series</TableHead>
              <TableHead>{termsMap.classNoun}</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Marks</TableHead>
              <TableHead>Result</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground text-sm py-6">
                  No exam marks yet.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={`${row.sessionid}-${row.enrollmentid}`}>
                  <TableCell className="text-sm">
                    {academicYearLabel(row.academicyear, yearNames)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {row.examseriesname}
                    {!row.published ? (
                      <Badge variant="outline" className="ml-1 text-[10px]">
                        Unpublished
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-sm">{row.classname || "—"}</TableCell>
                  <TableCell className="text-sm">{row.subjectname}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {row.marksobtained == null ? "—" : `${row.marksobtained} / ${row.maxmarks}`}
                  </TableCell>
                  <TableCell className="text-sm">
                    {row.passed == null ? row.attendancestatus || "—" : row.passed ? "Pass" : "Fail"}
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
