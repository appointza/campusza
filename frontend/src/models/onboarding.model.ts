import {
  ReferenceValueCategory,
  getReferenceValueCategoryLabel,
  isReferenceCategoryManagedElsewhere,
  normalizeReferenceValueCategory,
} from "@/models/referencevalue.model";
import type { ReferenceValue } from "@/models/referencevalue.model";

export type OnboardingSuggestedValue = {
  code: string;
  name: string;
};

export type OnboardingCategorySpec = {
  category: ReferenceValueCategory;
  /** Clearer name shown in the setup wizard */
  label: string;
  required: boolean;
  why: string;
  suggestions: OnboardingSuggestedValue[];
};

function currentAcademicYearSuggestion(): OnboardingSuggestedValue[] {
  const now = new Date();
  const start = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
  const next = start + 1;
  return [
    // Display format used everywhere: "2026-27" (codes keep the long form).
    { code: start + "_" + next, name: start + "-" + String(next).slice(-2) },
    { code: next + "_" + (next + 1), name: next + "-" + String(next + 1).slice(-2) },
  ];
}

/** School-specific lookups the rest of the app needs. System-seeded lists (gender, attendance, etc.) are skipped. */
export const ONBOARDING_CATEGORIES: OnboardingCategorySpec[] = [
  {
    category: ReferenceValueCategory.ACADEMIC_YEAR,
    label: "Academic year",
    required: true,
    why: "Terms, classes, students, and promotions all pick an academic year.",
    suggestions: currentAcademicYearSuggestion(),
  },
  {
    category: ReferenceValueCategory.GRADE,
    label: "Grade",
    required: true,
    why: "Classes, class config, students, and promotions need grades.",
    suggestions: [
      { code: "LKG", name: "LKG" },
      { code: "UKG", name: "UKG" },
      ...Array.from({ length: 12 }, (_, i) => ({
        code: `G${i + 1}`,
        name: String(i + 1),
      })),
    ],
  },
  {
    category: ReferenceValueCategory.CLASS_SECTION,
    label: "Class section",
    required: true,
    why: "Each class is a grade + section (A, B, C, …).",
    suggestions: [
      { code: "A", name: "A" },
      { code: "B", name: "B" },
      { code: "C", name: "C" },
      { code: "D", name: "D" },
    ],
  },
  {
    category: ReferenceValueCategory.SUBJECT,
    label: "Subject",
    required: true,
    why: "Staff subjects and the timetable use this list.",
    suggestions: [
      { code: "ENG", name: "English" },
      { code: "MATH", name: "Mathematics" },
      { code: "SCI", name: "Science" },
      { code: "SOC", name: "Social Studies" },
      { code: "COMP", name: "Computer Science" },
      { code: "PE", name: "Physical Education" },
      { code: "ART", name: "Arts" },
    ],
  },
  {
    category: ReferenceValueCategory.DEPARTMENT,
    label: "Department",
    required: true,
    why: "Staff records and attendance grouping use departments.",
    suggestions: [
      { code: "ACAD", name: "Academic" },
      { code: "ADMIN", name: "Administration" },
      { code: "SCI", name: "Science" },
      { code: "MATH", name: "Mathematics" },
      { code: "ENG", name: "English" },
    ],
  },
  {
    category: ReferenceValueCategory.ASSESSMENT,
    label: "Exam / test types",
    required: true,
    why: "Pick which exam you are entering marks for (unit test, midterm, …).",
    suggestions: [
      { code: "FA1", name: "Formative 1" },
      { code: "FA2", name: "Formative 2" },
      { code: "SA1", name: "Summative 1" },
      { code: "SA2", name: "Summative 2" },
      { code: "UT1", name: "Unit Test 1" },
      { code: "UT2", name: "Unit Test 2" },
      { code: "HY", name: "Half-yearly" },
      { code: "ANN", name: "Annual" },
    ],
  },
  {
    category: ReferenceValueCategory.ASSESSMENT_COMPONENT,
    label: "Grade columns",
    required: true,
    why: "Columns on the mark sheet (theory, practical, internal) — reused for every exam.",
    suggestions: [
      { code: "THEORY", name: "Theory" },
      { code: "PRACTICAL", name: "Practical" },
      { code: "INTERNAL", name: "Internal" },
    ],
  },
  {
    category: ReferenceValueCategory.STAFF_ROLE,
    label: "Staff role",
    required: true,
    why: "Staff profiles need a role (teacher, principal, …).",
    suggestions: [
      { code: "TEACHER", name: "Teacher" },
      { code: "PRINCIPAL", name: "Principal" },
      { code: "ADMIN", name: "Administrator" },
      { code: "CLERK", name: "Clerk" },
    ],
  },
  {
    category: ReferenceValueCategory.LEAVE_TYPE,
    label: "Leave type",
    required: false,
    why: "Needed before staff can request leave.",
    suggestions: [
      { code: "CASUAL", name: "Casual Leave" },
      { code: "SICK", name: "Sick Leave" },
      { code: "EARNED", name: "Earned Leave" },
    ],
  },
];

export type OnboardingStatus = {
  complete: boolean;
  missingCategories: ReferenceValueCategory[];
  hasTerm: boolean;
  counts: Record<string, number>;
};

export function countByCategory(values: ReferenceValue[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const v of values) {
    const k = normalizeReferenceValueCategory(v.category);
    if (!k) continue;
    m[k] = (m[k] ?? 0) + 1;
  }
  return m;
}

/** College setup uses programmes and batches. School grades stay hidden. */
export function collegeOnboardingSpec(spec: OnboardingCategorySpec): OnboardingCategorySpec {
  switch (spec.category) {
    case ReferenceValueCategory.GRADE:
      return { ...spec, label: "Year/Level", required: false, why: "A college uses a programme and a batch. School grades are not used.", suggestions: [] };
    case ReferenceValueCategory.CLASS_SECTION:
      return { ...spec, label: "Section", why: "A section is one group in a batch, such as A or B.", suggestions: spec.suggestions };
    case ReferenceValueCategory.ASSESSMENT_COMPONENT:
      return { ...spec, label: "Mark columns", why: "Columns on the marks register, such as Internal and External.", suggestions: spec.suggestions };
    case ReferenceValueCategory.DEPARTMENT:
      return {
        ...spec,
        label: "Department",
        why: "Each programme belongs to a department.",
        suggestions: [
          { code: "CS", name: "Computer Science" },
          { code: "COM", name: "Commerce" },
          { code: "ENG", name: "English" },
          { code: "MATH", name: "Mathematics" },
          { code: "PHY", name: "Physics" },
          { code: "CHE", name: "Chemistry" },
        ],
      };
    case ReferenceValueCategory.ASSESSMENT:
      return {
        ...spec,
        label: "Exam type",
        why: "Internal tests and the semester exam use these names.",
        suggestions: [
          { code: "IA1", name: "Internal Assessment 1" },
          { code: "IA2", name: "Internal Assessment 2" },
          { code: "MODEL", name: "Model Exam" },
          { code: "SEE", name: "Semester End Exam" },
        ],
      };
    case ReferenceValueCategory.STAFF_ROLE:
      return {
        ...spec,
        label: "Faculty role",
        why: "Faculty, the head of department, and the section advisor.",
        suggestions: [
          { code: "FACULTY", name: "Faculty" },
          { code: "HOD", name: "HOD" },
          { code: "ADVISOR", name: "Section advisor" },
          { code: "PRINCIPAL", name: "Principal" },
        ],
      };
    case ReferenceValueCategory.SUBJECT:
      return {
        ...spec,
        why: "Semester subjects, such as Programming in C, are added on the programme.",
        suggestions: [
          { code: "PROG_C", name: "Programming in C" },
          { code: "DS", name: "Data Structures" },
          { code: "DBMS", name: "Database Management Systems" },
          { code: "MATH", name: "Mathematics" },
          { code: "ENG", name: "English" },
          { code: "ACC", name: "Financial Accounting" },
          { code: "ECO", name: "Business Economics" },
        ],
      };
    default:
      return spec;
  }
}

export function getOnboardingStatus(
  values: ReferenceValue[],
  termCount: number,
  college = false,
  hasProgrammeSection = true,
  /** At least one school room exists. */
  hasRoom = true,
  /** First class/section has a room assigned (not empty / Not set). */
  hasFirstPlacementRoom = true,
): OnboardingStatus {
  const counts = countByCategory(values);
  const specs = college ? ONBOARDING_CATEGORIES.map(collegeOnboardingSpec) : ONBOARDING_CATEGORIES;
  const missingCategories = specs.filter((c) => {
    if (!c.required) return false;
    return (counts[c.category] ?? 0) === 0;
  }).map((c) => c.category);

  const hasTerm = termCount > 0;
  const programmeOk = !college || hasProgrammeSection;
  return {
    complete:
      missingCategories.length === 0 &&
      hasTerm &&
      programmeOk &&
      hasRoom &&
      hasFirstPlacementRoom,
    missingCategories,
    hasTerm,
    counts,
  };
}

export function categoryHasValues(counts: Record<string, number>, category: ReferenceValueCategory): boolean {
  return (counts[category] ?? 0) > 0;
}

export function onboardingCategoryLabel(category: ReferenceValueCategory, isCollege = false): string {
  const base = ONBOARDING_CATEGORIES.find((c) => c.category === category);
  if (!base) return getReferenceValueCategoryLabel(category, isCollege);
  if (!isCollege) return base.label;
  return collegeOnboardingSpec(base).label;
}

/** Lookup categories editable under Admin → Settings → References (excludes rooms/terms panels). */
export const SETTINGS_REFERENCES_LOOKUP_CATEGORIES: ReferenceValueCategory[] =
  ONBOARDING_CATEGORIES.map((c) => c.category);

const SETTINGS_REFERENCES_LOOKUP_SET = new Set(
  SETTINGS_REFERENCES_LOOKUP_CATEGORIES.map((c) => normalizeReferenceValueCategory(c))
);

export function isSettingsReferencesLookupCategory(category: string | undefined | null): boolean {
  const norm = normalizeReferenceValueCategory(category);
  if (!norm || isReferenceCategoryManagedElsewhere(norm)) return false;
  return SETTINGS_REFERENCES_LOOKUP_SET.has(norm);
}

export function toReferenceCode(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);
}

export const ONBOARDING_DONE_KEY_PREFIX = "campusza_onboarding_done_";

export function onboardingDoneStorageKey(organizationId: string): string {
  return `${ONBOARDING_DONE_KEY_PREFIX}${organizationId || "org"}`;
}
