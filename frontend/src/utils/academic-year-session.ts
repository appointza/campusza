/** Selected academic year, stored like the signed-in organization and stamped on creates. */
export const ACADEMIC_YEAR_ID_KEY = "campusza_admin_academic_year_id";

export function readAcademicYearId(): string {
  try {
    return localStorage.getItem(ACADEMIC_YEAR_ID_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function writeAcademicYearId(id: string): void {
  const value = id.trim();
  if (!value) return;
  try {
    localStorage.setItem(ACADEMIC_YEAR_ID_KEY, value);
  } catch {
    /* private mode */
  }
}
