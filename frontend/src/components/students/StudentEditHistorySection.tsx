import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { StudentEnrollment, StudentTransfer } from "@/models/student-enrollment.model";
import { getEnrollmentStatusLabel } from "@/models/student-enrollment.model";
import type { StudentPromotion } from "@/models/student-promotion.model";
import { studentEnrollmentService } from "@/services/student-enrollment.service";
import { studentPromotionService } from "@/services/student-promotion.service";
import { staffService } from "@/services/staff.service";
import { referenceValueService } from "@/services/reference-value.service";
import { formatShortDate } from "@/utils/date";
import { academicYearLabel, promotionPlacementLabel, yearNameMap } from "@/utils/student-history";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueName,
  type ReferenceValue,
} from "@/models/referencevalue.model";
import { readablePart } from "@/utils/class-label";
import { ArrowRightLeft, GraduationCap, TrendingUp } from "lucide-react";
import { useOrgType } from "@/hooks/use-org-type";

type StudentEditHistorySectionProps = {
  studentId: string;
  enabled: boolean;
};

export function StudentEditHistorySection({ studentId, enabled }: StudentEditHistorySectionProps) {
  const { isCollege } = useOrgType();
  const [loading, setLoading] = useState(false);
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [transfers, setTransfers] = useState<StudentTransfer[]>([]);
  const [promotions, setPromotions] = useState<StudentPromotion[]>([]);
  const [yearNames, setYearNames] = useState<Record<string, string>>({});
  const [sectionRefs, setSectionRefs] = useState<ReferenceValue[]>([]);

  useEffect(() => {
    if (!enabled || !studentId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const orgId = staffService.getOrganizationId();
        const [history, transferHistory, promos, refs, sections] = await Promise.all([
          studentEnrollmentService.getHistory(studentId),
          studentEnrollmentService.getTransferHistory(studentId),
          studentPromotionService.selectPromotions({ studentId, organizationId: orgId, listAllYears: true }),
          referenceValueService.getByCategory(ReferenceValueCategory.ACADEMIC_YEAR),
          referenceValueService.getByCategory(ReferenceValueCategory.CLASS_SECTION).catch(() => [] as ReferenceValue[]),
        ]);
        if (cancelled) return;
        setEnrollments(history);
        setTransfers(transferHistory);
        setPromotions(promos);
        setYearNames(yearNameMap(getReferenceValuesByCategory(refs, ReferenceValueCategory.ACADEMIC_YEAR)));
        setSectionRefs(sections);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [enabled, studentId]);

  const academicRows = useMemo(
    () =>
      [...enrollments].sort((a, b) =>
        (a.joinedDate || "").localeCompare(b.joinedDate || "")
      ),
    [enrollments]
  );

  if (loading) {
    return <p className="text-sm text-muted-foreground py-6 text-center">Loading history…</p>;
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground rounded-md border bg-muted/40 p-3">
        {isCollege ? (
          <>
            Earlier section placements stay here. A student keeps one row for each semester they have
            already studied, and one promotion row for each move to the next semester. Semester 1 is the
            admission term, so those students have an enrollment and no promotion yet. Advance batches from{" "}
            <Link to="/admin/academic-progress" className="text-primary underline-offset-4 hover:underline">
              Next semester
            </Link>
            .
          </>
        ) : (
          <>
            Earlier class placements stay here. Grade changes are run from{" "}
            <Link to="/admin/promotion" className="text-primary underline-offset-4 hover:underline">
              Promotion
            </Link>
            .
          </>
        )}
      </p>

      <Card className="border-border/60 shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <GraduationCap className="h-4 w-4" />
            Enrollment history
          </CardTitle>
          <CardDescription>
            {isCollege ? "Each section placement, including earlier semesters" : "Each class placement"}
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto pt-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Year</TableHead>
                <TableHead>{isCollege ? "Section" : "Class"}</TableHead>
                <TableHead>{isCollege ? "Letter" : "Section"}</TableHead>
                <TableHead>Roll</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {academicRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground text-sm">
                    No enrollments
                  </TableCell>
                </TableRow>
              ) : (
                academicRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-sm">{academicYearLabel(row.academicYear, yearNames)}</TableCell>
                    <TableCell className="text-sm">{row.className || row.grade}</TableCell>
                    <TableCell className="text-sm">
                      {resolveReferenceValueName(
                        sectionRefs,
                        ReferenceValueCategory.CLASS_SECTION,
                        row.section
                      ) ||
                        readablePart(row.section) ||
                        row.section ||
                        "—"}
                    </TableCell>
                    <TableCell className="text-sm">{row.rollNumber ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={row.isCurrent ? "default" : "secondary"} className="text-xs">
                        {row.isCurrent ? "Current" : getEnrollmentStatusLabel(row.status)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="border-border/60 shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4" />
            Transfer history
          </CardTitle>
          <CardDescription>{isCollege ? "Section moves within college" : "In-school class moves"}</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto pt-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transfers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground text-sm">
                    No transfers
                  </TableCell>
                </TableRow>
              ) : (
                transfers.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-sm">
                      {t.fromClassName}
                      {t.fromSection ? ` · ${t.fromSection}` : ""}
                    </TableCell>
                    <TableCell className="text-sm">
                      {t.toClassName}
                      {t.toSection ? ` · ${t.toSection}` : ""}
                    </TableCell>
                    <TableCell className="text-sm max-w-[180px] truncate" title={t.reason}>
                      {t.reason || "—"}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {t.effectiveDate ? formatShortDate(t.effectiveDate) : "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="border-border/60 shadow-none">
        <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
          <div>
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Promotion history
            </CardTitle>
            <CardDescription>
              {isCollege ? "Each move from one semester to the next" : "Each move from one grade to the next"}
            </CardDescription>
          </div>
          <Button type="button" variant="outline" size="sm" asChild className="shrink-0">
            <Link to={isCollege ? "/admin/academic-progress" : "/admin/promotion"}>
              {isCollege ? "Next semester" : "Run promote"}
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto pt-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Years</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="hidden lg:table-cell">Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {promotions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground text-sm">
                    No promotion records
                  </TableCell>
                </TableRow>
              ) : (
                promotions.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="text-sm capitalize">{p.promotionType}</TableCell>
                    <TableCell className="text-sm">
                      {promotionPlacementLabel(p.fromGrade, p.fromClassName, isCollege)}
                    </TableCell>
                    <TableCell className="text-sm">
                      {promotionPlacementLabel(p.toGrade, p.toClassName, isCollege)}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {academicYearLabel(p.academicYearFrom, yearNames)} → {academicYearLabel(p.academicYearTo, yearNames)}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {p.promotionDate ? formatShortDate(p.promotionDate) : "—"}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-sm text-muted-foreground max-w-[200px] truncate" title={p.notes}>
                      {p.notes?.trim() || "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
