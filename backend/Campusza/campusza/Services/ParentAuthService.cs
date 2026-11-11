using Campusza.Models.Campusza;
using Campusza.Utils;

namespace Campusza.Services.Campusza
{
    public class ParentAuthService
    {
        private readonly IDbProvider dbprovider;
        private readonly CustomCryptography cryptography;
        private readonly AuthenticationService authenticationService;
        private readonly ParentAccessGuard parentAccessGuard;

        public ParentAuthService(
            IDbProvider dbprovider,
            CustomCryptography cryptography,
            AuthenticationService authenticationService,
            ParentAccessGuard parentAccessGuard)
        {
            this.dbprovider = dbprovider;
            this.cryptography = cryptography;
            this.authenticationService = authenticationService;
            this.parentAccessGuard = parentAccessGuard;
        }

        public static string? ValidateParentEmail(string? email)
        {
            var trimmed = email?.Trim() ?? "";
            if (trimmed.Length < 5 || !trimmed.Contains('@'))
                return "A valid parent email is required.";
            return null;
        }

        public async Task<ParentCreateAccountRes> CreateParentAccountAsync(ParentCreateAccountReq req)
        {
            var emailError = ValidateParentEmail(req.email);
            if (emailError != null)
                throw new AppException(AppException.ErrorCodes.BadRequest, emailError);

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await db.BeginTransaction();
            try
            {
                var actor = await parentAccessGuard.RequireManagementApiAsync(db, req.actoremail, req.organizationid);
                var orgId = actor.organizationId;
                var email = req.email.Trim();
                var displayName = string.IsNullOrWhiteSpace(req.displayname) ? email.Split('@')[0] : req.displayname.Trim();

                if (await EmailExistsAsync(db, email))
                    throw new AppException(AppException.ErrorCodes.BadRequest, "A user with this email already exists.");

                var userId = Guid.NewGuid().ToString();
                var unusableSecret = Guid.NewGuid().ToString("N");
                var username = BuildUsername(displayName, email);
                var mobile = StudentUserService.NormalizeMobile(req.mobile ?? "");

                const string insert = @"
                    INSERT INTO users (
                        id, email, username, password_hash,
                        role, status, organization_id, profile_id,
                        mobile, last_login_at, last_login_ip,
                        email_verified, email_verified_at, two_factor_enabled,
                        password_setup_required,
                        is_active, created_at, updated_at, created_by
                    )
                    VALUES (
                        @id, @email, @username, @password_hash,
                        'parent', 'active', @organization_id, @profile_id,
                        @mobile, NULL, '',
                        false, NULL, false,
                        true,
                        true, @created_at, @updated_at, @created_by
                    )";

                var now = DateTime.UtcNow;
                var cmd = db.GetCommand(insert);
                db.AddParameter(cmd, "id", DbTypes.Types.String).Value = userId;
                db.AddParameter(cmd, "email", DbTypes.Types.String).Value = email;
                db.AddParameter(cmd, "username", DbTypes.Types.String).Value = username;
                db.AddParameter(cmd, "password_hash", DbTypes.Types.String).Value = cryptography.CalculateSHA256Hash(unusableSecret);
                db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
                db.AddParameter(cmd, "profile_id", DbTypes.Types.String).Value = userId;
                db.AddParameter(cmd, "mobile", DbTypes.Types.String).Value = string.IsNullOrWhiteSpace(mobile) ? DBNull.Value : mobile;
                db.AddParameter(cmd, "created_at", DbTypes.Types.DateTime).Value = now;
                db.AddParameter(cmd, "updated_at", DbTypes.Types.DateTime).Value = now;
                db.AddParameter(cmd, "created_by", DbTypes.Types.String).Value = actor.email;
                await db.ExecuteNonQuery(cmd);

                await authenticationService.IssueInitialSetupForUserAsync(db, userId, email, orgId, displayName);

                await db.CommitTransaction();
                return new ParentCreateAccountRes
                {
                    parentuserid = userId,
                    email = email,
                    setupemailsent = true,
                };
            }
            catch
            {
                await db.RollbackTransaction();
                throw;
            }
        }

        private static string BuildUsername(string displayName, string email)
        {
            var fromName = displayName.Trim().Replace(' ', '.').ToLowerInvariant();
            if (fromName.Length >= 3)
                return fromName;
            return email.Split('@')[0].ToLowerInvariant();
        }

        private static async Task<bool> EmailExistsAsync(IDb db, string email)
        {
            const string sql = @"SELECT 1 FROM users WHERE lower(email) = lower(@email) LIMIT 1";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "email", DbTypes.Types.String).Value = email;
            using var reader = await db.Execute(cmd);
            return await reader.ReadAsync();
        }
    }
}
