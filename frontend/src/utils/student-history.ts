import { formatAcademicYear } from "@/utils/academic-year-format";
export function promotionPlacementLabel(grade?: string, className?: string, isCollege = false): string {
  const gradeText = (grade || "").trim();
  const classText = (className || "").trim();
  if (isCollege || /^semester\b/i.test(gradeText)) {
    if (gradeText && classText && !classText.toLowerCase().includes(gradeText.toLowerCase())) {
      return `${gradeText} · ${classText}`;
    }
    return classText || gradeText || "—";
  }
  if (gradeText && classText) return `Grade ${gradeText} · ${classText}`;
  if (gradeText) return `Grade ${gradeText}`;
  return classText || "—";
}

export function academicYearLabel(value: string | undefined, names: Record<string, string>): string {
  const raw = (value || "").trim();
  if (!raw) return "—";
  return formatAcademicYear(names[raw] || raw);
}

export function yearNameMap(years: { id: string; code?: string; name?: string }[]): Record<string, string> {
  const names: Record<string, string> = {};
  for (const year of years) {
    const label = year.name || year.code || "";
    if (!label) continue;
    names[String(year.id)] = label;
    if (year.code) names[year.code] = label;
    if (year.name) names[year.name] = label;
  }
  return names;
}
