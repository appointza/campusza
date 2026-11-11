using Campusza.Utils;

namespace Campusza.Services.Campusza
{
    /// <summary>
    /// Rules for student self-service read APIs (homework, timetable). Parents must use GetParent* APIs.
    /// </summary>
    public static class StudentPortalAccessRules
    {
        public const string ParentMustUseParentPortalMessage =
            "Use the parent portal to view linked children.";

        public const string StudentSelfOnlyMessage =
            "Students may only view their own data.";

        public const string EmailRequiredMessage =
            "Sign-in email is required.";

        public static void Enforce(string? role, string? profileId, string studentId)
        {
            var normalizedRole = role?.Trim() ?? "";
            var sid = studentId?.Trim() ?? "";
            if (string.IsNullOrWhiteSpace(sid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Student ID is required.");

            if (string.Equals(normalizedRole, "parent", StringComparison.OrdinalIgnoreCase))
                throw new AppException(AppException.ErrorCodes.BadRequest, ParentMustUseParentPortalMessage);

            if (ExamMarkAccess.IsAdminRole(normalizedRole))
                return;

            if (string.Equals(normalizedRole, "student", StringComparison.OrdinalIgnoreCase))
            {
                var profile = profileId?.Trim() ?? "";
                if (string.IsNullOrWhiteSpace(profile)
                    || !string.Equals(profile, sid, StringComparison.OrdinalIgnoreCase))
                {
                    throw new AppException(AppException.ErrorCodes.BadRequest, StudentSelfOnlyMessage);
                }

                return;
            }

            throw new AppException(AppException.ErrorCodes.BadRequest, "Not authorized for student portal data.");
        }
    }
}
