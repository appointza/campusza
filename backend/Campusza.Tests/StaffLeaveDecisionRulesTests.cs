using Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Xunit;

namespace Campusza.Tests;

public class StaffLeaveDecisionRulesTests
{
    [Fact]
    public void CanActorDecide_blocks_own_leave()
    {
        Assert.False(StaffLeaveDecisionRules.CanActorDecide("staff-1", "staff-1"));
        Assert.False(StaffLeaveDecisionRules.CanActorDecide("STAFF-1", "staff-1"));
    }

    [Fact]
    public void CanActorDecide_allows_other_staff()
    {
        Assert.True(StaffLeaveDecisionRules.CanActorDecide("admin-staff", "teacher-9"));
        Assert.True(StaffLeaveDecisionRules.CanActorDecide("", "teacher-9"));
    }

    [Fact]
    public void IsStatusTransitionToDecision_detects_approve_and_reject()
    {
        Assert.True(StaffLeaveDecisionRules.IsStatusTransitionToDecision("pending", "approved"));
        Assert.True(StaffLeaveDecisionRules.IsStatusTransitionToDecision("pending", "rejected"));
        Assert.False(StaffLeaveDecisionRules.IsStatusTransitionToDecision("approved", "approved"));
        Assert.False(StaffLeaveDecisionRules.IsStatusTransitionToDecision("pending", "pending"));
    }

    [Fact]
    public void BuildDecisionNotice_includes_staff_and_dates()
    {
        var leave = new StaffLeave
        {
            staffname = "Anita Rao",
            leavetype = "sick",
            startdate = new DateTime(2026, 11, 3),
            enddate = new DateTime(2026, 11, 5),
            totaldays = 3,
            rejectedreason = "Coverage unavailable",
        };

        var (approvedTitle, approvedBody) = StaffLeaveDecisionRules.BuildDecisionNotice(leave, "approved");
        Assert.Contains("Anita Rao", approvedTitle);
        Assert.Contains("approved", approvedBody, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("2026-11-03", approvedBody);

        var (rejectedTitle, rejectedBody) = StaffLeaveDecisionRules.BuildDecisionNotice(leave, "rejected");
        Assert.Contains("rejected", rejectedTitle, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Coverage unavailable", rejectedBody);
    }
}
