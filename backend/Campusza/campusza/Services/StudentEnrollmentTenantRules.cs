using System.Data.Common;
using Campusza.Utils;

namespace Campusza.Services.Campusza;

/// <summary>Tenant isolation helpers for student enrollment and lifecycle data.</summary>
public static class StudentEnrollmentTenantRules
{
    public static void RequireOrganizationScope(string? organizationId)
    {
        if (string.IsNullOrWhiteSpace(organizationId))
        {
            throw new AppException(AppException.ErrorCodes.BadRequest,
                "Organization scope is required.");
        }
    }

    public static async Task EnsureStudentInOrganizationAsync(IDb db, string studentId, string organizationId)
    {
        const string query = @"
            SELECT 1 FROM students
            WHERE id = @id AND organization_id = @organization_id
            LIMIT 1";
        DbCommand cmd = db.GetCommand(query);
        db.AddParameter(cmd, "id", DbTypes.Types.String).Value = studentId;
        db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = organizationId;
        using DbDataReader reader = await db.Execute(cmd);
        if (!await reader.ReadAsync())
        {
            throw new AppException(AppException.ErrorCodes.BadRequest,
                "Student does not belong to this organization.");
        }
    }

    public static async Task EnsureEnrollmentInOrganizationAsync(
        IDb db, string enrollmentId, string organizationId, string? studentId = null)
    {
        const string query = @"
            SELECT student_id, organization_id
            FROM student_enrollments
            WHERE id = @id AND is_active = true
            LIMIT 1";
        DbCommand cmd = db.GetCommand(query);
        db.AddParameter(cmd, "id", DbTypes.Types.String).Value = enrollmentId;
        using DbDataReader reader = await db.Execute(cmd);
        if (!await reader.ReadAsync())
        {
            throw new AppException(AppException.ErrorCodes.BadRequest, "Enrollment not found.");
        }

        var rowOrg = reader["organization_id"]?.ToString()?.Trim() ?? "";
        ExamTenantGuard.EnsureSameOrganization(organizationId, rowOrg, "Enrollment");

        if (!string.IsNullOrWhiteSpace(studentId))
        {
            var rowStudent = reader["student_id"]?.ToString()?.Trim() ?? "";
            if (!string.Equals(rowStudent, studentId.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                throw new AppException(AppException.ErrorCodes.BadRequest,
                    "Enrollment does not belong to this student.");
            }
        }
    }

    public static async Task EnsureClassInOrganizationAsync(IDb db, string classId, string organizationId)
    {
        if (string.IsNullOrWhiteSpace(classId))
            return;

        const string query = @"
            SELECT organization_id FROM classes
            WHERE id = @class_id AND is_active = true
            LIMIT 1";
        DbCommand cmd = db.GetCommand(query);
        db.AddParameter(cmd, "class_id", DbTypes.Types.String).Value = classId.Trim();
        using DbDataReader reader = await db.Execute(cmd);
        if (!await reader.ReadAsync())
        {
            throw new AppException(AppException.ErrorCodes.BadRequest, "Class not found.");
        }

        var rowOrg = reader["organization_id"]?.ToString()?.Trim() ?? "";
        ExamTenantGuard.EnsureSameOrganization(organizationId, rowOrg, "Class");
    }

    public static async Task AcquireStudentLifecycleLockAsync(IDb db, string organizationId, string studentId)
    {
        const string sql = "SELECT pg_advisory_xact_lock(hashtext(@organization_id), hashtext(@student_id))";
        DbCommand cmd = db.GetCommand(sql);
        db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = organizationId;
        db.AddParameter(cmd, "student_id", DbTypes.Types.String).Value = studentId;
        await db.ExecuteNonQuery(cmd);
    }
}
