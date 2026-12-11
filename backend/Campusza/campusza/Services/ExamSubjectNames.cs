using Campusza.Utils;

namespace Campusza.Services.Campusza
{
    /// <summary>
    /// Turns exam-session subject ids into names. School subjects are reference values; college
    /// subjects live in course_subjects. Never returns a raw id: unknown subjects show as "Exam".
    /// </summary>
    public static class ExamSubjectNames
    {
        public const string UnknownSubjectLabel = "Exam";

        public static bool LooksLikeId(string? value)
        {
            var v = (value ?? "").Trim();
            return Guid.TryParse(v, out _) || (v.Length > 0 && v.All(char.IsDigit));
        }

        /// <param name="refNameById">subject reference values (id -> name) already loaded by the caller.</param>
        public static async Task<Dictionary<string, string>> ResolveAsync(
            IDb db,
            string orgId,
            IReadOnlyDictionary<string, string> refNameById,
            IEnumerable<string?> subjectIds)
        {
            var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            var missing = new List<string>();
            foreach (var raw in subjectIds)
            {
                var id = (raw ?? "").Trim();
                if (id.Length == 0 || result.ContainsKey(id) || missing.Contains(id, StringComparer.OrdinalIgnoreCase)) continue;
                if (refNameById.TryGetValue(id, out var name) && !string.IsNullOrWhiteSpace(name))
                    result[id] = name;
                else if (!LooksLikeId(id))
                    result[id] = id; // legacy rows store the subject name itself
                else
                    missing.Add(id);
            }

            if (missing.Count > 0)
            {
                var placeholders = string.Join(", ", missing.Select((_, i) => $"@sid{i}"));
                var cmd = db.GetCommand($@"
                    SELECT id, subject_name
                    FROM course_subjects
                    WHERE organization_id = @organization_id
                      AND id IN ({placeholders})");
                db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
                for (var i = 0; i < missing.Count; i++)
                    db.AddParameter(cmd, $"sid{i}", DbTypes.Types.String).Value = missing[i];
                try
                {
                    using var reader = await db.Execute(cmd);
                    while (await reader.ReadAsync())
                    {
                        var id = reader["id"]?.ToString() ?? "";
                        var name = reader["subject_name"]?.ToString() ?? "";
                        if (!string.IsNullOrWhiteSpace(id) && !string.IsNullOrWhiteSpace(name))
                            result[id] = name;
                    }
                }
                catch (Npgsql.PostgresException)
                {
                    // course_subjects may not exist on a school-only database; fall back below.
                }
            }

            foreach (var id in missing)
                if (!result.ContainsKey(id))
                    result[id] = UnknownSubjectLabel;
            return result;
        }
    }
}
