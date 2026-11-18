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
        return "(" + blank + column + " = @academic_year OR EXISTS (" +
            "SELECT 1 FROM reference_values rv " +
            "WHERE rv.category = 'academic_year' AND rv.is_active = true " +
            "AND (rv.id::text = @academic_year OR LOWER(TRIM(rv.name)) = LOWER(TRIM(@academic_year)) OR LOWER(TRIM(COALESCE(rv.code, ''))) = LOWER(TRIM(@academic_year))) " +
            "AND (" + column + " = rv.id::text OR LOWER(TRIM(" + column + ")) = LOWER(TRIM(rv.name)) " +
            "OR (COALESCE(rv.code, '') <> '' AND LOWER(TRIM(" + column + ")) = LOWER(TRIM(rv.code))))))";
    }

    public static void Apply(IQueryBuilder queryBuilder, string column, string? year, bool includeBlank = false)
    {
        if (string.IsNullOrWhiteSpace(year)) return;
        queryBuilder.AddParameter(MatchSql(column, includeBlank), "academic_year", year.Trim(), DbTypes.Types.String);
    }
}
