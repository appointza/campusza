import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { StudentPromotion } from "@/models/student-promotion.model";
import { studentPromotionService } from "@/services/student-promotion.service";
import { staffService } from "@/services/staff.service";
import { referenceValueService } from "@/services/reference-value.service";
import { ReferenceValueCategory, getReferenceValuesByCategory } from "@/models/referencevalue.model";
import { formatShortDate } from "@/utils/date";
import { academicYearLabel, promotionPlacementLabel, yearNameMap } from "@/utils/student-history";
import { isCollegeInstitution } from "@/services/college.service";
import { orgTerms, readStoredInstitutionType } from "@/utils/org-terminology";
import { History } from "lucide-react";

type Group = {
  key: string;
  date: string;
  fromLabel: string;
  toLabel: string;
  academicYearFrom?: string;
  academicYearTo?: string;
  moveSummary: string;
  count: number;
  studentIds: string[];
};

function formatPlacement(grade?: string, className?: string, isCollege = false): string {
  const cls = (className || "").trim();
  const grd = (grade || "").trim();
  if (!isCollege && cls && grd && cls.toLowerCase().includes(grd.toLowerCase())) {
    return cls;
  }
  return promotionPlacementLabel(grade, className, isCollege);
}

type Props = {
  refreshKey?: number;
  isCollege?: boolean;
};

export function RecentPromotionsCard({ refreshKey = 0, isCollege }: Props) {
  const collegeMode =
    isCollege !== undefined ? isCollege : isCollegeInstitution(readStoredInstitutionType());
  const termsMap = orgTerms(collegeMode);
  const [rows, setRows] = useState<StudentPromotion[]>([]);
  const [yearNames, setYearNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all([
      studentPromotionService.selectPromotions({
        organizationId: staffService.getOrganizationId(),
        listAllYears: true,
      }),
      referenceValueService.getByCategory(ReferenceValueCategory.ACADEMIC_YEAR).catch(() => []),
    ])
      .then(([list, yearRefs]) => {
        if (cancelled) return;
        setRows(list);
        setYearNames(yearNameMap(getReferenceValuesByCategory(yearRefs, ReferenceValueCategory.ACADEMIC_YEAR)));
      })
      .catch(() => {
        if (!cancelled) setRows([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const groups = useMemo(() => {
    const map = new Map<string, Group>();
    for (const p of rows) {
      const date = (p.promotionDate || "").slice(0, 10);
      const fromLabel = formatPlacement(p.fromGrade, p.fromClassName, collegeMode);
      const toLabel =
        p.promotionType === "transferred" || p.promotionType === "dropped"
          ? p.promotionType === "dropped"
            ? "Left school"
            : "Transferred out"
          : formatPlacement(p.toGrade, p.toClassName, collegeMode);
      const academicYearFrom = academicYearLabel(p.academicYearFrom || "", yearNames);
      const academicYearTo = academicYearLabel(p.academicYearTo || "", yearNames);
      const fromWithYear =
        academicYearFrom && academicYearFrom !== "—" ? `${academicYearFrom} ${fromLabel}` : fromLabel;
      const toWithYear =
        academicYearTo && academicYearTo !== "—" ? `${academicYearTo} ${toLabel}` : toLabel;
      const moveSummary = `${fromWithYear} → ${toWithYear}`;
      const key = `${date}|${moveSummary}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (p.studentId) existing.studentIds.push(p.studentId);
      } else {
        map.set(key, {
          key,
          date,
          fromLabel,
          toLabel,
          academicYearFrom,
          academicYearTo,
          moveSummary,
          count: 1,
          studentIds: p.studentId ? [p.studentId] : [],
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);
  }, [rows, yearNames, collegeMode]);

  return (
    <Card className="border-border/50 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <History className="h-4 w-4" />
          Recent promotions
        </CardTitle>
        <CardDescription>
          {collegeMode
            ? `Latest semester and section promotions recorded for this ${termsMap.institutionLower}`
            : `Latest batch and class moves recorded for this ${termsMap.institutionLower}`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground py-4 text-center">Loading…</p>
        ) : groups.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">No promotions yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Moved</TableHead>
                <TableHead>Students</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.map((g) => (
                <TableRow key={g.key}>
                  <TableCell className="text-sm whitespace-nowrap">
                    {g.date ? formatShortDate(g.date) : "—"}
                  </TableCell>
                  <TableCell className="text-sm font-medium">{g.moveSummary}</TableCell>
                  <TableCell className="text-sm">{g.count}</TableCell>
                  <TableCell className="text-right text-sm">
                    {g.studentIds.length === 1 ? (
                      <Link
                        to={`/admin/students/${encodeURIComponent(g.studentIds[0])}/overview`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        View student
                      </Link>
                    ) : (
                      <Link
                        to="/admin/students"
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        View students
                      </Link>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
