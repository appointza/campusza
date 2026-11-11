using Campusza.Services.Campusza;
using Campusza.Utils;
using Xunit;

namespace Campusza.Tests;

public class StudentEnrollmentTenantRulesTests
{
    [Fact]
    public void RequireOrganizationScope_rejects_empty()
    {
        var ex = Assert.Throws<AppException>(() => StudentEnrollmentTenantRules.RequireOrganizationScope(""));
        Assert.Contains("Organization scope", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void RequireOrganizationScope_accepts_value()
    {
        StudentEnrollmentTenantRules.RequireOrganizationScope("org-1");
    }
}
