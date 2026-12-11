/**
 * One display format for academic years across the app: "2026-27".
 * Accepts "2026-2027", "2026-27", "2026/27", "2026 – 2027" or "2026_2027" and returns "2026-27".
 * Anything else (ids, custom names like "AY 2026") is returned unchanged.
 */
export function formatAcademicYear(value: string | undefined | null): string {
  const raw = (value ?? "").trim();
  const m = /^(\d{4})\s*[-\u2013\u2014/_]\s*(\d{2}|\d{4})$/.exec(raw);
  if (!m) return raw;
  const start = Number(m[1]);
  const endRaw = m[2];
  const end = endRaw.length === 4 ? Number(endRaw) : Math.floor(start / 100) * 100 + Number(endRaw);
  if (end !== start + 1) return raw;
  return m[1] + "-" + String(end).slice(-2);
}

/** True when two stored academic-year labels mean the same year ("2026-2027" equals "2026-27"). */
export function sameAcademicYear(a: string | undefined | null, b: string | undefined | null): boolean {
  const x = formatAcademicYear(a).toLowerCase();
  const y = formatAcademicYear(b).toLowerCase();
  return x !== "" && x === y;
}

/**
 * Display-only: rewrites every "2026-2027" style year inside a longer label
 * ("Semester 1 (2026-2027)") to "2026-27". Stored names are not changed.
 */
export function formatYearsInText(text: string | undefined | null): string {
  const raw = text ?? "";
  return raw.replace(/\b(\d{4})\s*[-\u2013\u2014/_]\s*(\d{4})\b/g, (whole) => formatAcademicYear(whole));
}
