using Campusza.Models.Campusza;
using Campusza.Utils;

namespace Campusza.Services.Campusza
{
    public sealed class ParentCallerContext
    {
        public string userId { get; set; } = "";
        public string organizationId { get; set; } = "";
        public string email { get; set; } = "";
        public string role { get; set; } = "";
        /// <summary>When role is student, the linked students.id for family (parent) portal self-access.</summary>
        public string profileId { get; set; } = "";
    }

    public sealed class ManagementCallerContext
    {
        public string organizationId { get; set; } = "";
        public string email { get; set; } = "";
        public bool isAdmin { get; set; }
        public bool isStaff { get; set; }
    }

    public sealed class StudentCallerContext
    {
        public string studentId { get; set; } = "";
        public string organizationId { get; set; } = "";
        public string email { get; set; } = "";
    }

    /// <summary>
    /// Server-side parent identity and link enforcement. Never trust client-supplied user ids.
    /// </summary>
    public class ParentAccessGuard
    {
        private readonly OrganizationIdResolver organizationIdResolver;

        public ParentAccessGuard(OrganizationIdResolver organizationIdResolver)
        {
            this.organizationIdResolver = organizationIdResolver;
        }

        public static bool IsActiveLinkStatus(string? status) =>
            string.Equals(status?.Trim(), "active", StringComparison.OrdinalIgnoreCase);

        public static bool IsFamilyPortalRole(string? role) =>
            string.Equals(role, "parent", StringComparison.OrdinalIgnoreCase)
            || string.Equals(role, "student", StringComparison.OrdinalIgnoreCase);

        public async Task<ParentCallerContext> RequireParentApiAsync(IDb db, string? email, string? clientOrganizationId)
        {
            var orgId = await organizationIdResolver.RequireAsync(clientOrganizationId, email ?? "");
            var ctx = await LoadUserContextAsync(db, email, orgId);
            if (!IsFamilyPortalRole(ctx.role))
            {
                throw new AppException(AppException.ErrorCodes.BadRequest,
                    "Student or parent sign-in is required for this action.");
            }

            if (!string.Equals(ctx.organizationId, orgId, StringComparison.OrdinalIgnoreCase))
                throw new AppException(AppException.ErrorCodes.BadRequest, "User does not belong to this organization.");

            return new ParentCallerContext
            {
                userId = ctx.userId,
                organizationId = orgId,
                email = ctx.email,
                role = ctx.role,
                profileId = ctx.profileId,
            };
        }

        public async Task<ManagementCallerContext> RequireManagementApiAsync(IDb db, string? email, string? clientOrganizationId)
        {
            var orgId = await organizationIdResolver.RequireAsync(clientOrganizationId, email ?? "");
            var ctx = await LoadUserContextAsync(db, email, orgId);
            var isAdmin = ExamMarkAccess.IsAdminRole(ctx.role);
            var isStaff = string.Equals(ctx.role, "staff", StringComparison.OrdinalIgnoreCase);
            if (!isAdmin && !isStaff)
            {
                throw new AppException(AppException.ErrorCodes.BadRequest,
                    "Only school staff can manage parent accounts and links.");
            }

            return new ManagementCallerContext
            {
                organizationId = orgId,
                email = ctx.email,
                isAdmin = isAdmin,
                isStaff = isStaff,
            };
        }

        /// <summary>
        /// Validates requested student belongs to org and is linked to the resolved parent user.
        /// </summary>
        public async Task<string> RequireLinkedStudentAsync(
            IDb db,
            ParentCallerContext parent,
            string? requestedStudentId)
        {
            if (string.IsNullOrWhiteSpace(requestedStudentId))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Select a linked child.");

            var studentId = requestedStudentId.Trim();

            const string studentSql = @"
                SELECT id FROM students
                WHERE id = @student_id AND organization_id = @organization_id
                LIMIT 1";
            var studentCmd = db.GetCommand(studentSql);
            db.AddParameter(studentCmd, "student_id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(studentCmd, "organization_id", DbTypes.Types.String).Value = parent.organizationId;
            using (var reader = await db.Execute(studentCmd))
            {
                if (!await reader.ReadAsync())
                    throw new AppException(AppException.ErrorCodes.BadRequest, "Student not found.");
            }

            const string linkSql = @"
                SELECT id FROM parent_student_links
                WHERE organization_id = @organization_id
                  AND parent_user_id = @parent_user_id
                  AND student_id = @student_id
                  AND lower(status) = 'active'
                LIMIT 1";
            var linkCmd = db.GetCommand(linkSql);
            db.AddParameter(linkCmd, "organization_id", DbTypes.Types.String).Value = parent.organizationId;
            db.AddParameter(linkCmd, "parent_user_id", DbTypes.Types.String).Value = parent.userId;
            db.AddParameter(linkCmd, "student_id", DbTypes.Types.String).Value = studentId;
            if (string.Equals(parent.role, "student", StringComparison.OrdinalIgnoreCase))
            {
                var selfId = parent.profileId?.Trim() ?? "";
                if (string.IsNullOrWhiteSpace(selfId)
                    || !string.Equals(selfId, studentId, StringComparison.OrdinalIgnoreCase))
                {
                    throw new AppException(AppException.ErrorCodes.BadRequest, "You are not authorized for this student.");
                }

                return studentId;
            }

            using (var linkReader = await db.Execute(linkCmd))
            {
                if (!await linkReader.ReadAsync())
                    throw new AppException(AppException.ErrorCodes.BadRequest, "You are not authorized for this student.");
            }

            return studentId;
        }

        public async Task<string?> TryResolveDefaultLinkedStudentAsync(IDb db, ParentCallerContext parent)
        {
            if (string.Equals(parent.role, "student", StringComparison.OrdinalIgnoreCase))
            {
                var selfId = parent.profileId?.Trim();
                return string.IsNullOrWhiteSpace(selfId) ? null : selfId;
            }

            const string sql = @"
                SELECT student_id
                FROM parent_student_links
                WHERE organization_id = @organization_id
                  AND parent_user_id = @parent_user_id
                  AND lower(status) = 'active'
                ORDER BY is_primary DESC, linked_at ASC
                LIMIT 1";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = parent.organizationId;
            db.AddParameter(cmd, "parent_user_id", DbTypes.Types.String).Value = parent.userId;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync())
                return null;
            return reader["student_id"]?.ToString()?.Trim();
        }

        private sealed class UserRow
        {
            public string userId { get; set; } = "";
            public string organizationId { get; set; } = "";
            public string email { get; set; } = "";
            public string role { get; set; } = "";
            public string profileId { get; set; } = "";
        }

        /// <summary>
        /// Blocks parents (must use GetParent* APIs) and enforces student self-access on GetStudent* read endpoints.
        /// </summary>
        public async Task EnforceStudentSelfServiceReadAsync(
            IDb db,
            string? email,
            string orgId,
            string studentId)
        {
            var trimmed = email?.Trim() ?? "";
            if (string.IsNullOrWhiteSpace(trimmed))
                throw new AppException(AppException.ErrorCodes.BadRequest, StudentPortalAccessRules.EmailRequiredMessage);

            var ctx = await LoadUserContextAsync(db, trimmed, orgId);
            StudentPortalAccessRules.Enforce(ctx.role, ctx.profileId, studentId);
        }

        /// <summary>Resolves authenticated student from email + org; never trusts client student id over profile_id.</summary>
        public async Task<StudentCallerContext> RequireStudentPortalAsync(
            IDb db,
            string? email,
            string? clientOrganizationId,
            string? requestedStudentId)
        {
            var orgId = await organizationIdResolver.RequireAsync(clientOrganizationId, email ?? "");
            var trimmed = email?.Trim() ?? "";
            if (string.IsNullOrWhiteSpace(trimmed))
                throw new AppException(AppException.ErrorCodes.BadRequest, StudentPortalAccessRules.EmailRequiredMessage);

            var ctx = await LoadUserContextAsync(db, trimmed, orgId);
            if (!string.Equals(ctx.role, "student", StringComparison.OrdinalIgnoreCase))
            {
                throw new AppException(AppException.ErrorCodes.BadRequest,
                    "Student sign-in is required for this action.");
            }

            var studentId = ctx.profileId?.Trim() ?? "";
            if (string.IsNullOrWhiteSpace(studentId))
            {
                throw new AppException(AppException.ErrorCodes.BadRequest,
                    "Student profile is not linked to this account.");
            }

            if (!string.IsNullOrWhiteSpace(requestedStudentId)
                && !string.Equals(requestedStudentId.Trim(), studentId, StringComparison.OrdinalIgnoreCase))
            {
                throw new AppException(AppException.ErrorCodes.BadRequest,
                    StudentPortalAccessRules.StudentSelfOnlyMessage);
            }

            return new StudentCallerContext
            {
                studentId = studentId,
                organizationId = orgId,
                email = ctx.email,
            };
        }

        private static async Task<UserRow> LoadUserContextAsync(IDb db, string? email, string orgId)
        {
            var trimmed = email?.Trim() ?? "";
            if (string.IsNullOrWhiteSpace(trimmed))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Sign in email is required.");

            const string sql = @"
                SELECT id, organization_id, email, role, status, is_active, profile_id
                FROM users
                WHERE lower(email) = lower(@email)
                  AND organization_id = @organization_id
                LIMIT 1";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "email", DbTypes.Types.String).Value = trimmed;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync())
                throw new AppException(AppException.ErrorCodes.BadRequest, "User not found for this organization.");

            var status = reader["status"]?.ToString() ?? "";
            var isActive = reader["is_active"] != DBNull.Value && Convert.ToBoolean(reader["is_active"]);
            if (!isActive || !string.Equals(status, "active", StringComparison.OrdinalIgnoreCase))
                throw new AppException(AppException.ErrorCodes.BadRequest, "User account is not active.");

            return new UserRow
            {
                userId = reader["id"]?.ToString() ?? "",
                organizationId = reader["organization_id"]?.ToString() ?? "",
                email = reader["email"]?.ToString()?.Trim() ?? trimmed,
                role = reader["role"]?.ToString()?.Trim() ?? "",
                profileId = reader["profile_id"]?.ToString()?.Trim() ?? "",
            };
        }
    }
}
