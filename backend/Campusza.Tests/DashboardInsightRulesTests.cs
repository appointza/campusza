using Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Xunit;

namespace Campusza.Tests;

public class DashboardInsightRulesTests
{
    [Fact]
    public void AttendanceCompletion_requires_all_enrolled_students_marked()
    {
        var students = new List<StudentWithAttendanceItem>
        {
            new() { attendanceid = "a1" },
            new() { attendanceid = "" },
        };

        Assert.False(AttendanceCompletionRules.IsClassComplete(students));
        Assert.Equal(1, AttendanceCompletionRules.CountMarkedStudents(students));
    }

    [Fact]
    public void AttendanceCompletion_ignores_default_status_without_saved_attendance_id()
    {
        var students = new List<StudentWithAttendanceItem>
        {
            new() { attendanceid = "", attendancestatus = "present" },
            new() { attendanceid = "", attendancestatus = "present" },
        };

        Assert.False(AttendanceCompletionRules.IsClassComplete(students));
        Assert.Equal(0, AttendanceCompletionRules.CountMarkedStudents(students));
    }

    [Fact]
    public void BuildNextClassIn_shows_next_week_slot_when_today_is_done()
    {
        var fridayAfternoon = new DateTime(2026, 12, 4, 16, 0, 0);
        var schedules = new List<StaffSchedule>
        {
            new() { day = "Friday", starttime = new TimeSpan(9, 0, 0) },
            new() { day = "Monday", starttime = new TimeSpan(8, 0, 0) },
        };

        var label = PageService.BuildNextClassIn(fridayAfternoon, schedules);
        Assert.Equal("Mon 8:00 AM", label);
    }

    [Fact]
    public void AttendanceCompletion_complete_when_every_student_has_row()
    {
        var students = new List<StudentWithAttendanceItem>
        {
            new() { attendanceid = "a1" },
            new() { attendanceid = "a2" },
        };

        Assert.True(AttendanceCompletionRules.IsClassComplete(students));
        var summary = AttendanceCompletionRules.Summarize(students);
        Assert.True(summary.iscomplete);
        Assert.Equal(2, summary.eligiblestudents);
        Assert.Equal(2, summary.markedstudents);
    }

    [Fact]
    public void AttendanceRisk_insufficient_when_fewer_than_min_recorded_days()
    {
        var ok = DashboardAttendanceRiskRules.TryComputeRate(3, 1, 0, out var rate, out var insufficient);
        Assert.False(ok);
        Assert.Null(rate);
        Assert.True(insufficient);
    }

    [Fact]
    public void AttendanceRisk_low_when_below_85_percent()
    {
        var ok = DashboardAttendanceRiskRules.TryComputeRate(4, 2, 0, out var rate, out var insufficient);
        Assert.True(ok);
        Assert.False(insufficient);
        Assert.True(DashboardAttendanceRiskRules.IsLowAttendance(rate));
        Assert.Equal(66.7m, rate);
    }

    [Fact]
    public void AcademicRisk_flags_failed_subject()
    {
        var subjects = new List<ExamStudentResultSubjectRow>
        {
            new()
            {
                attendancestatus = ExamMarkAttendanceStatuses.Present,
                marksobtained = 20m,
                maxmarks = 100m,
                passingmarks = 40m,
            },
        };

        var weak = DashboardAcademicRiskRules.EvaluateWeakPerformance(subjects, true, out var pct, out var failed);
        Assert.True(weak);
        Assert.True(failed);
    }

    [Fact]
    public void AcademicRisk_flags_low_overall_percentage()
    {
        var subjects = new List<ExamStudentResultSubjectRow>
        {
            new()
            {
                attendancestatus = ExamMarkAttendanceStatuses.Present,
                marksobtained = 15m,
                maxmarks = 50m,
                passingmarks = 20m,
            },
            new()
            {
                attendancestatus = ExamMarkAttendanceStatuses.Present,
                marksobtained = 15m,
                maxmarks = 50m,
                passingmarks = 20m,
            },
        };

        var weak = DashboardAcademicRiskRules.EvaluateWeakPerformance(subjects, true, out var pct, out _);
        Assert.True(weak);
        Assert.Equal(30m, pct);
    }

    [Fact]
    public void AcademicRisk_ignores_unpublished_series()
    {
        var subjects = new List<ExamStudentResultSubjectRow>
        {
            new()
            {
                attendancestatus = ExamMarkAttendanceStatuses.Present,
                marksobtained = 0m,
                maxmarks = 100m,
                passingmarks = 40m,
            },
        };

        var weak = DashboardAcademicRiskRules.EvaluateWeakPerformance(subjects, false, out _, out _);
        Assert.False(weak);
    }

    [Fact]
    public void MergeStudentsNeedingAttention_deduplicates_by_student()
    {
        var merged = DashboardInsightService.MergeStudentsNeedingAttention(
            new[]
            {
                new DashboardStudentRiskRow { studentid = "s1", reason = DashboardRules.RiskReasonLowAttendance, metriclabel = "70%" },
            },
            new[]
            {
                new DashboardStudentRiskRow { studentid = "s1", reason = DashboardRules.RiskReasonAcademic, metriclabel = "35%" },
            },
            10);

        Assert.Single(merged);
        Assert.Contains(DashboardRules.RiskReasonLowAttendance, merged[0].reason);
        Assert.Contains(DashboardRules.RiskReasonAcademic, merged[0].reason);
    }
}
