/** A stored reference id / UUID, not a name a person should read. */
export function isInternalId(value: unknown): boolean {
  const text = String(value ?? "").trim();
  if (/^\d{3,}$/.test(text)) return true;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text);
}

export function readablePart(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!text || isInternalId(text)) return "";
  return text;
}

/** "2026-2027" and "AY 2026-27" both become "2026-27". */
export function shortYear(value: unknown): string {
  const text = String(value ?? "").trim().replace(/^AY\s+/i, "");
  const match = text.match(/(20\d{2})\s*[-–/]\s*(?:20)?(\d{2})\b/);
  if (match) return `${match[1]}-${match[2]}`;
  return readablePart(text);
}

export function classDisplayName(parts: {
  className?: unknown;
  grade?: unknown;
  section?: unknown;
}): string {
  const name = readablePart(parts.className);
  const grade = readablePart(parts.grade);
  const section = readablePart(parts.section);
  if (name && !/^class$/i.test(name)) {
    return name.replace(/^class\s+/i, "");
  }
  if (grade && section) return `${grade}-${section}`;
  return grade || section;
}

/** "Class 1-A · Roll no. 1 · 2026-27" (or Section … for college). Numeric ids are left out. */
export function studentClassLine(parts: {
  className?: unknown;
  grade?: unknown;
  section?: unknown;
  roll?: unknown;
  year?: unknown;
  /** Prefix before the class/section name; default "Class". */
  classNoun?: string;
}): string {
  const bits: string[] = [];
  const name = classDisplayName(parts);
  const noun = (parts.classNoun || "Class").trim() || "Class";
  if (name) {
    const lower = name.toLowerCase();
    const alreadyPrefixed =
      lower.startsWith("class ") || lower.startsWith("section ") || lower.startsWith(`${noun.toLowerCase()} `);
    bits.push(alreadyPrefixed ? name : `${noun} ${name}`);
  }
  const roll = String(parts.roll ?? "").trim();
  if (roll && roll !== "0" && !isInternalId(roll)) bits.push(`Roll no. ${roll}`);
  const year = shortYear(parts.year);
  if (year) bits.push(year);
  return bits.join(" · ");
}

export function sessionClassExtras(): { roll: string; year: string; className: string } {
  try {
    const raw = JSON.parse(localStorage.getItem("campusza_user") || "{}") as Record<string, unknown>;
    return {
      roll: String(raw.rollnumber || raw.rollNumber || ""),
      year: String(raw.academicyear || raw.academicYear || raw.academicyearlabel || ""),
      className: String(raw.classname || raw.className || ""),
    };
  } catch {
    return { roll: "", year: "", className: "" };
  }
}
