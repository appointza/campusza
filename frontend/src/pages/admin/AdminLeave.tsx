import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StaffLeaveRequestsWidget } from "@/components/dashboard/widgets/StaffLeaveRequestsWidget";

/** Staff leave requests: approve or reject. Same list as the dashboard widget, on its own page. */
export default function AdminLeave() {
  return (
    <DashboardLayout role="admin">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-display font-bold">Leave requests</h1>
          <p className="text-sm text-muted-foreground">
            Teachers apply for leave from their dashboard. Approve or reject each request here.
          </p>
        </div>
        <StaffLeaveRequestsWidget />
      </div>
    </DashboardLayout>
  );
}
