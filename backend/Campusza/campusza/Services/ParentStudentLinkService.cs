using Campusza.Models.Campusza;
using Campusza.Utils;
using System.Globalization;

namespace Campusza.Services.Campusza
{
    public class ParentStudentLinkService
    {
        private readonly IDbProvider dbprovider;
        private readonly ParentAccessGuard parentAccessGuard;
        private readonly StudentEnrollmentService studentEnrollmentService;

        public ParentStudentLinkService(
            IDbProvider dbprovider,
            ParentAccessGuard parentAccessGuard,
            StudentEnrollmentService studentEnrollmentService)
        {
            this.dbprovider = dbprovider;
            this.parentAccessGuard = parentAccessGuard;
            this.studentEnrollmentService = studentEnrollmentService;
        }

        public async Task<ParentStudentLinkRow> SaveLinkAsync(ParentStudentLinkSaveReq req)
        {
            if (string.IsNullOrWhiteSpace(req.studentid) || string.IsNullOrWhiteSpace(req.parentuserid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Parent user and student are required.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await db.BeginTransaction();
            try
            {
                var actor = await parentAccessGuard.RequireManagementApiAsync(db, req.actoremail, req.organizationid);
                var orgId = actor.organizationId;
                await EnsureParentUserAsync(db, orgId, req.parentuserid.Trim());
                await EnsureStudentAsync(db, orgId, req.studentid.Trim());

                var relationship = NormalizeRelationship(req.relationship);
                var linkId = Guid.NewGuid().ToString();
                var now = DateTime.UtcNow;

                const string upsert = @"
                    INSERT INTO parent_student_links (
                        id, organization_id, parent_user_id, student_id,
                        relationship, is_primary, status,
                        linked_at, linked_by, created_at, updated_at
                    )
                    VALUES (
                        @id, @organization_id, @parent_user_id, @student_id,
                        @relationship, @is_primary, 'active',
                        @linked_at, @linked_by, @created_at, @updated_at
                    )
                    ON CONFLICT (organization_id, parent_user_id, student_id)
                    DO UPDATE SET
                        relationship = EXCLUDED.relationship,
                        is_primary = EXCLUDED.is_primary,
                        status = 'active',
                        revoked_at = NULL,
                        revoked_by = '',
                        linked_at = EXCLUDED.linked_at,
                        linked_by = EXCLUDED.linked_by,
                        updated_at = EXCLUDED.updated_at
                    RETURNING id";

                var cmd = db.GetCommand(upsert);
                db.AddParameter(cmd, "id", DbTypes.Types.String).Value = linkId;
                db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
                db.AddParameter(cmd, "parent_user_id", DbTypes.Types.String).Value = req.parentuserid.Trim();
                db.AddParameter(cmd, "student_id", DbTypes.Types.String).Value = req.studentid.Trim();
                db.AddParameter(cmd, "relationship", DbTypes.Types.String).Value = relationship;
                db.AddParameter(cmd, "is_primary", DbTypes.Types.Boolean).Value = req.isprimary;
                db.AddParameter(cmd, "linked_at", DbTypes.Types.DateTime).Value = now;
                db.AddParameter(cmd, "linked_by", DbTypes.Types.String).Value = actor.email;
                db.AddParameter(cmd, "created_at", DbTypes.Types.DateTime).Value = now;
                db.AddParameter(cmd, "updated_at", DbTypes.Types.DateTime).Value = now;
                using (var reader = await db.Execute(cmd))
                {
                    if (await reader.ReadAsync())
                        linkId = reader["id"]?.ToString() ?? linkId;
                }

                await db.CommitTransaction();
                var rows = await SelectLinksForStudentInternalAsync(db, orgId, req.studentid.Trim());
                return rows.First(r => string.Equals(r.id, linkId, StringComparison.OrdinalIgnoreCase)
                    || string.Equals(r.parentuserid, req.parentuserid.Trim(), StringComparison.OrdinalIgnoreCase));
            }
            catch
            {
                await db.RollbackTransaction();
                throw;
            }
        }

        public async Task RevokeLinkAsync(ParentStudentLinkRevokeReq req)
        {
            if (string.IsNullOrWhiteSpace(req.linkid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Link id is required.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var actor = await parentAccessGuard.RequireManagementApiAsync(db, req.actoremail, req.organizationid);
            var orgId = actor.organizationId;
            var now = DateTime.UtcNow;

            const string sql = @"
                UPDATE parent_student_links
                SET status = 'revoked',
                    revoked_at = @revoked_at,
                    revoked_by = @revoked_by,
                    updated_at = @updated_at
                WHERE id = @id AND organization_id = @organization_id";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = req.linkid.Trim();
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "revoked_at", DbTypes.Types.DateTime).Value = now;
            db.AddParameter(cmd, "revoked_by", DbTypes.Types.String).Value = actor.email;
            db.AddParameter(cmd, "updated_at", DbTypes.Types.DateTime).Value = now;
            await db.ExecuteNonQuery(cmd);
        }

        public async Task<List<ParentStudentLinkRow>> SelectLinksForStudentAsync(ParentStudentLinkSelectReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var actor = await parentAccessGuard.RequireManagementApiAsync(db, req.actoremail, req.organizationid);
            if (string.IsNullOrWhiteSpace(req.studentid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Student id is required.");
            return await SelectLinksForStudentInternalAsync(db, actor.organizationId, req.studentid.Trim());
        }

        public async Task<ParentLinkedChildrenRes> GetLinkedChildrenForParentAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            var children = await LoadChildSummariesForFamilyCallerAsync(db, parent);
            return new ParentLinkedChildrenRes { children = children };
        }

        internal async Task<List<ParentChildSummary>> LoadChildSummariesForFamilyCallerAsync(IDb db, ParentCallerContext caller)
        {
            if (string.Equals(caller.role, "student", StringComparison.OrdinalIgnoreCase))
            {
                var studentId = caller.profileId?.Trim() ?? "";
                if (string.IsNullOrWhiteSpace(studentId))
                    return new List<ParentChildSummary>();
                var one = await BuildChildSummaryAsync(db, caller.organizationId, studentId, "student", isPrimary: true);
                return one == null ? new List<ParentChildSummary>() : new List<ParentChildSummary> { one };
            }

            return await LoadChildSummariesAsync(db, caller.organizationId, caller.userId);
        }

        private async Task<ParentChildSummary?> BuildChildSummaryAsync(
            IDb db,
            string orgId,
            string studentId,
            string relationship,
            bool isPrimary,
            string? firstName = null,
            string? lastName = null,
            string? fullName = null)
        {
            string first = firstName ?? "";
            string last = lastName ?? "";
            string full = fullName?.Trim() ?? "";

            if (string.IsNullOrWhiteSpace(first) && string.IsNullOrWhiteSpace(last) && string.IsNullOrWhiteSpace(full))
            {
                const string studentSql = @"
                    SELECT first_name, last_name, full_name
                    FROM students
                    WHERE id = @student_id AND organization_id = @organization_id
                    LIMIT 1";
                var studentCmd = db.GetCommand(studentSql);
                db.AddParameter(studentCmd, "student_id", DbTypes.Types.String).Value = studentId;
                db.AddParameter(studentCmd, "organization_id", DbTypes.Types.String).Value = orgId;
                using var studentReader = await db.Execute(studentCmd);
                if (!await studentReader.ReadAsync())
                    return null;
                first = studentReader["first_name"]?.ToString() ?? "";
                last = studentReader["last_name"]?.ToString() ?? "";
                full = studentReader["full_name"]?.ToString()?.Trim() ?? "";
            }

            var enrollments = await studentEnrollmentService.SelectWithProfileTransaction(db, new StudentEnrollmentSelectReq
            {
                organizationid = orgId,
                studentid = studentId,
                iscurrent = true,
            });
            var enrollment = enrollments.FirstOrDefault();
            var name = !string.IsNullOrWhiteSpace(full) ? full : $"{first} {last}".Trim();

            return new ParentChildSummary
            {
                studentid = studentId,
                studentname = name,
                classname = enrollment?.classname ?? "",
                grade = enrollment?.grade ?? "",
                section = enrollment?.section ?? "",
                isprimary = isPrimary,
                relationship = relationship,
            };
        }

        internal async Task<List<ParentChildSummary>> LoadChildSummariesAsync(IDb db, string orgId, string parentUserId)
        {
            const string sql = @"
                SELECT l.student_id, l.relationship, l.is_primary,
                       s.first_name, s.last_name, s.full_name
                FROM parent_student_links l
                INNER JOIN students s ON s.id = l.student_id AND s.organization_id = l.organization_id
                WHERE l.organization_id = @organization_id
                  AND l.parent_user_id = @parent_user_id
                  AND lower(l.status) = 'active'
                ORDER BY l.is_primary DESC, s.first_name, s.last_name";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "parent_user_id", DbTypes.Types.String).Value = parentUserId;
            using var reader = await db.Execute(cmd);

            var list = new List<ParentChildSummary>();
            while (await reader.ReadAsync())
            {
                var studentId = reader["student_id"]?.ToString() ?? "";
                var first = reader["first_name"]?.ToString() ?? "";
                var last = reader["last_name"]?.ToString() ?? "";
                var full = reader["full_name"]?.ToString()?.Trim() ?? "";
                var isPrimary = reader["is_primary"] != DBNull.Value && Convert.ToBoolean(reader["is_primary"]);
                var relationship = reader["relationship"]?.ToString() ?? "";
                var row = await BuildChildSummaryAsync(db, orgId, studentId, relationship, isPrimary, first, last, full);
                if (row != null)
                    list.Add(row);
            }

            return list;
        }

        private async Task<List<ParentStudentLinkRow>> SelectLinksForStudentInternalAsync(IDb db, string orgId, string studentId)
        {
            const string sql = @"
                SELECT l.id, l.parent_user_id, u.email, l.student_id, l.relationship,
                       l.is_primary, l.status, l.linked_at
                FROM parent_student_links l
                INNER JOIN users u ON u.id = l.parent_user_id
                WHERE l.organization_id = @organization_id
                  AND l.student_id = @student_id
                ORDER BY l.linked_at DESC";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "student_id", DbTypes.Types.String).Value = studentId;
            using var reader = await db.Execute(cmd);
            var rows = new List<ParentStudentLinkRow>();
            while (await reader.ReadAsync())
            {
                var linkedAt = reader["linked_at"] == DBNull.Value
                    ? ""
                    : Convert.ToDateTime(reader["linked_at"]).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                rows.Add(new ParentStudentLinkRow
                {
                    id = reader["id"]?.ToString() ?? "",
                    parentuserid = reader["parent_user_id"]?.ToString() ?? "",
                    parentemail = reader["email"]?.ToString() ?? "",
                    studentid = reader["student_id"]?.ToString() ?? "",
                    relationship = reader["relationship"]?.ToString() ?? "",
                    isprimary = reader["is_primary"] != DBNull.Value && Convert.ToBoolean(reader["is_primary"]),
                    status = reader["status"]?.ToString() ?? "",
                    linkedat = linkedAt,
                });
            }

            return rows;
        }

        private static async Task EnsureParentUserAsync(IDb db, string orgId, string parentUserId)
        {
            const string sql = @"
                SELECT id FROM users
                WHERE id = @id AND organization_id = @organization_id
                  AND lower(role) = 'parent' AND is_active = true
                LIMIT 1";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = parentUserId;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync())
                throw new AppException(AppException.ErrorCodes.BadRequest, "Parent user not found.");
        }

        private static async Task EnsureStudentAsync(IDb db, string orgId, string studentId)
        {
            const string sql = @"
                SELECT id FROM students WHERE id = @id AND organization_id = @organization_id LIMIT 1";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync())
                throw new AppException(AppException.ErrorCodes.BadRequest, "Student not found.");
        }

        private static string NormalizeRelationship(string? value)
        {
            var v = value?.Trim().ToLowerInvariant() ?? "guardian";
            return v switch
            {
                "father" or "mother" or "guardian" or "other" => v,
                _ => "guardian",
            };
        }
    }
}
