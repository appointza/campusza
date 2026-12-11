using Campusza.Utils;

namespace Campusza.Services.Campusza
{
    public sealed class FeeCaller
    {
        public string userId { get; set; } = "";
        public string email { get; set; } = "";
        public string role { get; set; } = "";
        public string profileId { get; set; } = "";

        public bool IsAdmin => ExamMarkAccess.IsAdminRole(role);
        public bool IsStudent => string.Equals(role, "student", StringComparison.OrdinalIgnoreCase);
        public bool IsParent => string.Equals(role, "parent", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Caller checks for the fee endpoints. The app has no server session, so the signed-in user is the
    /// email the frontend stamps on every request. It must belong to an active user of the organisation
    /// the request is for. Fee management needs an admin role; a receipt can also be read by the
    /// student it belongs to and by a guardian linked to that student.
    /// </summary>
    public static class FeeAccess
    {
        public const string SignInRequired = "Sign in to use fees.";
        public const string AdminOnly = "Only school administrators can manage fees.";
        public const string NotYourReceipt = "You are not authorized to view this receipt.";

        public static async Task<FeeCaller> RequireUserAsync(IDb db, string orgId, string? email)
        {
            var trimmed = (email ?? "").Trim();
            if (string.IsNullOrWhiteSpace(trimmed))
                throw new AppException(AppException.ErrorCodes.BadRequest, SignInRequired);
            if (string.IsNullOrWhiteSpace(orgId))
                throw new AppException(AppException.ErrorCodes.BadRequest, SignInRequired);

            var cmd = db.GetCommand(@"
                SELECT id, email, role, profile_id
                FROM users
                WHERE lower(email) = lower(@email)
                  AND organization_id = @organization_id
                  AND is_active = true
                LIMIT 1");
            db.AddParameter(cmd, "email", DbTypes.Types.String).Value = trimmed;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync())
                throw new AppException(AppException.ErrorCodes.BadRequest, SignInRequired);
            return new FeeCaller
            {
                userId = reader["id"]?.ToString() ?? "",
                email = reader["email"]?.ToString()?.Trim() ?? trimmed,
                role = (reader["role"]?.ToString() ?? "").Trim().ToLowerInvariant(),
                profileId = reader["profile_id"]?.ToString()?.Trim() ?? "",
            };
        }

        public static async Task<FeeCaller> RequireAdminAsync(IDb db, string orgId, string? email)
        {
            var caller = await RequireUserAsync(db, orgId, email);
            if (!caller.IsAdmin)
                throw new AppException(AppException.ErrorCodes.BadRequest, AdminOnly);
            return caller;
        }

        /// <summary>Same as RequireAdminAsync, on its own short connection (for callers that open the database later).</summary>
        public static async Task<FeeCaller> RequireAdminAsync(IDbProvider dbprovider, string orgId, string? email)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            return await RequireAdminAsync(db, orgId, email);
        }

        /// <summary>Admins read any receipt of the organisation; a student only their own; a guardian only a linked child's.</summary>
        public static async Task RequireReceiptReaderAsync(IDb db, string orgId, FeeCaller caller, string receiptStudentId)
        {
            if (caller.IsAdmin)
                return;

            if (caller.IsStudent)
            {
                if (!string.IsNullOrWhiteSpace(caller.profileId)
                    && string.Equals(caller.profileId, receiptStudentId, StringComparison.OrdinalIgnoreCase))
                    return;
                throw new AppException(AppException.ErrorCodes.BadRequest, NotYourReceipt);
            }

            if (caller.IsParent)
            {
                if (!string.IsNullOrWhiteSpace(caller.profileId)
                    && string.Equals(caller.profileId, receiptStudentId, StringComparison.OrdinalIgnoreCase))
                    return;
                if (await HasActiveLinkAsync(db, orgId, caller, receiptStudentId))
                    return;
            }

            throw new AppException(AppException.ErrorCodes.BadRequest, NotYourReceipt);
        }

        private static async Task<bool> HasActiveLinkAsync(IDb db, string orgId, FeeCaller caller, string studentId)
        {
            // The link table has used two column layouts over time; accept either and treat any error as "no link".
            var queries = new[]
            {
                @"SELECT 1 FROM parent_student_links
                  WHERE organization_id = @organization_id AND student_id = @student_id
                    AND lower(parent_email) = lower(@email) AND is_active = true LIMIT 1",
                @"SELECT 1 FROM parent_student_links
                  WHERE organization_id = @organization_id AND student_id = @student_id
                    AND parent_user_id = @user_id AND lower(status) = 'active' LIMIT 1",
            };
            foreach (var sql in queries)
            {
                try
                {
                    var cmd = db.GetCommand(sql);
                    db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
                    db.AddParameter(cmd, "student_id", DbTypes.Types.String).Value = studentId;
                    if (sql.Contains("@email"))
                        db.AddParameter(cmd, "email", DbTypes.Types.String).Value = caller.email;
                    else
                        db.AddParameter(cmd, "user_id", DbTypes.Types.String).Value = caller.userId;
                    using var reader = await db.Execute(cmd);
                    if (await reader.ReadAsync())
                        return true;
                }
                catch
                {
                    // table or column missing on this database
                }
            }
            return false;
        }
    }
}
