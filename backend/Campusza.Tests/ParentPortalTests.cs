using Campusza.Utils;
using Campusza.Services.Campusza;
using Xunit;

namespace Campusza.Tests;

public class ParentPortalTests
{
    [Theory]
    [InlineData("", "A valid parent email is required.")]
    [InlineData("not-an-email", "A valid parent email is required.")]
    [InlineData("parent@school.edu", null)]
    public void ValidateParentEmail(string email, string? expectedError)
    {
        var error = ParentAuthService.ValidateParentEmail(email);
        Assert.Equal(expectedError, error);
    }

    [Theory]
    [InlineData("active", true)]
    [InlineData("Active", true)]
    [InlineData("pending", false)]
    [InlineData("revoked", false)]
    [InlineData(null, false)]
    public void IsActiveLinkStatus(string? status, bool expected)
    {
        Assert.Equal(expected, ParentAccessGuard.IsActiveLinkStatus(status));
    }
}

public class StudentPortalAccessRulesTests
{
    [Fact]
    public void Parent_role_rejected_on_student_portal_read()
    {
        var ex = Assert.Throws<AppException>(() =>
            StudentPortalAccessRules.Enforce("parent", "parent-user-id", "student-1"));
        Assert.Contains("parent portal", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Student_must_match_profile_id()
    {
        Assert.Throws<AppException>(() =>
            StudentPortalAccessRules.Enforce("student", "student-a", "student-b"));

        StudentPortalAccessRules.Enforce("student", "student-a", "student-a");
    }

    [Fact]
    public void Admin_roles_allowed()
    {
        StudentPortalAccessRules.Enforce("admin", "", "any-student");
        StudentPortalAccessRules.Enforce("admin_staff", "", "any-student");
    }

    [Fact]
    public void Staff_rejected_on_student_portal_read()
    {
        Assert.Throws<AppException>(() =>
            StudentPortalAccessRules.Enforce("staff", "staff-1", "student-1"));
    }
}
