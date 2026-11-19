import apiClient, { ActionRes } from "./api.service";

export interface CollegeInstitution {
  organizationid: string;
  institutiontype: string;
  iscollege: boolean;
}

export interface CollegeSubject {
  id: string;
  coursesemesterid: string;
  subjectcode: string;
  subjectname: string;
}

export interface CollegeSemester {
  id: string;
  semesterno: number;
  yearno: number;
  semestername: string;
  subjects: CollegeSubject[];
}

export interface CollegeCourse {
  id: string;
  coursecode: string;
  coursename: string;
  durationyears: number;
  totalsemesters: number;
  versionid: string;
  versionname: string;
  semesters: CollegeSemester[];
}

export interface AdmissionBatch {
  id: string;
  courseid: string;
  courseversionid: string;
  coursename: string;
  coursecode: string;
  batchname: string;
  admissionacademicyearid: string;
  expectedcompletiondate: string;
  status: string;
  currentsemester: string;
  progresscount: number;
}

export interface CollegeClassLink {
  id: string;
  name: string;
  section: string;
}

export interface BatchProgress {
  id: string;
  admissionbatchid: string;
  batchname: string;
  courseid: string;
  coursename: string;
  coursecode: string;
  coursesemesterid: string;
  semesterno: number;
  yearno: number;
  semestername: string;
  academictermid: string;
  termname: string;
  academicyear: string;
  startdate: string;
  enddate: string;
  status: string;
  classes: CollegeClassLink[];
}

export interface CollegeTeaching {
  id: string;
  staffid: string;
  staffname: string;
  coursesubjectid: string;
  subjectname: string;
  classid: string;
  classname: string;
  academictermid: string;
  status: string;
}

export interface CollegeBatchFee {
  title: string;
  academicyear: string;
  termname: string;
  classname: string;
  status: string;
  duedate: string;
  totalamount: number;
  paidamount: number;
  pendingamount: number;
}

export interface CollegeBatchStudent {
  admissionbatchid: string;
  studentid: string;
  studentcode: string;
  fullname: string;
  phone: string;
  email: string;
  gender: string;
  dateofbirth: string;
  parentname: string;
  parentphone: string;
  rollnumber: number;
  coursestatus: string;
  classname: string;
  section: string;
  semestername: string;
  attendancemarked: number;
  attendancepresent: number;
  feetotal: number;
  feepaid: number;
  feepending: number;
  fees: CollegeBatchFee[];
}

export interface CollegeBatchStudentPage {
  admissionbatchid: string;
  page: number;
  pagesize: number;
  totalcount: number;
  students: CollegeBatchStudent[];
}

export interface CollegeBatchReport {
  admissionbatchid: string;
  coursecode: string;
  coursename: string;
  batchname: string;
  yearspan: string;
  label: string;
  durationyears: number;
  currentsemester: string;
  status: string;
  studentcount: number;
  feetotal: number;
  feepaid: number;
  feepending: number;
  sections: string[];
  students: CollegeBatchStudent[];
}

export interface CollegeActionResult {
  message: string;
  progressid: string;
  createdclasses: number;
  movedstudents: number;
}

function asList<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

class CollegeService {
  private static instance: CollegeService;
  private readonly endpoint = "/campusza/college";

  public static getInstance(): CollegeService {
    if (!CollegeService.instance) CollegeService.instance = new CollegeService();
    return CollegeService.instance;
  }

  public async institution(): Promise<CollegeInstitution> {
    const response = await apiClient.post<ActionRes<CollegeInstitution>>(`${this.endpoint}/Institution`, { item: {} });
    return response.data.item;
  }

  public async courses(): Promise<CollegeCourse[]> {
    const response = await apiClient.post<ActionRes<CollegeCourse[]>>(`${this.endpoint}/SelectCourses`, { item: {} });
    return asList(response.data.item).map((course) => ({
      ...course,
      semesters: asList(course.semesters).map((semester) => ({
        ...semester,
        subjects: asList(semester.subjects),
      })),
    }));
  }

  public async saveCourse(course: Partial<CollegeCourse>): Promise<CollegeCourse> {
    const response = await apiClient.post<ActionRes<CollegeCourse>>(`${this.endpoint}/SaveCourse`, { item: course });
    return response.data.item;
  }

  public async deleteCourse(id: string): Promise<boolean> {
    const response = await apiClient.post<ActionRes<boolean>>(`${this.endpoint}/DeleteCourse`, { item: { id } });
    return response.data.item;
  }

  public async saveSubject(subject: Partial<CollegeSubject>): Promise<CollegeSubject> {
    const response = await apiClient.post<ActionRes<CollegeSubject>>(`${this.endpoint}/SaveSubject`, { item: subject });
    return response.data.item;
  }

  public async deleteSubject(id: string): Promise<boolean> {
    const response = await apiClient.post<ActionRes<boolean>>(`${this.endpoint}/DeleteSubject`, { item: { id } });
    return response.data.item;
  }

  public async batchStudents(admissionbatchid: string, search = "", page = 1, pagesize = 50): Promise<CollegeBatchStudentPage> {
    const response = await apiClient.post<ActionRes<CollegeBatchStudentPage>>(`${this.endpoint}/SelectBatchStudents`, {
      item: { admissionbatchid, search, page, pagesize },
    });
    const item = response.data.item;
    return {
      ...item,
      students: asList(item?.students).map((student) => ({ ...student, fees: asList(student.fees) })),
    };
  }

  public async batchStudentFees(studentid: string): Promise<CollegeBatchFee[]> {
    const response = await apiClient.post<ActionRes<CollegeBatchFee[]>>(`${this.endpoint}/SelectBatchStudentFees`, {
      item: { studentid },
    });
    return asList(response.data.item);
  }

  public async batchAnalytics(): Promise<CollegeBatchReport[]> {
    const response = await apiClient.post<ActionRes<CollegeBatchReport[]>>(`${this.endpoint}/SelectBatchAnalytics`, { item: {} });
    return asList(response.data.item).map((report) => ({
      ...report,
      sections: asList(report.sections),
      students: asList(report.students).map((student) => ({
        ...student,
        fees: asList(student.fees),
      })),
    }));
  }

  public async batches(): Promise<AdmissionBatch[]> {
    const response = await apiClient.post<ActionRes<AdmissionBatch[]>>(`${this.endpoint}/SelectBatches`, { item: {} });
    return asList(response.data.item);
  }

  public async saveBatch(batch: Partial<AdmissionBatch>): Promise<AdmissionBatch> {
    const response = await apiClient.post<ActionRes<AdmissionBatch>>(`${this.endpoint}/SaveBatch`, { item: batch });
    return response.data.item;
  }

  public async initialize(admissionbatchid: string): Promise<CollegeActionResult> {
    const response = await apiClient.post<ActionRes<CollegeActionResult>>(`${this.endpoint}/Initialize`, {
      item: { admissionbatchid },
    });
    return response.data.item;
  }

  public async progress(): Promise<BatchProgress[]> {
    const response = await apiClient.post<ActionRes<BatchProgress[]>>(`${this.endpoint}/SelectProgress`, { item: {} });
    return asList(response.data.item).map((row) => ({ ...row, classes: asList(row.classes) }));
  }

  public async promote(admissionbatchid: string, progressid: string): Promise<CollegeActionResult> {
    const response = await apiClient.post<ActionRes<CollegeActionResult>>(`${this.endpoint}/Promote`, {
      item: { admissionbatchid, progressid },
    });
    return response.data.item;
  }

  public async addSection(progressid: string, sectionname: string): Promise<CollegeActionResult> {
    const response = await apiClient.post<ActionRes<CollegeActionResult>>(`${this.endpoint}/AddSection`, {
      item: { progressid, sectionname },
    });
    return response.data.item;
  }

  public async admit(studentid: string, admissionbatchid: string, classid: string): Promise<CollegeActionResult> {
    const response = await apiClient.post<ActionRes<CollegeActionResult>>(`${this.endpoint}/SaveEnrollment`, {
      item: { studentid, admissionbatchid, classid },
    });
    return response.data.item;
  }

  public async teaching(classid = ""): Promise<CollegeTeaching[]> {
    const response = await apiClient.post<ActionRes<CollegeTeaching[]>>(`${this.endpoint}/SelectTeaching`, {
      item: { classid },
    });
    return asList(response.data.item);
  }

  public async saveTeaching(row: Partial<CollegeTeaching>): Promise<CollegeTeaching> {
    const response = await apiClient.post<ActionRes<CollegeTeaching>>(`${this.endpoint}/SaveTeaching`, { item: row });
    return response.data.item;
  }

  public async deleteTeaching(id: string): Promise<boolean> {
    const response = await apiClient.post<ActionRes<boolean>>(`${this.endpoint}/DeleteTeaching`, { item: { id } });
    return response.data.item;
  }
}

export const collegeService = CollegeService.getInstance();

/** Once a real section exists, hide the school-style class created by the old wizard. */
export function classesForInstitution<T extends { admissionBatchId?: string }>(rows: T[], isCollege: boolean): T[] {
  if (!isCollege) return rows;
  const sections = rows.filter((row) => String(row.admissionBatchId || "").trim());
  return sections.length > 0 ? sections : rows;
}

export function isCollegeInstitution(type: string | null | undefined): boolean {
  const value = (type ?? "").trim().toLowerCase();
  return value === "college" || value === "university";
}

/** Persist org type so sign-in and other cold pages can use college wording. */
export function rememberCollegeInstitution(type: string | null | undefined, isCollegeFlag?: boolean): void {
  try {
    const resolved = (type ?? "").trim() || (isCollegeFlag ? "college" : "");
    if (resolved) localStorage.setItem("campusza_institution_type", resolved.toLowerCase());
  } catch {
    /* ignore */
  }
}

export function collegeErrorMessage(error: unknown, fallback: string): string {
  const data = (error as { response?: { data?: { message?: string } } })?.response?.data;
  if (data?.message) return data.message;
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data) as { message?: string };
      if (parsed.message) return parsed.message;
    } catch {
      return data;
    }
  }
  return fallback;
}
