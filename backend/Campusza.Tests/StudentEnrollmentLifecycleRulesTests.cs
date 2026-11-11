using Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Xunit;

namespace Campusza.Tests;

public class StudentEnrollmentLifecycleRulesTests
{
    private static StudentEnrollment FromRow() => new()
    {
        grade = "8",
        classid = "class-8a",
        classname = "8-A",
        academicyear = "2026-2027",
    };

    [Fact]
    public void In_school_transfer_outcome_does_not_create_enrollment()
    {
        Assert.False(StudentEnrollmentLifecycleRules.OutcomeCreatesNewEnrollment("transfer_out"));
        Assert.False(StudentEnrollmentLifecycleRules.OutcomeCreatesNewEnrollment("left_school"));
        Assert.True(StudentEnrollmentLifecycleRules.OutcomeCreatesNewEnrollment("promote"));
    }

    [Fact]
    public void Transfer_out_and_left_school_require_cleared_placement()
    {
        Assert.True(StudentEnrollmentLifecycleRules.OutcomeRequiresClearedPlacement("transfer_out"));
        Assert.True(StudentEnrollmentLifecycleRules.OutcomeRequiresClearedPlacement("left_school"));
        Assert.False(StudentEnrollmentLifecycleRules.OutcomeRequiresClearedPlacement("promote"));
    }

    [Fact]
    public void Promotion_history_for_transfer_out_has_no_fictitious_target_class()
    {
        var (toGrade, toClassId, toClassName, yearTo) = StudentEnrollmentLifecycleRules.ResolvePromotionDestination(
            "transferred", FromRow(), "9", "class-9", "9-A", "2027-2028", "2027-2028");
        Assert.Equal("", toGrade);
        Assert.Equal("", toClassId);
        Assert.Equal("", toClassName);
        Assert.Equal("", yearTo);
    }

    [Fact]
    public void Promotion_history_for_left_school_has_no_fictitious_target_class()
    {
        var (_, toClassId, _, yearTo) = StudentEnrollmentLifecycleRules.ResolvePromotionDestination(
            "dropped", FromRow(), "9", "class-9", "9-A", "2027-2028", "2027-2028");
        Assert.Equal("", toClassId);
        Assert.Equal("", yearTo);
    }

    [Fact]
    public void Promotion_history_for_promote_uses_request_target()
    {
        var (toGrade, toClassId, toClassName, yearTo) = StudentEnrollmentLifecycleRules.ResolvePromotionDestination(
            "promoted", FromRow(), "9", "class-9", "9-A", "2027-2028", "2027-2028");
        Assert.Equal("9", toGrade);
        Assert.Equal("class-9", toClassId);
        Assert.Equal("9-A", toClassName);
        Assert.Equal("2027-2028", yearTo);
    }

    [Fact]
    public void In_school_transfer_maps_to_transferred_promotion_type_not_same_as_transfer_out_student_status()
    {
        Assert.Equal("transferred", StudentEnrollmentLifecycleRules.MapPromotionTypeFromOutcome("transfer_out"));
        Assert.Equal(StudentEnrollmentLifecycleRules.TransferOutStudentStatus, "transferred");
    }

    [Fact]
    public void Left_school_student_status_is_inactive()
    {
        Assert.Equal("inactive", StudentEnrollmentLifecycleRules.LeftSchoolStudentStatus);
        Assert.Equal("dropped", StudentEnrollmentLifecycleRules.MapPromotionTypeFromOutcome("left_school"));
    }

    [Fact]
    public void Re_admission_eligibility_and_active_status()
    {
        Assert.Equal("active", StudentEnrollmentLifecycleRules.ActiveStudentStatus);
        Assert.True(StudentEnrollmentLifecycleRules.IsEligibleForReAdmission("transferred"));
        Assert.True(StudentEnrollmentLifecycleRules.IsEligibleForReAdmission("inactive"));
        Assert.False(StudentEnrollmentLifecycleRules.IsEligibleForReAdmission("active"));
    }
}
