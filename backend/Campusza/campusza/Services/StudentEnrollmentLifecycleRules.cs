using Campusza.Models.Campusza;

namespace Campusza.Services.Campusza;

/// <summary>Student lifecycle labels and promotion history fields when no new enrollment is created.</summary>
public static class StudentEnrollmentLifecycleRules
{
    /// <summary>Student left the school but may return (re-admission); no current enrollment.</summary>
    public const string TransferOutStudentStatus = "transferred";

    /// <summary>Student is no longer active at the school.</summary>
    public const string LeftSchoolStudentStatus = "inactive";

    /// <summary>Enrolled and attending at the school (current placement).</summary>
    public const string ActiveStudentStatus = "active";

    /// <summary>Students who may return via re-admission (transfer out or left school).</summary>
    public static bool IsEligibleForReAdmission(string? studentStatus)
    {
        var status = (studentStatus ?? "").Trim().ToLowerInvariant();
        return status is TransferOutStudentStatus or LeftSchoolStudentStatus;
    }

    /// <summary>Maps PromoteStudents outcome to student_promotions.promotion_type (existing DB check values).</summary>
    public static string MapPromotionTypeFromOutcome(string outcome) => (outcome ?? "promote").ToLowerInvariant() switch
    {
        "repeat" => "retained",
        "transfer_out" => "transferred",
        "left_school" => "dropped",
        _ => "promoted",
    };

    public static bool OutcomeCreatesNewEnrollment(string outcome)
    {
        var o = (outcome ?? "promote").ToLowerInvariant();
        return o is "promote" or "repeat";
    }

    public static bool OutcomeRequiresClearedPlacement(string outcome)
    {
        var o = (outcome ?? "promote").ToLowerInvariant();
        return o is "transfer_out" or "left_school";
    }

    /// <summary>Target fields for student_promotions when there is no destination class.</summary>
    public static (string toGrade, string toClassId, string toClassName, string academicYearTo) ResolvePromotionDestination(
        string promotionType,
        StudentEnrollment fromEnrollment,
        string? requestToGrade,
        string? requestToClassId,
        string? requestToClassName,
        string? resolvedToAcademicYear,
        string? rawToAcademicYear)
    {
        if (string.Equals(promotionType, "retained", StringComparison.OrdinalIgnoreCase))
        {
            return (
                fromEnrollment.grade ?? "",
                fromEnrollment.classid ?? "",
                fromEnrollment.classname ?? "",
                resolvedToAcademicYear ?? rawToAcademicYear ?? "");
        }

        if (string.Equals(promotionType, "promoted", StringComparison.OrdinalIgnoreCase))
        {
            return (
                requestToGrade ?? "",
                requestToClassId ?? "",
                requestToClassName ?? "",
                resolvedToAcademicYear ?? rawToAcademicYear ?? "");
        }

        if (string.Equals(promotionType, "transferred", StringComparison.OrdinalIgnoreCase)
            || string.Equals(promotionType, "dropped", StringComparison.OrdinalIgnoreCase))
        {
            return ("", "", "", "");
        }

        return (requestToGrade ?? "", requestToClassId ?? "", requestToClassName ?? "",
            resolvedToAcademicYear ?? rawToAcademicYear ?? "");
    }
}
