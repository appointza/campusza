import apiClient from "./api.service";
import { staffService } from "./staff.service";
import { describeApiError } from "@/utils/api-error";

export type RosterRow = {
  rownumber: number;
  status: string;
  reason: string;
  name: string;
  gender: string;
  dateofbirth: string;
  classlabel: string;
  section: string;
  rollno: string;
  admissionno: string;
  parentname: string;
  parentphone: string;
  parentemail: string;
  address: string;
  role: string;
  subjects: string;
  phone: string;
  email: string;
  joiningdate: string;
  classid: string;
  gradestored: string;
  sectionstored: string;
  termid: string;
  termname: string;
  classdisplay: string;
  temporarypassword?: string;
};

export type RosterPreview = {
  validcount: number;
  errorcount: number;
  duplicatecount: number;
  rows: RosterRow[];
};

export type RosterCommit = {
  saved: number;
  skipped: number;
  passwords: RosterRow[];
  errors: RosterRow[];
};

const BATCH = 80;

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function fileNameFrom(header: string | undefined, fallback: string) {
  const match = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(header ?? "");
  return decodeURIComponent((match?.[1] || match?.[2] || "").trim()) || fallback;
}

async function download(path: string, kind: "student" | "staff", fallback: string) {
  const response = await apiClient.post(
    `/campusza/RosterImport/${path}`,
    {
      item: {
        kind,
        organizationid: staffService.getOrganizationId(),
        email: staffService.getSessionEmail(),
      },
    },
    { responseType: "blob" },
  );
  const header = response.headers?.["content-disposition"] as string | undefined;
  saveBlob(response.data as Blob, fileNameFrom(header, fallback));
}

export const rosterImportService = {
  batchSize: BATCH,

  async preview(kind: "student" | "staff", file: File): Promise<RosterPreview> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    const filebase64 = btoa(binary);
    try {
      const response = await apiClient.post<{ item: RosterPreview }>("/campusza/RosterImport/Preview", {
        item: {
          kind,
          filename: file.name,
          filebase64,
          organizationid: staffService.getOrganizationId(),
          email: staffService.getSessionEmail(),
        },
      });
      return response.data.item;
    } catch (error) {
      throw new Error(describeApiError(error, "Could not read this file."));
    }
  },

  async commitBatch(kind: "student" | "staff", rows: RosterRow[]): Promise<RosterCommit> {
    const response = await apiClient.post<{ item: RosterCommit }>("/campusza/RosterImport/Commit", {
      item: {
        kind,
        rows,
        organizationid: staffService.getOrganizationId(),
        email: staffService.getSessionEmail(),
      },
    });
    return response.data.item;
  },

  template(kind: "student" | "staff") {
    return download("Template", kind, kind === "staff" ? "Staff-template.xlsx" : "Student-template.xlsx");
  },

  exportList(kind: "student" | "staff") {
    return download("Export", kind, kind === "staff" ? "Staff.xlsx" : "Students.xlsx");
  },
};
