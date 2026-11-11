using Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Xunit;

namespace Campusza.Tests;

public class StudentEnrollmentPromotionRulesTests
{
    private static StudentEnrollment CurrentEnrollment(
        string orgId,
        string studentId,
        string classId,
        string academicYear,
        string section = "")
    {
        return new StudentEnrollment
        {
            organizationid = orgId,
            studentid = studentId,
            classid = classId,
            academicyear = academicYear,
            section = section,
            status = "current",
            iscurrent = true,
            isactive = true,
        };
    }

    [Fact]
    public void Empty_from_section_matches_any_stored_section()
    {
        Assert.True(StudentEnrollmentPromotionRules.SectionMatches("A", ""));
        Assert.True(StudentEnrollmentPromotionRules.SectionMatches("A", null));
    }

    [Fact]
    public void From_section_filters_mismatch()
    {
        Assert.False(StudentEnrollmentPromotionRules.SectionMatches("A", "B"));
        Assert.True(StudentEnrollmentPromotionRules.SectionMatches("a", "A"));
    }

    [Fact]
    public void Academic_year_matches_resolved_or_raw_label()
    {
        Assert.True(StudentEnrollmentPromotionRules.AcademicYearValuesMatch(
            "2026-2027", "2026-2027", "2026-2027"));
        Assert.True(StudentEnrollmentPromotionRules.AcademicYearValuesMatch(
            "ref-id-1", "2026-2027", "2026-2027", "2026-2027"));
        Assert.False(StudentEnrollmentPromotionRules.AcademicYearValuesMatch(
            "2025-2026", "2025-2026", "2026-2027", "2026-2027"));
    }

    [Fact]
    public void Matches_source_enrollment_requires_current_active_row()
    {
        var row = CurrentEnrollment("org1", "stu1", "class-a", "2026-2027");
        Assert.True(StudentEnrollmentPromotionRules.MatchesSourceEnrollment(
            row, "org1", "class-a", "2026-2027", "2026-2027", "2026-2027", ""));

        row.iscurrent = false;
        Assert.False(StudentEnrollmentPromotionRules.MatchesSourceEnrollment(
            row, "org1", "class-a", "2026-2027", "2026-2027", "2026-2027", ""));
    }

    [Fact]
    public void Wrong_source_academic_year_does_not_match()
    {
        var row = CurrentEnrollment("org1", "stu1", "class-a", "2025-2026");
        Assert.False(StudentEnrollmentPromotionRules.MatchesSourceEnrollment(
            row, "org1", "class-a", "2026-2027", "2026-2027", "2025-2026", ""));
    }

    [Fact]
    public void Wrong_source_class_does_not_match()
    {
        var row = CurrentEnrollment("org1", "stu1", "class-b", "2026-2027");
        Assert.False(StudentEnrollmentPromotionRules.MatchesSourceEnrollment(
            row, "org1", "class-a", "2026-2027", "2026-2027", "2026-2027", ""));
    }

    [Fact]
    public void Wrong_source_section_does_not_match()
    {
        var row = CurrentEnrollment("org1", "stu1", "class-a", "2026-2027", "Alpha");
        Assert.False(StudentEnrollmentPromotionRules.MatchesSourceEnrollment(
            row, "org1", "class-a", "2026-2027", "2026-2027", "2026-2027", "Beta"));
    }

    [Fact]
    public void Already_closed_enrollment_fails_is_active_current_check()
    {
        var row = CurrentEnrollment("org1", "stu1", "class-a", "2026-2027");
        row.status = "completed";
        Assert.False(StudentEnrollmentPromotionRules.IsActiveCurrentEnrollment(row));
    }
}
