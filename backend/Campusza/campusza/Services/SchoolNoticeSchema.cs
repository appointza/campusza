using Campusza.Utils;

namespace Campusza.Services.Campusza
{
    /// <summary>
    /// Schema checks for school_notices so notice writes keep working before
    /// 20261211_widen_school_notices_audience_parent.sql has been run.
    /// </summary>
    internal static class SchoolNoticeSchema
    {
        /// <summary>
        /// True when the audience CHECK constraint accepts 'parent' (or there is no such constraint).
        /// Older databases only allow 'all', 'staff' and 'student'.
        /// </summary>
        public static async Task<bool> ParentAudienceAllowedAsync(IDb db)
        {
            try
            {
                var cmd = db.GetCommand(@"
                    SELECT pg_get_constraintdef(c.oid) AS def
                    FROM pg_constraint c
                    JOIN pg_class t ON t.oid = c.conrelid
                    WHERE t.relname = 'school_notices' AND c.contype = 'c'
                      AND pg_get_constraintdef(c.oid) ILIKE '%audience%'");
                using var reader = await db.Execute(cmd);
                var any = false;
                while (await reader.ReadAsync())
                {
                    any = true;
                    var def = reader["def"]?.ToString() ?? "";
                    if (def.Contains("'parent'", StringComparison.OrdinalIgnoreCase))
                        return true;
                }
                return !any;
            }
            catch (Exception)
            {
                return false;
            }
        }
    }
}
