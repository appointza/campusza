using Campusza.Models.Campusza;

namespace Campusza.Services.Campusza
{
    /// <summary>Pure rules for staff leave approve/reject (testable without DB).</summary>
    public static class StaffLeaveDecisionRules
    {
        public const string RejectedStatus = "rejected";

        public static bool IsDecisionStatus(string? status) =>
            string.Equals(status, DashboardRules.StaffLeaveApprovedStatus, StringComparison.OrdinalIgnoreCase)
            || string.Equals(status, RejectedStatus, StringComparison.OrdinalIgnoreCase);

        public static bool IsPendingStatus(string? status) =>
            string.Equals(status, DashboardRules.StaffLeavePendingStatus, StringComparison.OrdinalIgnoreCase);

        /// <summary>Admins may decide others' leave only — never their own staff profile leave.</summary>
        public static bool CanActorDecide(string actorStaffId, string leaveStaffId)
        {
            if (string.IsNullOrWhiteSpace(actorStaffId) || string.IsNullOrWhiteSpace(leaveStaffId))
                return true;
            return !string.Equals(actorStaffId.Trim(), leaveStaffId.Trim(), StringComparison.OrdinalIgnoreCase);
        }

        public static bool IsStatusTransitionToDecision(string? previousStatus, string? nextStatus) =>
            IsDecisionStatus(nextStatus)
            && !string.Equals(previousStatus ?? "", nextStatus ?? "", StringComparison.OrdinalIgnoreCase);

        public static (string title, string body) BuildDecisionNotice(StaffLeave leave, string decisionStatus)
        {
            var approved = string.Equals(decisionStatus, DashboardRules.StaffLeaveApprovedStatus, StringComparison.OrdinalIgnoreCase);
            var name = string.IsNullOrWhiteSpace(leave.staffname) ? "Staff member" : leave.staffname.Trim();
            var type = string.IsNullOrWhiteSpace(leave.leavetype) ? "leave" : leave.leavetype.Trim();
            var range = $"{leave.startdate:yyyy-MM-dd} to {leave.enddate:yyyy-MM-dd}";
            var title = approved
                ? $"Leave approved — {name}"
                : $"Leave rejected — {name}";
            var body = approved
                ? $"{name}, your {type} leave request ({range}, {leave.totaldays} day(s)) has been approved."
                : $"{name}, your {type} leave request ({range}) has been rejected."
                  + (string.IsNullOrWhiteSpace(leave.rejectedreason)
                      ? ""
                      : $" Reason: {leave.rejectedreason.Trim()}");
            return (title, body);
        }
    }
}
