using Campusza.Models.Campusza;

namespace Campusza.Services.Campusza
{
    public static class DashboardAcademicRiskRules
    {
        /// <summary>
        /// Uses published-result subject rows for the student's class (same inputs as ExamResultsCalculator).
        /// </summary>
        public static bool EvaluateWeakPerformance(
            IReadOnlyList<ExamStudentResultSubjectRow> subjects,
            bool resultsPublished,
            out decimal? overallPct,
            out bool anySubjectFailed)
        {
            overallPct = null;
            anySubjectFailed = false;

            if (!resultsPublished || subjects == null || subjects.Count == 0)
                return false;

            foreach (var row in subjects)
            {
                if (string.Equals(row.attendancestatus, ExamMarkAttendanceStatuses.Present, StringComparison.OrdinalIgnoreCase)
                    && row.marksobtained.HasValue
                    && row.marksobtained.Value < row.passingmarks)
                {
                    anySubjectFailed = true;
                    break;
                }
            }

            var (_, _, pct) = ExamResultsCalculator.Summarize(subjects);
            overallPct = pct;

            if (anySubjectFailed)
                return true;

            return pct.HasValue && pct.Value < DashboardRules.AcademicRiskOverallThresholdPct;
        }

        public static string FormatAcademicMetricLabel(decimal? overallPct) =>
            overallPct.HasValue
                ? $"{overallPct.Value.ToString("0.#")}% last published results"
                : "Below threshold (last published results)";
    }
}
