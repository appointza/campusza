using Campusza.Models.Campusza;

namespace Campusza.Services.Campusza
{
    /// <summary>
    /// Class attendance is complete when every eligible enrolled student has a saved row for the date
    /// (same rule as staff bulk attendance / GetStudentsWithAttendance).
    /// </summary>
    public static class AttendanceCompletionRules
    {
        public static bool IsStudentMarked(StudentWithAttendanceItem student) =>
            !string.IsNullOrWhiteSpace(student.attendanceid);

        public static bool IsClassComplete(IReadOnlyList<StudentWithAttendanceItem> students)
        {
            if (students == null || students.Count == 0)
                return false;

            return students.All(IsStudentMarked);
        }

        public static int CountMarkedStudents(IReadOnlyList<StudentWithAttendanceItem> students) =>
            students?.Count(IsStudentMarked) ?? 0;

        public static AttendanceCompletionSummary Summarize(IReadOnlyList<StudentWithAttendanceItem> students)
        {
            var list = students ?? Array.Empty<StudentWithAttendanceItem>();
            var eligible = list.Count;
            var marked = CountMarkedStudents(list);
            return new AttendanceCompletionSummary
            {
                eligiblestudents = eligible,
                markedstudents = marked,
                iscomplete = eligible > 0 && marked == eligible,
            };
        }
    }

    public class AttendanceCompletionSummary
    {
        public int eligiblestudents { get; set; }
        public int markedstudents { get; set; }
        public bool iscomplete { get; set; }
    }

    public class AttendanceMarkedProgress
    {
        public int completedclasses { get; set; }
        public int totalclasses { get; set; }
        public List<AttendancePendingClassItem> pendingclasses { get; set; } = new();
    }
}
