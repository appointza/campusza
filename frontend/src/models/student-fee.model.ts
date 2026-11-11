export type StudentFeeStatus = "paid" | "partial" | "unpaid" | "overdue" | "waived";
export type StudentFeeSource = "manual" | "class_bulk";

export interface StudentFeeRecord {
  id: string;
  organizationId: string;
  studentId: string;
  studentName: string;
  enrollmentId?: string;
  academicYear: string;
  termId?: string;
  termName?: string;
  classId?: string;
  className?: string;
  feeType: string;
  title: string;
  currency: string;
  totalAmount: number;
  paidAmount: number;
  status: StudentFeeStatus;
  dueDate?: string;
  notes?: string;
  source: StudentFeeSource;
  sourceBatchId?: string;
  classFeeConfigurationId?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GenerateClassStudentFeesResult {
  sourceBatchId: string;
  createdCount: number;
  skippedCount: number;
}
