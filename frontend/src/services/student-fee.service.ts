import apiClient, { ActionRes } from "./api.service";
import { staffService } from "./staff.service";
import type { GenerateClassStudentFeesResult, StudentFeeRecord } from "@/models/student-fee.model";

class StudentFeeService {
  private static instance: StudentFeeService;
  private readonly endpoint = "/campusza/studentfee";

  private constructor() {}

  public static getInstance(): StudentFeeService {
    if (!StudentFeeService.instance) {
      StudentFeeService.instance = new StudentFeeService();
    }
    return StudentFeeService.instance;
  }

  private mapFromServer(data: Record<string, unknown>): StudentFeeRecord {
    return {
      id: String(data.id ?? ""),
      organizationId: String(data.organizationid ?? ""),
      studentId: String(data.studentid ?? ""),
      studentName: String(data.studentname ?? ""),
      enrollmentId: data.enrollmentid ? String(data.enrollmentid) : undefined,
      academicYear: String(data.academicyear ?? ""),
      termId: data.termid ? String(data.termid) : undefined,
      termName: data.termname ? String(data.termname) : undefined,
      classId: data.classid ? String(data.classid) : undefined,
      className: data.classname ? String(data.classname) : undefined,
      feeType: String(data.feetype ?? "tuition"),
      title: String(data.title ?? ""),
      currency: String(data.currency ?? "INR"),
      totalAmount: Number(data.totalamount ?? 0),
      paidAmount: Number(data.paidamount ?? 0),
      status: (data.status ?? "unpaid") as StudentFeeRecord["status"],
      dueDate: data.duedate ? String(data.duedate).split("T")[0] : undefined,
      notes: data.notes ? String(data.notes) : undefined,
      source: (data.source ?? "manual") as StudentFeeRecord["source"],
      sourceBatchId: data.sourcebatchid ? String(data.sourcebatchid) : undefined,
      classFeeConfigurationId: data.classfeeconfigurationid
        ? String(data.classfeeconfigurationid)
        : undefined,
      isActive: data.isactive !== false,
      createdAt: data.createdat ? String(data.createdat) : undefined,
      updatedAt: data.updatedat ? String(data.updatedat) : undefined,
    };
  }

  public async selectPage(filters?: {
    studentId?: string;
    classId?: string;
    academicYear?: string;
    termId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ fees: StudentFeeRecord[]; totalCount: number; page: number; pageSize: number; pendingTotal: number }> {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(`${this.endpoint}/SelectPage`, {
      item: {
        organizationid: staffService.getOrganizationId(),
        email: staffService.getSessionEmail(),
        studentid: filters?.studentId ?? "",
        classid: filters?.classId ?? "",
        academicyear: filters?.academicYear ?? "",
        termid: filters?.termId ?? "",
        search: filters?.search ?? "",
        page: filters?.page ?? 1,
        pagesize: filters?.pageSize ?? 50,
      },
    });
    const item = response.data.item ?? {};
    const fees = Array.isArray(item.fees) ? item.fees.map((row) => this.mapFromServer(row as Record<string, unknown>)) : [];
    return {
      fees,
      totalCount: Number(item.totalcount ?? fees.length),
      page: Number(item.page ?? 1),
      pageSize: Number(item.pagesize ?? 50),
      pendingTotal: Number(item.pendingtotal ?? 0),
    };
  }

  public async select(filters?: {
    studentId?: string;
    classId?: string;
    academicYear?: string;
    termId?: string;
    includeInactive?: boolean;
    /** Return rows across all academic years (bypass sidebar year stamp). */
    listAllYears?: boolean;
  }): Promise<StudentFeeRecord[]> {
    const response = await apiClient.post<ActionRes<Record<string, unknown>[]>>(
      `${this.endpoint}/Select`,
      {
        item: {
          organizationid: staffService.getOrganizationId(),
          email: staffService.getSessionEmail(),
          studentid: filters?.studentId ?? "",
          classid: filters?.classId ?? "",
          academicyear: filters?.academicYear ?? "",
          termid: filters?.termId ?? "",
          includeinactive: filters?.includeInactive === true,
          listallyears: filters?.listAllYears === true,
        },
      }
    );
    const raw = response.data.item;
    if (!Array.isArray(raw)) return [];
    return raw.map((r) => this.mapFromServer(r));
  }

  public async save(fee: Partial<StudentFeeRecord> & { studentId: string; title: string }): Promise<StudentFeeRecord> {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(`${this.endpoint}/Save`, {
      item: {
        id: fee.id ?? "",
        organizationid: staffService.getOrganizationId(),
        email: staffService.getSessionEmail(),
        studentid: fee.studentId,
        studentname: fee.studentName ?? "",
        enrollmentid: fee.enrollmentId ?? "",
        academicyear: fee.academicYear ?? "",
        termid: fee.termId ?? "",
        termname: fee.termName ?? "",
        classid: fee.classId ?? "",
        classname: fee.className ?? "",
        feetype: fee.feeType ?? "tuition",
        title: fee.title,
        currency: fee.currency ?? "INR",
        totalamount: fee.totalAmount ?? 0,
        paidamount: fee.paidAmount ?? 0,
        duedate: fee.dueDate ? fee.dueDate.slice(0, 10) : null,
        notes: fee.notes ?? "",
        source: fee.source ?? "manual",
      },
    });
    return this.mapFromServer((response.data.item ?? {}) as Record<string, unknown>);
  }

  public async deactivate(feeId: string): Promise<boolean> {
    const response = await apiClient.post<ActionRes<boolean>>(`${this.endpoint}/Deactivate`, {
      item: {
        id: feeId,
        organizationid: staffService.getOrganizationId(),
        email: staffService.getSessionEmail(),
      },
    });
    return Boolean(response.data.item);
  }

  public async generateForClass(payload: {
    classId: string;
    academicYear?: string;
    termId?: string;
    termName?: string;
    title: string;
    totalAmount: number;
    currency?: string;
  feeType?: string;
    dueDate?: string;
    notes?: string;
    classFeeConfigurationId?: string;
    skipExisting?: boolean;
  }): Promise<GenerateClassStudentFeesResult> {
    const response = await apiClient.post<ActionRes<Record<string, unknown>>>(
      `${this.endpoint}/GenerateForClass`,
      {
        item: {
          organizationid: staffService.getOrganizationId(),
          email: staffService.getSessionEmail(),
          classid: payload.classId,
          academicyear: payload.academicYear ?? "",
          termid: payload.termId ?? "",
          termname: payload.termName ?? "",
          title: payload.title,
          totalamount: payload.totalAmount,
          currency: payload.currency ?? "INR",
          feetype: payload.feeType ?? "tuition",
          duedate: payload.dueDate ? payload.dueDate.slice(0, 10) : null,
          notes: payload.notes ?? "",
          classfeeconfigurationid: payload.classFeeConfigurationId ?? "",
          skipexisting: payload.skipExisting !== false,
        },
      }
    );
    const item = (response.data.item ?? {}) as Record<string, unknown>;
    return {
      sourceBatchId: String(item.sourcebatchid ?? ""),
      createdCount: Number(item.createdcount ?? 0),
      skippedCount: Number(item.skippedcount ?? 0),
    };
  }
}

export const studentFeeService = StudentFeeService.getInstance();
