namespace Campusza.Services.Campusza
{
    /// <summary>Shared dashboard business thresholds (see bussines.md).</summary>
    public static class DashboardRules
    {
        public const int AttendanceLookbackDays = 30;
        public const decimal LowAttendanceThresholdPct = 85m;
        public const int MinRecordedAttendanceDays = 5;
        public const decimal AcademicRiskOverallThresholdPct = 40m;
        public const int DefaultListLimit = 10;
        public const int UpcomingExamsLimit = 5;
        public const int ImportantNoticesLimit = 5;
        public const int HomeworkFollowUpFallbackDays = 7;

        public const string RiskReasonLowAttendance = "low_attendance";
        public const string RiskReasonInsufficientAttendanceData = "insufficient_attendance_data";
        public const string RiskReasonAcademic = "academic";
        public const string StaffLeaveApprovedStatus = "approved";
        public const string StaffLeavePendingStatus = "pending";
        public const string HomeworkStatusAssigned = "assigned";
    }
}
