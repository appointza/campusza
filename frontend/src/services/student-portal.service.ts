import apiClient, { ActionRes } from "./api.service";
import { readAuthSession } from "@/utils/auth-session";
import { staffService } from "./staff.service";

export interface StudentDashboardPage {
  studentid: string;
  studentname: string;
  admissionnumber: string;
  photourl: string;
  classname: string;
  grade: string;
  section: string;
  academicyear: string;
  academicyearlabel: string;
  classteachername: string;
  greetingdate: string;
  attendancepercent: string;
  attendanceinsufficientdata: boolean;
  lowattendancewarning: boolean;
  presentdays: number;
  absentdays: number;
  homeworkpendingcount: number;
  latestpublishedresultpercent: string;
  latestpublishedseriesname: string;
  previouspublishedresultpercent: string;
  upcomingexamcount: number;
  noticecount: number;
  todaytimetable: StudentDashboardTimetableRow[];
  pendinghomework: StudentDashboardHomeworkRow[];
  recentattendance: StudentDashboardAttendanceDayRow[];
  attendancecalendar: StudentDashboardCalendarDayRow[];
  latestresultsubjects: StudentDashboardResultSubjectRow[];
  notices: StudentDashboardNoticeRow[];
  calendarevents: StudentDashboardCalendarEventRow[];
  upcomingexams: StudentDashboardExamRow[];
}

export interface StudentDashboardTimetableRow {
  periodnumber: number;
  subject: string;
  teachername: string;
  starttime: string;
  endtime: string;
  timelabel: string;
  room: string;
  slotstatus: string;
}

export interface StudentDashboardHomeworkRow {
  id: string;
  title: string;
  subject: string;
  assigneddate: string;
  duedate: string;
  teachername: string;
  urgency: string;
}

export interface StudentDashboardAttendanceDayRow {
  date: string;
  status: string;
  label: string;
}

export interface StudentDashboardCalendarDayRow {
  date: string;
  label: string;
  status: string;
}

export interface StudentDashboardResultSubjectRow {
  subjectname: string;
  marksobtained: string;
  maxmarks: string;
}

export interface StudentDashboardNoticeRow {
  id: string;
  title: string;
  bodypreview: string;
  publishfrom: string;
}

export interface StudentDashboardCalendarEventRow {
  date: string;
  title: string;
  kind: string;
}

export interface StudentDashboardExamRow {
  subjectname: string;
  seriesname: string;
  examdate: string;
  starttime: string;
}

function sessionEmail(): string {
  return readAuthSession()?.email ?? "";
}

function sessionOrg(): string {
  return readAuthSession()?.organizationId ?? staffService.getOrganizationId();
}

function sessionStudentId(): string {
  try {
    const raw = localStorage.getItem("campusza_user");
    if (!raw) return "";
    const user = JSON.parse(raw) as { studentId?: string; student_id?: string };
    return String(user.studentId ?? user.student_id ?? "").trim();
  } catch {
    return "";
  }
}

function mapDashboard(raw: Record<string, unknown>): StudentDashboardPage {
  const mapTimetable = (rows: unknown): StudentDashboardTimetableRow[] =>
    Array.isArray(rows)
      ? rows.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            periodnumber: Number(r.periodnumber ?? 0),
            subject: String(r.subject ?? ""),
            teachername: String(r.teachername ?? ""),
            starttime: String(r.starttime ?? ""),
            endtime: String(r.endtime ?? ""),
            timelabel: String(r.timelabel ?? ""),
            room: String(r.room ?? ""),
            slotstatus: String(r.slotstatus ?? ""),
          };
        })
      : [];

  const mapHomework = (rows: unknown): StudentDashboardHomeworkRow[] =>
    Array.isArray(rows)
      ? rows.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            id: String(r.id ?? ""),
            title: String(r.title ?? ""),
            subject: String(r.subject ?? ""),
            assigneddate: String(r.assigneddate ?? ""),
            duedate: String(r.duedate ?? ""),
            teachername: String(r.teachername ?? ""),
            urgency: String(r.urgency ?? ""),
          };
        })
      : [];

  return {
    studentid: String(raw.studentid ?? ""),
    studentname: String(raw.studentname ?? ""),
    admissionnumber: String(raw.admissionnumber ?? ""),
    photourl: String(raw.photourl ?? ""),
    classname: String(raw.classname ?? ""),
    grade: String(raw.grade ?? ""),
    section: String(raw.section ?? ""),
    academicyear: String(raw.academicyear ?? ""),
    academicyearlabel: String(raw.academicyearlabel ?? ""),
    classteachername: String(raw.classteachername ?? ""),
    greetingdate: String(raw.greetingdate ?? ""),
    attendancepercent: String(raw.attendancepercent ?? "—"),
    attendanceinsufficientdata: Boolean(raw.attendanceinsufficientdata),
    lowattendancewarning: Boolean(raw.lowattendancewarning),
    presentdays: Number(raw.presentdays ?? 0),
    absentdays: Number(raw.absentdays ?? 0),
    homeworkpendingcount: Number(raw.homeworkpendingcount ?? 0),
    latestpublishedresultpercent: String(raw.latestpublishedresultpercent ?? "—"),
    latestpublishedseriesname: String(raw.latestpublishedseriesname ?? ""),
    previouspublishedresultpercent: String(raw.previouspublishedresultpercent ?? ""),
    upcomingexamcount: Number(raw.upcomingexamcount ?? 0),
    noticecount: Number(raw.noticecount ?? 0),
    todaytimetable: mapTimetable(raw.todaytimetable),
    pendinghomework: mapHomework(raw.pendinghomework),
    recentattendance: Array.isArray(raw.recentattendance)
      ? raw.recentattendance.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            date: String(r.date ?? ""),
            status: String(r.status ?? ""),
            label: String(r.label ?? ""),
          };
        })
      : [],
    attendancecalendar: Array.isArray(raw.attendancecalendar)
      ? raw.attendancecalendar.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            date: String(r.date ?? ""),
            label: String(r.label ?? ""),
            status: String(r.status ?? ""),
          };
        })
      : [],
    latestresultsubjects: Array.isArray(raw.latestresultsubjects)
      ? raw.latestresultsubjects.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            subjectname: String(r.subjectname ?? ""),
            marksobtained: String(r.marksobtained ?? ""),
            maxmarks: String(r.maxmarks ?? ""),
          };
        })
      : [],
    notices: Array.isArray(raw.notices)
      ? raw.notices.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            id: String(r.id ?? ""),
            title: String(r.title ?? ""),
            bodypreview: String(r.bodypreview ?? ""),
            publishfrom: String(r.publishfrom ?? ""),
          };
        })
      : [],
    calendarevents: Array.isArray(raw.calendarevents)
      ? raw.calendarevents.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            date: String(r.date ?? ""),
            title: String(r.title ?? ""),
            kind: String(r.kind ?? ""),
          };
        })
      : [],
    upcomingexams: Array.isArray(raw.upcomingexams)
      ? raw.upcomingexams.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            subjectname: String(r.subjectname ?? ""),
            seriesname: String(r.seriesname ?? ""),
            examdate: String(r.examdate ?? ""),
            starttime: String(r.starttime ?? ""),
          };
        })
      : [],
  };
}

export interface StudentProfileData {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  photoUrl: string;
  className: string;
  grade: string;
  section: string;
  rollNumber?: number;
  dateOfBirth?: string;
  mobile?: string;
  guardians: Array<{
    name: string;
    relation: string;
    mobile: string;
  }>;
  usesPin: boolean;
}

function mapProfile(raw: Record<string, unknown>): StudentProfileData {
  return {
    studentId: String(raw.studentid ?? ""),
    studentName: String(raw.studentname ?? ""),
    admissionNumber: String(raw.admissionnumber ?? ""),
    photoUrl: String(raw.photourl ?? ""),
    className: String(raw.classname ?? ""),
    grade: String(raw.grade ?? ""),
    section: String(raw.section ?? ""),
    rollNumber: raw.rollnumber != null ? Number(raw.rollnumber) : undefined,
    dateOfBirth: String(raw.dateofbirth ?? ""),
    mobile: String(raw.mobile ?? ""),
    guardians: Array.isArray(raw.guardians)
      ? raw.guardians.map((g) => {
          const item = g as Record<string, unknown>;
          return {
            name: String(item.name ?? ""),
            relation: String(item.relation ?? ""),
            mobile: String(item.mobile ?? ""),
          };
        })
      : [],
    usesPin: Boolean(raw.usespin),
  };
}

export const studentPortalService = {
  async getDashboard(): Promise<StudentDashboardPage> {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetStudentDashboardPage",
      {
        item: {
          email: sessionEmail(),
          organizationid: sessionOrg(),
          studentid: sessionStudentId(),
        },
      },
    );
    return mapDashboard(response.data.item ?? {});
  },

  async getProfile(): Promise<StudentProfileData> {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetStudentProfilePage",
      {
        item: {
          email: sessionEmail(),
          organizationid: sessionOrg(),
          studentid: sessionStudentId(),
        },
      },
    );
    return mapProfile(response.data.item ?? {});
  },

  async getFeePage(): Promise<Record<string, unknown>> {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetStudentFeePage",
      {
        item: {
          email: sessionEmail(),
          organizationid: sessionOrg(),
          studentid: sessionStudentId(),
        },
      },
    );
    return response.data.item ?? {};
  },
};
