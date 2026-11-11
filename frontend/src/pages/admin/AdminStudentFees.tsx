import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StudentFeesWorkspace } from "@/components/admin/StudentFeesWorkspace";

const AdminStudentFees = () => (
  <DashboardLayout role="admin" userName="Admin User">
    <StudentFeesWorkspace />
  </DashboardLayout>
);

export default AdminStudentFees;
