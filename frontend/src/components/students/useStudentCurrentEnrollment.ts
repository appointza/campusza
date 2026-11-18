import { useEffect, useMemo, useState } from "react";
import { referenceValueService } from "@/services/reference-value.service";
import { termService } from "@/services/term.service";
import { studentEnrollmentService } from "@/services/student-enrollment.service";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueName,
  type ReferenceValue,
} from "@/models/referencevalue.model";
import type { Term } from "@/models/term.model";
import type { StudentEnrollment } from "@/models/student-enrollment.model";
import type { StudentEnrollmentContext } from "@/components/students/StudentEditDialog";
import { classDisplayName } from "@/utils/class-label";

export type ScopedEnrollment = StudentEnrollmentContext & {
  termId?: string;
  termName?: string;
};

/** Current placement for this student (for new fees/docs). No year/term picker. */
export function useStudentCurrentEnrollment(
  studentId: string,
  defaultEnrollment: StudentEnrollmentContext,
  enabled: boolean
) {
  const [academicYears, setAcademicYears] = useState<ReferenceValue[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled || !studentId) return;
    let cancelled = false;
    (async () => {
      try {
        const [yearRefs, termList, history] = await Promise.all([
          referenceValueService.getByCategory(ReferenceValueCategory.ACADEMIC_YEAR),
          termService.getAll(),
          studentEnrollmentService.getHistory(studentId),
        ]);
        if (cancelled) return;
        setAcademicYears(getReferenceValuesByCategory(yearRefs, ReferenceValueCategory.ACADEMIC_YEAR));
        setTerms(termList);
        setEnrollments(history);
        setReady(true);
      } catch {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, studentId]);

  const currentEnrollment = useMemo(() => {
    const current =
      enrollments.find((e) => e.isCurrent) ??
      enrollments[0] ??
      null;
    return current;
  }, [enrollments]);

  const scopedEnrollment = useMemo((): ScopedEnrollment => {
    const pick = currentEnrollment;
    if (pick) {
      const academicYearName =
        resolveReferenceValueName(academicYears, ReferenceValueCategory.ACADEMIC_YEAR, pick.academicYear) ||
        pick.academicYear;
      const termId = pick.termId ?? "";
      const termName = terms.find((t) => t.id === termId)?.name || pick.termName || "";
      return {
        enrollmentId: pick.id,
        academicYear: academicYearName || pick.academicYear,
        classId: pick.classId,
        className: pick.className || "",
        grade: pick.grade || "",
        section: pick.section || "",
        rollNumber: pick.rollNumber,
        termId,
        termName,
      };
    }
    const yearRaw = defaultEnrollment.academicYear?.trim() ?? "";
    const academicYearName =
      resolveReferenceValueName(academicYears, ReferenceValueCategory.ACADEMIC_YEAR, yearRaw) || yearRaw;
    return {
      ...defaultEnrollment,
      academicYear: academicYearName || defaultEnrollment.academicYear,
    };
  }, [currentEnrollment, academicYears, terms, defaultEnrollment]);

  const academicYearName = scopedEnrollment.academicYear;
  const termId = scopedEnrollment.termId ?? "";
  const termName = scopedEnrollment.termName ?? "";
  const placementReady = Boolean(scopedEnrollment.classId || scopedEnrollment.grade);

  const classLabel = useMemo(() => {
    return classDisplayName({
      className: scopedEnrollment.className,
      grade: scopedEnrollment.grade,
      section: scopedEnrollment.section,
    });
  }, [scopedEnrollment]);

  return {
    ready,
    placementReady,
    academicYears,
    terms,
    scopedEnrollment,
    academicYearName,
    termId,
    termName,
    classLabel,
  };
}
