import type { Class } from "@/models/class.model";
import type { GradePeriod } from "@/models/grade-period.model";
import { gradePeriodScopeKey } from "@/models/grade-period.model";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueId,
  type ReferenceValue,
} from "@/models/referencevalue.model";

export function indexGradePeriodsByScope(periods: GradePeriod[]): Record<string, GradePeriod[]> {
  const byScope: Record<string, GradePeriod[]> = {};
  for (const p of periods) {
    const yearKey = p.academicYearId || p.academicYearName || "";
    const key = gradePeriodScopeKey(p.gradeId, yearKey, p.termId);
    if (!byScope[key]) byScope[key] = [];
    byScope[key].push(p);
  }
  Object.keys(byScope).forEach((k) => {
    byScope[k].sort((a, b) => a.displayOrder - b.displayOrder);
  });
  return byScope;
}

function academicYearCandidates(
  cls: { academicYear?: string } | undefined,
  referenceValues: ReferenceValue[]
): string[] {
  const raw = (cls?.academicYear ?? "").trim();
  if (!raw) return [];
  const years = getReferenceValuesByCategory(referenceValues, ReferenceValueCategory.ACADEMIC_YEAR);
  const resolvedId = resolveReferenceValueId(years, ReferenceValueCategory.ACADEMIC_YEAR, raw);
  const out = new Set<string>([raw]);
  if (resolvedId) out.add(resolvedId);
  const byId = years.find((y) => y.id === raw);
  if (byId?.name) out.add(byId.name);
  return [...out];
}

function gradeCandidates(
  gradeId: string,
  classContext: Class | null | undefined,
  referenceValues: ReferenceValue[],
  byScope: Record<string, GradePeriod[]>
): string[] {
  const rawList = [
    gradeId,
    classContext?.courseSemesterId ?? "",
    classContext?.semesterName ?? "",
  ]
    .map((v) => v.trim())
    .filter(Boolean);

  const candidates = new Set<string>(rawList);
  const grades = getReferenceValuesByCategory(referenceValues, ReferenceValueCategory.GRADE);

  for (const raw of rawList) {
    const resolvedId = resolveReferenceValueId(grades, ReferenceValueCategory.GRADE, raw);
    if (resolvedId) candidates.add(resolvedId);
    const refMatch = grades.find(
      (g) =>
        g.id.toLowerCase() === raw.toLowerCase() ||
        g.name.toLowerCase() === raw.toLowerCase() ||
        (g.code ?? "").toLowerCase() === raw.toLowerCase()
    );
    if (refMatch) {
      candidates.add(refMatch.id);
      if (refMatch.name) candidates.add(refMatch.name.trim());
      if (refMatch.code) candidates.add(refMatch.code.trim());
    }
  }

  for (const rows of Object.values(byScope)) {
    for (const p of rows) {
      const pName = (p.gradeName ?? "").trim().toLowerCase();
      if (!pName) continue;
      if (rawList.some((r) => r.toLowerCase() === pName)) {
        candidates.add(p.gradeId);
      }
    }
  }

  return [...candidates];
}

export function resolveGradePeriodsForClass(
  gradeId: string,
  byScope: Record<string, GradePeriod[]>,
  classContext?: Class | null,
  referenceValues: ReferenceValue[] = []
): GradePeriod[] {
  const gCandidates = gradeCandidates(gradeId, classContext, referenceValues, byScope);
  if (gCandidates.length === 0) return [];
  const gradeLower = new Set(gCandidates.map((g) => g.toLowerCase()));
  const termId = classContext?.termId?.trim() ?? "";
  const yearCandidates = academicYearCandidates(classContext ?? undefined, referenceValues);
  const yearLower = new Set(yearCandidates.map((y) => y.toLowerCase()));

  const entries = Object.entries(byScope).filter(([, rows]) => rows.length > 0);

  if (yearCandidates.length > 0 && termId) {
    for (const g of gCandidates) {
      for (const year of yearCandidates) {
        const key = gradePeriodScopeKey(g, year, termId);
        if (byScope[key]?.length) return byScope[key];
      }
    }
    const ciExact = entries.find(([k]) => {
      const [g, y, t] = k.split("::");
      return gradeLower.has(g.toLowerCase()) && yearLower.has(y.toLowerCase()) && t.toLowerCase() === termId.toLowerCase();
    });
    if (ciExact) return ciExact[1];
  }

  if (yearLower.size > 0) {
    const byYear = entries.find(([k]) => {
      const [g, y] = k.split("::");
      return gradeLower.has(g.toLowerCase()) && yearLower.has(y.toLowerCase());
    });
    if (byYear) return byYear[1];
  }

  const byGrade = entries.find(([k]) => {
    const [g] = k.split("::");
    return gradeLower.has(g.toLowerCase());
  });
  return byGrade?.[1] ?? [];
}

export function gradeSubjectScopeKey(academicYearId: string, termId: string): string {
  return `${academicYearId}::${termId}`;
}

type GradeSubjectMeta = {
  subjectIds?: string[];
  subjectIdsByScope?: Record<string, string[]>;
};

export function readGradeSubjectIds(
  metadata: GradeSubjectMeta | undefined,
  academicYearId: string,
  termId: string
): string[] {
  if (!metadata) return [];
  const scoped = metadata.subjectIdsByScope?.[gradeSubjectScopeKey(academicYearId, termId)];
  if (scoped?.length) return scoped;
  return metadata.subjectIds ?? [];
}

export function withGradeSubjectIdsForScope(
  metadata: Record<string, unknown> | undefined,
  academicYearId: string,
  termId: string,
  subjectIds: string[]
): Record<string, unknown> {
  const base = { ...(metadata || {}) } as GradeSubjectMeta & Record<string, unknown>;
  const key = gradeSubjectScopeKey(academicYearId, termId);
  const byScope = { ...(base.subjectIdsByScope || {}) };
  byScope[key] = subjectIds;
  // Keep top-level subjectIds in sync so exam eligibility (and older readers) see the same list.
  return { ...base, subjectIds, subjectIdsByScope: byScope };
}
