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
import { getFeeStatusLabel, type FeeStatus } from "@/models/fee.model";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueName,
  type ReferenceValue,
} from "@/models/referencevalue.model";
import type { Term } from "@/models/term.model";
import { attendanceService } from "@/services/attendance.service";
import { examService } from "@/services/exam.service";
import { referenceValueService } from "@/services/reference-value.service";
import { staffService } from "@/services/staff.service";
import { studentEnrollmentService } from "@/services/student-enrollment.service";
import { studentFeeService } from "@/services/student-fee.service";
import { studentPromotionService } from "@/services/student-promotion.service";
import { termService } from "@/services/term.service";
import { academicYearsMatch } from "@/utils/academic-year-match";
import { classDisplayName, readablePart } from "@/utils/class-label";
import { formatShortDate } from "@/utils/date";
import { orgTerms } from "@/utils/org-terminology";
import { academicYearLabel, promotionPlacementLabel, yearNameMap } from "@/utils/student-history";
import { Banknote, ClipboardCheck, GraduationCap, TrendingUp } from "lucide-react";

type Props = {
  studentId: string;
  enabled: boolean;
  isCollege?: boolean;
};

type OverviewBucket = {
  key: string;
  title: string;
  yearLabel: string;
  termLabel: string;
  enrollment: StudentEnrollment | null;
  incomingPromo: StudentPromotion | null;
  outgoingPromo: StudentPromotion | null;
  orphanPromotions: StudentPromotion[];
  attendance: { present: number; absent: number; late: number; total: number; rate: number };
  exams: ExamStudentHistoryRow[];
  fees: { total: number; paid: number; balance: number; status: string };
  sortCurrent: number;
  sortYear: string;
  sortDate: string;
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
  if (rows.length === 0) {
    status = "—";
  } else if (balance > 0) {
    if (rows.some((r) => r.status === "overdue")) status = "overdue";
    else if (paid > 0) status = "partial";
    else status = "unpaid";
  }
  return { total, paid, balance, status };
}

function canonicalYearLabel(
  raw: string | undefined,
  yearRefs: ReferenceValue[],
  yearNames: Record<string, string>
): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  const ref = yearRefs.find((r) => academicYearsMatch(trimmed, r.id, yearRefs));
  if (ref) return (ref.name || ref.code || ref.id).trim();
  const mapped = academicYearLabel(trimmed, yearNames);
  return mapped === "—" ? "" : mapped;
}

function extractSectionSuffix(className: string): string {
  const trimmed = (className || "").trim();
  if (!trimmed) return "";
  const dashMatch = trimmed.match(/[-–]\s*([A-Za-z0-9]{1,8})$/);
  if (dashMatch?.[1]) return dashMatch[1].trim();
  return "";
}

export function StudentEditOverviewSection({ studentId, enabled, isCollege = false }: Props) {
  const termsMap = orgTerms(isCollege);
  const [loading, setLoading] = useState(false);
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [promotions, setPromotions] = useState<StudentPromotion[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [exams, setExams] = useState<ExamStudentHistoryRow[]>([]);
  const [fees, setFees] = useState<StudentFeeRecord[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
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
        const [history, promos, att, examRows, feeRows, yearList, sectionList, termList] =
          await Promise.all([
            studentEnrollmentService.getHistory(studentId),
            studentPromotionService.selectPromotions({ studentId, organizationId: orgId, listAllYears: true }),
            attendanceService.selectByStudent(studentId),
            examService.getStudentHistory(studentId).catch(() => [] as ExamStudentHistoryRow[]),
            studentFeeService.select({ studentId, listAllYears: true }),
            referenceValueService.getByCategory(ReferenceValueCategory.ACADEMIC_YEAR),
            referenceValueService.getByCategory(ReferenceValueCategory.CLASS_SECTION).catch(() => [] as ReferenceValue[]),
            termService.getAll().catch(() => [] as Term[]),
          ]);
        if (cancelled) return;
        setEnrollments(history);
        setPromotions(promos);
        setAttendance(att);
        setExams(examRows);
        setFees(feeRows);
        setTerms(termList);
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

  const buckets = useMemo(() => {
    const termNameById = new Map<string, string>();
    for (const t of terms) {
      if (t.id) termNameById.set(t.id, t.name);
    }

    const sortedEnrollments = [...enrollments].sort((a, b) => {
      const currDiff = (b.isCurrent ? 1 : 0) - (a.isCurrent ? 1 : 0);
      if (currDiff !== 0) return currDiff;
      const yearA = canonicalYearLabel(a.academicYear, yearRefs, yearNames);
      const yearB = canonicalYearLabel(b.academicYear, yearRefs, yearNames);
      const yearDiff = yearB.localeCompare(yearA);
      if (yearDiff !== 0) return yearDiff;
      const joinedDiff = (b.joinedDate || "").localeCompare(a.joinedDate || "");
      if (joinedDiff !== 0) return joinedDiff;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });

    type BucketAccumulator = {
      bucket: OverviewBucket;
      attRows: Attendance[];
      feeRows: StudentFeeRecord[];
    };

    const enrollmentBuckets: BucketAccumulator[] = sortedEnrollments.map((e) => {
      const yearLabel = canonicalYearLabel(e.academicYear, yearRefs, yearNames) || "Unspecified year";
      const termLabel = (e.termId && termNameById.get(e.termId)) || e.termName || "";
      const placementTitle =
        classDisplayName({ className: e.className, grade: e.grade, section: e.section }) ||
        e.className ||
        e.grade ||
        termsMap.classNoun;
      const title = yearLabel !== "Unspecified year" ? `${yearLabel} · ${placementTitle}` : placementTitle;
      return {
        bucket: {
          key: `enr-${e.id}`,
          title,
          yearLabel,
          termLabel,
          enrollment: e,
          incomingPromo: null,
          outgoingPromo: null,
          orphanPromotions: [],
          attendance: { present: 0, absent: 0, late: 0, total: 0, rate: 0 },
          exams: [],
          fees: { total: 0, paid: 0, balance: 0, status: "—" },
          sortCurrent: e.isCurrent ? 1 : 0,
          sortYear: yearLabel === "Unspecified year" ? "" : yearLabel,
          sortDate: e.joinedDate || e.createdAt || "",
        },
        attRows: [],
        feeRows: [],
      };
    });

    const orphanMap = new Map<string, BucketAccumulator>();
    const ensureOrphan = (rawYear: string | undefined): BucketAccumulator => {
      const normalized = canonicalYearLabel(rawYear, yearRefs, yearNames);
      const key = normalized ? `year-${normalized}` : "year-__unknown__";
      let acc = orphanMap.get(key);
      if (!acc) {
        const yearLabel = normalized || "Unspecified year";
        acc = {
          bucket: {
            key,
            title: yearLabel,
            yearLabel,
            termLabel: "",
            enrollment: null,
            incomingPromo: null,
            outgoingPromo: null,
            orphanPromotions: [],
            attendance: { present: 0, absent: 0, late: 0, total: 0, rate: 0 },
            exams: [],
            fees: { total: 0, paid: 0, balance: 0, status: "—" },
            sortCurrent: 0,
            sortYear: normalized,
            sortDate: "",
          },
          attRows: [],
          feeRows: [],
        };
        orphanMap.set(key, acc);
      }
      return acc;
    };

    const findByClassAndYear = (classId?: string, rawYear?: string) => {
      if (!classId) return null;
      const exact = enrollmentBuckets.find(
        (b) =>
          b.bucket.enrollment?.classId === classId &&
          (!rawYear || academicYearsMatch(rawYear, b.bucket.enrollment.academicYear, yearRefs))
      );
      if (exact) return exact;
      return enrollmentBuckets.find((b) => b.bucket.enrollment?.classId === classId) ?? null;
    };

    const findByYear = (rawYear?: string) => {
      if (!rawYear) return null;
      return (
        enrollmentBuckets.find(
          (b) => b.bucket.enrollment && academicYearsMatch(rawYear, b.bucket.enrollment.academicYear, yearRefs)
        ) ?? null
      );
    };

    // Match promotions to destination (incoming) and source (outgoing) enrollments
    const sortedPromos = [...promotions].sort((a, b) =>
      (b.promotionDate || "").localeCompare(a.promotionDate || "")
    );
    for (const p of sortedPromos) {
      let matched = false;
      const dest = findByClassAndYear(p.toClassId, p.academicYearTo);
      if (dest) {
        if (!dest.bucket.incomingPromo) dest.bucket.incomingPromo = p;
        matched = true;
      }
      const src = findByClassAndYear(p.fromClassId, p.academicYearFrom);
      if (src) {
        if (!src.bucket.outgoingPromo) src.bucket.outgoingPromo = p;
        matched = true;
      }
      if (!matched) {
        const yearMatch = findByYear(p.academicYearTo || p.academicYearFrom);
        if (yearMatch) {
          if (!yearMatch.bucket.incomingPromo) yearMatch.bucket.incomingPromo = p;
        } else {
          ensureOrphan(p.academicYearTo || p.academicYearFrom).bucket.orphanPromotions.push(p);
        }
      }
    }

    // Match attendance: classId first, then normalized academic year
    for (const row of attendance) {
      const target =
        findByClassAndYear(row.classId, row.academicYear) ??
        findByYear(row.academicYear) ??
        ensureOrphan(row.academicYear);
      target.attRows.push(row);
    }

    // Match exam marks: enrollmentid -> classid -> normalized academic year
    for (const row of exams) {
      const target =
        (row.enrollmentid
          ? enrollmentBuckets.find((b) => b.bucket.enrollment?.id === row.enrollmentid) ?? null
          : null) ??
        findByClassAndYear(row.classid, row.academicyear) ??
        findByYear(row.academicyear) ??
        ensureOrphan(row.academicyear);
      target.bucket.exams.push(row);
    }

    // Match fees: enrollmentId -> classId -> termId -> normalized academic year
    for (const fee of fees) {
      const target =
        (fee.enrollmentId
          ? enrollmentBuckets.find((b) => b.bucket.enrollment?.id === fee.enrollmentId) ?? null
          : null) ??
        findByClassAndYear(fee.classId, fee.academicYear) ??
        (fee.termId
          ? enrollmentBuckets.find(
              (b) =>
                b.bucket.enrollment?.termId === fee.termId &&
                (!fee.academicYear ||
                  academicYearsMatch(fee.academicYear, b.bucket.enrollment.academicYear, yearRefs))
            ) ?? null
          : null) ??
        findByYear(fee.academicYear) ??
        ensureOrphan(fee.academicYear);
      target.feeRows.push(fee);
    }

    const allAccumulators = [
      ...enrollmentBuckets,
      ...Array.from(orphanMap.values()).sort((a, b) =>
        b.bucket.sortYear.localeCompare(a.bucket.sortYear)
      ),
    ];

    return allAccumulators.map(({ bucket, attRows, feeRows }) => ({
      ...bucket,
      attendance: summarizeAttendance(attRows),
      fees: feeBucket(feeRows),
    }));
  }, [enrollments, promotions, attendance, exams, fees, terms, yearNames, yearRefs, termsMap.classNoun]);

  if (loading) {
    return <p className="text-sm text-muted-foreground py-6 text-center">Loading academic journey…</p>;
  }

  if (buckets.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-6 text-center">
        No enrollment, attendance, exam, or fee history yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground rounded-md border bg-muted/40 p-3">
        Academic journey grouped by year and {isCollege ? "semester / section" : "class"} (newest first).
        Prior placements, attendance, exam marks, and fees remain visible after promotion.
      </p>

      {buckets.map((b) => {
        const e = b.enrollment;
        const sectionName = e
          ? resolveReferenceValueName(sectionRefs, ReferenceValueCategory.CLASS_SECTION, e.section) ||
            readablePart(e.section) ||
            (!isCollege ? extractSectionSuffix(e.className || "") : "") ||
            "—"
          : "—";
        const showTermBadge =
          Boolean(b.termLabel) &&
          !b.title.toLowerCase().includes(b.termLabel.toLowerCase());

        return (
          <Card key={b.key} className="border-border/60 shadow-none">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm flex flex-wrap items-center gap-2">
                  <GraduationCap className="h-4 w-4 shrink-0" />
                  <span>{b.title}</span>
                  {showTermBadge ? (
                    <Badge variant="outline" className="text-[11px] font-normal">
                      {b.termLabel}
                    </Badge>
                  ) : null}
                </CardTitle>
                {e ? (
                  <Badge variant={e.isCurrent ? "default" : "secondary"} className="text-xs">
                    {e.isCurrent ? "Current" : getEnrollmentStatusLabel(e.status)}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-xs">
                    Other records
                  </Badge>
                )}
              </div>
              <CardDescription>
                {e
                  ? `Enrollment, attendance, exams, and fees for this ${isCollege ? "semester" : "year"}`
                  : "Records not linked to a specific enrollment"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-0">
              {e ? (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5" /> Enrollment &amp; promotion
                  </p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{termsMap.classNoun}</TableHead>
                        {!isCollege ? <TableHead>Section</TableHead> : null}
                        <TableHead>Roll</TableHead>
                        <TableHead>Promotion</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="text-sm">
                          {classDisplayName({
                            className: e.className,
                            grade: e.grade,
                            section: e.section,
                          }) || e.className || e.grade || "—"}
                        </TableCell>
                        {!isCollege ? <TableCell className="text-sm">{sectionName}</TableCell> : null}
                        <TableCell className="text-sm">{e.rollNumber ?? "—"}</TableCell>
                        <TableCell className="text-sm">
                          {b.incomingPromo ? (
                            <span>
                              From {promotionPlacementLabel(b.incomingPromo.fromGrade, b.incomingPromo.fromClassName)}
                              {b.incomingPromo.promotionDate
                                ? ` · ${formatShortDate(b.incomingPromo.promotionDate)}`
                                : ""}
                            </span>
                          ) : b.outgoingPromo ? (
                            <span>
                              To {promotionPlacementLabel(b.outgoingPromo.toGrade, b.outgoingPromo.toClassName)}
                              {b.outgoingPromo.promotionDate
                                ? ` · ${formatShortDate(b.outgoingPromo.promotionDate)}`
                                : ""}
                            </span>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              ) : b.orphanPromotions.length > 0 ? (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5" /> Promotions
                  </p>
                  <ul className="space-y-1 text-sm">
                    {b.orphanPromotions.map((p) => (
                      <li key={p.id}>
                        {promotionPlacementLabel(p.fromGrade, p.fromClassName)} →{" "}
                        {promotionPlacementLabel(p.toGrade, p.toClassName)}
                        {p.promotionDate ? ` · ${formatShortDate(p.promotionDate)}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border p-3">
                  <p className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                    <ClipboardCheck className="h-3.5 w-3.5" /> Attendance
                  </p>
                  {b.attendance.total === 0 ? (
                    <p className="text-sm text-muted-foreground">No attendance yet</p>
                  ) : (
                    <p className="text-sm">
                      Present {b.attendance.present} · Absent {b.attendance.absent} · Late {b.attendance.late} ·{" "}
                      <span className="font-medium">{b.attendance.rate}%</span>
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
                  {b.fees.total === 0 ? (
                    <p className="text-sm text-muted-foreground">No fee rows.</p>
                  ) : (
                    <p className="text-sm">
                      Total {b.fees.total.toFixed(2)} · Paid {b.fees.paid.toFixed(2)} · Balance{" "}
                      <span className="font-medium">{b.fees.balance.toFixed(2)}</span> ·{" "}
                      {getFeeStatusLabel(b.fees.status as FeeStatus) || b.fees.status}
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
                {b.exams.length === 0 ? (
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
                      {b.exams.slice(0, 12).map((row) => (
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
                {b.exams.length > 0 ? (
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
        );
      })}
    </div>
  );
}
