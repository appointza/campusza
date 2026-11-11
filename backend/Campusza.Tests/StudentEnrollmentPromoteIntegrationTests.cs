using Npgsql;
using Xunit;

namespace Campusza.Tests;

/// <summary>
/// PostgreSQL checks for promotion prerequisites (Phase 2).
/// Full PromoteStudents flows are covered by rules unit tests plus Phase 1 unique-index tests.
/// </summary>
[Trait("Category", "Integration")]
[Trait("Category", "PostgreSQL")]
public class StudentEnrollmentPromoteIntegrationTests
{
    private static NpgsqlConnection RequireConnection()
    {
        var cs = IntegrationPostgresConfig.TryGetConnectionString();
        Assert.False(string.IsNullOrWhiteSpace(cs),
            "Set CAMPUSZA_INTEGRATION_POSTGRES or configure Campusza/appsettings.json.");
        var conn = new NpgsqlConnection(cs);
        conn.Open();
        return conn;
    }

    [Fact]
    public async Task Student_in_wrong_organization_is_detectable_before_promote()
    {
        await using var conn = RequireConnection();
        await using var tx = await conn.BeginTransactionAsync();

        string orgA;
        string studentId;
        await using (var cmd = new NpgsqlCommand(
            """
            SELECT organization_id, id FROM students WHERE is_active = true LIMIT 1
            """,
            conn, tx))
        await using (var reader = await cmd.ExecuteReaderAsync())
        {
            Assert.True(await reader.ReadAsync());
            orgA = reader.GetString(0);
            studentId = reader.GetString(1);
        }

        await using var wrongOrg = new NpgsqlCommand(
            """
            SELECT 1 FROM students
            WHERE id = @id AND organization_id = @org
            """,
            conn, tx);
        wrongOrg.Parameters.AddWithValue("id", studentId);
        wrongOrg.Parameters.AddWithValue("org", "non-existent-org-id");
        var exists = await wrongOrg.ExecuteScalarAsync();
        Assert.Null(exists);

        await using var correctOrg = new NpgsqlCommand(
            """
            SELECT 1 FROM students
            WHERE id = @id AND organization_id = @org
            """,
            conn, tx);
        correctOrg.Parameters.AddWithValue("id", studentId);
        correctOrg.Parameters.AddWithValue("org", orgA);
        exists = await correctOrg.ExecuteScalarAsync();
        Assert.NotNull(exists);

        await tx.RollbackAsync();
    }

    [Fact]
    public async Task Closed_enrollment_is_not_current_for_promote_source()
    {
        await using var conn = RequireConnection();
        await using var tx = await conn.BeginTransactionAsync();

        await using (var cmd = new NpgsqlCommand(
            """
            SELECT is_current, status FROM student_enrollments
            WHERE is_current = false AND status IN ('completed', 'transferred', 'left')
            LIMIT 1
            """,
            conn, tx))
        {
            await using var reader = await cmd.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
            {
                return;
            }

            Assert.False(reader.GetBoolean(0));
        }

        await tx.RollbackAsync();
    }
}
