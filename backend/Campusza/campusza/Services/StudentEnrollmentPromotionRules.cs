using Campusza.Models.Campusza;

namespace Campusza.Services.Campusza;

/// <summary>Matching rules for bulk promote source selection (unit-testable).</summary>
public static class StudentEnrollmentPromotionRules
{
    public static bool SectionMatches(string? stored, string? requested)
    {
        if (string.IsNullOrWhiteSpace(requested))
            return true;
        return string.Equals((stored ?? "").Trim(), (requested ?? "").Trim(), StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>Compares stored enrollment year with resolved reference label and raw request.</summary>
    public static bool AcademicYearValuesMatch(string? storedYear, string? resolvedRequested, string? rawRequested)
    {
        if (string.IsNullOrWhiteSpace(rawRequested))
            return true;

        var stored = (storedYear ?? "").Trim();
        if (string.IsNullOrEmpty(stored))
            return false;

        if (string.Equals(stored, (resolvedRequested ?? "").Trim(), StringComparison.OrdinalIgnoreCase))
            return true;
        if (string.Equals(stored, (rawRequested ?? "").Trim(), StringComparison.OrdinalIgnoreCase))
            return true;

        return false;
    }

  /// <summary>Also accepts when resolved stored and resolved request labels match (after DB resolution).</summary>
    public static bool AcademicYearValuesMatch(
        string? storedYear,
        string? resolvedStored,
        string? resolvedRequested,
        string? rawRequested)
    {
        if (AcademicYearValuesMatch(storedYear, resolvedRequested, rawRequested))
            return true;

        if (string.IsNullOrWhiteSpace(rawRequested))
            return true;

        return string.Equals(
            (resolvedStored ?? "").Trim(),
            (resolvedRequested ?? "").Trim(),
            StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsActiveCurrentEnrollment(StudentEnrollment enrollment)
    {
        return enrollment.isactive
               && enrollment.iscurrent
               && string.Equals(enrollment.status, "current", StringComparison.OrdinalIgnoreCase);
    }

    public static bool MatchesSourceEnrollment(
        StudentEnrollment enrollment,
        string organizationId,
        string fromClassId,
        string? resolvedFromAcademicYear,
        string? rawFromAcademicYear,
        string? resolvedStoredAcademicYear,
        string? fromSection)
    {
        if (string.IsNullOrWhiteSpace(organizationId)
            || string.IsNullOrWhiteSpace(fromClassId)
            || string.IsNullOrWhiteSpace(enrollment.studentid))
            return false;

        if (!string.Equals(enrollment.organizationid, organizationId, StringComparison.OrdinalIgnoreCase))
            return false;
        if (!string.Equals(enrollment.classid, fromClassId, StringComparison.OrdinalIgnoreCase))
            return false;
        if (!IsActiveCurrentEnrollment(enrollment))
            return false;
        if (!AcademicYearValuesMatch(
                enrollment.academicyear,
                resolvedStoredAcademicYear,
                resolvedFromAcademicYear,
                rawFromAcademicYear))
            return false;
        if (!SectionMatches(enrollment.section, fromSection))
            return false;

        return true;
    }
}
