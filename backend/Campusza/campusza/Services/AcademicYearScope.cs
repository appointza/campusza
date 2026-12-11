using Campusza.Utils;

namespace Campusza.Services.Campusza;

/// <summary>
/// School activity is stored against an academic year the same way it is stored against an organization.
/// People, rooms, subjects, and reference lists stay organization-level.
/// </summary>
public static class AcademicYearScope
{
    public static string Require(params string?[] candidates)
    {
        foreach (var candidate in candidates)
        {
            var value = candidate?.Trim();
            if (!string.IsNullOrWhiteSpace(value))
                return value;
        }

        throw new AppException(
            AppException.ErrorCodes.BadRequest,
            "Academic year is required.");
    }

    /// <summary>
    /// Matches a stored year whether it is the reference id, the display name, or the code.
    /// </summary>
    public static string MatchSql(string column, bool includeBlank = false)
    {
        var blank = includeBlank ? column + " = '' OR " : "";
        // "2026-2027" and "2026-27" are the same year: compare a normalised short form too.
        return "(" + blank + column + " = @academic_year OR " +
            Normalized(column) + " = " + Normalized("@academic_year") + " OR EXISTS (" +
            "SELECT 1 FROM reference_values rv " +
            "WHERE rv.category = 'academic_year' AND rv.is_active = true " +
            "AND (rv.id::text = @academic_year OR LOWER(TRIM(rv.name)) = LOWER(TRIM(@academic_year)) OR LOWER(TRIM(COALESCE(rv.code, ''))) = LOWER(TRIM(@academic_year))) " +
            "AND (" + column + " = rv.id::text OR LOWER(TRIM(" + column + ")) = LOWER(TRIM(rv.name)) " +
            "OR (COALESCE(rv.code, '') <> '' AND LOWER(TRIM(" + column + ")) = LOWER(TRIM(rv.code))))))";
    }

    /// <summary>SQL expression turning '2026-2027' / '2026-27' / '2026/27' into '2026-27'; other values just lower-cased.</summary>
    private static string Normalized(string expr) =>
        "regexp_replace(LOWER(TRIM(COALESCE(" + expr + ", ''))), '^([0-9]{4})[[:space:]]*[-/_][[:space:]]*(?:[0-9]{2})?([0-9]{2})$', '\\1-\\2')";

    /// <summary>C# counterpart of the SQL normalisation, for in-memory comparisons.</summary>
    public static string Normalize(string? value)
    {
        var raw = (value ?? "").Trim().ToLowerInvariant();
        var m = System.Text.RegularExpressions.Regex.Match(raw, @"^(\d{4})\s*[-/_–]\s*(?:\d{2})?(\d{2})$");
        return m.Success ? m.Groups[1].Value + "-" + m.Groups[2].Value : raw;
    }

    public static void Apply(IQueryBuilder queryBuilder, string column, string? year, bool includeBlank = false)
    {
        if (string.IsNullOrWhiteSpace(year)) return;
        queryBuilder.AddParameter(MatchSql(column, includeBlank), "academic_year", year.Trim(), DbTypes.Types.String);
    }
}
