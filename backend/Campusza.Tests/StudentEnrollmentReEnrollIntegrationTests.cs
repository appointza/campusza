using Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Campusza.Utils;
using Npgsql;
using Xunit;

namespace Campusza.Tests;

[Trait("Category", "Integration")]
[Trait("Category", "PostgreSQL")]
public class StudentEnrollmentReEnrollIntegrationTests
{
    private static async Task<string> ResolveStaffEmailForOrg(string cs, string orgId)
    {
        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(
            """
            SELECT email FROM users
            WHERE organization_id = @org AND is_active = true
            ORDER BY CASE WHEN role IN ('admin','admin_staff') THEN 0 ELSE 1 END
            LIMIT 1
            """,
            conn);
        cmd.Parameters.AddWithValue("org", orgId);
        var email = await cmd.ExecuteScalarAsync() as string;
        return string.IsNullOrWhiteSpace(email) ? "integration-test@campusza.local" : email;
    }

    private static string RequireConnectionString()
    {
        var cs = IntegrationPostgresConfig.TryGetConnectionString();
        Assert.False(string.IsNullOrWhiteSpace(cs),
            "Set CAMPUSZA_INTEGRATION_POSTGRES or configure Campusza/appsettings.json.");
        return cs!;
    }

    [Fact]
    public void Eligibility_accepts_transferred_and_inactive_only()
    {
        Assert.True(StudentEnrollmentLifecycleRules.IsEligibleForReAdmission("transferred"));
        Assert.True(StudentEnrollmentLifecycleRules.IsEligibleForReAdmission("inactive"));
        Assert.False(StudentEnrollmentLifecycleRules.IsEligibleForReAdmission("active"));
        Assert.False(StudentEnrollmentLifecycleRules.IsEligibleForReAdmission("graduated"));
    }

    [Fact]
    public async Task ReEnrollStudent_rejects_wrong_organization()
    {
        var cs = RequireConnectionString();
        string orgId;
        string studentId;
        await using (var conn = new NpgsqlConnection(cs))
        {
            await conn.OpenAsync();
            await using var cmd = new NpgsqlCommand(
                "SELECT organization_id, id FROM students LIMIT 1", conn);
            await using var reader = await cmd.ExecuteReaderAsync();
            Assert.True(await reader.ReadAsync());
            orgId = reader.GetString(0);
            studentId = reader.GetString(1);
        }

        var email = await ResolveStaffEmailForOrg(cs, orgId);
        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(cs, orgId);
        var ex = await Assert.ThrowsAsync<AppException>(() => service.ReEnrollStudent(new ReEnrollStudentRequest
        {
            organizationid = "non-existent-org-for-integration",
            email = email,
            studentid = studentId,
            classid = "class-1",
        }));
        Assert.True(
            ex.Message.Contains("organization", StringComparison.OrdinalIgnoreCase)
            || ex.Message.Contains("Student does not belong", StringComparison.OrdinalIgnoreCase),
            ex.Message);
    }

    [Fact]
    public async Task ReEnrollStudent_rejects_student_with_current_enrollment()
    {
        var cs = RequireConnectionString();
        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();

        string orgId = "";
        string studentId = "";
        string classId = "";
        await using (var pick = new NpgsqlCommand(
            """
            SELECT e.organization_id, e.student_id, e.class_id
            FROM student_enrollments e
            WHERE e.is_current = true AND e.is_active = true AND e.class_id IS NOT NULL
            LIMIT 1
            """,
            conn))
        {
            await using var reader = await pick.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
                return;
            orgId = reader.GetString(0);
            studentId = reader.GetString(1);
            classId = reader.IsDBNull(2) ? "" : reader.GetString(2);
        }

        if (string.IsNullOrWhiteSpace(classId))
            return;

        var email = await ResolveStaffEmailForOrg(cs, orgId);
        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(cs, orgId);
        var ex = await Assert.ThrowsAsync<AppException>(() => service.ReEnrollStudent(new ReEnrollStudentRequest
        {
            organizationid = orgId,
            email = email,
            studentid = studentId,
            classid = classId,
        }));
        Assert.Contains("current enrollment", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ReEnrollStudent_rolls_back_when_target_class_missing()
    {
        var cs = RequireConnectionString();
        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(cs, "1");

        var fixture = await TryPrepareReAdmissionFixture(cs, "transferred");
        if (fixture == null)
            return;

        var email = await ResolveStaffEmailForOrg(cs, fixture.OrgId);
        await Assert.ThrowsAsync<AppException>(() => service.ReEnrollStudent(new ReEnrollStudentRequest
        {
            organizationid = fixture.OrgId,
            email = email,
            studentid = fixture.StudentId,
            classid = "class-does-not-exist-integration",
        }));

        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();
        await AssertStudentState(conn, fixture.StudentId, fixture.OrgId,
            fixture.OriginalAdmission, "transferred", true, fixture.BeforeEnrollmentCount);
    }

    [Fact]
    public async Task ReEnrollStudent_after_transfer_out_preserves_id_and_admission_number()
    {
        var cs = RequireConnectionString();
        var fixture = await TryPrepareReAdmissionFixture(cs, "transferred");
        if (fixture == null)
            return;

        var email = await ResolveStaffEmailForOrg(cs, fixture.OrgId);
        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(cs, fixture.OrgId);
        var validClassId = await PickActiveClass(connString: cs, fixture.OrgId);
        if (string.IsNullOrWhiteSpace(validClassId))
            return;

        StudentEnrollment? created = null;
        try
        {
            created = await service.ReEnrollStudent(new ReEnrollStudentRequest
            {
                organizationid = fixture.OrgId,
                email = email,
                studentid = fixture.StudentId,
                classid = validClassId,
                notes = "integration test transfer out",
                reenrolledby = "integration-test",
            });

            Assert.Equal(fixture.StudentId, created.studentid);
            Assert.True(created.iscurrent);

            await using var conn = new NpgsqlConnection(cs);
            await conn.OpenAsync();
            await using var cmd = new NpgsqlCommand(
                """
                SELECT student_id, status, is_active
                FROM students WHERE id = @id AND organization_id = @org
                """,
                conn);
            cmd.Parameters.AddWithValue("id", fixture.StudentId);
            cmd.Parameters.AddWithValue("org", fixture.OrgId);
            await using var reader = await cmd.ExecuteReaderAsync();
            Assert.True(await reader.ReadAsync());
            Assert.Equal(fixture.OriginalAdmission, reader.GetString(0));
            Assert.Equal(StudentEnrollmentLifecycleRules.ActiveStudentStatus, reader.GetString(1));
            Assert.True(reader.GetBoolean(2));
        }
        finally
        {
            if (created != null)
                await RevertReAdmission(cs, fixture, created.id);
            else
                await RestoreTransferOutFixture(cs, fixture);
        }
    }

    [Fact]
    public async Task ReEnrollStudent_after_left_school_reactivates_student()
    {
        var cs = RequireConnectionString();
        var fixture = await TryPrepareReAdmissionFixture(cs, "inactive", setInactive: true);
        if (fixture == null)
            return;

        var email = await ResolveStaffEmailForOrg(cs, fixture.OrgId);
        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(cs, fixture.OrgId);
        var validClassId = await PickActiveClass(connString: cs, fixture.OrgId);
        if (string.IsNullOrWhiteSpace(validClassId))
            return;

        StudentEnrollment? created = null;
        try
        {
            created = await service.ReEnrollStudent(new ReEnrollStudentRequest
            {
                organizationid = fixture.OrgId,
                email = email,
                studentid = fixture.StudentId,
                classid = validClassId,
                notes = "integration test left school",
            });

            await using var conn = new NpgsqlConnection(cs);
            await conn.OpenAsync();
            await using var cmd = new NpgsqlCommand(
                "SELECT status, is_active FROM students WHERE id = @id",
                conn);
            cmd.Parameters.AddWithValue("id", fixture.StudentId);
            await using var reader = await cmd.ExecuteReaderAsync();
            Assert.True(await reader.ReadAsync());
            Assert.Equal(StudentEnrollmentLifecycleRules.ActiveStudentStatus, reader.GetString(0));
            Assert.True(reader.GetBoolean(1));
        }
        finally
        {
            if (created != null)
                await RevertReAdmission(cs, fixture, created.id);
            else
                await RestoreTransferOutFixture(cs, fixture);
        }
    }

    private static async Task<string?> PickActiveClass(string connString, string orgId)
    {
        await using var conn = new NpgsqlConnection(connString);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(
            """
            SELECT id FROM classes
            WHERE organization_id = @org AND is_active = true
            LIMIT 1
            """,
            conn);
        cmd.Parameters.AddWithValue("org", orgId);
        var result = await cmd.ExecuteScalarAsync();
        return result as string;
    }

    private sealed record ReAdmissionFixture(
        string OrgId,
        string StudentId,
        string OriginalAdmission,
        string OriginalStatus,
        bool OriginalIsActive,
        string? ClosedEnrollmentId,
        int BeforeEnrollmentCount,
        string? PlacementClassId);

    private static async Task<ReAdmissionFixture?> TryPrepareReAdmissionFixture(
        string cs, string targetStatus, bool setInactive = false)
    {
        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();

        string orgId = "";
        string studentId = "";
        string admission = "";
        string status = "";
        bool isActive;
        string? enrollmentId = null;
        string? classId = null;
        int enrollmentCount;

        await using (var pick = new NpgsqlCommand(
            """
            SELECT s.organization_id, s.id, s.student_id, s.status, s.is_active,
                   e.id, e.class_id,
                   (SELECT COUNT(*)::int FROM student_enrollments x
                    WHERE x.student_id = s.id AND x.organization_id = s.organization_id)
            FROM students s
            INNER JOIN student_enrollments e ON e.student_id = s.id AND e.organization_id = s.organization_id
            WHERE e.is_current = true AND e.is_active = true
            LIMIT 1
            """,
            conn))
        {
            await using var reader = await pick.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
                return null;
            orgId = reader.GetString(0);
            studentId = reader.GetString(1);
            admission = reader.GetString(2);
            status = reader.GetString(3);
            isActive = reader.GetBoolean(4);
            enrollmentId = reader.GetString(5);
            classId = reader.IsDBNull(6) ? null : reader.GetString(6);
            enrollmentCount = reader.GetInt32(7);
        }

        var now = DateTime.UtcNow;
        await using (var close = new NpgsqlCommand(
            """
            UPDATE student_enrollments
            SET is_current = false, status = 'left', enrollment_status = 'left',
                left_date = @now, updated_at = @now, updated_by = 'integration-test'
            WHERE id = @id
            """,
            conn))
        {
            close.Parameters.AddWithValue("now", now);
            close.Parameters.AddWithValue("id", enrollmentId);
            await close.ExecuteNonQueryAsync();
        }

        await using (var lifecycle = new NpgsqlCommand(
            """
            UPDATE students
            SET class_id = NULL, class_name = '', grade = '', section = '',
                roll_number = 0, current_academic_year = '', current_term_id = NULL, current_term_name = '',
                status = @status, is_active = @active,
                updated_at = @now, updated_by = 'integration-test'
            WHERE id = @id AND organization_id = @org
            """,
            conn))
        {
            lifecycle.Parameters.AddWithValue("status", targetStatus);
            lifecycle.Parameters.AddWithValue("active", !setInactive);
            lifecycle.Parameters.AddWithValue("now", now);
            lifecycle.Parameters.AddWithValue("id", studentId);
            lifecycle.Parameters.AddWithValue("org", orgId);
            await lifecycle.ExecuteNonQueryAsync();
        }

        return new ReAdmissionFixture(
            orgId,
            studentId,
            admission,
            status,
            isActive,
            enrollmentId,
            enrollmentCount,
            classId);
    }

    private static async Task RestoreTransferOutFixture(string cs, ReAdmissionFixture fixture)
    {
        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();
        var now = DateTime.UtcNow;

        if (!string.IsNullOrWhiteSpace(fixture.ClosedEnrollmentId))
        {
            await using var reopen = new NpgsqlCommand(
                """
                UPDATE student_enrollments
                SET is_current = true, status = 'current', enrollment_status = 'enrolled',
                    left_date = NULL, updated_at = @now, updated_by = 'integration-test'
                WHERE id = @id
                """,
                conn);
            reopen.Parameters.AddWithValue("now", now);
            reopen.Parameters.AddWithValue("id", fixture.ClosedEnrollmentId);
            await reopen.ExecuteNonQueryAsync();
        }

        await using var restoreStudent = new NpgsqlCommand(
            """
            UPDATE students
            SET status = @status, is_active = @active, updated_at = @now, updated_by = 'integration-test'
            WHERE id = @id AND organization_id = @org
            """,
            conn);
        restoreStudent.Parameters.AddWithValue("status", fixture.OriginalStatus);
        restoreStudent.Parameters.AddWithValue("active", fixture.OriginalIsActive);
        restoreStudent.Parameters.AddWithValue("now", now);
        restoreStudent.Parameters.AddWithValue("id", fixture.StudentId);
        restoreStudent.Parameters.AddWithValue("org", fixture.OrgId);
        await restoreStudent.ExecuteNonQueryAsync();
    }

    private static async Task RevertReAdmission(string cs, ReAdmissionFixture fixture, string newEnrollmentId)
    {
        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();
        await new NpgsqlCommand(
            "DELETE FROM student_promotions WHERE student_id = @sid AND notes LIKE 'Re-admission:%integration test%'",
            conn)
        {
            Parameters = { new("sid", fixture.StudentId) }
        }.ExecuteNonQueryAsync();

        await new NpgsqlCommand(
            "DELETE FROM student_enrollments WHERE id = @id", conn)
        {
            Parameters = { new("id", newEnrollmentId) }
        }.ExecuteNonQueryAsync();

        await RestoreTransferOutFixture(cs, fixture);
    }

    private static async Task AssertStudentState(
        NpgsqlConnection conn,
        string studentId,
        string orgId,
        string admission,
        string status,
        bool isActive,
        int enrollmentCount)
    {
        int count;
        await using (var countCmd = new NpgsqlCommand(
            """
            SELECT COUNT(*)::int FROM student_enrollments
            WHERE student_id = @id AND organization_id = @org
            """,
            conn))
        {
            countCmd.Parameters.AddWithValue("id", studentId);
            countCmd.Parameters.AddWithValue("org", orgId);
            count = (int)(await countCmd.ExecuteScalarAsync() ?? 0);
        }

        Assert.Equal(enrollmentCount, count);

        await using var cmd = new NpgsqlCommand(
            """
            SELECT student_id, status, is_active,
                   (SELECT COUNT(*)::int FROM student_enrollments e
                    WHERE e.student_id = s.id AND e.organization_id = s.organization_id AND e.is_current = true)
            FROM students s WHERE id = @id AND organization_id = @org
            """,
            conn);
        cmd.Parameters.AddWithValue("id", studentId);
        cmd.Parameters.AddWithValue("org", orgId);
        await using var reader = await cmd.ExecuteReaderAsync();
        Assert.True(await reader.ReadAsync());
        Assert.Equal(admission, reader.GetString(0));
        Assert.Equal(status, reader.GetString(1));
        Assert.Equal(isActive, reader.GetBoolean(2));
        Assert.Equal(0, reader.GetInt32(3));
    }
}
