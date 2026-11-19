export function promotionPlacementLabel(grade?: string, className?: string): string {
  const gradeText = (grade || "").trim();
  const classText = (className || "").trim();
  if (/^semester\b/i.test(gradeText)) return classText || gradeText || "—";
  if (gradeText && classText) return `Grade ${gradeText} · ${classText}`;
  if (gradeText) return `Grade ${gradeText}`;
  return classText || "—";
}

export function academicYearLabel(value: string | undefined, names: Record<string, string>): string {
  const raw = (value || "").trim();
  if (!raw) return "—";
  return names[raw] || raw;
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
