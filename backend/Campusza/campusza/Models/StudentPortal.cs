namespace Campusza.Models.Campusza
{
    public class StudentPageReq
    {
        public string email { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
        /// <summary>Optional; server uses session profile_id and rejects mismatches.</summary>
        public string studentid { get; set; } = "";
    }

    public class StudentDashboardPageRes
    {
        public string studentid { get; set; } = "";
        public string studentname { get; set; } = "";
        public string admissionnumber { get; set; } = "";
        public string photourl { get; set; } = "";
        public string classname { get; set; } = "";
        public string grade { get; set; } = "";
        public string section { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string academicyearlabel { get; set; } = "";
        public string classteachername { get; set; } = "";
        public string greetingdate { get; set; } = "";
        public string attendancepercent { get; set; } = "—";
        public bool attendanceinsufficientdata { get; set; }
        public bool lowattendancewarning { get; set; }
        public int presentdays { get; set; }
        public int absentdays { get; set; }
        public long homeworkpendingcount { get; set; }
        public string latestpublishedresultpercent { get; set; } = "—";
        public string latestpublishedseriesname { get; set; } = "";
        public string previouspublishedresultpercent { get; set; } = "";
        public int upcomingexamcount { get; set; }
        public int noticecount { get; set; }
        public List<StudentDashboardTimetableRow> todaytimetable { get; set; } = new();
        public List<StudentDashboardHomeworkRow> pendinghomework { get; set; } = new();
        public List<StudentDashboardAttendanceDayRow> recentattendance { get; set; } = new();
        public List<StudentDashboardCalendarDayRow> attendancecalendar { get; set; } = new();
        public List<StudentDashboardResultSubjectRow> latestresultsubjects { get; set; } = new();
        public List<StudentDashboardNoticeRow> notices { get; set; } = new();
        public List<StudentDashboardCalendarEventRow> calendarevents { get; set; } = new();
        public List<StudentDashboardExamRow> upcomingexams { get; set; } = new();
    }

    public class StudentDashboardTimetableRow
    {
        public int periodnumber { get; set; }
        public string subject { get; set; } = "";
        public string teachername { get; set; } = "";
        public string starttime { get; set; } = "";
        public string endtime { get; set; } = "";
        public string timelabel { get; set; } = "";
        public string room { get; set; } = "";
        public string slotstatus { get; set; } = "";
    }

    public class StudentDashboardHomeworkRow
    {
        public string id { get; set; } = "";
        public string title { get; set; } = "";
        public string subject { get; set; } = "";
        public string assigneddate { get; set; } = "";
        public string duedate { get; set; } = "";
        public string teachername { get; set; } = "";
        public string urgency { get; set; } = "";
    }

    public class StudentDashboardAttendanceDayRow
    {
        public string date { get; set; } = "";
        public string status { get; set; } = "";
        public string label { get; set; } = "";
    }

    public class StudentDashboardCalendarDayRow
    {
        public string date { get; set; } = "";
        public string label { get; set; } = "";
        public string status { get; set; } = "";
    }

    public class StudentDashboardResultSubjectRow
    {
        public string subjectname { get; set; } = "";
        public string marksobtained { get; set; } = "";
        public string maxmarks { get; set; } = "";
    }

    public class StudentDashboardNoticeRow
    {
        public string id { get; set; } = "";
        public string title { get; set; } = "";
        public string bodypreview { get; set; } = "";
        public string publishfrom { get; set; } = "";
    }

    public class StudentDashboardCalendarEventRow
    {
        public string date { get; set; } = "";
        public string title { get; set; } = "";
        public string kind { get; set; } = "";
    }

    public class StudentDashboardExamRow
    {
        public string subjectname { get; set; } = "";
        public string seriesname { get; set; } = "";
        public string examdate { get; set; } = "";
        public string starttime { get; set; } = "";
    }

    public class StudentProfilePageRes
    {
        public string studentid { get; set; } = "";
        public string studentname { get; set; } = "";
        public string admissionnumber { get; set; } = "";
        public string photourl { get; set; } = "";
        public string classname { get; set; } = "";
        public string grade { get; set; } = "";
        public string section { get; set; } = "";
        public int? rollnumber { get; set; }
        public string dateofbirth { get; set; } = "";
        public string mobile { get; set; } = "";
        public List<StudentGuardianInfo> guardians { get; set; } = new();
        public bool usespin { get; set; }
    }

    public class StudentGuardianInfo
    {
        public string name { get; set; } = "";
        public string relation { get; set; } = "";
        public string mobile { get; set; } = "";
    }
}
