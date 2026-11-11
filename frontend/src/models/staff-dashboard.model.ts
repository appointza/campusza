import type { DashboardStudentRiskRow } from "@/services/dashboard.service";

export type StaffDashboardPage = {
  totalstudents: number;
  classestoday: number;
  attendancemarked: string;
  nextclassin: string;
  todayclasses: Array<{
    subject: string;
    classname: string;
    time: string;
    status: string;
  }>;
  attendancependingcount: number;
  homeworkfollowupcount: number;
  marksentrypendingcount: number;
  attendancependingclasses: Array<{
    classid: string;
    classname: string;
    subject: string;
    timestart: string;
  }>;
  studentsneedingattention: DashboardStudentRiskRow[];
  marksentrypending: Array<{
    examseriesid: string;
    seriesname: string;
    classid: string;
    classname: string;
    marksstatus: string;
  }>;
  leave: {
    onleavetoday: boolean;
    leavetype: string;
    pendingrequests: number;
  };
};

export function mapStaffDashboardPage(data: Record<string, unknown>): StaffDashboardPage {
  const leaveRaw = (data.leave ?? {}) as Record<string, unknown>;
  return {
    totalstudents: Number(data.totalstudents ?? 0),
    classestoday: Number(data.classestoday ?? 0),
    attendancemarked: String(data.attendancemarked ?? "0/0"),
    nextclassin: String(data.nextclassin ?? "—"),
    todayclasses: Array.isArray(data.todayclasses)
      ? data.todayclasses.map((row) => {
          const item = row as Record<string, unknown>;
          return {
            subject: String(item.subject ?? ""),
            classname: String(item.classname ?? ""),
            time: String(item.time ?? ""),
            status: String(item.status ?? "upcoming"),
          };
        })
      : [],
    attendancependingcount: Number(data.attendancependingcount ?? 0),
    homeworkfollowupcount: Number(data.homeworkfollowupcount ?? 0),
    marksentrypendingcount: Number(data.marksentrypendingcount ?? 0),
    attendancependingclasses: Array.isArray(data.attendancependingclasses)
      ? data.attendancependingclasses.map((row) => {
          const item = row as Record<string, unknown>;
          return {
            classid: String(item.classid ?? ""),
            classname: String(item.classname ?? ""),
            subject: String(item.subject ?? ""),
            timestart: String(item.timestart ?? ""),
          };
        })
      : [],
    studentsneedingattention: Array.isArray(data.studentsneedingattention)
      ? data.studentsneedingattention.map((row) => {
          const item = row as Record<string, unknown>;
          return {
            studentid: String(item.studentid ?? ""),
            studentname: String(item.studentname ?? ""),
            classid: String(item.classid ?? ""),
            classname: String(item.classname ?? ""),
            reason: String(item.reason ?? ""),
            metriclabel: String(item.metriclabel ?? ""),
          };
        })
      : [],
    marksentrypending: Array.isArray(data.marksentrypending)
      ? data.marksentrypending.map((row) => {
          const item = row as Record<string, unknown>;
          return {
            examseriesid: String(item.examseriesid ?? ""),
            seriesname: String(item.seriesname ?? ""),
            classid: String(item.classid ?? ""),
            classname: String(item.classname ?? ""),
            marksstatus: String(item.marksstatus ?? ""),
          };
        })
      : [],
    leave: {
      onleavetoday: Boolean(leaveRaw.onleavetoday),
      leavetype: String(leaveRaw.leavetype ?? ""),
      pendingrequests: Number(leaveRaw.pendingrequests ?? 0),
    },
  };
}
