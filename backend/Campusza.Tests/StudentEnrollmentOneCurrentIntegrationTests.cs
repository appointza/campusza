using Npgsql;
using Xunit;

namespace Campusza.Tests;

[Trait("Category", "Integration")]
[Trait("Category", "PostgreSQL")]
public class StudentEnrollmentOneCurrentIntegrationTests
{
    private static NpgsqlConnection RequireConnection()
    {
        var cs = IntegrationPostgresConfig.TryGetConnectionString();
        Assert.False(string.IsNullOrWhiteSpace(cs),
            "Set CAMPUSZA_INTEGRATION_POSTGRES or configure ApplicationSettings:postgresqlconnection in Campusza/appsettings.json.");
        var conn = new NpgsqlConnection(cs);
        conn.Open();
        return conn;
    }

    [Fact]
    public async Task Unique_index_exists_and_rejects_second_current_enrollment()
    {
        await using var conn = RequireConnection();
        await using var tx = await conn.BeginTransactionAsync();

        bool indexIsUnique;
        await using (var indexCmd = new NpgsqlCommand(
            """
            SELECT indexname, indisunique
            FROM pg_indexes i
            JOIN pg_class c ON c.relname = i.indexname
            JOIN pg_index ix ON ix.indexrelid = c.oid
            WHERE i.schemaname = 'public'
              AND i.tablename = 'student_enrollments'
              AND i.indexname = 'uq_student_enrollments_one_current_per_org_student'
            """,
            conn, tx))
        await using (var indexReader = await indexCmd.ExecuteReaderAsync())
        {
            Assert.True(await indexReader.ReadAsync());
            indexIsUnique = indexReader.GetBoolean(1);
        }

        Assert.True(indexIsUnique);

        string orgId;
        string studentId;
        await using (var pick = new NpgsqlCommand(
            """
            SELECT e.organization_id, e.student_id
            FROM student_enrollments e
            WHERE e.is_current = true
            LIMIT 1
            """,
            conn, tx))
        {
            await using var pickReader = await pick.ExecuteReaderAsync();
            Assert.True(await pickReader.ReadAsync(),
                "Need at least one current enrollment row to exercise the unique index.");
            orgId = pickReader.GetString(0);
            studentId = pickReader.GetString(1);
        }

        var duplicateId = Guid.NewGuid().ToString();
        var now = DateTime.UtcNow;

        await using var duplicate = new NpgsqlCommand(
            """
            INSERT INTO student_enrollments (
                id, organization_id, student_id, academic_year, status, enrollment_status,
                is_current, is_active, created_at, updated_at, created_by, updated_by
            ) VALUES (
                @id, @org, @student, 'IntegrationTestYear', 'current', 'enrolled',
                true, true, @now, @now, 'integration-test', 'integration-test'
            )
            """,
            conn, tx);

        duplicate.Parameters.AddWithValue("id", duplicateId);
        duplicate.Parameters.AddWithValue("org", orgId);
        duplicate.Parameters.AddWithValue("student", studentId);
        duplicate.Parameters.AddWithValue("now", now);

        await new NpgsqlCommand("SAVEPOINT enrollment_duplicate_test", conn, tx).ExecuteNonQueryAsync();
        var ex = await Assert.ThrowsAsync<PostgresException>(() => duplicate.ExecuteNonQueryAsync());
        Assert.Equal("23505", ex.SqlState);
        await new NpgsqlCommand("ROLLBACK TO SAVEPOINT enrollment_duplicate_test", conn, tx).ExecuteNonQueryAsync();

        var historicalId = Guid.NewGuid().ToString();
        await using (var historical = new NpgsqlCommand(
                """
                INSERT INTO student_enrollments (
                    id, organization_id, student_id, academic_year, status, enrollment_status,
                    is_current, is_active, created_at, updated_at, created_by, updated_by
                ) VALUES (
                    @id, @org, @student, 'IntegrationTestYearHistoric', 'completed', 'completed',
                    false, true, @now, @now, 'integration-test', 'integration-test'
                )
                """,
                conn, tx))
        {
            historical.Parameters.AddWithValue("id", historicalId);
            historical.Parameters.AddWithValue("org", orgId);
            historical.Parameters.AddWithValue("student", studentId);
            historical.Parameters.AddWithValue("now", now);
            await historical.ExecuteNonQueryAsync();
        }

        await tx.RollbackAsync();
    }
}
