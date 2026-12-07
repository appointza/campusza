using System.Globalization;

namespace Campusza.Services.Campusza
{
    public static class DashboardAttendanceRiskRules
    {
        public static bool IsPresentStatus(string? status)
        {
            if (string.IsNullOrWhiteSpace(status))
                return false;
            var s = status.Trim();
            return s.Equals("present", StringComparison.OrdinalIgnoreCase)
                || s.Equals("REF_ATT_STAT_001", StringComparison.OrdinalIgnoreCase)
                || s.Equals("ref_att_stat_001", StringComparison.OrdinalIgnoreCase);
        }

        public static bool IsAbsentStatus(string? status)
        {
            if (string.IsNullOrWhiteSpace(status))
                return false;
            var s = status.Trim();
            return s.Equals("absent", StringComparison.OrdinalIgnoreCase)
                || s.Equals("REF_ATT_STAT_002", StringComparison.OrdinalIgnoreCase)
                || s.Equals("ref_att_stat_002", StringComparison.OrdinalIgnoreCase);
        }

        public static bool IsLateStatus(string? status) =>
            string.Equals(status?.Trim(), "late", StringComparison.OrdinalIgnoreCase);

        /// <summary>Rate from recorded student attendance days whenever at least 1 record exists.</summary>
        public static decimal? ComputeRecordedRate(int present, int absent, int late)
        {
            var recorded = present + absent + late;
            if (recorded <= 0)
                return null;

            return Math.Round(100m * present / recorded, 1, MidpointRounding.AwayFromZero);
        }

        /// <summary>Rate from recorded student attendance days only (present / (present+absent+late)).</summary>
        public static bool TryComputeRate(int present, int absent, int late, out decimal? ratePct, out bool insufficientData)
        {
            var recorded = present + absent + late;
            if (recorded < DashboardRules.MinRecordedAttendanceDays)
            {
                ratePct = null;
                insufficientData = true;
                return false;
            }

            insufficientData = false;
            ratePct = Math.Round(100m * present / recorded, 1, MidpointRounding.AwayFromZero);
            return true;
        }

        public static bool IsLowAttendance(decimal? ratePct) =>
            ratePct.HasValue && ratePct.Value < DashboardRules.LowAttendanceThresholdPct;

        public static string FormatRateLabel(decimal? ratePct) =>
            ratePct.HasValue ? $"{ratePct.Value.ToString("0.#", CultureInfo.InvariantCulture)}% attendance" : "";
    }
}
