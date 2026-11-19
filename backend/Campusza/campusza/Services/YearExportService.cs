using System.Data.Common;
using System.Globalization;
using System.Text.RegularExpressions;
using Campusza.Models.Campusza;
using Campusza.Utils;
using ClosedXML.Excel;

namespace Campusza.Services.Campusza
{
    public class YearExportService
    {
        private readonly IDbProvider dbprovider;
        private readonly OrganizationIdResolver organizationIdResolver;

        public YearExportService(IDbProvider dbprovider, OrganizationIdResolver organizationIdResolver)
        {
            this.dbprovider = dbprovider;
            this.organizationIdResolver = organizationIdResolver;
        }

        public async Task<(byte[] Bytes, string FileName)> SchoolYear(YearExportReq req)
        {
            var org = await organizationIdResolver.RequireTrustedAsync(req.organizationid, req.email);
            var year = (req.academicyear ?? "").Trim();
            if (string.IsNullOrWhiteSpace(year))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Academic year is required.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            if (await IsCollege(db, org))
                throw new AppException(AppException.ErrorCodes.BadRequest, "A college downloads a finished course, not one academic year.");

            var yearName = await YearName(db, org, year);
            var students = await Read(db, @"
                SELECT COALESCE(NULLIF(s.full_name, ''), TRIM(COALESCE(s.first_name, '') || ' ' || COALESCE(s.last_name, ''))) AS student,
                       COALESCE(s.student_id, '') AS admission_number,
                       COALESCE(NULLIF(cl.name, ''), e.class_name, '') AS class_name,
                       COALESCE(NULLIF(cl.section, ''), e.section, '') AS section,
                       COALESCE(e.roll_number, 0) AS roll,
                       COALESCE(s.phone, '') AS phone,
                       COALESCE(NULLIF(e.status, ''), 'active') AS status
                FROM student_enrollments e
                JOIN students s ON s.id = e.student_id AND s.organization_id = e.organization_id
                LEFT JOIN classes cl ON cl.id = e.class_id AND cl.organization_id = e.organization_id
                WHERE e.organization_id = @organization_id AND e.is_active = true
                  AND " + AcademicYearScope.MatchSql("e.academic_year") + @"
                ORDER BY class_name, roll, student",
                ("organization_id", org), ("academic_year", year));

            var classes = await Read(db, @"
                SELECT COALESCE(c.name, '') AS class_name,
                       COALESCE(c.grade, '') AS grade,
                       COALESCE(c.section, '') AS section,
                       COALESCE(t.name, '') AS term,
                       @year_label AS academic_year
                FROM classes c
                LEFT JOIN terms t ON t.id = c.term_id
                WHERE c.organization_id = @organization_id AND c.is_active = true
                  AND " + AcademicYearScope.MatchSql("c.academic_year") + @"
                ORDER BY class_name",
                ("organization_id", org), ("academic_year", year), ("year_label", yearName));

            var fees = await Read(db, @"
                SELECT COALESCE(student_name, '') AS student,
                       COALESCE(title, '') AS fee,
                       COALESCE(class_name, '') AS class_name,
                       COALESCE(term_name, '') AS term,
                       total_amount AS billed,
                       paid_amount AS paid,
                       CASE WHEN LOWER(COALESCE(status, '')) = 'waived' THEN 0
                            ELSE GREATEST(total_amount - paid_amount, 0) END AS pending,
                       COALESCE(status, '') AS status,
                       due_date
                FROM student_fees
                WHERE organization_id = @organization_id AND is_active = true
                  AND " + AcademicYearScope.MatchSql("academic_year") + @"
                ORDER BY student, due_date",
                ("organization_id", org), ("academic_year", year));

            var attendance = await Read(db, @"
                SELECT COALESCE(NULLIF(s.full_name, ''), NULLIF(a.student_name, ''), a.student_id) AS student,
                       COUNT(*) AS days_marked,
                       COUNT(*) FILTER (WHERE LOWER(COALESCE(a.status, '')) IN ('present', 'late')) AS days_present
                FROM attendance a
                LEFT JOIN students s ON s.id = a.student_id AND s.organization_id = a.organization_id
                WHERE a.organization_id = @organization_id AND a.isactive = true
                  AND COALESCE(a.student_id, '') <> ''
                  AND " + AcademicYearScope.MatchSql("a.academic_year") + @"
                GROUP BY a.student_id, s.full_name, a.student_name
                ORDER BY student",
                ("organization_id", org), ("academic_year", year));

            var homework = await Read(db, @"
                SELECT COALESCE(title, '') AS title,
                       COALESCE(class_name, '') AS class_name,
                       COALESCE(subject, '') AS subject,
                       assigned_date,
                       due_date,
                       COALESCE(status, '') AS status
                FROM homework_assignments
                WHERE organization_id = @organization_id AND is_active = true
                  AND " + AcademicYearScope.MatchSql("academic_year") + @"
                ORDER BY assigned_date, class_name, title",
                ("organization_id", org), ("academic_year", year));

            var results = await Read(db, @"
                SELECT COALESCE(NULLIF(st.full_name, ''), '') AS student,
                       es.name AS exam,
                       sess.exam_date,
                       COALESCE(NULLIF(sub.name, ''), sess.subject_id, '') AS subject,
                       m.marks_obtained AS marks,
                       sess.max_marks,
                       m.attendance_status
                FROM exam_marks m
                JOIN exam_sessions sess ON sess.id = m.exam_session_id
                JOIN exam_series es ON es.id = sess.exam_series_id
                JOIN student_enrollments e ON e.id = m.student_enrollment_id
                JOIN students st ON st.id = e.student_id
                LEFT JOIN reference_values sub ON sub.id::text = sess.subject_id
                WHERE m.organization_id = @organization_id
                  AND es.is_active = true
                  AND es.status = 'Results Published'
                  AND " + AcademicYearScope.MatchSql("es.academic_year") + @"
                ORDER BY es.name, sess.exam_date, student",
                ("organization_id", org), ("academic_year", year));

            var bytes = Workbook(
                ("Students", students),
                ("Classes", classes),
                ("Fees", fees),
                ("Attendance", attendance),
                ("Homework", homework),
                ("Results", results));
            return (bytes, SafeFile("Campusza-" + yearName) + ".xlsx");
        }

        public async Task<(byte[] Bytes, string FileName)> CollegeBatch(YearExportReq req)
        {
            var org = await organizationIdResolver.RequireTrustedAsync(req.organizationid, req.email);
            var batchId = (req.admissionbatchid ?? "").Trim();
            if (string.IsNullOrWhiteSpace(batchId))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Course batch is required.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            if (!await IsCollege(db, org))
                throw new AppException(AppException.ErrorCodes.BadRequest, "A school downloads one academic year.");

            var head = await Read(db, @"
                SELECT c.course_code, c.course_name, COALESCE(b.batch_name, '') AS batch_name,
                       COALESCE(rv.name, '') AS admission_year, c.duration_years, b.status
                FROM admission_batches b
                JOIN college_courses c ON c.id = b.course_id
                LEFT JOIN reference_values rv ON rv.id::text = b.admission_academic_year_id
                WHERE b.organization_id = @organization_id AND b.id = @batch_id AND b.is_active = true",
                ("organization_id", org), ("batch_id", batchId));
            if (head.Rows.Count == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Course batch was not found.");
            var status = head.Rows[0].Length > 5 ? head.Rows[0][5] : "";
            if (!string.Equals((status ?? "").Trim(), "completed", StringComparison.OrdinalIgnoreCase))
                throw new AppException(AppException.ErrorCodes.BadRequest, "This course can be downloaded after it is complete.");

            var members = @"
                SELECT student_id FROM student_course_enrollments
                WHERE organization_id = @organization_id AND admission_batch_id = @batch_id AND is_active = true
                UNION
                SELECT se.student_id
                FROM classes c
                JOIN student_enrollments se ON se.class_id = c.id AND se.organization_id = c.organization_id AND se.is_active = true
                WHERE c.organization_id = @organization_id AND c.admission_batch_id = @batch_id AND c.is_active = true";

            var students = await Read(db, @"
                SELECT COALESCE(NULLIF(s.full_name, ''), TRIM(COALESCE(s.first_name, '') || ' ' || COALESCE(s.last_name, ''))) AS student,
                       COALESCE(s.student_id, '') AS admission_number,
                       COALESCE(s.phone, '') AS phone,
                       COALESCE(s.parent_guardian_name, '') AS parent,
                       COALESCE(NULLIF(cl.section, ''), NULLIF(se.section, ''), NULLIF(s.section, ''), '') AS section,
                       COALESCE(NULLIF(sem.semester_name, ''), '') AS last_semester,
                       COALESCE(t.marked_count, 0) AS days_marked,
                       COALESCE(t.present_count, 0) AS days_present
                FROM (" + members + @") m
                JOIN students s ON s.id = m.student_id
                LEFT JOIN student_enrollments se
                  ON se.organization_id = @organization_id AND se.student_id = s.id AND se.is_current = true AND se.is_active = true
                LEFT JOIN classes cl ON cl.id = se.class_id
                LEFT JOIN batch_semester_progress bp ON bp.id = cl.batch_semester_progress_id
                LEFT JOIN course_semesters sem ON sem.id = bp.course_semester_id
                LEFT JOIN student_attendance_totals t ON t.organization_id = @organization_id AND t.student_id = s.id
                ORDER BY student",
                ("organization_id", org), ("batch_id", batchId));

            var semesters = await Read(db, @"
                SELECT sem.semester_name, p.status,
                       COALESCE(t.name, '') AS term,
                       p.start_date, p.end_date
                FROM batch_semester_progress p
                JOIN course_semesters sem ON sem.id = p.course_semester_id
                LEFT JOIN terms t ON t.id = p.academic_term_id
                WHERE p.organization_id = @organization_id AND p.admission_batch_id = @batch_id
                ORDER BY sem.semester_no",
                ("organization_id", org), ("batch_id", batchId));

            var fees = await Read(db, @"
                SELECT COALESCE(f.student_name, '') AS student,
                       COALESCE(NULLIF(y.name, ''), f.academic_year, '') AS academic_year,
                       COALESCE(f.term_name, '') AS term,
                       COALESCE(f.title, '') AS fee,
                       f.total_amount AS billed,
                       f.paid_amount AS paid,
                       CASE WHEN LOWER(COALESCE(f.status, '')) = 'waived' THEN 0
                            ELSE GREATEST(f.total_amount - f.paid_amount, 0) END AS pending,
                       COALESCE(f.status, '') AS status
                FROM student_fees f
                LEFT JOIN reference_values y ON y.id::text = f.academic_year
                WHERE f.organization_id = @organization_id AND f.is_active = true
                  AND f.student_id IN (" + members + @")
                ORDER BY student, academic_year, fee",
                ("organization_id", org), ("batch_id", batchId));

            var results = await Read(db, @"
                SELECT COALESCE(NULLIF(st.full_name, ''), '') AS student,
                       es.name AS exam,
                       COALESCE(NULLIF(yr.name, ''), es.academic_year, '') AS academic_year,
                       sess.exam_date,
                       COALESCE(NULLIF(sub.name, ''), sess.subject_id, '') AS subject,
                       m.marks_obtained AS marks,
                       sess.max_marks,
                       m.attendance_status
                FROM exam_marks m
                JOIN exam_sessions sess ON sess.id = m.exam_session_id
                JOIN exam_series es ON es.id = sess.exam_series_id
                JOIN student_enrollments e ON e.id = m.student_enrollment_id
                JOIN students st ON st.id = e.student_id
                LEFT JOIN reference_values sub ON sub.id::text = sess.subject_id
                LEFT JOIN reference_values yr ON yr.id::text = es.academic_year
                WHERE m.organization_id = @organization_id
                  AND es.is_active = true
                  AND es.status = 'Results Published'
                  AND e.student_id IN (" + members + @")
                ORDER BY academic_year, es.name, student",
                ("organization_id", org), ("batch_id", batchId));

            var code = head.Rows[0][0];
            var admission = head.Rows[0][3];
            var years = head.Rows[0][4];
            var label = code + "-" + Span(admission, years);
            var bytes = Workbook(
                ("Course", head),
                ("Students", students),
                ("Semesters", semesters),
                ("Fees", fees),
                ("Results", results));
            return (bytes, SafeFile("Campusza-" + label) + ".xlsx");
        }

        private static string Span(string admissionYear, string durationText)
        {
            var match = Regex.Match(admissionYear ?? "", @"\d{4}");
            if (!match.Success || !int.TryParse(durationText, NumberStyles.Integer, CultureInfo.InvariantCulture, out var years) || years <= 0)
                return string.IsNullOrWhiteSpace(admissionYear) ? "course" : admissionYear;
            return match.Value + "-" + (int.Parse(match.Value, CultureInfo.InvariantCulture) + years).ToString(CultureInfo.InvariantCulture);
        }

        private async Task<string> YearName(IDb db, string org, string year)
        {
            var rows = await Read(db, @"
                SELECT name FROM reference_values
                WHERE category = 'academic_year' AND is_active = true
                  AND organization_id = @organization_id
                  AND (id::text = @academic_year OR LOWER(TRIM(name)) = LOWER(TRIM(@academic_year))
                       OR LOWER(TRIM(COALESCE(code, ''))) = LOWER(TRIM(@academic_year)))
                LIMIT 1",
                ("organization_id", org), ("academic_year", year));
            if (rows.Rows.Count > 0 && !string.IsNullOrWhiteSpace(rows.Rows[0][0]))
                return rows.Rows[0][0];
            return year;
        }

        private async Task<bool> IsCollege(IDb db, string org)
        {
            var rows = await Read(db, "SELECT COALESCE(type, '') FROM organizations WHERE id::text = @organization_id LIMIT 1",
                ("organization_id", org));
            var type = rows.Rows.Count == 0 ? "" : rows.Rows[0][0].Trim().ToLowerInvariant();
            return type is "college" or "university";
        }

        private async Task<SheetData> Read(IDb db, string sql, params (string Name, string Value)[] args)
        {
            var command = db.GetCommand(sql);
            foreach (var arg in args)
                db.AddParameter(command, arg.Name, DbTypes.Types.String).Value = arg.Value ?? "";
            using var reader = await db.Execute(command);
            var headers = new string[reader.FieldCount];
            for (var i = 0; i < reader.FieldCount; i++)
                headers[i] = Title(reader.GetName(i));
            var rows = new List<string[]>();
            while (await reader.ReadAsync())
            {
                var row = new string[reader.FieldCount];
                for (var i = 0; i < reader.FieldCount; i++)
                    row[i] = Format(reader, i);
                rows.Add(row);
            }
            return new SheetData(headers, rows);
        }

        private static string Format(DbDataReader reader, int index)
        {
            if (reader.IsDBNull(index)) return "";
            var value = reader.GetValue(index);
            if (value is DateTime date) return date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            return Convert.ToString(value, CultureInfo.InvariantCulture) ?? "";
        }

        private static string Title(string name)
        {
            var text = (name ?? "").Replace('_', ' ').Trim();
            if (text.Length == 0) return text;
            return CultureInfo.InvariantCulture.TextInfo.ToTitleCase(text);
        }

        private static byte[] Workbook(params (string Name, SheetData Sheet)[] sheets)
        {
            using var workbook = new XLWorkbook();
            foreach (var (name, sheet) in sheets)
            {
                var ws = workbook.Worksheets.Add(name.Length > 31 ? name[..31] : name);
                for (var c = 0; c < sheet.Headers.Length; c++)
                {
                    ws.Cell(1, c + 1).Value = sheet.Headers[c];
                    ws.Cell(1, c + 1).Style.Font.Bold = true;
                }
                for (var r = 0; r < sheet.Rows.Count; r++)
                {
                    for (var c = 0; c < sheet.Rows[r].Length; c++)
                        ws.Cell(r + 2, c + 1).Value = sheet.Rows[r][c];
                }
                ws.SheetView.FreezeRows(1);
                ws.Columns().Width = 22;
            }
            using var stream = new MemoryStream();
            workbook.SaveAs(stream);
            return stream.ToArray();
        }

        private static string SafeFile(string name)
        {
            var cleaned = Regex.Replace(name ?? "Campusza", @"[^\w\-]+", "-").Trim('-');
            return string.IsNullOrWhiteSpace(cleaned) ? "Campusza" : cleaned;
        }

        private sealed record SheetData(string[] Headers, List<string[]> Rows);
    }
}
