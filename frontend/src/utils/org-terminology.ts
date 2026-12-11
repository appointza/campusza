import { isCollegeInstitution } from "@/services/college.service";

const INSTITUTION_TYPE_KEY = "campusza_institution_type";

export type OrgTerms = {
  institution: "College" | "School";
  institutionLower: "college" | "school";
  teacher: string;
  teachers: string;
  classNoun: string;
  classes: string;
  classSingularLower: string;
  classesLower: string;
  grade: string;
  grades: string;
  parent: string;
  parents: string;
  studentAndParent: string;
  managementDashboard: string;
  emailPlaceholder: string;
  inviteHint: string;
  chooseClass: string;
  setFeeForClass: string;
  importClassHint: string;
  guardianNameLabel: string;
  mentorLabel: string;
  setupTitle: string;
  setupIntro: string;
  classesToday: string;
  pickAnotherYear: string;
  allClasses: string;
  calendarLabel: string;
  classWideEntry: string;
  planByGrade: string;
  gradeTimetable: string;
  studentEmailPlaceholder: string;
  adminEmailPlaceholder: string;
  websitePlaceholder: string;
  staffEmailPlaceholder: string;
  searchStudentsPlaceholder: string;
  allClassesInYear: string;
  loadFromClassConfig: string;
  classTeachersHint: string;
  /** e.g. "class(es)" / "section(s)" */
  classOrClasses: string;
  periodTimes: string;
  periodTimesHint: string;
  notices: string;
  openDay: string;
  regularDay: string;
  markRegisters: string;
  fromAdministration: string;
  periodSingularLower: string;
  periodsLower: string;
  bellScheduleWord: string;
};

const SCHOOL_TERMS: OrgTerms = {
  institution: "School",
  institutionLower: "school",
  teacher: "Teacher",
  teachers: "Teachers",
  classNoun: "Class",
  classes: "Classes",
  classSingularLower: "class",
  classesLower: "classes",
  grade: "Grade",
  grades: "Grades",
  parent: "Parent",
  parents: "Parents",
  studentAndParent: "Student & parent",
  managementDashboard: "Sign in to access your school management dashboard",
  emailPlaceholder: "you@school.edu",
  inviteHint: "Teachers: use the invite email your school sent you.",
  chooseClass: "Choose a class",
  setFeeForClass: "Set the fee for a class. A missing class is not created here.",
  importClassHint:
    "A class like 1-A must already exist. Use class and section columns as in the template.",
  guardianNameLabel: "Parent/Guardian Name",
  mentorLabel: "Teacher",
  setupTitle: "School setup",
  setupIntro: "Start with staff, then the lists, a room, and the first term. A class needs a room.",
  classesToday: "Classes Today",
  pickAnotherYear: "This year is used on every page. Pick another year to see older classes.",
  allClasses: "All Classes",
  calendarLabel: "School calendar",
  classWideEntry: "Class-wide entry by subject session",
  planByGrade: "plan by grade",
  gradeTimetable: "Grade timetable",
  studentEmailPlaceholder: "john.smith@school.com",
  adminEmailPlaceholder: "admin@yourinstitution.edu",
  websitePlaceholder: "https://www.yourinstitution.edu",
  staffEmailPlaceholder: "sarah@school.edu",
  searchStudentsPlaceholder: "Search students by name, ID, class, or year...",
  allClassesInYear: "All classes in this year",
  loadFromClassConfig: "Load from class config",
  classTeachersHint: "class teachers and subject teachers on classes in this year",
  classOrClasses: "class(es)",
  periodTimes: "Period times",
  periodTimesHint: "Period times come from the grade bell schedule.",
  notices: "School notices",
  openDay: "School open",
  regularDay: "Regular school day",
  markRegisters: "Class mark registers",
  fromAdministration: "Messages from school administration",
  periodSingularLower: "period",
  periodsLower: "periods",
  bellScheduleWord: "bells",
};

const COLLEGE_TERMS: OrgTerms = {
  institution: "College",
  institutionLower: "college",
  teacher: "Faculty",
  teachers: "Faculty",
  classNoun: "Section",
  classes: "Sections",
  classSingularLower: "section",
  classesLower: "sections",
  grade: "Semester",
  grades: "Semesters",
  parent: "Guardian",
  parents: "Guardians",
  studentAndParent: "Student & guardian",
  managementDashboard: "Sign in to access your college management dashboard",
  emailPlaceholder: "you@college.edu",
  inviteHint: "Faculty: use the invite email your college sent you.",
  chooseClass: "Choose a section",
  setFeeForClass: "Set the fee for a section. A missing section is not created here.",
  importClassHint:
    "Use the full section name (for example BSC-CS · 2026-29 · Sem 1 · A) or the programme, batch, semester, and section columns.",
  guardianNameLabel: "Guardian name",
  mentorLabel: "Faculty / Mentor",
  setupTitle: "College setup",
  setupIntro:
    "Start with faculty, then the lists, a room, and the first term. A section needs a room.",
  classesToday: "Sections Today",
  pickAnotherYear: "This year is used on every page. Pick another year to see older sections.",
  allClasses: "All Sections",
  calendarLabel: "College calendar",
  classWideEntry: "Section-wide entry by subject session",
  planByGrade: "plan by section",
  gradeTimetable: "Section timetable",
  studentEmailPlaceholder: "student@college.edu",
  adminEmailPlaceholder: "admin@yourinstitution.edu",
  websitePlaceholder: "https://www.yourinstitution.edu",
  staffEmailPlaceholder: "name@college.edu",
  searchStudentsPlaceholder: "Search students by name, ID, section, or year...",
  allClassesInYear: "All sections in this year",
  loadFromClassConfig: "Load from section config",
  classTeachersHint: "section mentors and subject faculty on sections in this year",
  classOrClasses: "section(s)",
  periodTimes: "Lecture times",
  periodTimesHint: "Lecture times come from the semester bell schedule.",
  notices: "College notices",
  openDay: "College open",
  regularDay: "Regular college day",
  markRegisters: "Section mark registers",
  fromAdministration: "Messages from college administration",
  periodSingularLower: "lecture",
  periodsLower: "lectures",
  bellScheduleWord: "lecture times",
};

export function rememberInstitutionType(type: string | null | undefined): void {
  const value = (type ?? "").trim().toLowerCase();
  if (!value) return;
  try {
    localStorage.setItem(INSTITUTION_TYPE_KEY, value);
  } catch {
    /* ignore */
  }
}

export function clearStoredInstitutionType(): void {
  try {
    localStorage.removeItem(INSTITUTION_TYPE_KEY);
  } catch {
    /* ignore */
  }
}

export function readStoredInstitutionType(): string {
  try {
    return localStorage.getItem(INSTITUTION_TYPE_KEY) || "";
  } catch {
    return "";
  }
}

export function orgTermsFromType(type: string | null | undefined): OrgTerms {
  return isCollegeInstitution(type) ? COLLEGE_TERMS : SCHOOL_TERMS;
}

export function orgTerms(isCollege: boolean): OrgTerms {
  return isCollege ? COLLEGE_TERMS : SCHOOL_TERMS;
}

export function orgTermsFromStorage(): OrgTerms {
  return orgTermsFromType(readStoredInstitutionType());
}
