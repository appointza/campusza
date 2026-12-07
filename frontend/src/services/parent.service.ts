import apiClient, { ActionRes } from "./api.service";
import { readAuthSession } from "@/utils/auth-session";
import { staffService } from "./staff.service";

export interface ParentChildSummary {
  studentid: string;
  studentname: string;
  classname: string;
  grade: string;
  section: string;
  isprimary: boolean;
  relationship: string;
}

export interface ParentDashboardPage {
  children: ParentChildSummary[];
  selectedstudentid: string;
  greetingdate: string;
  attendancepercent30d: string;
  attendanceinsufficientdata: boolean;
  homeworkpendingcount: number;
  latestpublishedresultpercent: string;
  latestpublishedseriesname: string;
  feestatuslabel: string;
  todayattendancestatus: string;
  upcoming: { kind: string; title: string; subtitle: string; date: string }[];
}

export interface ParentPageReq {
  email: string;
  organizationid: string;
  studentid: string;
  date?: string;
  examseriesid?: string;
  fromdate?: string;
  todate?: string;
}

const ACTIVE_STUDENT_KEY = "campusza_parent_active_student_id";

function sessionEmail(): string {
  return readAuthSession()?.email ?? "";
}

function sessionOrg(): string {
  return readAuthSession()?.organizationId ?? staffService.getOrganizationId();
}

function baseParentItem(studentid: string, extra: Record<string, string> = {}): ParentPageReq {
  return {
    email: sessionEmail(),
    organizationid: sessionOrg(),
    studentid,
    ...extra,
  };
}

export function getActiveParentStudentId(): string {
  try {
    return localStorage.getItem(ACTIVE_STUDENT_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function setActiveParentStudentId(studentId: string): void {
  localStorage.setItem(ACTIVE_STUDENT_KEY, studentId);
}

export const parentService = {
  async getDashboard(studentId: string): Promise<ParentDashboardPage> {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetParentDashboardPage",
      { item: baseParentItem(studentId) },
    );
    return mapDashboard(response.data.item ?? {});
  },

  async getLinkedChildren(): Promise<ParentChildSummary[]> {
    const response = await apiClient.post<ActionRes<{ children?: ParentChildSummary[] }>>(
      "/campusza/Parent/GetLinkedChildren",
      { item: { email: sessionEmail(), organizationid: sessionOrg(), studentid: "" } },
    );
    return response.data.item?.children ?? [];
  },

  async getAttendancePage(studentId: string, fromdate?: string, todate?: string) {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetParentAttendancePage",
      { item: baseParentItem(studentId, { fromdate: fromdate ?? "", todate: todate ?? "" }) },
    );
    return response.data.item ?? {};
  },

  async getHomeworkPage(studentId: string, date: string) {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetParentHomeworkPage",
      { item: baseParentItem(studentId, { date }) },
    );
    return response.data.item ?? {};
  },

  async getTimetablePage(studentId: string, date: string) {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetParentTimetablePage",
      { item: baseParentItem(studentId, { date }) },
    );
    return response.data.item ?? {};
  },

  async getExamTimetablePage(studentId: string) {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetParentExamTimetablePage",
      { item: baseParentItem(studentId) },
    );
    return response.data.item ?? {};
  },

  async getResultsList(studentId: string) {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetParentResultsListPage",
      { item: baseParentItem(studentId) },
    );
    return response.data.item ?? {};
  },

  async getStudentResults(studentId: string, examseriesid: string) {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetParentStudentResultsPage",
      { item: baseParentItem(studentId, { examseriesid }) },
    );
    return response.data.item ?? {};
  },

  async getNotificationsPage() {
    // Send the active student ID so guardian sees only that child's targeted notices
    const studentid = getActiveParentStudentId();
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetParentNotificationsPage",
      { item: { email: sessionEmail(), organizationid: sessionOrg(), studentid } },
    );
    return response.data.item ?? {};
  },

  async getFeePage(studentId: string) {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/page/GetParentFeePage",
      { item: baseParentItem(studentId) },
    );
    return response.data.item ?? {};
  },

  async createParentAccount(payload: {
    email: string;
    displayname: string;
    mobile?: string;
    actoremail: string;
    organizationid: string;
  }) {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/Parent/CreateParentAccount",
      { item: payload },
    );
    return response.data.item ?? {};
  },

  async saveStudentLink(payload: {
    parentuserid: string;
    studentid: string;
    relationship: string;
    isprimary: boolean;
    actoremail: string;
    organizationid: string;
  }) {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      "/campusza/Parent/SaveStudentLink",
      { item: payload },
    );
    return response.data.item ?? {};
  },

  async selectStudentLinks(studentid: string, actoremail: string, organizationid: string) {
    const response = await apiClient.post<ActionRes<unknown[]>>("/campusza/Parent/SelectStudentLinks", {
      item: { studentid, actoremail, organizationid },
    });
    return response.data.item ?? [];
  },

  async revokeStudentLink(linkid: string, actoremail: string, organizationid: string) {
    await apiClient.post("/campusza/Parent/RevokeStudentLink", {
      item: { linkid, actoremail, organizationid },
    });
  },
};

function mapDashboard(raw: Record<string, unknown>): ParentDashboardPage {
  return {
    children: Array.isArray(raw.children)
      ? raw.children.map((c) => {
          const row = c as Record<string, unknown>;
          return {
            studentid: String(row.studentid ?? ""),
            studentname: String(row.studentname ?? ""),
            classname: String(row.classname ?? ""),
            grade: String(row.grade ?? ""),
            section: String(row.section ?? ""),
            isprimary: Boolean(row.isprimary),
            relationship: String(row.relationship ?? ""),
          };
        })
      : [],
    selectedstudentid: String(raw.selectedstudentid ?? ""),
    greetingdate: String(raw.greetingdate ?? ""),
    attendancepercent30d: String(raw.attendancepercent30d ?? "—"),
    attendanceinsufficientdata: Boolean(raw.attendanceinsufficientdata),
    homeworkpendingcount: Number(raw.homeworkpendingcount ?? 0),
    latestpublishedresultpercent: String(raw.latestpublishedresultpercent ?? "—"),
    latestpublishedseriesname: String(raw.latestpublishedseriesname ?? ""),
    feestatuslabel: String(raw.feestatuslabel ?? "—"),
    todayattendancestatus: String(raw.todayattendancestatus ?? "—"),
    upcoming: Array.isArray(raw.upcoming)
      ? raw.upcoming.map((u) => {
          const row = u as Record<string, unknown>;
          return {
            kind: String(row.kind ?? ""),
            title: String(row.title ?? ""),
            subtitle: String(row.subtitle ?? ""),
            date: String(row.date ?? ""),
          };
        })
      : [],
  };
}
