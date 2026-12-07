export type SchoolNoticeAudience = "all" | "staff" | "student" | "parent";

export type SchoolNotice = {
  id: string;
  title: string;
  body: string;
  audience: SchoolNoticeAudience;
  classId?: string;
  className?: string;
  publishFrom: string;
  publishTo: string;
  createdAt: string;
};

export type SchoolNoticeClassOption = {
  id: string;
  name: string;
};

export type SchoolNotificationsPage = {
  term: import("@/models/term.model").Term | null;
  weeklyRules: import("@/models/school-calendar.model").SchoolCalendarWeeklyRule[];
  dayOverrides: import("@/models/school-calendar.model").SchoolCalendarDayOverride[];
  notices: SchoolNotice[];
  canManage: boolean;
  assignedClasses?: SchoolNoticeClassOption[];
};

export type NotificationsReaderAudience = "staff" | "student" | "admin" | "parent";

export const NOTICE_AUDIENCE_LABELS: Record<SchoolNoticeAudience, string> = {
  all: "Everyone",
  staff: "Staff only",
  student: "Students only",
  parent: "Guardians / Parents",
};
