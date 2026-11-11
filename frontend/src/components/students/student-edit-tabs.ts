export const STUDENT_EDIT_TABS = [
  "basic",
  "academic",
  "parents",
  "address",
  "medical",
  "transport",
  "fees",
  "documents",
  "history",
] as const;

export type StudentEditTab = (typeof STUDENT_EDIT_TABS)[number];

export function isStudentEditTab(value: string | undefined): value is StudentEditTab {
  return Boolean(value && STUDENT_EDIT_TABS.includes(value as StudentEditTab));
}

export function studentEditPath(studentId: string, tab: StudentEditTab = "basic"): string {
  return `/admin/students/${encodeURIComponent(studentId)}/${tab}`;
}
