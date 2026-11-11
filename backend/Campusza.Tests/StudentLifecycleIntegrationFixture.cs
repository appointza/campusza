using Campusza.Models.Campusza;
using Npgsql;

namespace Campusza.Tests;

/// <summary>PostgreSQL helpers for isolated lifecycle integration runs (prefix <c>LC6-</c>).</summary>
internal sealed class StudentLifecycleIntegrationFixture : IAsyncDisposable
{
    public const string Tag = "LC6-";

    public string ConnectionString { get; }
    public string RunId { get; }
    public string OrganizationId { get; }
    public string StaffEmail { get; }
    public string YearFrom { get; private set; } = "";
    public string YearTo { get; private set; } = "";
    public string ClassFromId { get; private set; } = "";
    public string ClassToId { get; private set; } = "";
    public string ClassAltSectionId { get; private set; } = "";

    private readonly List<string> _createdClassIds = new();
    private readonly List<string> _createdStudentIds = new();
    private readonly List<string> _createdEnrollmentIds = new();
    private readonly List<string> _createdExamMarkIds = new();
    private readonly List<string> _createdExamSessionIds = new();
    private string? _examSessionId;

    private StudentLifecycleIntegrationFixture(
        string connectionString,
        string runId,
        string organizationId,
        string staffEmail)
    {
        ConnectionString = connectionString;
        RunId = runId;
        OrganizationId = organizationId;
        StaffEmail = staffEmail;
    }

    public static async Task<StudentLifecycleIntegrationFixture?> TryBootstrapAsync()
    {
        var cs = IntegrationPostgresConfig.TryGetConnectionString();
        if (string.IsNullOrWhiteSpace(cs))
            return null;

        var runId = $"{Tag}{Guid.NewGuid():N}"[..18];
        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();

        string orgId;
        string staffEmail;
        await using (var orgCmd = new NpgsqlCommand(
            """
            SELECT u.organization_id, u.email
            FROM users u
            WHERE u.is_active = true
              AND u.role IN ('admin', 'admin_staff', 'staff')
              AND EXISTS (
                SELECT 1 FROM classes c
                WHERE c.organization_id = u.organization_id AND c.is_active = true
              )
            ORDER BY CASE WHEN u.role IN ('admin','admin_staff') THEN 0 ELSE 1 END
            LIMIT 1
            """,
            conn))
        {
            await using var reader = await orgCmd.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
                return null;
            orgId = reader.GetString(0);
            staffEmail = reader.GetString(1);
        }

        var fixture = new StudentLifecycleIntegrationFixture(cs, runId, orgId, staffEmail);
        if (!await fixture.EnsureClassesAsync(conn))
            return null;

        fixture._examSessionId = await fixture.EnsureMinimalExamSessionAsync(conn);
        return fixture;
    }

    private async Task<bool> EnsureClassesAsync(NpgsqlConnection conn)
    {
        string? termId;
        await using (var termCmd = new NpgsqlCommand(
            """
            SELECT id, academic_year FROM terms
            WHERE organization_id = @org AND is_active = true
            ORDER BY start_date DESC NULLS LAST
            LIMIT 1
            """,
            conn))
        {
            termCmd.Parameters.AddWithValue("org", OrganizationId);
            await using var reader = await termCmd.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
            {
                await using var fallback = new NpgsqlCommand(
                    """
                    SELECT academic_year FROM classes
                    WHERE organization_id = @org AND is_active = true
                    LIMIT 1
                    """,
                    conn);
                fallback.Parameters.AddWithValue("org", OrganizationId);
                var ay = await fallback.ExecuteScalarAsync() as string;
                if (string.IsNullOrWhiteSpace(ay))
                    return false;
                YearFrom = ay;
                YearTo = ay;
                return await ReuseExistingClassesAsync(conn);
            }

            termId = reader.GetString(0);
            var termYear = reader.IsDBNull(1) ? "" : reader.GetString(1);
            YearFrom = string.IsNullOrWhiteSpace(termYear) ? "2025-2026" : termYear;
            YearTo = IncrementYearLabel(YearFrom);
        }

        var now = DateTime.SpecifyKind(DateTime.UtcNow, DateTimeKind.Unspecified);
        ClassFromId = $"{RunId}-CLS-FROM";
        ClassToId = $"{RunId}-CLS-TO";
        ClassAltSectionId = $"{RunId}-CLS-ALT";

        await InsertClassAsync(conn, ClassFromId, $"{RunId}-6A", "6", "A", YearFrom, termId!, now);
        await InsertClassAsync(conn, ClassToId, $"{RunId}-7A", "7", "A", YearTo, termId!, now);
        await InsertClassAsync(conn, ClassAltSectionId, $"{RunId}-7B", "7", "B", YearTo, termId!, now);

        _createdClassIds.AddRange(new[] { ClassFromId, ClassToId, ClassAltSectionId });
        return true;
    }

    private async Task<bool> ReuseExistingClassesAsync(NpgsqlConnection conn)
    {
        await using var cmd = new NpgsqlCommand(
            """
            SELECT id, academic_year, grade, section
            FROM classes
            WHERE organization_id = @org AND is_active = true
            ORDER BY academic_year, grade, section
            LIMIT 3
            """,
            conn);
        cmd.Parameters.AddWithValue("org", OrganizationId);
        await using var reader = await cmd.ExecuteReaderAsync();
        var ids = new List<string>();
        while (await reader.ReadAsync())
            ids.Add(reader.GetString(0));

        if (ids.Count < 2)
            return false;

        ClassFromId = ids[0];
        ClassToId = ids[1];
        ClassAltSectionId = ids.Count > 2 ? ids[2] : ids[1];
        if (string.IsNullOrWhiteSpace(YearTo))
            YearTo = YearFrom;
        return true;
    }

    private async Task InsertClassAsync(
        NpgsqlConnection conn,
        string id,
        string name,
        string grade,
        string section,
        string academicYear,
        string termId,
        DateTime now)
    {
        await using var cmd = new NpgsqlCommand(
            """
            INSERT INTO classes (
                id, name, grade, section, academic_year, term_id, capacity, current_enrollment,
                status, organization_id, is_active, created_at, updated_at, created_by, updated_by
            ) VALUES (
                @id, @name, @grade, @section, @ay, @term, 40, 0,
                'active', @org, true, @now, @now, 'lifecycle-test', 'lifecycle-test'
            )
            ON CONFLICT (id) DO NOTHING
            """,
            conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("name", name);
        cmd.Parameters.AddWithValue("grade", grade);
        cmd.Parameters.AddWithValue("section", section);
        cmd.Parameters.AddWithValue("ay", academicYear);
        cmd.Parameters.AddWithValue("term", termId);
        cmd.Parameters.AddWithValue("org", OrganizationId);
        cmd.Parameters.AddWithValue("now", now);
        await cmd.ExecuteNonQueryAsync();
    }

    private static string IncrementYearLabel(string year)
    {
        var parts = year.Split('-', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length == 2 && int.TryParse(parts[0], out var a) && int.TryParse(parts[1], out var b))
            return $"{a + 1}-{b + 1}";
        return year;
    }

    private async Task<string?> EnsureMinimalExamSessionAsync(NpgsqlConnection conn)
    {
        await using (var existing = new NpgsqlCommand(
            """
            SELECT id FROM exam_sessions
            WHERE organization_id = @org
            LIMIT 1
            """,
            conn))
        {
            existing.Parameters.AddWithValue("org", OrganizationId);
            var id = await existing.ExecuteScalarAsync() as string;
            if (!string.IsNullOrWhiteSpace(id))
                return id;
        }

        var sessionId = $"{RunId}-EX-SES";
        var seriesId = $"{RunId}-EX-SER";
        var now = DateTime.SpecifyKind(DateTime.UtcNow, DateTimeKind.Unspecified);
        string? termId = null;
        await using (var t = new NpgsqlCommand(
            "SELECT id FROM terms WHERE organization_id = @org LIMIT 1", conn))
        {
            t.Parameters.AddWithValue("org", OrganizationId);
            termId = await t.ExecuteScalarAsync() as string;
        }

        if (string.IsNullOrWhiteSpace(termId))
            return null;

        var today = DateTime.UtcNow.Date;
        await using (var ser = new NpgsqlCommand(
            """
            INSERT INTO exam_series (
                id, organization_id, term_id, name, status, academic_year,
                start_date, end_date,
                is_active, created_at, updated_at, created_by, updated_by
            ) VALUES (
                @id, @org, @term, @name, 'Published', @ay,
                @start, @end,
                true, @now, @now, 'lifecycle-test', 'lifecycle-test'
            )
            ON CONFLICT (id) DO NOTHING
            """,
            conn))
        {
            ser.Parameters.AddWithValue("id", seriesId);
            ser.Parameters.AddWithValue("org", OrganizationId);
            ser.Parameters.AddWithValue("term", termId);
            ser.Parameters.AddWithValue("name", $"{RunId} Series");
            ser.Parameters.AddWithValue("ay", YearFrom);
            ser.Parameters.AddWithValue("start", today);
            ser.Parameters.AddWithValue("end", today.AddMonths(1));
            ser.Parameters.AddWithValue("now", now);
            await ser.ExecuteNonQueryAsync();
        }

        await using (var ses = new NpgsqlCommand(
            """
            INSERT INTO exam_sessions (
                id, organization_id, exam_series_id, subject_id,
                exam_date, start_time, end_time, duration_minutes, max_marks, passing_marks,
                status, marks_status,
                created_at, updated_at, created_by, updated_by
            ) VALUES (
                @id, @org, @series, @subject,
                @today, '09:00', '12:00', 180, 100, 35,
                'Published', 'Draft',
                @now, @now, 'lifecycle-test', 'lifecycle-test'
            )
            ON CONFLICT (id) DO NOTHING
            """,
            conn))
        {
            ses.Parameters.AddWithValue("id", sessionId);
            ses.Parameters.AddWithValue("org", OrganizationId);
            ses.Parameters.AddWithValue("series", seriesId);
            ses.Parameters.AddWithValue("subject", $"{RunId}-SUBJ");
            ses.Parameters.AddWithValue("today", today);
            ses.Parameters.AddWithValue("now", now);
            await ses.ExecuteNonQueryAsync();
        }

        var sessionClassId = $"{RunId}-EX-CLS-LINK";
        await using (var link = new NpgsqlCommand(
            """
            INSERT INTO exam_session_classes (id, organization_id, exam_session_id, class_id, created_at)
            VALUES (@id, @org, @session, @class, @now)
            ON CONFLICT DO NOTHING
            """,
            conn))
        {
            link.Parameters.AddWithValue("id", sessionClassId);
            link.Parameters.AddWithValue("org", OrganizationId);
            link.Parameters.AddWithValue("session", sessionId);
            link.Parameters.AddWithValue("class", ClassFromId);
            link.Parameters.AddWithValue("now", now);
            await link.ExecuteNonQueryAsync();
        }

        _createdExamSessionIds.Add(sessionId);
        return sessionId;
    }

    public void TrackStudent(string studentId) => _createdStudentIds.Add(studentId);

    public void TrackEnrollment(string enrollmentId) => _createdEnrollmentIds.Add(enrollmentId);

    public async Task<string?> InsertExamMarkForEnrollmentAsync(string enrollmentId)
    {
        if (string.IsNullOrWhiteSpace(_examSessionId))
            return null;

        var markId = $"{RunId}-MARK-{Guid.NewGuid():N}"[..32];
        var now = DateTime.SpecifyKind(DateTime.UtcNow, DateTimeKind.Unspecified);
        await using var conn = new NpgsqlConnection(ConnectionString);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(
            """
            INSERT INTO exam_marks (
                id, organization_id, exam_session_id, student_enrollment_id,
                marks_obtained, attendance_status, entered_by, entered_at, updated_at, updated_by
            ) VALUES (
                @id, @org, @session, @enrollment,
                42.5, 'Present', 'lifecycle-test', @now, @now, 'lifecycle-test'
            )
            """,
            conn);
        cmd.Parameters.AddWithValue("id", markId);
        cmd.Parameters.AddWithValue("org", OrganizationId);
        cmd.Parameters.AddWithValue("session", _examSessionId);
        cmd.Parameters.AddWithValue("enrollment", enrollmentId);
        cmd.Parameters.AddWithValue("now", now);
        await cmd.ExecuteNonQueryAsync();
        _createdExamMarkIds.Add(markId);
        return markId;
    }

    public static async Task<int> CountCurrentEnrollmentsAsync(string cs, string orgId, string studentId)
    {
        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(
            """
            SELECT COUNT(*)::int FROM student_enrollments
            WHERE organization_id = @org AND student_id = @student
              AND is_active = true AND is_current = true
            """,
            conn);
        cmd.Parameters.AddWithValue("org", orgId);
        cmd.Parameters.AddWithValue("student", studentId);
        return (int)(await cmd.ExecuteScalarAsync() ?? 0);
    }

    public static async Task<string> GetStudentAdmissionNumberAsync(string cs, string studentId)
    {
        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(
            "SELECT student_id FROM students WHERE id = @id", conn);
        cmd.Parameters.AddWithValue("id", studentId);
        return (await cmd.ExecuteScalarAsync() as string) ?? "";
    }

    public async ValueTask DisposeAsync()
    {
        await using var conn = new NpgsqlConnection(ConnectionString);
        await conn.OpenAsync();

        foreach (var markId in _createdExamMarkIds)
        {
            await new NpgsqlCommand("DELETE FROM exam_marks WHERE id = @id", conn)
            { Parameters = { new("id", markId) } }.ExecuteNonQueryAsync();
        }

        foreach (var enr in _createdEnrollmentIds)
        {
            await new NpgsqlCommand(
                "DELETE FROM student_promotions WHERE student_id IN (SELECT student_id FROM student_enrollments WHERE id = @id)",
                conn) { Parameters = { new("id", enr) } }.ExecuteNonQueryAsync();
        }

        foreach (var sid in _createdStudentIds)
        {
            await new NpgsqlCommand("DELETE FROM student_academic_history WHERE student_id = @id", conn)
            { Parameters = { new("id", sid) } }.ExecuteNonQueryAsync();
            await new NpgsqlCommand("DELETE FROM student_promotions WHERE student_id = @id", conn)
            { Parameters = { new("id", sid) } }.ExecuteNonQueryAsync();
            await new NpgsqlCommand("DELETE FROM student_transfers WHERE student_id = @id", conn)
            { Parameters = { new("id", sid) } }.ExecuteNonQueryAsync();
            await new NpgsqlCommand("DELETE FROM exam_marks WHERE student_enrollment_id IN (SELECT id FROM student_enrollments WHERE student_id = @id)", conn)
            { Parameters = { new("id", sid) } }.ExecuteNonQueryAsync();
            await new NpgsqlCommand("DELETE FROM student_enrollments WHERE student_id = @id", conn)
            { Parameters = { new("id", sid) } }.ExecuteNonQueryAsync();
            await new NpgsqlCommand("DELETE FROM users WHERE profile_id = @id AND role = 'student'", conn)
            { Parameters = { new("id", sid) } }.ExecuteNonQueryAsync();
            await new NpgsqlCommand("DELETE FROM students WHERE id = @id", conn)
            { Parameters = { new("id", sid) } }.ExecuteNonQueryAsync();
        }

        foreach (var classId in _createdClassIds)
        {
            await new NpgsqlCommand("DELETE FROM classes WHERE id = @id", conn)
            { Parameters = { new("id", classId) } }.ExecuteNonQueryAsync();
        }

        foreach (var sessionId in _createdExamSessionIds)
        {
            await new NpgsqlCommand("DELETE FROM exam_marks WHERE exam_session_id = @id", conn)
            { Parameters = { new("id", sessionId) } }.ExecuteNonQueryAsync();
            await new NpgsqlCommand("DELETE FROM exam_sessions WHERE id = @id", conn)
            { Parameters = { new("id", sessionId) } }.ExecuteNonQueryAsync();
            await new NpgsqlCommand("DELETE FROM exam_series WHERE id LIKE @pfx", conn)
            { Parameters = { new("pfx", $"{RunId}-EX-SER") } }.ExecuteNonQueryAsync();
        }
    }
}
