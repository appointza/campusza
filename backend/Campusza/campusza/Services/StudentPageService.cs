using Campusza.Models;
using Campusza.Models.Campusza;
using Campusza.Utils;
using System.Globalization;
using System.Text.RegularExpressions;

namespace Campusza.Services.Campusza
{
    public class StudentPageService
    {
        private readonly IDbProvider dbprovider;
        private readonly ParentAccessGuard parentAccessGuard;
        private readonly DashboardInsightService dashboardInsightService;
        private readonly PageService pageService;
        private readonly ExamMarkService examMarkService;
        private readonly ExamSeriesService examSeriesService;
        private readonly SchoolNoticeService schoolNoticeService;
        private readonly AttendanceService attendanceService;
        private readonly StudentEnrollmentService studentEnrollmentService;
        private readonly ClassService classService;
        private readonly ReferenceValueService referenceValueService;
        private readonly ClassConfigurationService classConfigurationService;
        private readonly StudentFeeService studentFeeService;

        public StudentPageService(
            IDbProvider dbprovider,
            ParentAccessGuard parentAccessGuard,
            DashboardInsightService dashboardInsightService,
            PageService pageService,
            ExamMarkService examMarkService,
            ExamSeriesService examSeriesService,
            SchoolNoticeService schoolNoticeService,
            AttendanceService attendanceService,
            StudentEnrollmentService studentEnrollmentService,
            ClassService classService,
            ReferenceValueService referenceValueService,
            ClassConfigurationService classConfigurationService,
            StudentFeeService studentFeeService)
        {
            this.dbprovider = dbprovider;
            this.parentAccessGuard = parentAccessGuard;
            this.dashboardInsightService = dashboardInsightService;
            this.pageService = pageService;
            this.examMarkService = examMarkService;
            this.examSeriesService = examSeriesService;
            this.schoolNoticeService = schoolNoticeService;
            this.attendanceService = attendanceService;
            this.studentEnrollmentService = studentEnrollmentService;
            this.classService = classService;
            this.referenceValueService = referenceValueService;
            this.classConfigurationService = classConfigurationService;
            this.studentFeeService = studentFeeService;
        }

        public async Task<ParentFeePageRes> GetStudentFeePageAsync(StudentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var student = await parentAccessGuard.RequireStudentPortalAsync(
                db, req.email, req.organizationid, req.studentid);
            var enrollment = await LoadEnrollmentAsync(student.studentId, student.organizationId);
            return await StudentFeeSummaryHelper.BuildFeePageAsync(
                db, student.organizationId, student.studentId, enrollment, classConfigurationService, studentFeeService);
        }

        public async Task<StudentProfilePageRes> GetStudentProfilePageAsync(StudentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();

            var student = await parentAccessGuard.RequireStudentPortalAsync(
                db, req.email, req.organizationid, req.studentid);
            var studentId = student.studentId;
            var orgId = student.organizationId;

            var enrollment = await LoadEnrollmentAsync(studentId, orgId);

            var res = new StudentProfilePageRes
            {
                studentid = studentId,
            };

            if (enrollment != null)
            {
                res.studentname = ResolveStudentName(enrollment);
                res.admissionnumber = enrollment.admissionnumber ?? "";
                res.classname = enrollment.classname ?? "";
                res.grade = enrollment.grade ?? "";
                res.section = enrollment.section ?? "";
                res.rollnumber = enrollment.rollnumber;
            }

            const string sql = @"
                SELECT s.photo_url, s.date_of_birth, u.mobile,
                       CASE WHEN u.password_hash IS NOT NULL 
                            AND NOT EXISTS (
                                SELECT 1 FROM students s2 
                                WHERE s2.id = s.id 
                                  AND s2.date_of_birth IS NOT NULL
                                  AND u.password_hash = @test_hash_placeholder
                            )
                            THEN true 
                            ELSE false 
                       END AS uses_pin
                FROM students s
                LEFT JOIN users u ON u.profile_id = s.id AND u.role = 'student' AND u.is_active = true
                WHERE s.id = @id AND s.organization_id = @organization_id
                LIMIT 1";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "test_hash_placeholder", DbTypes.Types.String).Value = "";
            using var reader = await db.Execute(cmd);
            if (await reader.ReadAsync())
            {
                res.photourl = reader["photo_url"]?.ToString()?.Trim() ?? "";
                if (reader["date_of_birth"] != DBNull.Value)
                {
                    var dob = Convert.ToDateTime(reader["date_of_birth"]);
                    res.dateofbirth = dob.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                }
                res.mobile = reader["mobile"]?.ToString()?.Trim() ?? "";
                res.usespin = reader["uses_pin"] != DBNull.Value && Convert.ToBoolean(reader["uses_pin"]);
            }

            const string guardianSql = @"
                SELECT name, relationship, phone
                FROM student_guardians
                WHERE student_id = @student_id AND organization_id = @organization_id AND is_active = true
                ORDER BY display_order, created_at
                LIMIT 10";
            var guardianCmd = db.GetCommand(guardianSql);
            db.AddParameter(guardianCmd, "student_id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(guardianCmd, "organization_id", DbTypes.Types.String).Value = orgId;
            using var guardianReader = await db.Execute(guardianCmd);
            while (await guardianReader.ReadAsync())
            {
                res.guardians.Add(new StudentGuardianInfo
                {
                    name = guardianReader["name"]?.ToString()?.Trim() ?? "",
                    relation = guardianReader["relationship"]?.ToString()?.Trim() ?? "",
                    mobile = guardianReader["phone"]?.ToString()?.Trim() ?? "",
                });
            }

            return res;
        }

        public async Task<StudentDashboardPageRes> GetStudentDashboardPageAsync(StudentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();

            var student = await parentAccessGuard.RequireStudentPortalAsync(
                db, req.email, req.organizationid, req.studentid);
            var studentId = student.studentId;
            var orgId = student.organizationId;

            var localTodayTask = dashboardInsightService.GetOrgLocalTodayAsync(db, orgId);
            var enrollmentTask = LoadEnrollmentAsync(studentId, orgId);

            await Task.WhenAll(localTodayTask, enrollmentTask);

            var localToday = await localTodayTask;
            var enrollment = await enrollmentTask;

            var res = new StudentDashboardPageRes
            {
                studentid = studentId,
                greetingdate = DashboardInsightService.FormatLocalDate(localToday),
            };

            Task<string>? academicYearLabelTask = null;
            if (enrollment != null)
            {
                res.studentname = ResolveStudentName(enrollment);
                res.admissionnumber = enrollment.admissionnumber ?? "";
                res.classname = enrollment.classname ?? "";
                res.grade = enrollment.grade ?? "";
                res.section = enrollment.section ?? "";
                res.academicyear = enrollment.academicyear ?? "";
                academicYearLabelTask = ResolveAcademicYearLabelAsync(orgId, enrollment.academicyear);
            }

            var profileTask = FillStudentProfileAsync(db, orgId, studentId, res);
            Task? classTeacherTask = null;
            if (enrollment != null && !string.IsNullOrWhiteSpace(enrollment.classid))
                classTeacherTask = FillClassTeacherAsync(orgId, enrollment.classid, res);

            var attendanceFrom = ResolveAttendanceFromDate(enrollment, localToday);
            var attendanceTask = FillAttendanceAsync(db, orgId, studentId, attendanceFrom, localToday, res);

            Task<long>? homeworkCountTask = null;
            Task<List<StudentDashboardHomeworkRow>>? homeworkTask = null;
            if (enrollment != null && !string.IsNullOrWhiteSpace(enrollment.classid))
            {
                var classIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { enrollment.classid };
                homeworkCountTask = dashboardInsightService.GetHomeworkFollowUpCountAsync(db, orgId, null, classIds, localToday);
                homeworkTask = LoadPendingHomeworkAsync(db, orgId, enrollment.classid, localToday, 6);
            }

            var resultsTask = FillLatestResultsAsync(db, student, res);
            var timetableTask = FillTimetableAndExamsAsync(student, localToday, res);
            var noticesTask = FillNoticesAndCalendarAsync(orgId, student.studentId, localToday, res);

            var allTasks = new List<Task> { profileTask, attendanceTask, resultsTask, timetableTask, noticesTask };
            if (academicYearLabelTask != null) allTasks.Add(academicYearLabelTask);
            if (classTeacherTask != null) allTasks.Add(classTeacherTask);
            if (homeworkCountTask != null) allTasks.Add(homeworkCountTask);
            if (homeworkTask != null) allTasks.Add(homeworkTask);

            await Task.WhenAll(allTasks);

            if (academicYearLabelTask != null)
                res.academicyearlabel = await academicYearLabelTask;

            if (homeworkCountTask != null)
                res.homeworkpendingcount = await homeworkCountTask;
            if (homeworkTask != null)
                res.pendinghomework = await homeworkTask;

            return res;
        }

        private async Task FillStudentProfileAsync(IDb db, string orgId, string studentId, StudentDashboardPageRes res)
        {
            const string sql = @"
                SELECT photo_url, student_id
                FROM students
                WHERE id = @id AND organization_id = @organization_id
                LIMIT 1";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync())
                return;

            if (string.IsNullOrWhiteSpace(res.admissionnumber))
                res.admissionnumber = reader["student_id"]?.ToString()?.Trim() ?? "";
            res.photourl = reader["photo_url"]?.ToString()?.Trim() ?? "";
        }

        private async Task FillClassTeacherAsync(string orgId, string classId, StudentDashboardPageRes res)
        {
            var classes = await classService.Select(new ClassSelectReq
            {
                organizationid = orgId,
                id = classId,
            });
            var cls = classes.FirstOrDefault();
            if (cls == null)
                return;
            res.classteachername = !string.IsNullOrWhiteSpace(cls.classteachername)
                ? cls.classteachername
                : "—";
        }

        private async Task FillAttendanceAsync(
            IDb db,
            string orgId,
            string studentId,
            DateTime fromDate,
            DateTime localToday,
            StudentDashboardPageRes res)
        {
            var rows = await attendanceService.Select(new AttendanceSelectReq
            {
                organizationid = orgId,
                type = "student",
                studentid = studentId,
                fromdate = fromDate,
                todate = localToday,
            });

            int present = 0, absent = 0, late = 0;
            var byDate = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var row in rows)
            {
                var status = row.status ?? "";
                if (DashboardAttendanceRiskRules.IsPresentStatus(status)) present++;
                else if (DashboardAttendanceRiskRules.IsAbsentStatus(status)) absent++;
                else if (DashboardAttendanceRiskRules.IsLateStatus(status)) late++;

                var ymd = row.date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                byDate[ymd] = status;
            }

            res.presentdays = present;
            res.absentdays = absent;

            var displayRate = DashboardAttendanceRiskRules.ComputeRecordedRate(present, absent, late);
            var sufficientForRisk = DashboardAttendanceRiskRules.TryComputeRate(present, absent, late, out var riskRate, out var insufficient);
            if (displayRate.HasValue)
            {
                res.attendancepercent = $"{displayRate.Value.ToString("0.#", CultureInfo.InvariantCulture)}%";
                res.attendanceinsufficientdata = insufficient;
                res.lowattendancewarning = sufficientForRisk && DashboardAttendanceRiskRules.IsLowAttendance(riskRate);
            }
            else
            {
                res.attendancepercent = "—";
                res.attendanceinsufficientdata = insufficient;
                res.lowattendancewarning = false;
            }

            res.recentattendance = rows
                .OrderByDescending(r => r.date)
                .Take(7)
                .Select(r => new StudentDashboardAttendanceDayRow
                {
                    date = r.date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    status = r.status ?? "",
                    label = FormatAttendanceLabel(r.status),
                })
                .ToList();

            var monthStart = new DateTime(localToday.Year, localToday.Month, 1);
            var monthEnd = monthStart.AddMonths(1).AddDays(-1);
            var calendar = new List<StudentDashboardCalendarDayRow>();
            for (var d = monthStart; d <= monthEnd; d = d.AddDays(1))
            {
                var ymd = d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                byDate.TryGetValue(ymd, out var status);
                calendar.Add(new StudentDashboardCalendarDayRow
                {
                    date = ymd,
                    status = status ?? "",
                    label = string.IsNullOrWhiteSpace(status) ? "" : FormatAttendanceLabel(status),
                });
            }

            res.attendancecalendar = calendar;
        }

        private async Task<List<StudentDashboardHomeworkRow>> LoadPendingHomeworkAsync(
            IDb db,
            string orgId,
            string classId,
            DateTime localToday,
            int limit)
        {
            var fallback = localToday.AddDays(-DashboardRules.HomeworkFollowUpFallbackDays);
            const string sql = @"
                SELECT h.id, h.title, h.subject, h.assigned_date, h.due_date,
                       COALESCE(h.staff_name, '') AS staff_name
                FROM homework_assignments h
                WHERE h.organization_id = @organization_id
                  AND h.is_active = true
                  AND lower(h.status) = @status
                  AND h.class_id = @class_id
                  AND (
                        (h.due_date IS NOT NULL AND h.due_date <= @today)
                        OR (h.due_date IS NULL AND h.assigned_date <= @fallback)
                  )
                ORDER BY COALESCE(h.due_date, h.assigned_date) ASC, h.title
                LIMIT @limit";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "status", DbTypes.Types.String).Value = DashboardRules.HomeworkStatusAssigned;
            db.AddParameter(cmd, "class_id", DbTypes.Types.String).Value = classId;
            db.AddParameter(cmd, "today", DbTypes.Types.Date).Value = localToday;
            db.AddParameter(cmd, "fallback", DbTypes.Types.Date).Value = fallback;
            db.AddParameter(cmd, "limit", DbTypes.Types.Integer).Value = limit;

            var list = new List<StudentDashboardHomeworkRow>();
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var due = reader["due_date"] == DBNull.Value
                    ? ""
                    : Convert.ToDateTime(reader["due_date"]).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                var assigned = reader["assigned_date"] == DBNull.Value
                    ? ""
                    : Convert.ToDateTime(reader["assigned_date"]).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

                list.Add(new StudentDashboardHomeworkRow
                {
                    id = reader["id"]?.ToString() ?? "",
                    title = reader["title"]?.ToString()?.Trim() ?? "Homework",
                    subject = reader["subject"]?.ToString()?.Trim() ?? "",
                    assigneddate = assigned,
                    duedate = due,
                    teachername = reader["staff_name"]?.ToString()?.Trim() ?? "",
                    urgency = ClassifyHomeworkUrgency(due, localToday),
                });
            }

            return list;
        }

        private static string ClassifyHomeworkUrgency(string dueYmd, DateTime localToday)
        {
            if (string.IsNullOrWhiteSpace(dueYmd))
                return "";
            if (!DateTime.TryParse(dueYmd, CultureInfo.InvariantCulture, DateTimeStyles.None, out var due))
                return "";
            if (due.Date < localToday.Date)
                return "overdue";
            if (due.Date == localToday.Date)
                return "due_today";
            return "";
        }

        private async Task FillLatestResultsAsync(IDb db, StudentCallerContext student, StudentDashboardPageRes res)
        {
            var series = await examSeriesService.Select(new ExamSeriesSelectReq
            {
                organizationid = student.organizationId,
            });
            var published = series
                .Where(s => string.Equals(s.status, ExamSeriesStatuses.ResultsPublished, StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(s => s.publishedat ?? DateTime.MinValue)
                .Take(2)
                .ToList();

            if (published.Count == 0)
                return;

            var latest = published[0];
            if (string.IsNullOrWhiteSpace(latest.id))
                return;

            try
            {
                var results = await examMarkService.GetStudentResults(new ExamStudentResultsReq
                {
                    organizationid = student.organizationId,
                    email = student.email,
                    studentid = student.studentId,
                    examseriesid = latest.id,
                });
                res.latestpublishedseriesname = results.examseriesname ?? latest.name ?? "";
                if (results.percentage.HasValue)
                {
                    res.latestpublishedresultpercent =
                        $"{results.percentage.Value.ToString("0.#", CultureInfo.InvariantCulture)}%";
                }

                res.latestresultsubjects = results.subjects
                    .Take(6)
                    .Select(s => new StudentDashboardResultSubjectRow
                    {
                        subjectname = s.subjectname ?? "",
                        marksobtained = s.marksobtained.HasValue
                            ? s.marksobtained.Value.ToString("0.#", CultureInfo.InvariantCulture)
                            : "—",
                        maxmarks = s.maxmarks.ToString("0.#", CultureInfo.InvariantCulture),
                    })
                    .ToList();
            }
            catch
            {
                /* no marks row yet */
            }

            if (published.Count > 1 && !string.IsNullOrWhiteSpace(published[1].id))
            {
                try
                {
                    var prev = await examMarkService.GetStudentResults(new ExamStudentResultsReq
                    {
                        organizationid = student.organizationId,
                        email = student.email,
                        studentid = student.studentId,
                        examseriesid = published[1].id,
                    });
                    if (prev.percentage.HasValue)
                    {
                        res.previouspublishedresultpercent =
                            $"{prev.percentage.Value.ToString("0.#", CultureInfo.InvariantCulture)}%";
                    }
                }
                catch
                {
                    /* ignore */
                }
            }
        }

        private async Task FillTimetableAndExamsAsync(
            StudentCallerContext student,
            DateTime localToday,
            StudentDashboardPageRes res)
        {
            var ymd = DashboardInsightService.FormatLocalDate(localToday);
            var timetable = await pageService.GetStudentTimetablePage(new StudentTimetablePageReq
            {
                organizationid = student.organizationId,
                studentid = student.studentId,
                email = student.email,
                date = ymd,
            });

            var period = 0;
            foreach (var item in timetable.todayitems.Take(8))
            {
                period++;
                var (start, end) = SplitTimeRange(item.time);
                res.todaytimetable.Add(new StudentDashboardTimetableRow
                {
                    periodnumber = period,
                    subject = item.subject ?? "",
                    teachername = item.staffname ?? "",
                    starttime = start,
                    endtime = end,
                    timelabel = item.time ?? "",
                    room = item.room ?? "",
                    slotstatus = NormalizeSlotStatus(item.status),
                });
            }

            var examPage = await pageService.GetStudentExamTimetablePage(new StudentExamTimetablePageReq
            {
                organizationid = student.organizationId,
                studentid = student.studentId,
                email = student.email,
            });

            var upcoming = examPage.exams
                .Where(e => IsUpcomingExamDate(e.examdate, localToday))
                .OrderBy(e => e.examdate, StringComparer.OrdinalIgnoreCase)
                .ThenBy(e => e.starttime, StringComparer.OrdinalIgnoreCase)
                .ToList();

            res.upcomingexamcount = upcoming.Count;
            res.upcomingexams = upcoming.Take(4).Select(e => new StudentDashboardExamRow
            {
                subjectname = e.subjectname ?? "",
                seriesname = e.seriesname ?? "",
                examdate = e.examdate ?? "",
                starttime = e.starttime ?? "",
            }).ToList();
        }

        private async Task FillNoticesAndCalendarAsync(string orgId, string studentId, DateTime localToday, StudentDashboardPageRes res)
        {
            var page = await schoolNoticeService.GetNotificationsPage(new SchoolNotificationsPageReq
            {
                organizationid = orgId,
                audience = "student",
                studentid = studentId,
            });

            var todayYmd = DashboardInsightService.FormatLocalDate(localToday);
            var notices = page.notices
                .Where(n => n.isactive && IsNoticeVisible(n, localToday))
                .OrderByDescending(n => n.publishfrom ?? DateTime.MinValue)
                .Take(5)
                .Select(n => new StudentDashboardNoticeRow
                {
                    id = n.id ?? "",
                    title = n.title ?? "",
                    bodypreview = TruncateBody(n.body ?? "", 120),
                    publishfrom = n.publishfrom?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "",
                })
                .ToList();

            res.notices = notices;
            res.noticecount = notices.Count;

            var events = new List<StudentDashboardCalendarEventRow>();
            foreach (var ov in page.dayoverrides.Where(o => o.isactive))
            {
                var d = ov.calendardate.Date;
                if (d < localToday.Date || d > localToday.AddDays(45).Date)
                    continue;
                if (string.Equals(ov.daytype, "open", StringComparison.OrdinalIgnoreCase))
                    continue;

                events.Add(new StudentDashboardCalendarEventRow
                {
                    date = d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    title = string.IsNullOrWhiteSpace(ov.reason) ? ov.daytype ?? "Event" : ov.reason,
                    kind = ov.daytype ?? "closed",
                });
            }

            res.calendarevents = events
                .OrderBy(e => e.date, StringComparer.OrdinalIgnoreCase)
                .Take(5)
                .ToList();
        }

        private static bool IsNoticeVisible(SchoolNotice notice, DateTime localToday)
        {
            if (notice.publishfrom.HasValue && notice.publishfrom.Value.Date > localToday.Date)
                return false;
            if (notice.publishto.HasValue && notice.publishto.Value.Date < localToday.Date)
                return false;
            var audience = notice.audience ?? "all";
            return audience.Equals("all", StringComparison.OrdinalIgnoreCase)
                || audience.Equals("student", StringComparison.OrdinalIgnoreCase);
        }

        private static bool IsUpcomingExamDate(string? examDateYmd, DateTime localToday)
        {
            if (string.IsNullOrWhiteSpace(examDateYmd))
                return false;
            
            var examDateStr = examDateYmd.Trim();
            if (examDateStr.Length < 10)
                return false;
            if (!DateTime.TryParse(examDateYmd, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d))
                return false;
            return d.Date >= localToday.Date;
        }

        private static DateTime ResolveAttendanceFromDate(StudentEnrollmentWithProfile? enrollment, DateTime localToday)
        {
            if (enrollment?.joineddate.HasValue == true)
                return enrollment.joineddate.Value.Date;
            if (enrollment?.admissiondate.HasValue == true)
                return enrollment.admissiondate.Value.Date;
            return localToday.AddDays(-364);
        }

        private async Task<string> ResolveAcademicYearLabelAsync(string orgId, string? yearRef)
        {
            if (string.IsNullOrWhiteSpace(yearRef))
                return "";
            var refs = await referenceValueService.Select(new ReferenceValueSelectReq { organizationid = orgId });
            var match = refs.FirstOrDefault(r =>
                string.Equals(r.category, "academic_year", StringComparison.OrdinalIgnoreCase)
                && (string.Equals(r.id, yearRef, StringComparison.OrdinalIgnoreCase)
                    || string.Equals(r.code, yearRef, StringComparison.OrdinalIgnoreCase)));
            return match?.name ?? yearRef;
        }

        private async Task<StudentEnrollmentWithProfile?> LoadEnrollmentAsync(string studentId, string orgId)
        {
            var rows = await studentEnrollmentService.SelectWithProfile(new StudentEnrollmentSelectReq
            {
                organizationid = orgId,
                studentid = studentId,
                iscurrent = true,
            });
            return rows.FirstOrDefault();
        }

        private static string ResolveStudentName(StudentEnrollmentWithProfile enrollment)
        {
            var full = enrollment.fullname?.Trim() ?? "";
            if (!string.IsNullOrWhiteSpace(full))
                return full;
            return $"{enrollment.firstname} {enrollment.lastname}".Trim();
        }

        private static string FormatAttendanceLabel(string? status)
        {
            if (DashboardAttendanceRiskRules.IsPresentStatus(status)) return "Present";
            if (DashboardAttendanceRiskRules.IsAbsentStatus(status)) return "Absent";
            if (DashboardAttendanceRiskRules.IsLateStatus(status)) return "Late";
            return string.IsNullOrWhiteSpace(status) ? "—" : status!;
        }

        private static string NormalizeSlotStatus(string? status)
        {
            var s = status?.Trim().ToLowerInvariant() ?? "";
            return s switch
            {
                "completed" => "completed",
                "ongoing" => "ongoing",
                "upcoming" => "upcoming",
                _ => string.IsNullOrWhiteSpace(s) ? "later" : s,
            };
        }

        private static (string start, string end) SplitTimeRange(string? range)
        {
            if (string.IsNullOrWhiteSpace(range))
                return ("", "");
            var parts = range.Split('-', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length >= 2)
                return (parts[0], parts[^1]);
            return (range.Trim(), "");
        }

        private static string TruncateBody(string body, int maxLen)
        {
            var flat = Regex.Replace(body, "\\s+", " ").Trim();
            if (flat.Length <= maxLen)
                return flat;
            return flat[..maxLen] + "…";
        }
    }
}
