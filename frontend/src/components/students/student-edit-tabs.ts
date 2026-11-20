export const STUDENT_EDIT_TABS = [
  "overview",
  "basic",
  "academic",
  "parents",
  "address",
  "medical",
  "transport",
  "fees",
  "attendance",
  "results",
  "documents",
  "history",
] as const;

export type StudentEditTab = (typeof STUDENT_EDIT_TABS)[number];

export function isStudentEditTab(value: string | undefined): value is StudentEditTab {
  return Boolean(value && STUDENT_EDIT_TABS.includes(value as StudentEditTab));
}

export function studentEditPath(studentId: string, tab: StudentEditTab = "overview"): string {
  return `/admin/students/${encodeURIComponent(studentId)}/${tab}`;
}
