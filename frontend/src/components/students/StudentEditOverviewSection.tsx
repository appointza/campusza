import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Attendance } from "@/models/attendance.model";
import type { ExamStudentHistoryRow } from "@/models/exam.model";
import type { StudentEnrollment } from "@/models/student-enrollment.model";
import { getEnrollmentStatusLabel } from "@/models/student-enrollment.model";
import type { StudentPromotion } from "@/models/student-promotion.model";
import type { StudentFeeRecord } from "@/models/student-fee.model";
import { getFeeStatusLabel } from "@/models/fee.model";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueName,
  type ReferenceValue,
} from "@/models/referencevalue.model";
import type { FeeStatus } from "@/models/fee.model";
import { attendanceService } from "@/services/attendance.service";
import { examService } from "@/services/exam.service";
import { referenceValueService } from "@/services/reference-value.service";
import { staffService } from "@/services/staff.service";
import { studentEnrollmentService } from "@/services/student-enrollment.service";
import { studentFeeService } from "@/services/student-fee.service";
import { studentPromotionService } from "@/services/student-promotion.service";
import { academicYearsMatch } from "@/utils/academic-year-match";
import { classDisplayName, readablePart } from "@/utils/class-label";
import { formatShortDate } from "@/utils/date";
import { academicYearLabel, promotionPlacementLabel, yearNameMap } from "@/utils/student-history";
import { Banknote, ClipboardCheck, GraduationCap, TrendingUp } from "lucide-react";

type Props = {
  studentId: string;
  enabled: boolean;
};

type YearGroup = {
  key: string;
  label: string;
  enrollments: StudentEnrollment[];
  promotions: StudentPromotion[];
  attendance: { present: number; absent: number; late: number; total: number; rate: number };
  exams: ExamStudentHistoryRow[];
  fees: { total: number; paid: number; balance: number; status: string };
};

function isPresentLike(status: string | undefined) {
  const s = (status || "").toLowerCase();
  return s === "present" || s === "late" || s === "half_day" || s === "half-day";
}

function summarizeAttendance(rows: Attendance[]) {
  let present = 0;
  let absent = 0;
  let late = 0;
  for (const row of rows) {
    const s = (row.status || "").toLowerCase();
    if (s === "late") late += 1;
    else if (s === "absent") absent += 1;
    else if (isPresentLike(s)) present += 1;
  }
  const total = rows.filter((r) => r.status).length;
  const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
  return { present, absent, late, total, rate };
}

function feeBucket(rows: StudentFeeRecord[]) {
  const total = rows.reduce((sum, r) => sum + (r.totalAmount || 0), 0);
  const paid = rows.reduce((sum, r) => sum + (r.paidAmount || 0), 0);
  const balance = Math.max(0, total - paid);
  let status = "paid";
  if (balance > 0) {
    if (rows.some((r) => r.status === "overdue")) status = "overdue";
    else if (paid > 0) status = "partial";
    else status = "unpaid";
  }
  return { total, paid, balance, status };
}

export function StudentEditOverviewSection({ studentId, enabled }: Props) {
  const [loading, setLoading] = useState(false);
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [promotions, setPromotions] = useState<StudentPromotion[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [exams, setExams] = useState<ExamStudentHistoryRow[]>([]);
  const [fees, setFees] = useState<StudentFeeRecord[]>([]);
  const [yearNames, setYearNames] = useState<Record<string, string>>({});
  const [yearRefs, setYearRefs] = useState<ReferenceValue[]>([]);
  const [sectionRefs, setSectionRefs] = useState<ReferenceValue[]>([]);

  useEffect(() => {
    if (!enabled || !studentId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const orgId = staffService.getOrganizationId();
        const [history, promos, att, examRows, feeRows, yearList, sectionList] = await Promise.all([
          studentEnrollmentService.getHistory(studentId),
          studentPromotionService.selectPromotions({ studentId, organizationId: orgId, listAllYears: true }),
          attendanceService.selectByStudent(studentId),
          examService.getStudentHistory(studentId).catch(() => [] as ExamStudentHistoryRow[]),
          studentFeeService.select({ studentId }),
          referenceValueService.getByCategory(ReferenceValueCategory.ACADEMIC_YEAR),
          referenceValueService.getByCategory(ReferenceValueCategory.CLASS_SECTION).catch(() => [] as ReferenceValue[]),
        ]);
        if (cancelled) return;
        setEnrollments(history);
        setPromotions(promos);
        setAttendance(att);
        setExams(examRows);
        setFees(feeRows);
        const years = getReferenceValuesByCategory(yearList, ReferenceValueCategory.ACADEMIC_YEAR);
        setYearRefs(years);
        setYearNames(yearNameMap(years));
        setSectionRefs(sectionList);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [enabled, studentId]);

  const groups = useMemo(() => {
    const keys = new Map<string, YearGroup>();
    const ensure = (raw: string | undefined) => {
      const key = (raw || "").trim() || "__unknown__";
      if (!keys.has(key)) {
        keys.set(key, {
          key,
          label: key === "__unknown__" ? "Unspecified year" : academicYearLabel(key, yearNames),
          enrollments: [],
          promotions: [],
          attendance: { present: 0, absent: 0, late: 0, total: 0, rate: 0 },
          exams: [],
          fees: { total: 0, paid: 0, balance: 0, status: "—" },
        });
      }
      return keys.get(key)!;
    };

    for (const e of enrollments) ensure(e.academicYear).enrollments.push(e);
    for (const p of promotions) {
      const g = ensure(p.academicYearTo || p.academicYearFrom);
      g.promotions.push(p);
    }
    for (const row of exams) ensure(row.academicyear).exams.push(row);
    for (const fee of fees) {
      const g = ensure(fee.academicYear);
      // filled below via feeBucket
      void g;
    }

    // Sort enrollments newest first within groups
    for (const g of keys.values()) {
      g.enrollments.sort((a, b) => (b.joinedDate || "").localeCompare(a.joinedDate || ""));
      g.promotions.sort((a, b) => (b.promotionDate || "").localeCompare(a.promotionDate || ""));
      const yearAtt = attendance.filter((row) => {
        if (!g.key || g.key === "__unknown__") return !row.academicYear;
        return academicYearsMatch(row.academicYear, g.key, yearRefs);
      });
      g.attendance = summarizeAttendance(yearAtt);
      const yearFees = fees.filter((row) => {
        if (!g.key || g.key === "__unknown__") return !row.academicYear;
        return academicYearsMatch(row.academicYear, g.key, yearRefs);
      });
      g.fees = feeBucket(yearFees);
    }

    for (const fee of fees) ensure(fee.academicYear);
    for (const row of attendance) ensure(row.academicYear);
    for (const g of keys.values()) {
      const yearAtt = attendance.filter((row) => {
        if (!g.key || g.key === "__unknown__") return !row.academicYear;
        return academicYearsMatch(row.academicYear, g.key, yearRefs);
      });
      g.attendance = summarizeAttendance(yearAtt);
      const yearFees = fees.filter((row) => {
        if (!g.key || g.key === "__unknown__") return !row.academicYear;
        return academicYearsMatch(row.academicYear, g.key, yearRefs);
      });
      g.fees = feeBucket(yearFees);
    }

    return Array.from(keys.values()).sort((a, b) => b.label.localeCompare(a.label));
  }, [enrollments, promotions, attendance, exams, fees, yearNames, yearRefs]);

  if (loading) {
    return <p className="text-sm text-muted-foreground py-6 text-center">Loading academic journey…</p>;
  }

  if (groups.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-6 text-center">
        No enrollment, attendance, exam, or fee history yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground rounded-md border bg-muted/40 p-3">
        Academic journey across every year and semester. Prior placements stay visible after promotion.
        Detail tables are also on the Attendance, Results, Fees, and History tabs.
      </p>

      {groups.map((g) => (
        <Card key={g.key} className="border-border/60 shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <GraduationCap className="h-4 w-4" />
              {g.label}
            </CardTitle>
            <CardDescription>Enrollment, attendance, exams, and fees for this year</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-0">
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5" /> Enrollment &amp; promotion
              </p>
              {g.enrollments.length === 0 && g.promotions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No enrollment rows.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Class</TableHead>
                      <TableHead>Section</TableHead>
                      <TableHead>Roll</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Promoted</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {g.enrollments.map((e) => {
                      const promo = g.promotions.find(
                        (p) =>
                          p.toClassId === e.classId ||
                          (p.academicYearTo && academicYearsMatch(p.academicYearTo, e.academicYear, yearRefs))
                      );
                      const sectionName =
                        resolveReferenceValueName(
                          sectionRefs,
                          ReferenceValueCategory.CLASS_SECTION,
                          e.section
                        ) ||
                        readablePart(e.section) ||
                        e.section ||
                        "—";
                      return (
                        <TableRow key={e.id}>
                          <TableCell className="text-sm">
                            {classDisplayName({
                              className: e.className,
                              grade: e.grade,
                              section: e.section,
                            }) || e.className || e.grade || "—"}
                          </TableCell>
                          <TableCell className="text-sm">{sectionName}</TableCell>
                          <TableCell className="text-sm">{e.rollNumber ?? "—"}</TableCell>
                          <TableCell>
                            <Badge variant={e.isCurrent ? "default" : "secondary"} className="text-xs">
                              {e.isCurrent ? "Current" : getEnrollmentStatusLabel(e.status)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {promo ? (
                              <span>
                                {promotionPlacementLabel(promo.fromGrade, promo.fromClassName)} →{" "}
                                {promotionPlacementLabel(promo.toGrade, promo.toClassName)}
                                {promo.promotionDate ? ` · ${formatShortDate(promo.promotionDate)}` : ""}
                              </span>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border p-3">
                <p className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                  <ClipboardCheck className="h-3.5 w-3.5" /> Attendance
                </p>
                {g.attendance.total === 0 ? (
                  <p className="text-sm text-muted-foreground">No marks.</p>
                ) : (
                  <p className="text-sm">
                    Present {g.attendance.present} · Absent {g.attendance.absent} · Late {g.attendance.late} ·{" "}
                    <span className="font-medium">{g.attendance.rate}%</span>
                  </p>
                )}
                <Link
                  to={`/admin/students/${encodeURIComponent(studentId)}/attendance`}
                  className="text-xs text-primary underline-offset-4 hover:underline mt-1 inline-block"
                >
                  View attendance
                </Link>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                  <Banknote className="h-3.5 w-3.5" /> Fees
                </p>
                {g.fees.total === 0 ? (
                  <p className="text-sm text-muted-foreground">No fee rows.</p>
                ) : (
                  <p className="text-sm">
                    Total {g.fees.total.toFixed(2)} · Paid {g.fees.paid.toFixed(2)} · Balance{" "}
                    <span className="font-medium">{g.fees.balance.toFixed(2)}</span> ·{" "}
                    {getFeeStatusLabel(g.fees.status as FeeStatus) || g.fees.status}
                  </p>
                )}
                <Link
                  to={`/admin/students/${encodeURIComponent(studentId)}/fees`}
                  className="text-xs text-primary underline-offset-4 hover:underline mt-1 inline-block"
                >
                  View fees
                </Link>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1.5">Exam marks</p>
              {g.exams.length === 0 ? (
                <p className="text-sm text-muted-foreground">No exam marks.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Series</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Marks</TableHead>
                      <TableHead>Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {g.exams.slice(0, 12).map((row) => (
                      <TableRow key={`${row.sessionid}-${row.enrollmentid}`}>
                        <TableCell className="text-sm">
                          {row.examseriesname}
                          {!row.published ? (
                            <Badge variant="outline" className="ml-1 text-[10px]">
                              Unpublished
                            </Badge>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-sm">{row.subjectname}</TableCell>
                        <TableCell className="text-sm whitespace-nowrap">
                          {row.marksobtained == null ? "—" : `${row.marksobtained} / ${row.maxmarks}`}
                        </TableCell>
                        <TableCell className="text-sm">
                          {row.passed == null ? row.attendancestatus || "—" : row.passed ? "Pass" : "Fail"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              {g.exams.length > 0 ? (
                <Link
                  to={`/admin/students/${encodeURIComponent(studentId)}/results`}
                  className="text-xs text-primary underline-offset-4 hover:underline mt-1 inline-block"
                >
                  View all results
                </Link>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
