import apiClient from "./api.service";
import { staffService } from "./staff.service";
import { describeApiError } from "@/utils/api-error";

function org() {
  return {
    organizationid: staffService.getOrganizationId(),
    email: staffService.getSessionEmail(),
  };
}

async function post<T>(path: string, item: Record<string, unknown>): Promise<T> {
  try {
    const response = await apiClient.post<{ item: T }>(`/campusza/FeeBilling/${path}`, { item: { ...org(), ...item } });
    return response.data.item;
  } catch (error) {
    throw new Error(describeApiError(error, "Could not save."));
  }
}

export type FeeDue = {
  studentfeeid: string;
  studentname: string;
  classname: string;
  title: string;
  duedate: string;
  overduedays: number;
  balance: number;
};

export const feeBillingService = {
  savePlan(item: Record<string, unknown>) {
    return post<string>("SavePlan", item);
  },
  assignPlan(planid: string) {
    return post<number>("AssignPlan", { planid });
  },
  classStudents(academicyear: string, classid: string) {
    return post<{ id: string; name: string }[]>("ClassStudents", { academicyear, classid });
  },
  saveConcession(item: Record<string, unknown>) {
    return post<boolean>("SaveConcession", item);
  },
  recordPayment(item: Record<string, unknown>) {
    return post<{ receiptid: string; receiptnumber: string; amount: number; balance: number }>("RecordPayment", item);
  },
  cancelReceipt(receiptid: string, reason: string) {
    return post<boolean>("CancelReceipt", { receiptid, reason });
  },
  async printReceipt(receiptid: string, papersize: "A4" | "A5") {
    const response = await apiClient.post("/campusza/FeeBilling/Receipt", { item: { ...org(), receiptid, papersize } }, { responseType: "text" });
    const popup = window.open("", "_blank");
    if (!popup) return;
    popup.document.write(String(response.data));
    popup.document.close();
    popup.focus();
    popup.print();
  },
  dues(item: Record<string, unknown>) {
    return post<FeeDue[]>("Dues", item);
  },
  async duesExcel(item: Record<string, unknown>) {
    const response = await apiClient.post("/campusza/FeeBilling/DuesExcel", { item: { ...org(), ...item } }, { responseType: "blob" });
    const url = URL.createObjectURL(response.data as Blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Fee-dues.xlsx";
    link.click();
    URL.revokeObjectURL(url);
  },
  sendReminder(item: Record<string, unknown>) {
    return post<number>("SendReminder", item);
  },
  daily(date: string) {
    return post<{ total: number; bymode: { label: string; amount: number }[]; bycashier: { label: string; amount: number }[] }>("Daily", { date });
  },
};
