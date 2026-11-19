import apiClient from "./api.service";
import { staffService } from "./staff.service";
import { describeApiError } from "@/utils/api-error";

async function readError(error: unknown, fallback: string): Promise<string> {
  const data = (error as { response?: { data?: unknown } })?.response?.data;
  if (data instanceof Blob) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text) as { message?: string };
      if (parsed.message?.trim()) return parsed.message.trim();
    } catch {
      /* the body was not a message */
    }
  }
  return describeApiError(error, fallback);
}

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
  const raw = decodeURIComponent((match?.[1] || match?.[2] || "").trim());
  return raw || fallback;
}

async function download(path: string, item: Record<string, string>, fallbackName: string) {
  try {
    const response = await apiClient.post(`/campusza/YearExport/${path}`, {
      item: {
        ...item,
        organizationid: staffService.getOrganizationId(),
        email: staffService.getSessionEmail(),
      },
    }, { responseType: "blob" });
    const header = response.headers?.["content-disposition"] as string | undefined;
    saveBlob(response.data as Blob, fileNameFrom(header, fallbackName));
  } catch (error) {
    throw new Error(await readError(error, "Could not download the Excel file."));
  }
}

export const yearExportService = {
  schoolYear(academicYear: string, yearName: string) {
    return download("SchoolYear", { academicyear: academicYear }, `Campusza-${yearName}.xlsx`);
  },
  collegeBatch(admissionBatchId: string, label: string) {
    return download("CollegeBatch", { admissionbatchid: admissionBatchId }, `Campusza-${label}.xlsx`);
  },
};
