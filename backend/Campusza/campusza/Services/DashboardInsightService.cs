using Campusza.Models;
using Campusza.Models.Campusza;
using Campusza.Utils;
using System.Data.Common;
using System.Globalization;
using System.Text;

namespace Campusza.Services.Campusza
{
    public class DashboardInsightService
    {
        private readonly AttendanceService attendanceService;
        private readonly ExamOrganizationTimeService examOrganizationTimeService;
        private readonly SchoolNoticeService schoolNoticeService;
        private readonly ReferenceValueService referenceValueService;
        private readonly StudentEnrollmentService studentEnrollmentService;
        private readonly ExamSeriesService examSeriesService;
        private readonly ExamSessionService examSessionService;
        private readonly StaffLeaveService staffLeaveService;

        public DashboardInsightService(
            AttendanceService attendanceService,
            ExamOrganizationTimeService examOrganizationTimeService,
            SchoolNoticeService schoolNoticeService,
            ReferenceValueService referenceValueService,
            StudentEnrollmentService studentEnrollmentService,
            ExamSeriesService examSeriesService,
            ExamSessionService examSessionService,
            StaffLeaveService staffLeaveService)
        {
            this.attendanceService = attendanceService;
            this.examOrganizationTimeService = examOrganizationTimeService;
            this.schoolNoticeService = schoolNoticeService;
            this.referenceValueService = referenceValueService;
            this.studentEnrollmentService = studentEnrollmentService;
            this.examSeriesService = examSeriesService;
            this.examSessionService = examSessionService;
            this.staffLeaveService = staffLeaveService;
        }

        public async Task<DateTime> GetOrgLocalTodayAsync(IDb db, string orgId)
        {
            var tz = await examOrganizationTimeService.GetOrganizationTimeZoneAsync(db, orgId);
            return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).Date;
        }

        public static string FormatLocalDate(DateTime localDate) =>
            localDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        public static string LocalWeekdayName(DateTime localDate) =>
            localDate.ToString("dddd", CultureInfo.InvariantCulture);

        public async Task<string> GetTodayAttendanceRateAsync(IDb db, string orgId, DateTime localToday)
        {
            const string sql = @"
                SELECT
                    COUNT(*) FILTER (
                        WHERE lower(status) IN ('present', 'ref_att_stat_001')
                    ) AS present_count,
                    COUNT(*) AS total_count
                FROM attendance
                WHERE organization_id = @organization_id
                  AND isactive = true
                  AND type = 'student'
                  AND date = @date";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "date", DbTypes.Types.Date).Value = localToday;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync())
                return "—";

            var present = reader["present_count"] == DBNull.Value ? 0 : Convert.ToInt64(reader["present_count"]);
            var total = reader["total_count"] == DBNull.Value ? 0 : Convert.ToInt64(reader["total_count"]);
            if (total <= 0)
                return "—";

            var rate = (int)Math.Round(100.0 * present / total, MidpointRounding.AwayFromZero);
            return $"{rate}%";
        }

        public async Task<(long count, List<DashboardStudentDayRow> list)> GetAbsentStudentsTodayAsync(
            IDb db, string orgId, DateTime localToday, int limit)
        {
            const string sql = @"
                SELECT
                    a.student_id,
                    COALESCE(a.student_name, '') AS student_name,
                    COALESCE(a.class_id, '') AS class_id,
                    COALESCE(a.class_name, '') AS class_name,
                    a.status
                FROM attendance a
                WHERE a.organization_id = @organization_id
                  AND a.isactive = true
                  AND a.type = 'student'
                  AND a.date = @date
                  AND lower(a.status) IN ('absent', 'ref_att_stat_002')
                ORDER BY a.class_name, a.student_name
                LIMIT @limit";

            var list = new List<DashboardStudentDayRow>();
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "date", DbTypes.Types.Date).Value = localToday;
            db.AddParameter(cmd, "limit", DbTypes.Types.Integer).Value = limit;
            using (var reader = await db.Execute(cmd))
            {
                while (await reader.ReadAsync())
                {
                    list.Add(new DashboardStudentDayRow
                    {
                        studentid = reader["student_id"]?.ToString() ?? "",
                        studentname = reader["student_name"]?.ToString() ?? "",
                        classid = reader["class_id"]?.ToString() ?? "",
                        classname = reader["class_name"]?.ToString() ?? "",
                        status = reader["status"]?.ToString() ?? "absent",
                    });
                }
            }

            var countCmd = db.GetCommand(@"
                SELECT COUNT(*)
                FROM attendance
                WHERE organization_id = @organization_id
                  AND isactive = true
                  AND type = 'student'
                  AND date = @date
                  AND lower(status) IN ('absent', 'ref_att_stat_002')");
            db.AddParameter(countCmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(countCmd, "date", DbTypes.Types.Date).Value = localToday;
            using var countReader = await db.Execute(countCmd);
            var count = await countReader.ReadAsync() && countReader[0] != DBNull.Value
                ? Convert.ToInt64(countReader[0])
                : 0;

            return (count, list);
        }

        public async Task<(long count, List<DashboardStaffLeaveRow> list)> GetStaffOnLeaveTodayAsync(
            IDb db, string orgId, DateTime localToday, int limit)
        {
            const string sql = @"
                SELECT staff_id, staff_name, leave_type, start_date, end_date
                FROM staff_leaves
                WHERE organization_id = @organization_id
                  AND is_active = true
                  AND lower(status) = @approved
                  AND start_date <= @today
                  AND end_date >= @today
                ORDER BY staff_name
                LIMIT @limit";

            var list = new List<DashboardStaffLeaveRow>();
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "approved", DbTypes.Types.String).Value = DashboardRules.StaffLeaveApprovedStatus;
            db.AddParameter(cmd, "today", DbTypes.Types.Date).Value = localToday;
            db.AddParameter(cmd, "limit", DbTypes.Types.Integer).Value = limit;
            using (var reader = await db.Execute(cmd))
            {
                while (await reader.ReadAsync())
                {
                    list.Add(new DashboardStaffLeaveRow
                    {
                        staffid = reader["staff_id"]?.ToString() ?? "",
                        staffname = reader["staff_name"]?.ToString() ?? "",
                        leavetype = reader["leave_type"]?.ToString() ?? "",
                        startdate = FormatDate(reader["start_date"]),
                        enddate = FormatDate(reader["end_date"]),
                    });
                }
            }

            var countCmd = db.GetCommand(@"
                SELECT COUNT(*)
                FROM staff_leaves
                WHERE organization_id = @organization_id
                  AND is_active = true
                  AND lower(status) = @approved
                  AND start_date <= @today
                  AND end_date >= @today");
            db.AddParameter(countCmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(countCmd, "approved", DbTypes.Types.String).Value = DashboardRules.StaffLeaveApprovedStatus;
            db.AddParameter(countCmd, "today", DbTypes.Types.Date).Value = localToday;
            using var cr = await db.Execute(countCmd);
            var count = await cr.ReadAsync() && cr[0] != DBNull.Value ? Convert.ToInt64(cr[0]) : 0;
            return (count, list);
        }

        public async Task<List<DashboardUpcomingExamRow>> GetUpcomingExamsAsync(
            IDb db, string orgId, DateTime localToday, int limit)
        {
            var refs = await referenceValueService.SelectTransaction(db, new ReferenceValueSelectReq { organizationid = orgId });
            const string sql = @"
                SELECT es.id AS session_id, es.exam_series_id, ser.name AS series_name,
                       es.subject_id, es.exam_date, es.start_time,
                       COALESCE(c.name, '') AS class_name
                FROM exam_sessions es
                INNER JOIN exam_series ser ON ser.id = es.exam_series_id AND ser.organization_id = es.organization_id
                LEFT JOIN exam_session_classes esc ON esc.exam_session_id = es.id AND esc.organization_id = es.organization_id
                LEFT JOIN classes c ON c.id = esc.class_id AND c.organization_id = esc.organization_id
                WHERE es.organization_id = @organization_id
                  AND ser.is_active = true
                  AND lower(ser.status) = lower(@series_published)
                  AND lower(es.status) = lower(@session_published)
                  AND es.exam_date >= @today
                ORDER BY es.exam_date, es.start_time
                LIMIT @limit";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "series_published", DbTypes.Types.String).Value = ExamSeriesStatuses.Published;
            db.AddParameter(cmd, "session_published", DbTypes.Types.String).Value = ExamSessionStatuses.Published;
            db.AddParameter(cmd, "today", DbTypes.Types.Date).Value = localToday;
            db.AddParameter(cmd, "limit", DbTypes.Types.Integer).Value = limit;

            var list = new List<DashboardUpcomingExamRow>();
            var subjectIds = new List<string>();
            using (var reader = await db.Execute(cmd))
            {
                while (await reader.ReadAsync())
                {
                    var subjectId = reader["subject_id"]?.ToString() ?? "";
                    subjectIds.Add(subjectId);
                    list.Add(new DashboardUpcomingExamRow
                    {
                        sessionid = reader["session_id"]?.ToString() ?? "",
                        seriesid = reader["exam_series_id"]?.ToString() ?? "",
                        seriesname = reader["series_name"]?.ToString() ?? "",
                        subjectname = subjectId,
                        examdate = FormatDate(reader["exam_date"]),
                        starttime = FormatTimeSpan(reader["start_time"]),
                        classname = reader["class_name"]?.ToString() ?? "",
                    });
                }
            }

            // Subject ids are reference values (school) or course_subjects (college); never show a raw id.
            var refNames = refs
                .Where(r => string.Equals(r.category, "subject", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(r.id))
                .GroupBy(r => r.id!, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First().name ?? "", StringComparer.OrdinalIgnoreCase);
            var names = await ExamSubjectNames.ResolveAsync(db, orgId, refNames, subjectIds);
            foreach (var row in list)
                if (names.TryGetValue(row.subjectname ?? "", out var name))
                    row.subjectname = name;
            return list;
        }

        public async Task<(List<DashboardStudentRiskRow> lowList, long insufficientCount)> GetLowAttendanceStudentsAsync(
            IDb db, string orgId, DateTime localToday, IReadOnlySet<string>? classIdFilter, int limit)
        {
            var fromDate = localToday.AddDays(-DashboardRules.AttendanceLookbackDays);

            const string sql = @"
                WITH day_stats AS (
                    SELECT
                        a.student_id,
                        COUNT(*) FILTER (WHERE lower(a.status) IN ('present', 'ref_att_stat_001')) AS present_days,
                        COUNT(*) FILTER (WHERE lower(a.status) IN ('absent', 'ref_att_stat_002')) AS absent_days,
                        COUNT(*) FILTER (WHERE lower(a.status) = 'late') AS late_days
                    FROM attendance a
                    WHERE a.organization_id = @organization_id
                      AND a.isactive = true
                      AND a.type = 'student'
                      AND a.date >= @from_date
                      AND a.date <= @to_date
                    GROUP BY a.student_id
                )
                SELECT
                    e.student_id,
                    COALESCE(s.full_name, TRIM(CONCAT(COALESCE(s.first_name, ''), ' ', COALESCE(s.last_name, ''))), '') AS student_name,
                    e.class_id,
                    COALESCE(e.class_name, c.name, '') AS class_name,
                    ds.present_days,
                    ds.absent_days,
                    ds.late_days
                FROM student_enrollments e
                INNER JOIN students s ON s.id = e.student_id AND s.organization_id = e.organization_id
                INNER JOIN day_stats ds ON ds.student_id = e.student_id
                LEFT JOIN classes c ON c.id = e.class_id AND c.organization_id = e.organization_id
                WHERE e.organization_id = @organization_id
                  AND e.is_current = true
                  AND lower(COALESCE(e.status, '')) = 'active'";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "from_date", DbTypes.Types.Date).Value = fromDate;
            db.AddParameter(cmd, "to_date", DbTypes.Types.Date).Value = localToday;

            var candidates = new List<(DashboardStudentRiskRow row, decimal? rate, bool insufficient)>();
            long insufficientCount = 0;

            using (var reader = await db.Execute(cmd))
            {
                while (await reader.ReadAsync())
                {
                    var classId = reader["class_id"]?.ToString() ?? "";
                    if (classIdFilter != null && classIdFilter.Count > 0
                        && !classIdFilter.Contains(classId))
                    {
                        continue;
                    }

                    var present = reader["present_days"] == DBNull.Value ? 0 : Convert.ToInt32(reader["present_days"]);
                    var absent = reader["absent_days"] == DBNull.Value ? 0 : Convert.ToInt32(reader["absent_days"]);
                    var late = reader["late_days"] == DBNull.Value ? 0 : Convert.ToInt32(reader["late_days"]);

                    if (!DashboardAttendanceRiskRules.TryComputeRate(present, absent, late, out var rate, out var insufficient))
                    {
                        if (insufficient)
                            insufficientCount++;
                        continue;
                    }

                    if (!DashboardAttendanceRiskRules.IsLowAttendance(rate))
                        continue;

                    candidates.Add((
                        new DashboardStudentRiskRow
                        {
                            studentid = reader["student_id"]?.ToString() ?? "",
                            studentname = reader["student_name"]?.ToString()?.Trim() ?? "",
                            classid = reader["class_id"]?.ToString() ?? "",
                            classname = reader["class_name"]?.ToString() ?? "",
                            reason = DashboardRules.RiskReasonLowAttendance,
                            metriclabel = DashboardAttendanceRiskRules.FormatRateLabel(rate),
                        },
                        rate,
                        false));
                }
            }

            var list = candidates
                .OrderBy(c => c.rate ?? 100m)
                .Take(limit)
                .Select(c => c.row)
                .ToList();

            return (list, insufficientCount);
        }

        public async Task<List<DashboardStudentRiskRow>> GetAcademicallyWeakStudentsAsync(
            IDb db, string orgId, IReadOnlySet<string>? classIdFilter, int limit)
        {
            var series = await GetLatestResultsPublishedSeriesAsync(db, orgId);
            if (series == null)
                return new List<DashboardStudentRiskRow>();

            var refs = await referenceValueService.SelectTransaction(db, new ReferenceValueSelectReq { organizationid = orgId });
            var enrollments = await studentEnrollmentService.SelectWithProfileTransaction(db, new StudentEnrollmentSelectReq
            {
                organizationid = orgId,
                iscurrent = true,
            });

            var filtered = enrollments
                .Where(e => !string.IsNullOrWhiteSpace(e.studentid) && !string.IsNullOrWhiteSpace(e.classid))
                .Where(e => classIdFilter == null || classIdFilter.Count == 0 || classIdFilter.Contains(e.classid!))
                .ToList();

            var sessions = await examSessionService.SelectTransaction(db, new ExamSessionSelectReq
            {
                organizationid = orgId,
                examseriesid = series.id,
            });

            var sessionsByClass = sessions
                .Where(s => s.classids != null && s.classids.Count > 0)
                .ToList();

            var sessionIds = sessions.Select(s => s.id).Where(id => !string.IsNullOrWhiteSpace(id)).ToList();
            var marks = await LoadMarksForEnrollmentsAsync(db, orgId, sessionIds, filtered.Select(e => e.enrollmentid).ToList());

            var weak = new List<(DashboardStudentRiskRow row, decimal sortKey)>();

            foreach (var enrollment in filtered)
            {
                var classSessions = sessionsByClass
                    .Where(s => s.classids!.Contains(enrollment.classid!, StringComparer.OrdinalIgnoreCase))
                    .ToList();
                if (classSessions.Count == 0)
                    continue;

                var subjects = new List<ExamStudentResultSubjectRow>();
                foreach (var session in classSessions)
                {
                    marks.TryGetValue(MarkKey(session.id, enrollment.enrollmentid), out var mark);
                    subjects.Add(new ExamStudentResultSubjectRow
                    {
                        sessionid = session.id,
                        subjectid = session.subjectid,
                        subjectname = ExamSubjectNames.LooksLikeId(ResolveRefName(refs, "subject", session.subjectid)) ? ExamSubjectNames.UnknownSubjectLabel : ResolveRefName(refs, "subject", session.subjectid),
                        maxmarks = session.maxmarks,
                        passingmarks = session.passingmarks,
                        marksobtained = mark?.marksobtained,
                        attendancestatus = mark?.attendancestatus ?? ExamMarkAttendanceStatuses.Pending,
                    });
                }

                if (!DashboardAcademicRiskRules.EvaluateWeakPerformance(subjects, true, out var pct, out _))
                    continue;

                weak.Add((
                    new DashboardStudentRiskRow
                    {
                        studentid = enrollment.studentid ?? "",
                        studentname = ResolveEnrollmentName(enrollment),
                        classid = enrollment.classid ?? "",
                        classname = enrollment.classname ?? "",
                        reason = DashboardRules.RiskReasonAcademic,
                        metriclabel = DashboardAcademicRiskRules.FormatAcademicMetricLabel(pct),
                    },
                    pct ?? 0m));
            }

            return weak
                .OrderBy(w => w.sortKey)
                .Take(limit)
                .Select(w => w.row)
                .ToList();
        }

        public static List<DashboardStudentRiskRow> MergeStudentsNeedingAttention(
            IReadOnlyList<DashboardStudentRiskRow> lowAttendance,
            IReadOnlyList<DashboardStudentRiskRow> academic,
            int limit)
        {
            var map = new Dictionary<string, DashboardStudentRiskRow>(StringComparer.OrdinalIgnoreCase);
            foreach (var row in lowAttendance.Concat(academic))
            {
                if (string.IsNullOrWhiteSpace(row.studentid))
                    continue;
                if (!map.TryGetValue(row.studentid, out var existing))
                {
                    map[row.studentid] = row;
                    continue;
                }

                if (!string.Equals(existing.reason, row.reason, StringComparison.OrdinalIgnoreCase))
                {
                    existing.reason = $"{existing.reason},{row.reason}";
                    existing.metriclabel = $"{existing.metriclabel}; {row.metriclabel}";
                }
            }

            return map.Values.Take(limit).ToList();
        }

        public async Task<List<DashboardNoticeRow>> GetImportantNoticesAsync(string orgId, int limit)
        {
            var notices = await schoolNoticeService.Select(new SchoolNoticeSelectReq
            {
                organizationid = orgId,
                audience = "admin",
                includemanagement = false,
            });

            return notices
                .Take(limit)
                .Select(n => new DashboardNoticeRow
                {
                    id = n.id ?? "",
                    title = n.title ?? "",
                    bodypreview = Truncate(n.body ?? "", 160),
                    audience = n.audience ?? "all",
                    publishfrom = n.publishfrom?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "",
                })
                .ToList();
        }

        public async Task<long> GetHomeworkFollowUpCountAsync(IDb db, string orgId, string? staffId, IReadOnlySet<string>? classIds, DateTime localToday)
        {
            var fallback = localToday.AddDays(-DashboardRules.HomeworkFollowUpFallbackDays);
            var sql = @"
                SELECT h.class_id, h.staff_id
                FROM homework_assignments h
                WHERE h.organization_id = @organization_id
                  AND h.is_active = true
                  AND lower(h.status) = @status
                  AND (
                        (h.due_date IS NOT NULL AND h.due_date <= @today)
                        OR (h.due_date IS NULL AND h.assigned_date <= @fallback)
                  )";

            if (!string.IsNullOrWhiteSpace(staffId))
                sql += " AND h.staff_id = @staff_id";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "status", DbTypes.Types.String).Value = DashboardRules.HomeworkStatusAssigned;
            db.AddParameter(cmd, "today", DbTypes.Types.Date).Value = localToday;
            db.AddParameter(cmd, "fallback", DbTypes.Types.Date).Value = fallback;
            if (!string.IsNullOrWhiteSpace(staffId))
                db.AddParameter(cmd, "staff_id", DbTypes.Types.String).Value = staffId!;

            long count = 0;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var classId = reader["class_id"]?.ToString() ?? "";
                if (classIds != null && classIds.Count > 0 && !classIds.Contains(classId))
                    continue;
                count++;
            }

            return count;
        }

        public async Task<(long count, List<DashboardPendingMarkRow> list)> GetDraftMarksPendingAsync(
            IDb db, string orgId, IReadOnlySet<string>? classIds, int limit)
        {
            return await GetMarksPendingByStatusAsync(
                db, orgId, classIds, limit, ExamMarksWorkflowStatuses.Draft);
        }

        public async Task<(long count, List<DashboardPendingMarkRow> list)> GetSubmittedMarksPendingAsync(
            IDb db, string orgId, IReadOnlySet<string>? classIds, int limit)
        {
            return await GetMarksPendingByStatusAsync(
                db, orgId, classIds, limit, ExamMarksWorkflowStatuses.Submitted);
        }

        private async Task<(long count, List<DashboardPendingMarkRow> list)> GetMarksPendingByStatusAsync(
            IDb db, string orgId, IReadOnlySet<string>? classIds, int limit, string marksStatus)
        {
            const string sql = @"
                SELECT r.exam_series_id, ser.name AS series_name, r.class_id,
                       COALESCE(c.name, '') AS class_name, r.marks_status
                FROM exam_class_mark_registers r
                INNER JOIN exam_series ser ON ser.id = r.exam_series_id AND ser.organization_id = r.organization_id
                LEFT JOIN classes c ON c.id = r.class_id AND c.organization_id = r.organization_id
                WHERE r.organization_id = @organization_id
                  AND lower(r.marks_status) = lower(@status)
                  AND ser.is_active = true
                  AND lower(ser.status) NOT IN ('draft', 'cancelled')
                ORDER BY ser.end_date DESC, c.name";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "status", DbTypes.Types.String).Value = marksStatus;

            var allRows = new List<DashboardPendingMarkRow>();
            using (var reader = await db.Execute(cmd))
            {
                while (await reader.ReadAsync())
                {
                    var classId = reader["class_id"]?.ToString() ?? "";
                    if (classIds != null && classIds.Count > 0 && !classIds.Contains(classId))
                        continue;

                    allRows.Add(new DashboardPendingMarkRow
                    {
                        examseriesid = reader["exam_series_id"]?.ToString() ?? "",
                        seriesname = reader["series_name"]?.ToString() ?? "",
                        classid = classId,
                        classname = reader["class_name"]?.ToString() ?? "",
                        marksstatus = reader["marks_status"]?.ToString() ?? marksStatus,
                    });
                }
            }

            var list = allRows.Take(limit).ToList();
            return (allRows.Count, list);
        }

        public async Task<AttendanceMarkedProgress> GetClassAttendanceProgressAsync(
            string orgId,
            IReadOnlyList<StaffSchedule> todaySchedules,
            IReadOnlyDictionary<string, Class> classById,
            DateTime localToday)
        {
            var dateYmd = FormatLocalDate(localToday);
            var distinctClasses = todaySchedules
                .Where(s => !string.IsNullOrWhiteSpace(s.classid))
                .GroupBy(s => s.classid!, StringComparer.OrdinalIgnoreCase)
                .ToList();

            var progress = new AttendanceMarkedProgress { totalclasses = distinctClasses.Count };

            // One attendance lookup per class, run in parallel (each opens its own connection).
            var studentsByClass = await BoundedParallel.MapAsync(distinctClasses, group => attendanceService.GetStudentsWithAttendance(new StudentsWithAttendanceReq
            {
                organizationid = orgId,
                classid = group.Key,
                date = dateYmd,
            }));
            for (var gi = 0; gi < distinctClasses.Count; gi++)
            {
                var group = distinctClasses[gi];
                var classId = group.Key;
                classById.TryGetValue(classId, out var cls);
                var students = studentsByClass[gi];

                var summary = AttendanceCompletionRules.Summarize(students);
                if (summary.iscomplete)
                {
                    progress.completedclasses++;
                    continue;
                }

                var firstSlot = group.OrderBy(s => s.starttime).First();
                progress.pendingclasses.Add(new AttendancePendingClassItem
                {
                    classid = classId,
                    classname = cls?.name ?? firstSlot.classname ?? "Class",
                    subject = firstSlot.subject ?? "Lesson",
                    timestart = FormatTimeSpan(firstSlot.starttime),
                });
            }

            return progress;
        }

        public async Task<DashboardStaffLeaveSummary> GetStaffLeaveSummaryAsync(string orgId, string staffId, DateTime localToday)
        {
            var leaves = await staffLeaveService.Select(new StaffLeaveSelectReq
            {
                organizationid = orgId,
                staffid = staffId,
            });

            var onLeave = leaves.FirstOrDefault(l =>
                string.Equals(l.status, DashboardRules.StaffLeaveApprovedStatus, StringComparison.OrdinalIgnoreCase)
                && l.startdate.Date <= localToday
                && l.enddate.Date >= localToday);

            var pending = leaves.LongCount(l =>
                string.Equals(l.status, DashboardRules.StaffLeavePendingStatus, StringComparison.OrdinalIgnoreCase));

            return new DashboardStaffLeaveSummary
            {
                onleavetoday = onLeave != null,
                leavetype = onLeave?.leavetype ?? "",
                pendingrequests = pending,
            };
        }

        private async Task<ExamSeries?> GetLatestResultsPublishedSeriesAsync(IDb db, string orgId)
        {
            const string sql = @"
                SELECT id, name, status
                FROM exam_series
                WHERE organization_id = @organization_id
                  AND is_active = true
                  AND lower(status) = lower(@status)
                ORDER BY end_date DESC NULLS LAST, updated_at DESC
                LIMIT 1";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "status", DbTypes.Types.String).Value = ExamSeriesStatuses.ResultsPublished;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync())
                return null;

            return new ExamSeries
            {
                id = reader["id"]?.ToString() ?? "",
                name = reader["name"]?.ToString() ?? "",
                status = reader["status"]?.ToString() ?? "",
                organizationid = orgId,
            };
        }

        private async Task<Dictionary<string, ExamMark>> LoadMarksForEnrollmentsAsync(
            IDb db, string orgId, IReadOnlyList<string> sessionIds, IReadOnlyList<string> enrollmentIds)
        {
            var result = new Dictionary<string, ExamMark>(StringComparer.OrdinalIgnoreCase);
            if (sessionIds.Count == 0 || enrollmentIds.Count == 0)
                return result;

            var enrollmentSet = new HashSet<string>(enrollmentIds, StringComparer.OrdinalIgnoreCase);
            var inClause = BuildInClause(sessionIds, "sid", out var sessionParams);
            var sql = $@"
                SELECT exam_session_id, student_enrollment_id, marks_obtained, attendance_status
                FROM exam_marks
                WHERE organization_id = @organization_id
                  AND exam_session_id IN ({inClause})";

            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            foreach (var (name, value) in sessionParams)
                db.AddParameter(cmd, name, DbTypes.Types.String).Value = value;

            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var enrollmentId = reader["student_enrollment_id"]?.ToString() ?? "";
                if (!enrollmentSet.Contains(enrollmentId))
                    continue;

                var sessionId = reader["exam_session_id"]?.ToString() ?? "";
                result[MarkKey(sessionId, enrollmentId)] = new ExamMark
                {
                    examsessionid = sessionId,
                    studentenrollmentid = enrollmentId,
                    marksobtained = reader["marks_obtained"] == DBNull.Value ? null : Convert.ToDecimal(reader["marks_obtained"]),
                    attendancestatus = reader["attendance_status"]?.ToString() ?? ExamMarkAttendanceStatuses.Pending,
                };
            }

            return result;
        }

        private static string BuildInClause(IReadOnlyList<string> ids, string prefix, out List<(string name, string value)> parameters)
        {
            parameters = new List<(string, string)>();
            var parts = new List<string>();
            for (var i = 0; i < ids.Count; i++)
            {
                var name = $"{prefix}{i}";
                parts.Add("@" + name);
                parameters.Add((name, ids[i]));
            }

            return parts.Count == 0 ? "NULL" : string.Join(", ", parts);
        }

        private static string MarkKey(string sessionId, string enrollmentId) =>
            $"{sessionId}|{enrollmentId}";

        private static string ResolveRefName(List<ReferenceValue> refs, string category, string? id)
        {
            if (string.IsNullOrWhiteSpace(id))
                return "";
            var match = refs.FirstOrDefault(r =>
                string.Equals(r.category, category, StringComparison.OrdinalIgnoreCase)
                && string.Equals(r.id, id, StringComparison.OrdinalIgnoreCase));
            return match?.name ?? id;
        }

        private static string ResolveEnrollmentName(StudentEnrollmentWithProfile e)
        {
            if (!string.IsNullOrWhiteSpace(e.fullname))
                return e.fullname.Trim();
            return string.Join(" ", new[] { e.firstname, e.lastname }.Where(x => !string.IsNullOrWhiteSpace(x))).Trim();
        }

        private static string FormatDate(object value)
        {
            if (value == DBNull.Value)
                return "";
            return Convert.ToDateTime(value).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        }

        private static string FormatTimeSpan(object value)
        {
            if (value == DBNull.Value)
                return "";
            if (value is TimeSpan ts)
                return DateTime.Today.Add(ts).ToString("h:mm tt", CultureInfo.InvariantCulture);
            if (TimeSpan.TryParse(value.ToString(), CultureInfo.InvariantCulture, out var parsed))
                return DateTime.Today.Add(parsed).ToString("h:mm tt", CultureInfo.InvariantCulture);
            return value.ToString() ?? "";
        }

        private static string Truncate(string text, int max)
        {
            if (string.IsNullOrEmpty(text) || text.Length <= max)
                return text;
            return text[..max].TrimEnd() + "…";
        }
    }
}
