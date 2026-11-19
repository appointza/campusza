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

export function resolveGradePeriodsForClass(
  gradeId: string,
  byScope: Record<string, GradePeriod[]>,
  classContext?: Class | null,
  referenceValues: ReferenceValue[] = []
): GradePeriod[] {
  if (!gradeId) return [];
  const termId = classContext?.termId?.trim() ?? "";
  const yearCandidates = academicYearCandidates(classContext ?? undefined, referenceValues);
  if (yearCandidates.length > 0 && termId) {
    for (const year of yearCandidates) {
      const key = gradePeriodScopeKey(gradeId, year, termId);
      if (byScope[key]?.length) return byScope[key];
    }
  }
  const prefix = `${gradeId}::`;
  const match = Object.entries(byScope).find(([k, rows]) => k.startsWith(prefix) && rows.length > 0);
  return match?.[1] ?? [];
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
