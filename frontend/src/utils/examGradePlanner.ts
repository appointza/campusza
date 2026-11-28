import type { ExamSession } from "@/models/exam.model";
import type { ReferenceValue } from "@/models/referencevalue.model";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueName,
} from "@/models/referencevalue.model";

export type GradePlannerRow = {
  subjectId: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  maxMarks: number;
  passingMarks: number;
  sessionId?: string;
};

/** Defaults by exam-type label (e.g. Internal = 25). Pass ≈ 35% of max. */
export function defaultMarksForExamType(examTypeName: string | null | undefined): {
  maxMarks: number;
  passingMarks: number;
} {
  const n = (examTypeName || "").toLowerCase();
  let maxMarks = 100;
  if (n.includes("internal") || n.includes("cia") || /\bc\.?i\.?a\b/.test(n)) {
    maxMarks = 25;
  } else if (n.includes("practical") || n.includes("lab")) {
    maxMarks = 50;
  } else if (n.includes("mid") || n.includes("unit")) {
    maxMarks = 50;
  }
  // Prefer round pass marks (Internal 25 → 10, not 9) while staying near 40%.
  const passingMarks = Math.max(1, Math.round(maxMarks * 0.4));
  return { maxMarks, passingMarks };
}

/** Normalize HTML time input (HH:MM) to API time (HH:MM:SS). */
export function toApiTime(t: string, fallback = "09:00:00"): string {
  const raw = (t || "").trim();
  if (!raw) return fallback;
  if (/^\d{2}:\d{2}:\d{2}$/.test(raw)) return raw;
  if (/^\d{2}:\d{2}$/.test(raw)) return `${raw}:00`;
  return fallback;
}

export function timeInputValue(t: string | undefined, fallback = "09:00"): string {
  if (!t) return fallback;
  const s = t.trim();
  if (s.length >= 5) return s.slice(0, 5);
  return fallback;
}

export function getGradeSubjectIds(grade: ReferenceValue | undefined): string[] {
  if (!grade?.metadata) return [];
  const meta = grade.metadata as {
    subjectIds?: unknown;
    subjectids?: unknown;
    subjectIdsByScope?: Record<string, unknown>;
  };
  const ids = new Set<string>();
  const push = (raw: unknown) => {
    if (!Array.isArray(raw)) return;
    for (const id of raw) {
      const s = String(id || "").trim();
      if (s) ids.add(s);
    }
  };
  push(meta.subjectIds ?? meta.subjectids);
  const byScope = meta.subjectIdsByScope;
  if (byScope && typeof byScope === "object") {
    for (const list of Object.values(byScope)) push(list);
  }
  return [...ids];
}

export function classMatchesGrade(
  classGradeRefId: string,
  classGradeLabel: string,
  grade: ReferenceValue
): boolean {
  const gId = grade.id;
  const gCode = grade.code ?? "";
  const gName = grade.name ?? "";
  const raw = classGradeRefId.trim();
  const label = classGradeLabel.trim();
  if (!raw && !label) return false;
  return (
    (raw && (raw === gId || raw === gCode || raw === gName)) ||
    (label && (label === gName || label === gCode || label === gId))
  );
}

export function sameClassIdSet(a: string[], b: string[]): boolean {
  const sa = [...a].sort().join("\0");
  const sb = [...b].sort().join("\0");
  return sa === sb;
}

export function findSessionForGradeSubject(
  sessions: ExamSession[],
  subjectId: string,
  classIds: string[]
): ExamSession | undefined {
  const active = sessions.filter(
    (s) =>
      s.subjectId === subjectId && String(s.status || "").toLowerCase() !== "cancelled"
  );
  return (
    active.find((s) => sameClassIdSet(s.classIds || [], classIds)) ??
    active[0]
  );
}

export function buildPlannerRowsForSubjects(
  subjectIds: string[],
  referenceValues: ReferenceValue[],
  classIds: string[],
  sessions: ExamSession[],
  subjectNames?: Record<string, string>,
  examTypeName?: string | null,
  options?: { fallbackToAllSubjects?: boolean },
): GradePlannerRow[] {
  const subjects = getReferenceValuesByCategory(referenceValues, ReferenceValueCategory.SUBJECT);
  const byId = new Map(subjects.map((s) => [s.id, s]));
  const fallback = options?.fallbackToAllSubjects !== false;
  const orderedIds =
    subjectIds.length > 0
      ? subjectIds
      : fallback
        ? subjects.map((s) => s.id)
        : [];
  const defaults = defaultMarksForExamType(examTypeName);

  return orderedIds.map((subjectId) => {
    const ref = byId.get(subjectId);
    const subjectName =
      subjectNames?.[subjectId] ??
      ref?.name ??
      resolveReferenceValueName(referenceValues, ReferenceValueCategory.SUBJECT, subjectId) ??
      subjectId;
    const existing = findSessionForGradeSubject(sessions, subjectId, classIds);
    const maxMarks =
      existing?.maxMarks != null && Number(existing.maxMarks) > 0
        ? Number(existing.maxMarks)
        : defaults.maxMarks;
    const passingMarks =
      existing?.passingMarks != null && Number(existing.passingMarks) >= 0
        ? Number(existing.passingMarks)
        : defaults.passingMarks;
    return {
      subjectId,
      subjectName,
      examDate: existing?.examDate?.slice(0, 10) ?? "",
      startTime: timeInputValue(existing?.startTime, "09:00"),
      endTime: timeInputValue(existing?.endTime, "10:00"),
      maxMarks,
      passingMarks: Math.min(passingMarks, maxMarks),
      sessionId: existing?.id,
    };
  });
}

export function buildGradePlannerRows(
  grade: ReferenceValue,
  referenceValues: ReferenceValue[],
  classIds: string[],
  sessions: ExamSession[],
  examTypeName?: string | null,
  options?: { fallbackToAllSubjects?: boolean },
): GradePlannerRow[] {
  return buildPlannerRowsForSubjects(
    getGradeSubjectIds(grade),
    referenceValues,
    classIds,
    sessions,
    undefined,
    examTypeName,
    options,
  );
}

export function dateWithinSeries(dateYmd: string, startDate: string, endDate: string): boolean {
  if (!dateYmd) return false;
  const d = dateYmd.slice(0, 10);
  const start = startDate.slice(0, 10);
  const end = endDate.slice(0, 10);
  return d >= start && d <= end;
}
