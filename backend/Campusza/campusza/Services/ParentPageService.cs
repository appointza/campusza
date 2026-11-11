using Campusza.Models;
using Campusza.Models.Campusza;
using Campusza.Utils;
using System.Globalization;
using System.Linq;
using System.Text.Json;

namespace Campusza.Services.Campusza
{
    public class ParentPageService
    {
        private readonly IDbProvider dbprovider;
        private readonly ParentAccessGuard parentAccessGuard;
        private readonly ParentStudentLinkService parentStudentLinkService;
        private readonly PageService pageService;
        private readonly HomeworkService homeworkService;
        private readonly ExamMarkService examMarkService;
        private readonly SchoolNoticeService schoolNoticeService;
        private readonly DashboardInsightService dashboardInsightService;
        private readonly AttendanceService attendanceService;
        private readonly ClassConfigurationService classConfigurationService;
        private readonly ExamSeriesService examSeriesService;
        private readonly StudentEnrollmentService studentEnrollmentService;
        private readonly StudentFeeService studentFeeService;

        public ParentPageService(
            IDbProvider dbprovider,
            ParentAccessGuard parentAccessGuard,
            ParentStudentLinkService parentStudentLinkService,
            PageService pageService,
            HomeworkService homeworkService,
            ExamMarkService examMarkService,
            SchoolNoticeService schoolNoticeService,
            DashboardInsightService dashboardInsightService,
            AttendanceService attendanceService,
            ClassConfigurationService classConfigurationService,
            ExamSeriesService examSeriesService,
            StudentEnrollmentService studentEnrollmentService,
            StudentFeeService studentFeeService)
        {
            this.dbprovider = dbprovider;
            this.parentAccessGuard = parentAccessGuard;
            this.parentStudentLinkService = parentStudentLinkService;
            this.pageService = pageService;
            this.homeworkService = homeworkService;
            this.examMarkService = examMarkService;
            this.schoolNoticeService = schoolNoticeService;
            this.dashboardInsightService = dashboardInsightService;
            this.attendanceService = attendanceService;
            this.classConfigurationService = classConfigurationService;
            this.examSeriesService = examSeriesService;
            this.studentEnrollmentService = studentEnrollmentService;
            this.studentFeeService = studentFeeService;
        }

        public async Task<ParentDashboardPageRes> GetParentDashboardPageAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();

            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            var children = await parentStudentLinkService.LoadChildSummariesForFamilyCallerAsync(db, parent);
            var selectedId = await ResolveSelectedStudentAsync(db, parent, req.studentid, children);

            var res = new ParentDashboardPageRes
            {
                children = children,
                selectedstudentid = selectedId ?? "",
            };

            if (string.IsNullOrWhiteSpace(selectedId))
                return res;

            var localToday = await dashboardInsightService.GetOrgLocalTodayAsync(db, parent.organizationId);
            res.greetingdate = DashboardInsightService.FormatLocalDate(localToday);

            var enrollment = await LoadEnrollmentAsync(selectedId, parent.organizationId);
            if (enrollment != null && !string.IsNullOrWhiteSpace(enrollment.classid))
            {
                res.homeworkpendingcount = await dashboardInsightService.GetHomeworkFollowUpCountAsync(
                    db, parent.organizationId, null, new HashSet<string>(StringComparer.OrdinalIgnoreCase) { enrollment.classid }, localToday);
            }

            await FillAttendanceSummaryAsync(db, parent.organizationId, selectedId, localToday, res);
            await FillLatestPublishedResultAsync(db, parent, selectedId, res);
            res.feestatuslabel = await BuildFeeStatusLabelAsync(db, parent.organizationId, selectedId, enrollment?.classid);
            res.upcoming = await BuildUpcomingAsync(db, parent, selectedId, enrollment, localToday, req.email);

            return res;
        }

        public async Task<ParentAttendancePageRes> GetParentAttendancePageAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            var studentId = await parentAccessGuard.RequireLinkedStudentAsync(db, parent, req.studentid);
            var localToday = await dashboardInsightService.GetOrgLocalTodayAsync(db, parent.organizationId);

            var from = ParseDateOrDefault(req.fromdate, localToday.AddDays(-29));
            var to = ParseDateOrDefault(req.todate, localToday);
            if (from > to)
                (from, to) = (to, from);

            var attendance = await attendanceService.Select(new AttendanceSelectReq
            {
                organizationid = parent.organizationId,
                type = "student",
                studentid = studentId,
                fromdate = from,
                todate = to,
            });

            var days = new List<ParentAttendanceDayRow>();
            int present = 0, absent = 0, late = 0;
            foreach (var row in attendance.OrderByDescending(a => a.date))
            {
                var status = row.status ?? "";
                if (DashboardAttendanceRiskRules.IsPresentStatus(status)) present++;
                else if (DashboardAttendanceRiskRules.IsAbsentStatus(status)) absent++;
                else if (DashboardAttendanceRiskRules.IsLateStatus(status)) late++;

                days.Add(new ParentAttendanceDayRow
                {
                    date = row.date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    status = status,
                    label = FormatAttendanceLabel(status),
                });
            }

            var ok = DashboardAttendanceRiskRules.TryComputeRate(present, absent, late, out var rate, out var insufficient);
            return new ParentAttendancePageRes
            {
                studentid = studentId,
                studentname = await LoadStudentNameAsync(db, parent.organizationId, studentId),
                attendancepercent30d = rate.HasValue ? $"{rate.Value.ToString("0.#", CultureInfo.InvariantCulture)}%" : "—",
                insufficientdata = insufficient,
                days = days,
            };
        }

        public async Task<StudentHomeworkPageRes> GetParentHomeworkPageAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            var studentId = await parentAccessGuard.RequireLinkedStudentAsync(db, parent, req.studentid);
            return await homeworkService.GetStudentHomeworkPage(new StudentHomeworkPageReq
            {
                organizationid = parent.organizationId,
                studentid = studentId,
                date = req.date,
            });
        }

        public async Task<StudentTimetablePageRes> GetParentTimetablePageAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            var studentId = await parentAccessGuard.RequireLinkedStudentAsync(db, parent, req.studentid);
            return await pageService.GetStudentTimetablePage(new StudentTimetablePageReq
            {
                organizationid = parent.organizationId,
                studentid = studentId,
                date = req.date,
            });
        }

        public async Task<StudentExamTimetablePageRes> GetParentExamTimetablePageAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            var studentId = await parentAccessGuard.RequireLinkedStudentAsync(db, parent, req.studentid);
            return await pageService.GetStudentExamTimetablePage(new StudentExamTimetablePageReq
            {
                organizationid = parent.organizationId,
                studentid = studentId,
            });
        }

        public async Task<ExamStudentResultsRes> GetParentStudentResultsAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            var studentId = await parentAccessGuard.RequireLinkedStudentAsync(db, parent, req.studentid);
            if (string.IsNullOrWhiteSpace(req.examseriesid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Exam series is required.");

            return await examMarkService.GetStudentResults(new ExamStudentResultsReq
            {
                organizationid = parent.organizationId,
                email = parent.email,
                studentid = studentId,
                examseriesid = req.examseriesid.Trim(),
            });
        }

        public async Task<ParentExamResultsListRes> GetParentPublishedResultsListAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            var studentId = await parentAccessGuard.RequireLinkedStudentAsync(db, parent, req.studentid);

            var series = await examSeriesService.Select(new ExamSeriesSelectReq
            {
                organizationid = parent.organizationId,
            });

            var published = series
                .Where(s => string.Equals(s.status, ExamSeriesStatuses.ResultsPublished, StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(s => s.publishedat ?? DateTime.MinValue)
                .Select(s => new ParentPublishedSeriesItem
                {
                    examseriesid = s.id ?? "",
                    name = s.name ?? "",
                    publishedat = s.publishedat.HasValue
                        ? s.publishedat.Value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
                        : "",
                })
                .ToList();

            return new ParentExamResultsListRes
            {
                studentid = studentId,
                series = published,
            };
        }

        public async Task<SchoolNotificationsPageRes> GetParentNotificationsPageAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            return await schoolNoticeService.GetNotificationsPage(new SchoolNotificationsPageReq
            {
                organizationid = parent.organizationId,
                audience = "student",
            });
        }

        public async Task<ParentFeePageRes> GetParentFeePageAsync(ParentPageReq req)
        {
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var parent = await parentAccessGuard.RequireParentApiAsync(db, req.email, req.organizationid);
            var studentId = await parentAccessGuard.RequireLinkedStudentAsync(db, parent, req.studentid);
            var enrollment = await LoadEnrollmentAsync(studentId, parent.organizationId);

            var res = new ParentFeePageRes { studentid = studentId, notes = "Read-only summary. Payment is not available in the app." };

            const string profileSql = @"
                SELECT extended_profile FROM students
                WHERE id = @id AND organization_id = @organization_id LIMIT 1";
            var profileCmd = db.GetCommand(profileSql);
            db.AddParameter(profileCmd, "id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(profileCmd, "organization_id", DbTypes.Types.String).Value = parent.organizationId;
            using (var reader = await db.Execute(profileCmd))
            {
                if (await reader.ReadAsync())
                {
                    var json = reader["extended_profile"]?.ToString() ?? "{}";
                    TryMapExtendedFee(json, res);
                }
            }

            if (!string.IsNullOrWhiteSpace(enrollment?.classid))
            {
                var feeConfigs = await classConfigurationService.SelectFeeConfig(new ClassConfigurationSelectReq
                {
                    organizationid = parent.organizationId,
                    classid = enrollment.classid,
                });
                var cfg = feeConfigs.FirstOrDefault(c => c.isactive);
                if (cfg != null)
                {
                    res.classfeetotal = cfg.totalamount.ToString(CultureInfo.InvariantCulture);
                    res.classfeecurrency = cfg.currency ?? "";
                }
            }

            var ledger = await studentFeeService.Select(new StudentFeeSelectReq
            {
                organizationid = parent.organizationId,
                email = req.email,
                studentid = studentId,
            });

            decimal pendingSum = 0;
            foreach (var row in ledger)
            {
                var pending = Math.Max(0, row.totalamount - row.paidamount);
                pendingSum += pending;
                res.lines.Add(new ParentStudentFeeLine
                {
                    id = row.id,
                    title = row.title,
                    status = row.status,
                    currency = row.currency,
                    totalamount = row.totalamount.ToString(CultureInfo.InvariantCulture),
                    paidamount = row.paidamount.ToString(CultureInfo.InvariantCulture),
                    pendingamount = pending.ToString(CultureInfo.InvariantCulture),
                    duedate = row.duedate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "",
                    academicyear = row.academicyear,
                    termname = row.termname,
                });
            }

            if (ledger.Count > 0)
            {
                res.pendingtotal = pendingSum.ToString(CultureInfo.InvariantCulture);
                res.pendingcurrency = ledger[0].currency ?? "INR";
                var worst = ledger.OrderByDescending(f => f.status == "overdue")
                    .ThenByDescending(f => f.status == "unpaid")
                    .First();
                res.feestatuslabel = worst.status;
            }
            else if (string.IsNullOrWhiteSpace(res.feestatuslabel) || res.feestatuslabel == "—")
            {
                res.feestatuslabel = InferFeeStatusFromProfile(res);
            }

            return res;
        }

        private async Task<string?> ResolveSelectedStudentAsync(
            IDb db,
            ParentCallerContext parent,
            string? requestedStudentId,
            List<ParentChildSummary> children)
        {
            if (children.Count == 0)
                return null;

            if (!string.IsNullOrWhiteSpace(requestedStudentId))
                return await parentAccessGuard.RequireLinkedStudentAsync(db, parent, requestedStudentId);

            return children[0].studentid;
        }

        private async Task FillAttendanceSummaryAsync(
            IDb db,
            string orgId,
            string studentId,
            DateTime localToday,
            ParentDashboardPageRes res)
        {
            var from = localToday.AddDays(-29);
            var rows = await attendanceService.Select(new AttendanceSelectReq
            {
                organizationid = orgId,
                type = "student",
                studentid = studentId,
                fromdate = from,
                todate = localToday,
            });

            int present = 0, absent = 0, late = 0;
            string? todayStatus = null;
            var todayYmd = DashboardInsightService.FormatLocalDate(localToday);
            foreach (var row in rows)
            {
                var status = row.status ?? "";
                if (DashboardAttendanceRiskRules.IsPresentStatus(status)) present++;
                else if (DashboardAttendanceRiskRules.IsAbsentStatus(status)) absent++;
                else if (DashboardAttendanceRiskRules.IsLateStatus(status)) late++;

                if (row.date.Date == localToday.Date)
                    todayStatus = status;
            }

            if (DashboardAttendanceRiskRules.TryComputeRate(present, absent, late, out var rate, out var insufficient))
            {
                res.attendancepercent30d = $"{rate!.Value.ToString("0.#", CultureInfo.InvariantCulture)}%";
                res.attendanceinsufficientdata = false;
            }
            else
            {
                res.attendancepercent30d = "—";
                res.attendanceinsufficientdata = insufficient;
            }

            res.todayattendancestatus = todayStatus == null
                ? (rows.Any(r => r.date.Date == localToday.Date) ? "Unknown" : "Not marked")
                : FormatAttendanceLabel(todayStatus);
        }

        private async Task FillLatestPublishedResultAsync(
            IDb db,
            ParentCallerContext parent,
            string studentId,
            ParentDashboardPageRes res)
        {
            var series = await examSeriesService.Select(new ExamSeriesSelectReq { organizationid = parent.organizationId });
            var latest = series
                .Where(s => string.Equals(s.status, ExamSeriesStatuses.ResultsPublished, StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(s => s.publishedat ?? DateTime.MinValue)
                .FirstOrDefault();
            if (latest == null || string.IsNullOrWhiteSpace(latest.id))
                return;

            try
            {
                var results = await examMarkService.GetStudentResults(new ExamStudentResultsReq
                {
                    organizationid = parent.organizationId,
                    email = parent.email,
                    studentid = studentId,
                    examseriesid = latest.id,
                });
                res.latestpublishedseriesname = results.examseriesname ?? latest.name ?? "";
                if (results.percentage.HasValue)
                    res.latestpublishedresultpercent = $"{results.percentage.Value.ToString("0.#", CultureInfo.InvariantCulture)}%";
            }
            catch
            {
                // Parent may not have marks row yet; leave dash
            }
        }

        private async Task<List<ParentUpcomingItem>> BuildUpcomingAsync(
            IDb db,
            ParentCallerContext parent,
            string studentId,
            StudentEnrollmentWithProfile? enrollment,
            DateTime localToday,
            string email)
        {
            var items = new List<ParentUpcomingItem>();
            if (enrollment == null || string.IsNullOrWhiteSpace(enrollment.classid))
                return items;

            var examPage = await pageService.GetStudentExamTimetablePage(new StudentExamTimetablePageReq
            {
                organizationid = parent.organizationId,
                studentid = studentId,
            });
            foreach (var session in examPage.exams.Take(3))
            {
                items.Add(new ParentUpcomingItem
                {
                    kind = "exam",
                    title = session.subjectname ?? "Examination",
                    subtitle = session.seriesname ?? "",
                    date = session.examdate ?? "",
                });
            }

            var hw = await homeworkService.GetStudentHomeworkPage(new StudentHomeworkPageReq
            {
                organizationid = parent.organizationId,
                studentid = studentId,
                date = DashboardInsightService.FormatLocalDate(localToday),
            });
            foreach (var group in hw.subjects.Take(2))
            {
                foreach (var h in group.homework.Take(1))
                {
                    items.Add(new ParentUpcomingItem
                    {
                        kind = "homework",
                        title = h.title ?? "Homework",
                        subtitle = group.subject ?? "",
                        date = h.duedate ?? h.assigneddate ?? "",
                    });
                }
            }

            return items.Take(5).ToList();
        }

        private async Task<string> BuildFeeStatusLabelAsync(IDb db, string orgId, string studentId, string? classId)
        {
            var page = new ParentFeePageRes();
            const string profileSql = @"
                SELECT extended_profile FROM students WHERE id = @id AND organization_id = @organization_id LIMIT 1";
            var cmd = db.GetCommand(profileSql);
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            using (var reader = await db.Execute(cmd))
            {
                if (await reader.ReadAsync())
                    TryMapExtendedFee(reader["extended_profile"]?.ToString() ?? "{}", page);
            }

            return InferFeeStatusFromProfile(page);
        }

        private static void TryMapExtendedFee(string json, ParentFeePageRes res)
        {
            try
            {
                using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(json) ? "{}" : json);
                if (!doc.RootElement.TryGetProperty("fee", out var fee))
                    return;
                res.feeplan = fee.TryGetProperty("plan", out var plan) ? plan.GetString() ?? "" : "";
                res.feecategory = fee.TryGetProperty("category", out var cat) ? cat.GetString() ?? "" : "";
                if (fee.TryGetProperty("scholarship", out var sch) && sch.ValueKind == JsonValueKind.True)
                    res.scholarshiplabel = "Scholarship";
            }
            catch
            {
                /* ignore malformed JSON */
            }
        }

        private static string InferFeeStatusFromProfile(ParentFeePageRes res)
        {
            if (!string.IsNullOrWhiteSpace(res.scholarshiplabel))
                return "Scholarship";
            if (!string.IsNullOrWhiteSpace(res.feeplan))
                return res.feeplan;
            if (!string.IsNullOrWhiteSpace(res.feecategory))
                return res.feecategory;
            return "—";
        }

        private static string FormatAttendanceLabel(string? status)
        {
            if (DashboardAttendanceRiskRules.IsPresentStatus(status)) return "Present";
            if (DashboardAttendanceRiskRules.IsAbsentStatus(status)) return "Absent";
            if (DashboardAttendanceRiskRules.IsLateStatus(status)) return "Late";
            return string.IsNullOrWhiteSpace(status) ? "—" : status;
        }

        private static DateTime ParseDateOrDefault(string? ymd, DateTime fallback)
        {
            if (string.IsNullOrWhiteSpace(ymd))
                return fallback.Date;
            return DateTime.TryParse(ymd, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)
                ? d.Date
                : fallback.Date;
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

        private async Task<string> LoadStudentNameAsync(IDb db, string orgId, string studentId)
        {
            const string sql = @"
                SELECT first_name, last_name, full_name FROM students
                WHERE id = @id AND organization_id = @organization_id LIMIT 1";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync())
                return "";
            var full = reader["full_name"]?.ToString()?.Trim() ?? "";
            if (!string.IsNullOrWhiteSpace(full))
                return full;
            return $"{reader["first_name"]} {reader["last_name"]}".Trim();
        }
    }
}
