using System.Data.Common;
using System.Globalization;
using System.Text.RegularExpressions;
using Campusza.Models.Campusza;
using Campusza.Utils;
using Npgsql;

namespace Campusza.Services.Campusza
{
    public class CollegeService
    {
        private readonly IDbProvider dbprovider;
        private readonly RequestState requeststate;

        public CollegeService(IDbProvider dbprovider, RequestState requeststate)
        {
            this.dbprovider = dbprovider;
            this.requeststate = requeststate;
        }

        public async Task<CollegeInstitution> Institution(CollegeOrgReq req)
        {
            var org = Org(req.organizationid);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var type = await LoadInstitutionType(db, org);
            return new CollegeInstitution
            {
                organizationid = org,
                institutiontype = string.IsNullOrWhiteSpace(type) ? "school" : type,
                iscollege = IsCollege(type)
            };
        }

        public async Task<List<CollegeCourse>> SelectCourses(CollegeOrgReq req)
        {
            var org = await OpenCollege(req.organizationid);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            return await LoadCourses(db, org);
        }

        public async Task<CollegeCourse> SaveCourse(CollegeCourse course)
        {
            var org = await OpenCollege(course.organizationid);
            course.organizationid = org;
            var code = (course.coursecode ?? "").Trim().ToUpperInvariant();
            var name = (course.coursename ?? "").Trim();
            if (code.Length == 0 || name.Length == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Course code and name are required.");
            if (course.durationyears < 1 || course.durationyears > 6)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Course duration must be between 1 and 6 years.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await db.BeginTransaction();
            try
            {
                if (string.IsNullOrWhiteSpace(course.id))
                {
                    var existing = (await LoadCourses(db, org))
                        .FirstOrDefault(c => string.Equals(c.coursecode, code, StringComparison.OrdinalIgnoreCase));
                    if (existing != null)
                    {
                        course.id = existing.id;
                        await Exec(db, @"
                            UPDATE college_courses
                            SET course_name = @course_name, updated_at = @now, updated_by = @actor
                            WHERE id = @id AND organization_id = @organization_id AND is_active = true",
                            ("course_name", name),
                            ("now", DateTime.UtcNow),
                            ("actor", Actor()),
                            ("id", course.id),
                            ("organization_id", org));
                    }
                    else
                    {
                        await EnsureCourseCodeFree(db, org, code, "");
                        course.id = Guid.NewGuid().ToString();
                        course.totalsemesters = course.durationyears * 2;
                        var now = DateTime.UtcNow;
                        var actor = Actor();
                        await Exec(db, @"
                            INSERT INTO college_courses (
                                id, organization_id, course_code, course_name, duration_years, total_semesters,
                                is_active, created_at, updated_at, created_by, updated_by)
                            VALUES (
                                @id, @organization_id, @course_code, @course_name, @duration_years, @total_semesters,
                                true, @now, @now, @actor, @actor)",
                            ("id", course.id),
                            ("organization_id", org),
                            ("course_code", code),
                            ("course_name", name),
                            ("duration_years", course.durationyears),
                            ("total_semesters", course.totalsemesters),
                            ("now", now),
                            ("actor", actor));

                        var versionId = Guid.NewGuid().ToString();
                        await Exec(db, @"
                            INSERT INTO course_versions (
                                id, organization_id, course_id, version_name, effective_from_year, is_active, created_at, updated_at)
                            VALUES (@id, @organization_id, @course_id, @version_name, @year, true, @now, @now)",
                            ("id", versionId),
                            ("organization_id", org),
                            ("course_id", course.id),
                            ("version_name", "Initial regulations"),
                            ("year", now.Year),
                            ("now", now));

                        for (var n = 1; n <= course.totalsemesters; n++)
                        {
                            await Exec(db, @"
                                INSERT INTO course_semesters (
                                    id, organization_id, course_version_id, semester_no, year_no, semester_name)
                                VALUES (@id, @organization_id, @version_id, @semester_no, @year_no, @semester_name)",
                                ("id", Guid.NewGuid().ToString()),
                                ("organization_id", org),
                                ("version_id", versionId),
                                ("semester_no", n),
                                ("year_no", (n + 1) / 2),
                                ("semester_name", "Semester " + n.ToString(CultureInfo.InvariantCulture)));
                        }
                    }
                }
                else
                {
                    await EnsureCourseCodeFree(db, org, code, course.id);
                    await Exec(db, @"
                        UPDATE college_courses
                        SET course_code = @course_code, course_name = @course_name, updated_at = @now, updated_by = @actor
                        WHERE id = @id AND organization_id = @organization_id AND is_active = true",
                        ("course_code", code),
                        ("course_name", name),
                        ("now", DateTime.UtcNow),
                        ("actor", Actor()),
                        ("id", course.id),
                        ("organization_id", org));
                }

                await db.CommitTransaction();
            }
            catch
            {
                await db.RollbackTransaction();
                throw;
            }

            using IDb read = await dbprovider.GetDb();
            await read.Connect();
            var saved = (await LoadCourses(read, org)).FirstOrDefault(c => c.id == course.id);
            return saved ?? course;
        }

        public async Task<bool> DeleteCourse(CollegeSubjectDeleteReq req)
        {
            var org = await OpenCollege(req.organizationid);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var used = await ScalarInt(db, @"
                SELECT COUNT(*) FROM admission_batches
                WHERE organization_id = @organization_id AND course_id = @id AND is_active = true",
                ("organization_id", org), ("id", req.id ?? ""));
            if (used > 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "This course has an admission batch. Close the batch before removing the course.");
            await Exec(db, @"
                UPDATE college_courses
                SET is_active = false, updated_at = @now, updated_by = @actor
                WHERE id = @id AND organization_id = @organization_id",
                ("now", DateTime.UtcNow), ("actor", Actor()), ("id", req.id ?? ""), ("organization_id", org));
            return true;
        }

        public async Task<CollegeSubject> SaveSubject(CollegeSubject subject)
        {
            var org = await OpenCollege(subject.organizationid);
            var code = (subject.subjectcode ?? "").Trim().ToUpperInvariant();
            var name = (subject.subjectname ?? "").Trim();
            if (string.IsNullOrWhiteSpace(subject.coursesemesterid) || code.Length == 0 || name.Length == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Semester, subject code, and subject name are required.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var semesterOrg = await ScalarString(db, @"
                SELECT organization_id FROM course_semesters WHERE id = @id",
                ("id", subject.coursesemesterid));
            if (!string.Equals(semesterOrg, org, StringComparison.Ordinal))
                throw new AppException(AppException.ErrorCodes.BadRequest, "That semester is not in this college.");

            var now = DateTime.UtcNow;
            if (string.IsNullOrWhiteSpace(subject.id))
            {
                subject.id = await ScalarString(db, @"
                    SELECT id FROM course_subjects
                    WHERE organization_id = @organization_id
                      AND course_semester_id = @course_semester_id
                      AND subject_code = @subject_code
                    LIMIT 1",
                    ("organization_id", org),
                    ("course_semester_id", subject.coursesemesterid),
                    ("subject_code", code));
            }

            if (string.IsNullOrWhiteSpace(subject.id))
            {
                subject.id = Guid.NewGuid().ToString();
                await Exec(db, @"
                    INSERT INTO course_subjects (
                        id, organization_id, course_semester_id, subject_code, subject_name, is_active, created_at, updated_at)
                    VALUES (@id, @organization_id, @course_semester_id, @subject_code, @subject_name, true, @now, @now)",
                    ("id", subject.id),
                    ("organization_id", org),
                    ("course_semester_id", subject.coursesemesterid),
                    ("subject_code", code),
                    ("subject_name", name),
                    ("now", now));
            }
            else
            {
                await Exec(db, @"
                    UPDATE course_subjects
                    SET subject_code = @subject_code, subject_name = @subject_name, is_active = true, updated_at = @now
                    WHERE id = @id AND organization_id = @organization_id",
                    ("subject_code", code),
                    ("subject_name", name),
                    ("now", now),
                    ("id", subject.id),
                    ("organization_id", org));
            }

            await CopySemesterSubjectsToClasses(db, org, subject.coursesemesterid);
            subject.organizationid = org;
            subject.subjectcode = code;
            subject.subjectname = name;
            subject.isactive = true;
            return subject;
        }

        public async Task<bool> DeleteSubject(CollegeSubjectDeleteReq req)
        {
            var org = await OpenCollege(req.organizationid);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var now = DateTime.UtcNow;
            await Exec(db, @"
                UPDATE course_subjects SET is_active = false, updated_at = @now
                WHERE id = @id AND organization_id = @organization_id",
                ("now", now), ("id", req.id ?? ""), ("organization_id", org));
            await Exec(db, @"
                UPDATE college_teaching_assignments
                SET is_active = false, updated_at = @now, updated_by = @actor
                WHERE course_subject_id = @id AND organization_id = @organization_id AND is_active = true",
                ("now", now), ("actor", Actor()), ("id", req.id ?? ""), ("organization_id", org));
            return true;
        }

        public async Task<List<AdmissionBatch>> SelectBatches(CollegeOrgReq req)
        {
            var org = await OpenCollege(req.organizationid);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            return await LoadBatches(db, org);
        }

        public async Task<List<CollegeBatchReport>> SelectBatchAnalytics(CollegeOrgReq req)
        {
            var org = await OpenCollege(req.organizationid);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();

            var reports = new List<CollegeBatchReport>();
            var header = db.GetCommand(@"
                SELECT b.id, b.batch_name, b.status, c.course_code, c.course_name, c.duration_years,
                       COALESCE(rv.name, '') AS year_name,
                       (SELECT s.semester_name FROM batch_semester_progress p
                          JOIN course_semesters s ON s.id = p.course_semester_id
                          WHERE p.admission_batch_id = b.id AND p.status = 'active'
                          LIMIT 1) AS current_semester
                FROM admission_batches b
                JOIN college_courses c ON c.id = b.course_id
                LEFT JOIN reference_values rv ON rv.id::text = b.admission_academic_year_id
                WHERE b.organization_id = @organization_id AND b.is_active = true
                ORDER BY c.course_code, b.batch_name");
            db.AddParameter(header, "organization_id", DbTypes.Types.String).Value = org;
            using (var reader = await db.Execute(header))
            {
                while (await reader.ReadAsync())
                {
                    var id = S(reader, "id");
                    var code = S(reader, "course_code");
                    var batchName = S(reader, "batch_name");
                    var span = YearSpan(S(reader, "year_name"), I(reader, "duration_years"));
                    var report = new CollegeBatchReport
                    {
                        admissionbatchid = id,
                        coursecode = code,
                        coursename = S(reader, "course_name"),
                        batchname = batchName,
                        yearspan = span,
                        label = code + " · " + (string.IsNullOrWhiteSpace(span) ? batchName : span),
                        durationyears = I(reader, "duration_years"),
                        currentsemester = S(reader, "current_semester"),
                        status = S(reader, "status")
                    };
                    reports.Add(report);
                }
            }

            await FillBatchTotals(db, org, reports);
            return reports;
        }

        public async Task<CollegeBatchStudentPage> SelectBatchStudents(CollegeBatchStudentPageReq req)
        {
            var org = await OpenCollege(req.organizationid);
            if (string.IsNullOrWhiteSpace(req.admissionbatchid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Batch is required.");
            var size = req.pagesize <= 0 ? 50 : Math.Clamp(req.pagesize, 1, 100);
            var page = req.page <= 0 ? 1 : req.page;
            var search = (req.search ?? "").Trim();

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var total = await ScalarInt(db, "SELECT COUNT(*) FROM (" + BatchStudentSelectSql + ") counted",
                ("organization_id", org),
                ("batch_id", req.admissionbatchid.Trim()),
                ("search", "%" + search + "%"));

            var list = new List<CollegeBatchStudent>();
            var cmd = db.GetCommand(BatchStudentSelectSql + @"
                ORDER BY full_name
                LIMIT @limit OFFSET @offset");
            Bind(db, cmd, new (string, object)[]
            {
                ("organization_id", org),
                ("batch_id", req.admissionbatchid.Trim()),
                ("search", "%" + search + "%")
            });
            db.AddParameter(cmd, "limit", DbTypes.Types.Integer).Value = size;
            db.AddParameter(cmd, "offset", DbTypes.Types.Integer).Value = (page - 1) * size;
            using (var reader = await db.Execute(cmd))
            {
                while (await reader.ReadAsync())
                    list.Add(MapBatchStudent(reader));
            }

            return new CollegeBatchStudentPage
            {
                admissionbatchid = req.admissionbatchid.Trim(),
                page = page,
                pagesize = size,
                totalcount = total,
                students = list
            };
        }

        public async Task<List<CollegeBatchFee>> SelectBatchStudentFees(CollegeBatchStudentPageReq req)
        {
            var org = await OpenCollege(req.organizationid);
            if (string.IsNullOrWhiteSpace(req.studentid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Student is required.");
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var list = new List<CollegeBatchFee>();
            var cmd = db.GetCommand(@"
                SELECT f.title,
                       COALESCE(NULLIF(y.name, ''), f.academic_year, '') AS academic_year,
                       COALESCE(f.term_name, '') AS term_name,
                       COALESCE(f.class_name, '') AS class_name,
                       f.status, f.due_date, f.total_amount, f.paid_amount
                FROM student_fees f
                LEFT JOIN reference_values y ON y.id::text = f.academic_year
                WHERE f.organization_id = @organization_id AND f.student_id = @student_id AND f.is_active = true
                ORDER BY f.due_date DESC NULLS LAST, f.title");
            Bind(db, cmd, new (string, object)[]
            {
                ("organization_id", org),
                ("student_id", req.studentid.Trim())
            });
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var total = Money(reader, "total_amount");
                var paid = Money(reader, "paid_amount");
                var status = S(reader, "status");
                list.Add(new CollegeBatchFee
                {
                    title = S(reader, "title"),
                    academicyear = S(reader, "academic_year"),
                    termname = S(reader, "term_name"),
                    classname = S(reader, "class_name"),
                    status = status,
                    duedate = D(reader, "due_date"),
                    totalamount = total,
                    paidamount = paid,
                    pendingamount = string.Equals(status, "waived", StringComparison.OrdinalIgnoreCase) ? 0m : Math.Max(0m, total - paid)
                });
            }
            return list;
        }

        private async Task FillBatchTotals(IDb db, string org, List<CollegeBatchReport> reports)
        {
            if (reports.Count == 0) return;
            var byId = reports.ToDictionary(r => r.admissionbatchid, StringComparer.Ordinal);
            var counts = db.GetCommand(@"
                SELECT admission_batch_id, COUNT(DISTINCT student_id) AS student_count
                FROM (" + BatchMembersSql + @") m
                GROUP BY admission_batch_id");
            db.AddParameter(counts, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(counts, "batch_id", DbTypes.Types.String).Value = "";
            using (var reader = await db.Execute(counts))
            {
                while (await reader.ReadAsync())
                {
                    if (byId.TryGetValue(S(reader, "admission_batch_id"), out var report))
                        report.studentcount = I(reader, "student_count");
                }
            }

            var money = db.GetCommand(@"
                SELECT m.admission_batch_id,
                       COALESCE(SUM(fs.total_amount), 0) AS feetotal,
                       COALESCE(SUM(fs.paid_amount), 0) AS feepaid,
                       COALESCE(SUM(fs.pending_amount), 0) AS feepending
                FROM (SELECT DISTINCT admission_batch_id, student_id FROM (" + BatchMembersSql + @") raw) m
                LEFT JOIN (
                    SELECT student_id,
                           SUM(total_amount) AS total_amount,
                           SUM(paid_amount) AS paid_amount,
                           SUM(CASE WHEN LOWER(COALESCE(status, '')) = 'waived' THEN 0
                                    ELSE GREATEST(total_amount - paid_amount, 0) END) AS pending_amount
                    FROM student_fees
                    WHERE organization_id = @organization_id AND is_active = true
                    GROUP BY student_id
                ) fs ON fs.student_id = m.student_id
                GROUP BY m.admission_batch_id");
            db.AddParameter(money, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(money, "batch_id", DbTypes.Types.String).Value = "";
            using (var reader = await db.Execute(money))
            {
                while (await reader.ReadAsync())
                {
                    if (!byId.TryGetValue(S(reader, "admission_batch_id"), out var report)) continue;
                    report.feetotal = Money(reader, "feetotal");
                    report.feepaid = Money(reader, "feepaid");
                    report.feepending = Money(reader, "feepending");
                }
            }

            var sections = db.GetCommand(@"
                SELECT DISTINCT m.admission_batch_id,
                       COALESCE(NULLIF(cl.section, ''), NULLIF(se.section, ''), NULLIF(s.section, ''), '') AS section
                FROM (SELECT DISTINCT admission_batch_id, student_id FROM (" + BatchMembersSql + @") raw) m
                JOIN students s ON s.id = m.student_id
                LEFT JOIN student_enrollments se
                  ON se.organization_id = @organization_id AND se.student_id = s.id
                 AND se.is_current = true AND se.is_active = true
                LEFT JOIN classes cl ON cl.id = se.class_id
                WHERE COALESCE(NULLIF(cl.section, ''), NULLIF(se.section, ''), NULLIF(s.section, ''), '') <> ''");
            db.AddParameter(sections, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(sections, "batch_id", DbTypes.Types.String).Value = "";
            using (var reader = await db.Execute(sections))
            {
                while (await reader.ReadAsync())
                {
                    if (!byId.TryGetValue(S(reader, "admission_batch_id"), out var report)) continue;
                    var section = S(reader, "section");
                    if (!report.sections.Contains(section, StringComparer.OrdinalIgnoreCase))
                        report.sections.Add(section);
                }
            }
            foreach (var report in reports)
                report.sections.Sort(StringComparer.OrdinalIgnoreCase);
        }

        private static CollegeBatchStudent MapBatchStudent(DbDataReader reader)
        {
            return new CollegeBatchStudent
            {
                admissionbatchid = S(reader, "admission_batch_id"),
                studentid = S(reader, "student_id"),
                studentcode = S(reader, "student_code"),
                fullname = S(reader, "full_name").Trim(),
                phone = S(reader, "phone"),
                email = S(reader, "email"),
                gender = S(reader, "gender"),
                dateofbirth = D(reader, "date_of_birth"),
                parentname = S(reader, "parent_name"),
                parentphone = S(reader, "parent_phone"),
                rollnumber = I(reader, "roll_number"),
                coursestatus = S(reader, "course_status"),
                classname = S(reader, "class_name"),
                section = S(reader, "section"),
                semestername = S(reader, "semester_name"),
                attendancemarked = I(reader, "marked"),
                attendancepresent = I(reader, "present"),
                feetotal = Money(reader, "feetotal"),
                feepaid = Money(reader, "feepaid"),
                feepending = Money(reader, "feepending")
            };
        }

        private const string BatchMembersSql = @"
            SELECT admission_batch_id, student_id
            FROM student_course_enrollments
            WHERE organization_id = @organization_id AND is_active = true
              AND (@batch_id = '' OR admission_batch_id = @batch_id)
            UNION
            SELECT c.admission_batch_id, se.student_id
            FROM classes c
            JOIN student_enrollments se
              ON se.class_id = c.id AND se.organization_id = c.organization_id
             AND se.is_current = true AND se.is_active = true
            WHERE c.organization_id = @organization_id AND c.is_active = true
              AND COALESCE(c.admission_batch_id, '') <> ''
              AND (@batch_id = '' OR c.admission_batch_id = @batch_id)";

        private const string BatchStudentSelectSql = @"
            SELECT m.admission_batch_id, s.id AS student_id, COALESCE(s.student_id, '') AS student_code,
                   COALESCE(NULLIF(s.full_name, ''), TRIM(COALESCE(s.first_name, '') || ' ' || COALESCE(s.last_name, ''))) AS full_name,
                   COALESCE(s.phone, '') AS phone, COALESCE(s.email, '') AS email, COALESCE(s.gender, '') AS gender,
                   s.date_of_birth, COALESCE(s.parent_guardian_name, '') AS parent_name,
                   COALESCE(s.parent_guardian_phone, '') AS parent_phone, COALESCE(s.roll_number, 0) AS roll_number,
                   COALESCE(m.course_status, 'active') AS course_status,
                   COALESCE(NULLIF(cl.name, ''), NULLIF(se.class_name, ''), NULLIF(s.class_name, ''), '') AS class_name,
                   COALESCE(NULLIF(cl.section, ''), NULLIF(se.section, ''), NULLIF(s.section, ''), '') AS section,
                   COALESCE(NULLIF(sem.semester_name, ''), NULLIF(se.grade, ''), NULLIF(s.grade, ''), '') AS semester_name,
                   COALESCE(t.marked_count, 0) AS marked, COALESCE(t.present_count, 0) AS present,
                   COALESCE(fs.total_amount, 0) AS feetotal, COALESCE(fs.paid_amount, 0) AS feepaid,
                   COALESCE(fs.pending_amount, 0) AS feepending
            FROM (
                SELECT admission_batch_id, student_id, MAX(course_status) AS course_status
                FROM (
                    SELECT admission_batch_id, student_id, COALESCE(enrollment_status, 'active') AS course_status
                    FROM student_course_enrollments
                    WHERE organization_id = @organization_id AND is_active = true AND admission_batch_id = @batch_id
                    UNION ALL
                    SELECT c.admission_batch_id, se.student_id, 'active'
                    FROM classes c
                    JOIN student_enrollments se
                      ON se.class_id = c.id AND se.organization_id = c.organization_id
                     AND se.is_current = true AND se.is_active = true
                    WHERE c.organization_id = @organization_id AND c.is_active = true AND c.admission_batch_id = @batch_id
                ) raw
                GROUP BY admission_batch_id, student_id
            ) m
            JOIN students s ON s.id = m.student_id
            LEFT JOIN student_enrollments se
              ON se.organization_id = @organization_id AND se.student_id = s.id
             AND se.is_current = true AND se.is_active = true
            LEFT JOIN classes cl ON cl.id = se.class_id
            LEFT JOIN batch_semester_progress bp ON bp.id = cl.batch_semester_progress_id
            LEFT JOIN course_semesters sem ON sem.id = bp.course_semester_id
            LEFT JOIN student_attendance_totals t
              ON t.organization_id = @organization_id AND t.student_id = s.id
            LEFT JOIN (
                SELECT student_id,
                       SUM(total_amount) AS total_amount,
                       SUM(paid_amount) AS paid_amount,
                       SUM(CASE WHEN LOWER(COALESCE(status, '')) = 'waived' THEN 0
                                ELSE GREATEST(total_amount - paid_amount, 0) END) AS pending_amount
                FROM student_fees
                WHERE organization_id = @organization_id AND is_active = true
                GROUP BY student_id
            ) fs ON fs.student_id = s.id
            WHERE (@search = '%%' OR s.full_name ILIKE @search OR s.student_id ILIKE @search
                   OR s.phone ILIKE @search OR COALESCE(s.parent_guardian_name, '') ILIKE @search
                   OR COALESCE(cl.section, se.section, s.section, '') ILIKE @search)";

        public async Task<AdmissionBatch> SaveBatch(AdmissionBatch batch)
        {
            var org = await OpenCollege(batch.organizationid);
            var name = (batch.batchname ?? "").Trim();
            if (string.IsNullOrWhiteSpace(batch.courseid) || name.Length == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Course and batch name are required.");
            if (string.IsNullOrWhiteSpace(batch.admissionacademicyearid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Admission academic year is required.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await db.BeginTransaction();
            try
            {
                var course = await LoadCourseHead(db, org, batch.courseid);
                if (course == null)
                    throw new AppException(AppException.ErrorCodes.BadRequest, "Course not found.");
                var versionId = string.IsNullOrWhiteSpace(batch.courseversionid) ? course.Value.VersionId : batch.courseversionid.Trim();
                if (!string.Equals(versionId, course.Value.VersionId, StringComparison.Ordinal))
                {
                    var versionCourse = await ScalarString(db, @"
                        SELECT course_id FROM course_versions WHERE id = @id AND organization_id = @organization_id",
                        ("id", versionId), ("organization_id", org));
                    if (!string.Equals(versionCourse, batch.courseid, StringComparison.Ordinal))
                        throw new AppException(AppException.ErrorCodes.BadRequest, "That syllabus version does not belong to this course.");
                }

                var yearLabel = await YearLabel(db, batch.admissionacademicyearid);
                var expected = ExpectedCompletion(yearLabel, course.Value.DurationYears, batch.expectedcompletiondate);

                if (string.IsNullOrWhiteSpace(batch.id))
                {
                    var existingId = await ScalarString(db, @"
                        SELECT id FROM admission_batches
                        WHERE organization_id = @organization_id AND course_id = @course_id
                          AND LOWER(batch_name) = LOWER(@batch_name) AND is_active = true
                        LIMIT 1",
                        ("organization_id", org), ("course_id", batch.courseid), ("batch_name", name));
                    if (!string.IsNullOrWhiteSpace(existingId))
                    {
                        batch.id = existingId;
                    }
                    else
                    {
                        batch.id = Guid.NewGuid().ToString();
                        var now = DateTime.UtcNow;
                        await Exec(db, @"
                            INSERT INTO admission_batches (
                                id, organization_id, course_id, course_version_id, batch_name, admission_academic_year_id,
                                expected_completion_date, status, is_active, created_at, updated_at, created_by, updated_by)
                            VALUES (
                                @id, @organization_id, @course_id, @course_version_id, @batch_name, @year_id,
                                @expected, 'active', true, @now, @now, @actor, @actor)",
                            ("id", batch.id),
                            ("organization_id", org),
                            ("course_id", batch.courseid),
                            ("course_version_id", versionId),
                            ("batch_name", name),
                            ("year_id", batch.admissionacademicyearid.Trim()),
                            ("expected", string.IsNullOrWhiteSpace(expected) ? (object)DBNull.Value : DateTime.Parse(expected, CultureInfo.InvariantCulture)),
                            ("now", now),
                            ("actor", Actor()));
                    }
                }

                await EnsureProgress(db, org, batch.id);
                await db.CommitTransaction();
            }
            catch
            {
                await db.RollbackTransaction();
                throw;
            }

            using IDb read = await dbprovider.GetDb();
            await read.Connect();
            return (await LoadBatches(read, org)).FirstOrDefault(b => b.id == batch.id) ?? batch;
        }

        public async Task<CollegeActionResult> Initialize(CollegePromoteReq req)
        {
            var org = await OpenCollege(req.organizationid);
            if (string.IsNullOrWhiteSpace(req.admissionbatchid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Admission batch is required.");
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await db.BeginTransaction();
            try
            {
                await EnsureProgress(db, org, req.admissionbatchid.Trim());
                await db.CommitTransaction();
            }
            catch
            {
                await db.RollbackTransaction();
                throw;
            }
            return new CollegeActionResult { message = "Batch semesters are mapped to the academic calendar." };
        }

        public async Task<List<BatchProgress>> SelectProgress(CollegeOrgReq req)
        {
            var org = await OpenCollege(req.organizationid);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            return await LoadProgress(db, org);
        }

        public async Task<CollegeActionResult> Promote(CollegePromoteReq req)
        {
            var org = await OpenCollege(req.organizationid);
            if (string.IsNullOrWhiteSpace(req.admissionbatchid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Admission batch is required.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await db.BeginTransaction();
            try
            {
                var result = await PromoteTransaction(db, org, req.admissionbatchid.Trim(), req.progressid ?? "");
                await db.CommitTransaction();
                return result;
            }
            catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                await db.RollbackTransaction();
                throw new AppException(AppException.ErrorCodes.BadRequest, "This batch was already promoted. Refresh the page.");
            }
            catch
            {
                await db.RollbackTransaction();
                throw;
            }
        }

        public async Task<CollegeActionResult> AddSection(CollegeSectionReq req)
        {
            var org = await OpenCollege(req.organizationid);
            var section = (req.sectionname ?? "").Trim();
            if (string.IsNullOrWhiteSpace(req.progressid) || section.Length == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Semester and section name are required.");
            if (section.Length > 20)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Section name must be 20 characters or fewer.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var created = await EnsureSectionClass(db, org, req.progressid.Trim(), section);
            return new CollegeActionResult
            {
                message = created ? "Section " + section + " is ready." : "Section " + section + " already exists.",
                createdclasses = created ? 1 : 0,
                progressid = req.progressid
            };
        }

        public async Task<CollegeActionResult> SaveEnrollment(CollegeEnrollmentReq req)
        {
            var org = await OpenCollege(req.organizationid);
            if (string.IsNullOrWhiteSpace(req.studentid) || string.IsNullOrWhiteSpace(req.admissionbatchid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Student and admission batch are required.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await db.BeginTransaction();
            try
            {
                var studentOk = await ScalarInt(db, @"
                    SELECT COUNT(*) FROM students
                    WHERE id = @id AND organization_id = @organization_id AND is_active = true",
                    ("id", req.studentid.Trim()), ("organization_id", org));
                if (studentOk == 0)
                    throw new AppException(AppException.ErrorCodes.BadRequest, "Student was not found in this college.");

                var batchOk = await ScalarInt(db, @"
                    SELECT COUNT(*) FROM admission_batches
                    WHERE id = @id AND organization_id = @organization_id AND is_active = true",
                    ("id", req.admissionbatchid.Trim()), ("organization_id", org));
                if (batchOk == 0)
                    throw new AppException(AppException.ErrorCodes.BadRequest, "Admission batch was not found.");

                var existingBatch = await ScalarString(db, @"
                    SELECT admission_batch_id FROM student_course_enrollments
                    WHERE organization_id = @organization_id AND student_id = @student_id
                      AND is_active = true AND enrollment_status = 'active'
                    LIMIT 1",
                    ("organization_id", org), ("student_id", req.studentid.Trim()));
                if (!string.IsNullOrWhiteSpace(existingBatch) &&
                    !string.Equals(existingBatch, req.admissionbatchid.Trim(), StringComparison.Ordinal))
                    throw new AppException(AppException.ErrorCodes.BadRequest, "This student already has an active course admission.");

                if (string.IsNullOrWhiteSpace(existingBatch))
                {
                    await Exec(db, @"
                        INSERT INTO student_course_enrollments (
                            id, organization_id, student_id, admission_batch_id, admission_date,
                            enrollment_status, is_active, created_at, updated_at, created_by, updated_by)
                        VALUES (
                            @id, @organization_id, @student_id, @admission_batch_id, @admission_date,
                            'active', true, @now, @now, @actor, @actor)",
                        ("id", Guid.NewGuid().ToString()),
                        ("organization_id", org),
                        ("student_id", req.studentid.Trim()),
                        ("admission_batch_id", req.admissionbatchid.Trim()),
                        ("admission_date", DateTime.UtcNow.Date),
                        ("now", DateTime.UtcNow),
                        ("actor", Actor()));
                }

                var moved = 0;
                if (!string.IsNullOrWhiteSpace(req.classid))
                {
                    var cls = await LoadClassSeat(db, org, req.classid.Trim());
                    if (cls == null || !string.Equals(cls.BatchId, req.admissionbatchid.Trim(), StringComparison.Ordinal))
                        throw new AppException(AppException.ErrorCodes.BadRequest, "That section is not part of this batch.");
                    moved = await PlaceStudent(db, org, req.studentid.Trim(), cls) ? 1 : 0;
                }

                await db.CommitTransaction();
                return new CollegeActionResult
                {
                    message = string.IsNullOrWhiteSpace(req.classid)
                        ? "Student admitted to the batch."
                        : "Student placed in the section.",
                    movedstudents = moved
                };
            }
            catch
            {
                await db.RollbackTransaction();
                throw;
            }
        }

        public async Task<List<CollegeTeaching>> SelectTeaching(CollegeTeaching req)
        {
            var org = await OpenCollege(req.organizationid);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var sql = @"
                SELECT a.id, a.staff_id, COALESCE(st.full_name, '') AS staff_name,
                       a.course_subject_id, COALESCE(sub.subject_name, '') AS subject_name,
                       a.class_id, COALESCE(cl.name, '') AS class_name, a.academic_term_id, a.status
                FROM college_teaching_assignments a
                LEFT JOIN staff st ON st.id = a.staff_id
                LEFT JOIN course_subjects sub ON sub.id = a.course_subject_id
                LEFT JOIN classes cl ON cl.id = a.class_id
                WHERE a.organization_id = @organization_id AND a.is_active = true";
            if (!string.IsNullOrWhiteSpace(req.classid))
                sql += " AND a.class_id = @class_id";
            sql += " ORDER BY cl.name, sub.subject_name";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            if (!string.IsNullOrWhiteSpace(req.classid))
                db.AddParameter(cmd, "class_id", DbTypes.Types.String).Value = req.classid.Trim();
            var list = new List<CollegeTeaching>();
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                list.Add(new CollegeTeaching
                {
                    id = S(reader, "id"),
                    organizationid = org,
                    staffid = S(reader, "staff_id"),
                    staffname = S(reader, "staff_name"),
                    coursesubjectid = S(reader, "course_subject_id"),
                    subjectname = S(reader, "subject_name"),
                    classid = S(reader, "class_id"),
                    classname = S(reader, "class_name"),
                    academictermid = S(reader, "academic_term_id"),
                    status = S(reader, "status")
                });
            }
            return list;
        }

        public async Task<CollegeTeaching> SaveTeaching(CollegeTeaching row)
        {
            var org = await OpenCollege(row.organizationid);
            if (string.IsNullOrWhiteSpace(row.staffid) || string.IsNullOrWhiteSpace(row.coursesubjectid) || string.IsNullOrWhiteSpace(row.classid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Teacher, subject, and section are required.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var cls = await LoadClassSeat(db, org, row.classid.Trim());
            if (cls == null)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Section was not found.");
            var subjectSemester = await ScalarString(db, @"
                SELECT course_semester_id FROM course_subjects
                WHERE id = @id AND organization_id = @organization_id AND is_active = true",
                ("id", row.coursesubjectid.Trim()), ("organization_id", org));
            if (!string.Equals(subjectSemester, cls.SemesterId, StringComparison.Ordinal))
                throw new AppException(AppException.ErrorCodes.BadRequest, "That subject is not on this semester.");

            var dup = await ScalarString(db, @"
                SELECT id FROM college_teaching_assignments
                WHERE organization_id = @organization_id AND staff_id = @staff_id
                  AND course_subject_id = @course_subject_id AND class_id = @class_id AND is_active = true
                LIMIT 1",
                ("organization_id", org),
                ("staff_id", row.staffid.Trim()),
                ("course_subject_id", row.coursesubjectid.Trim()),
                ("class_id", row.classid.Trim()));
            if (!string.IsNullOrWhiteSpace(dup))
            {
                row.id = dup;
                row.organizationid = org;
                return row;
            }

            row.id = Guid.NewGuid().ToString();
            var now = DateTime.UtcNow;
            await Exec(db, @"
                INSERT INTO college_teaching_assignments (
                    id, organization_id, staff_id, course_subject_id, class_id, academic_term_id,
                    status, is_active, created_at, updated_at, created_by, updated_by)
                VALUES (
                    @id, @organization_id, @staff_id, @course_subject_id, @class_id, @academic_term_id,
                    'active', true, @now, @now, @actor, @actor)",
                ("id", row.id),
                ("organization_id", org),
                ("staff_id", row.staffid.Trim()),
                ("course_subject_id", row.coursesubjectid.Trim()),
                ("class_id", row.classid.Trim()),
                ("academic_term_id", cls.TermId ?? ""),
                ("now", now),
                ("actor", Actor()));
            row.organizationid = org;
            row.academictermid = cls.TermId;
            row.status = "active";
            return row;
        }

        public async Task<bool> DeleteTeaching(CollegeSubjectDeleteReq req)
        {
            var org = await OpenCollege(req.organizationid);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await Exec(db, @"
                UPDATE college_teaching_assignments
                SET is_active = false, updated_at = @now, updated_by = @actor
                WHERE id = @id AND organization_id = @organization_id",
                ("now", DateTime.UtcNow), ("actor", Actor()), ("id", req.id ?? ""), ("organization_id", org));
            return true;
        }

        private async Task<CollegeActionResult> PromoteTransaction(IDb db, string org, string batchId, string fromProgressId)
        {
            await EnsureProgress(db, org, batchId);
            var rows = await LoadProgressRows(db, org, batchId);
            if (rows.Count == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "This batch has no semesters yet.");

            ProgressRow? source = null;
            if (!string.IsNullOrWhiteSpace(fromProgressId))
            {
                source = rows.FirstOrDefault(r => r.Id == fromProgressId.Trim());
                if (source == null)
                    throw new AppException(AppException.ErrorCodes.BadRequest, "That semester was not found on this batch.");
                if (source.Status == "completed")
                {
                    var following = rows.FirstOrDefault(r => r.SemesterNo > source.SemesterNo);
                    return new CollegeActionResult
                    {
                        message = following == null
                            ? "This batch has completed the course."
                            : "Already promoted to " + following.SemesterName + ".",
                        progressid = following?.Id ?? ""
                    };
                }
            }
            else
            {
                source = rows.FirstOrDefault(r => r.Status == "active");
            }

            if (source == null || source.Status != "active")
                throw new AppException(AppException.ErrorCodes.BadRequest, "Map the batch onto the academic calendar before promoting. There is no active semester.");

            var next = rows.FirstOrDefault(r => r.SemesterNo == source.SemesterNo + 1);
            if (next == null)
                return await CompleteCourse(db, org, batchId, source);

            var closed = await ExecCount(db, @"
                UPDATE batch_semester_progress
                SET status = 'completed', updated_at = @now
                WHERE id = @id AND organization_id = @organization_id AND status = 'active'",
                ("now", DateTime.UtcNow), ("id", source.Id), ("organization_id", org));
            if (closed == 0)
            {
                return new CollegeActionResult
                {
                    message = "Already promoted to " + next.SemesterName + ".",
                    progressid = next.Id
                };
            }

            if (string.IsNullOrWhiteSpace(next.TermId))
            {
                var terms = await LoadTerms(db, org);
                var current = terms.FirstOrDefault(t => t.Id == source.TermId);
                TermRow? followingTerm = null;
                if (current != null)
                    followingTerm = terms.FirstOrDefault(t => t.Start > current.Start);
                if (followingTerm == null)
                    throw new AppException(AppException.ErrorCodes.BadRequest, "Add the next academic term before promoting this batch.");
                next.TermId = followingTerm.Id;
                next.Start = followingTerm.StartText;
                next.End = followingTerm.EndText;
            }

            await Exec(db, @"
                UPDATE batch_semester_progress
                SET status = 'active', academic_term_id = @term_id, start_date = @start_date, end_date = @end_date, updated_at = @now
                WHERE id = @id AND organization_id = @organization_id",
                ("term_id", next.TermId),
                ("start_date", ParseDateOrNull(next.Start)),
                ("end_date", ParseDateOrNull(next.End)),
                ("now", DateTime.UtcNow),
                ("id", next.Id),
                ("organization_id", org));

            var sourceClasses = await LoadSeats(db, org, source.Id);
            var sections = sourceClasses.Select(c => c.Section).Where(s => !string.IsNullOrWhiteSpace(s)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            if (sections.Count == 0) sections.Add("A");
            var created = 0;
            foreach (var section in sections)
            {
                if (await EnsureSectionClass(db, org, next.Id, section)) created++;
            }

            var targetClasses = await LoadSeats(db, org, next.Id);
            var moved = 0;
            foreach (var from in sourceClasses)
            {
                var people = await LoadCurrentStudents(db, org, from.Id);
                var target = targetClasses.FirstOrDefault(c => string.Equals(c.Section, from.Section, StringComparison.OrdinalIgnoreCase))
                    ?? targetClasses.FirstOrDefault();
                if (target == null) continue;
                foreach (var person in people)
                {
                    if (await PlaceStudent(db, org, person.StudentId, target, person.Roll))
                    {
                        await RecordSemesterPromotion(db, org, person.StudentId, from, target);
                        moved++;
                    }
                }
            }

            return new CollegeActionResult
            {
                message = "Promoted to " + next.SemesterName + ".",
                progressid = next.Id,
                createdclasses = created,
                movedstudents = moved
            };
        }

        private async Task<CollegeActionResult> CompleteCourse(IDb db, string org, string batchId, ProgressRow source)
        {
            var now = DateTime.UtcNow;
            var actor = Actor();
            var closed = await ExecCount(db, @"
                UPDATE batch_semester_progress
                SET status = 'completed', updated_at = @now
                WHERE id = @id AND organization_id = @organization_id AND status = 'active'",
                ("now", now), ("id", source.Id), ("organization_id", org));
            if (closed == 0)
            {
                return new CollegeActionResult
                {
                    message = "This course is already complete.",
                    progressid = source.Id
                };
            }

            await Exec(db, @"
                UPDATE admission_batches
                SET status = 'completed', updated_at = @now, updated_by = @actor
                WHERE id = @id AND organization_id = @organization_id",
                ("now", now), ("actor", actor), ("id", batchId), ("organization_id", org));

            var classes = await LoadSeats(db, org, source.Id);
            foreach (var seat in classes)
            {
                await Exec(db, @"
                    UPDATE student_enrollments
                    SET is_current = false, status = 'completed', enrollment_status = 'completed',
                        left_date = @left_date, updated_at = @now, updated_by = @actor
                    WHERE organization_id = @organization_id AND class_id = @class_id
                      AND is_current = true AND is_active = true",
                    ("left_date", now.Date),
                    ("now", now),
                    ("actor", actor),
                    ("organization_id", org),
                    ("class_id", seat.Id));
            }

            return new CollegeActionResult
            {
                message = "Course complete.",
                progressid = source.Id
            };
        }

        private async Task EnsureProgress(IDb db, string org, string batchId)
        {
            var head = await ScalarString(db, @"
                SELECT course_version_id || '|' || admission_academic_year_id
                FROM admission_batches
                WHERE id = @id AND organization_id = @organization_id AND is_active = true",
                ("id", batchId), ("organization_id", org));
            if (string.IsNullOrWhiteSpace(head) || !head.Contains('|'))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Admission batch was not found.");
            var parts = head.Split('|', 2);
            var versionId = parts[0];
            var yearId = parts.Length > 1 ? parts[1] : "";

            var semesters = await LoadSemesterIds(db, org, versionId);
            if (semesters.Count == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "This course has no semesters.");

            var existing = await LoadProgressRows(db, org, batchId);
            if (existing.Count == 0)
            {
                foreach (var semester in semesters)
                {
                    await Exec(db, @"
                        INSERT INTO batch_semester_progress (
                            id, organization_id, admission_batch_id, course_semester_id, status, created_at, updated_at)
                        VALUES (@id, @organization_id, @batch_id, @semester_id, 'planned', @now, @now)",
                        ("id", Guid.NewGuid().ToString()),
                        ("organization_id", org),
                        ("batch_id", batchId),
                        ("semester_id", semester),
                        ("now", DateTime.UtcNow));
                }
                existing = await LoadProgressRows(db, org, batchId);
            }

            var terms = await LoadTerms(db, org);
            var keys = await YearKeys(db, yearId);
            var start = terms.FindIndex(t => keys.Contains(t.AcademicYear));
            if (start < 0) start = 0;

            for (var i = 0; i < existing.Count; i++)
            {
                var row = existing[i];
                if (row.Status == "completed") continue;
                if (!string.IsNullOrWhiteSpace(row.TermId)) continue;
                var termIndex = start + i;
                if (termIndex < 0 || termIndex >= terms.Count) continue;
                var term = terms[termIndex];
                row.TermId = term.Id;
                row.Start = term.StartText;
                row.End = term.EndText;
                await Exec(db, @"
                    UPDATE batch_semester_progress
                    SET academic_term_id = @term_id, start_date = @start_date, end_date = @end_date, updated_at = @now
                    WHERE id = @id AND organization_id = @organization_id AND (academic_term_id IS NULL OR academic_term_id = '')",
                    ("term_id", term.Id),
                    ("start_date", term.Start == DateTime.MinValue ? (object)DBNull.Value : term.Start.Date),
                    ("end_date", term.End == DateTime.MinValue ? (object)DBNull.Value : term.End.Date),
                    ("now", DateTime.UtcNow),
                    ("id", row.Id),
                    ("organization_id", org));
            }

            if (!existing.Any(r => r.Status == "active"))
            {
                var first = existing.FirstOrDefault(r => r.Status == "planned" && !string.IsNullOrWhiteSpace(r.TermId));
                if (first != null)
                {
                    await Exec(db, @"
                        UPDATE batch_semester_progress
                        SET status = 'active', updated_at = @now
                        WHERE id = @id AND organization_id = @organization_id AND status = 'planned'",
                        ("now", DateTime.UtcNow), ("id", first.Id), ("organization_id", org));
                    first.Status = "active";
                }
            }

            var active = existing.FirstOrDefault(r => r.Status == "active");
            if (active != null)
                await EnsureSectionClass(db, org, active.Id, "A");
        }

        private async Task<bool> EnsureSectionClass(IDb db, string org, string progressId, string section)
        {
            var info = await LoadProgressClassInfo(db, org, progressId);
            if (info == null)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Semester progress was not found.");
            if (string.IsNullOrWhiteSpace(info.TermId))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Map this semester to an academic term before creating a section.");

            var existingId = await ScalarString(db, @"
                SELECT id FROM classes
                WHERE organization_id = @organization_id AND batch_semester_progress_id = @progress_id
                  AND LOWER(section) = LOWER(@section) AND is_active = true
                LIMIT 1",
                ("organization_id", org), ("progress_id", progressId), ("section", section));
            if (!string.IsNullOrWhiteSpace(existingId))
            {
                await CopySemesterSubjectsToClasses(db, org, info.SemesterId);
                return false;
            }

            var className = $"{info.CourseCode} · {info.BatchName} · Sem {info.SemesterNo} · {section}";
            var byName = await ScalarString(db, @"
                SELECT id FROM classes
                WHERE organization_id = @organization_id AND name = @name
                  AND COALESCE(academic_year, '') = COALESCE(@academic_year, '')
                LIMIT 1",
                ("organization_id", org), ("name", className), ("academic_year", info.AcademicYear));
            if (!string.IsNullOrWhiteSpace(byName))
            {
                await Exec(db, @"
                    UPDATE classes
                    SET course_id = @course_id, admission_batch_id = @batch_id, course_semester_id = @semester_id,
                        batch_semester_progress_id = @progress_id, is_active = true, status = 'active', updated_at = @now
                    WHERE id = @id AND organization_id = @organization_id",
                    ("course_id", info.CourseId),
                    ("batch_id", info.BatchId),
                    ("semester_id", info.SemesterId),
                    ("progress_id", progressId),
                    ("now", DateTime.UtcNow),
                    ("id", byName),
                    ("organization_id", org));
                await CopySemesterSubjectsToClasses(db, org, info.SemesterId);
                return false;
            }

            var now = DateTime.UtcNow;
            var actor = Actor();
            await Exec(db, @"
                INSERT INTO classes (
                    id, name, grade, section, academic_year, term_id, capacity, current_enrollment,
                    room, school_room_id, class_teacher_id, class_teacher_name, assistant_mentor_id, assistant_mentor_name,
                    subjects, schedule, status, organization_id, is_active, created_at, updated_at, created_by, updated_by,
                    course_id, admission_batch_id, course_semester_id, batch_semester_progress_id)
                VALUES (
                    @id, @name, @grade, @section, @academic_year, @term_id, 0, 0,
                    '', '', '', '', '', '',
                    '[]', '[]', 'active', @organization_id, true, @now, @now, @actor, @actor,
                    @course_id, @batch_id, @semester_id, @progress_id)",
                ("id", Guid.NewGuid().ToString()),
                ("name", className),
                ("grade", "Semester " + info.SemesterNo.ToString(CultureInfo.InvariantCulture)),
                ("section", section),
                ("academic_year", info.AcademicYear),
                ("term_id", info.TermId),
                ("organization_id", org),
                ("now", now),
                ("actor", actor),
                ("course_id", info.CourseId),
                ("batch_id", info.BatchId),
                ("semester_id", info.SemesterId),
                    ("progress_id", progressId));
            await CopySemesterSubjectsToClasses(db, org, info.SemesterId);
            return true;
        }

        private async Task CopySemesterSubjectsToClasses(IDb db, string org, string semesterId)
        {
            if (string.IsNullOrWhiteSpace(semesterId)) return;
            var subjects = new List<(string Id, string Name)>();
            var read = db.GetCommand(@"
                SELECT id, subject_name
                FROM course_subjects
                WHERE organization_id = @organization_id AND course_semester_id = @semester_id AND is_active = true
                ORDER BY subject_name");
            db.AddParameter(read, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(read, "semester_id", DbTypes.Types.String).Value = semesterId;
            using (var reader = await db.Execute(read))
            {
                while (await reader.ReadAsync())
                    subjects.Add((reader["id"]?.ToString() ?? "", reader["subject_name"]?.ToString() ?? ""));
            }
            if (subjects.Count == 0) return;
            var json = System.Text.Json.JsonSerializer.Serialize(subjects.Select(subject => new
            {
                subjectId = subject.Id,
                subjectName = subject.Name,
                teacherId = "",
                teacherName = "",
                weeklyHours = 0,
                isOptional = false,
            }));
            await Exec(db, @"
                UPDATE classes
                SET subjects = @subjects, updated_at = @now
                WHERE organization_id = @organization_id AND course_semester_id = @semester_id AND is_active = true
                  AND (subjects IS NULL OR subjects::text IN ('[]', 'null', ''))",
                ("subjects", json),
                ("now", DateTime.UtcNow),
                ("organization_id", org),
                ("semester_id", semesterId));
        }

        private async Task RecordSemesterPromotion(IDb db, string org, string studentId, ClassSeat from, ClassSeat to)
        {
            var name = await ScalarString(db, @"
                SELECT full_name FROM students WHERE id = @id AND organization_id = @organization_id",
                ("id", studentId), ("organization_id", org));
            var now = DateTime.UtcNow;
            var actor = Actor();
            await Exec(db, @"
                INSERT INTO student_promotions (
                    id, organization_id, student_id, student_name, from_grade, from_class_id, from_class_name,
                    to_grade, to_class_id, to_class_name, academic_year_from, academic_year_to,
                    promotion_type, promotion_date, promoted_by, notes, is_active,
                    created_at, updated_at, created_by, updated_by)
                VALUES (
                    @id, @organization_id, @student_id, @student_name, @from_grade, @from_class_id, @from_class_name,
                    @to_grade, @to_class_id, @to_class_name, @academic_year_from, @academic_year_to,
                    'promoted', @promotion_date, @promoted_by, @notes, true,
                    @created_at, @updated_at, @created_by, @updated_by)",
                ("id", Guid.NewGuid().ToString()),
                ("organization_id", org),
                ("student_id", studentId),
                ("student_name", string.IsNullOrWhiteSpace(name) ? studentId : name),
                ("from_grade", from.Grade),
                ("from_class_id", from.Id),
                ("from_class_name", from.Name),
                ("to_grade", to.Grade),
                ("to_class_id", to.Id),
                ("to_class_name", to.Name),
                ("academic_year_from", from.AcademicYear),
                ("academic_year_to", to.AcademicYear),
                ("promotion_date", now),
                ("promoted_by", actor),
                ("notes", "Promoted from " + from.Grade + " to " + to.Grade + "."),
                ("created_at", now),
                ("updated_at", now),
                ("created_by", actor),
                ("updated_by", actor));
        }

        private async Task<bool> PlaceStudent(IDb db, string org, string studentId, ClassSeat cls, int? roll = null)
        {
            var currentClass = await ScalarString(db, @"
                SELECT class_id FROM student_enrollments
                WHERE organization_id = @organization_id AND student_id = @student_id AND is_current = true AND is_active = true
                LIMIT 1",
                ("organization_id", org), ("student_id", studentId));
            if (string.Equals(currentClass, cls.Id, StringComparison.Ordinal)) return false;

            var now = DateTime.UtcNow;
            var actor = Actor();
            if (!string.IsNullOrWhiteSpace(currentClass))
            {
                await Exec(db, @"
                    UPDATE student_enrollments
                    SET is_current = false, status = 'completed', enrollment_status = 'completed',
                        left_date = @left_date, updated_at = @now, updated_by = @actor
                    WHERE organization_id = @organization_id AND student_id = @student_id AND is_current = true",
                    ("left_date", now.Date),
                    ("now", now),
                    ("actor", actor),
                    ("organization_id", org),
                    ("student_id", studentId));
            }

            if (roll == null)
            {
                var rollText = await ScalarString(db, @"
                    SELECT roll_number::text FROM students WHERE id = @id AND organization_id = @organization_id",
                    ("id", studentId), ("organization_id", org));
                if (int.TryParse(rollText, out var parsed)) roll = parsed;
            }

            await Exec(db, @"
                INSERT INTO student_enrollments (
                    id, organization_id, student_id, academic_year, class_id, class_name, grade, section,
                    roll_number, enrollment_status, joined_date, status, is_current, term_id, term_name,
                    is_active, created_at, updated_at, created_by, updated_by)
                VALUES (
                    @id, @organization_id, @student_id, @academic_year, @class_id, @class_name, @grade, @section,
                    @roll_number, 'enrolled', @joined_date, 'current', true, @term_id, @term_name,
                    true, @now, @now, @actor, @actor)",
                ("id", Guid.NewGuid().ToString()),
                ("organization_id", org),
                ("student_id", studentId),
                ("academic_year", cls.AcademicYear),
                ("class_id", cls.Id),
                ("class_name", cls.Name),
                ("grade", cls.Grade),
                ("section", cls.Section),
                ("roll_number", roll.HasValue ? roll.Value : (object)DBNull.Value),
                ("joined_date", now.Date),
                ("term_id", cls.TermId),
                ("term_name", cls.TermName),
                ("now", now),
                ("actor", actor));

            await Exec(db, @"
                UPDATE students
                SET class_id = @class_id, class_name = @class_name, grade = @grade, section = @section,
                    current_academic_year = @academic_year, current_term_id = @term_id, current_term_name = @term_name,
                    updated_at = @now
                WHERE id = @id AND organization_id = @organization_id",
                ("class_id", cls.Id),
                ("class_name", cls.Name),
                ("grade", cls.Grade),
                ("section", cls.Section),
                ("academic_year", cls.AcademicYear),
                ("term_id", cls.TermId),
                ("term_name", cls.TermName),
                ("now", now),
                ("id", studentId),
                ("organization_id", org));
            return true;
        }

        private async Task<List<CollegeCourse>> LoadCourses(IDb db, string org)
        {
            var courses = new List<CollegeCourse>();
            var cmd = db.GetCommand(@"
                SELECT c.id, c.course_code, c.course_name, c.duration_years, c.total_semesters,
                       COALESCE((
                           SELECT v.id FROM course_versions v
                           WHERE v.course_id = c.id AND v.is_active = true
                           ORDER BY v.created_at LIMIT 1
                       ), '') AS version_id,
                       COALESCE((
                           SELECT v.version_name FROM course_versions v
                           WHERE v.course_id = c.id AND v.is_active = true
                           ORDER BY v.created_at LIMIT 1
                       ), '') AS version_name
                FROM college_courses c
                WHERE c.organization_id = @organization_id AND c.is_active = true
                ORDER BY c.course_name");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using (var reader = await db.Execute(cmd))
            {
                while (await reader.ReadAsync())
                {
                    courses.Add(new CollegeCourse
                    {
                        id = S(reader, "id"),
                        organizationid = org,
                        coursecode = S(reader, "course_code"),
                        coursename = S(reader, "course_name"),
                        durationyears = I(reader, "duration_years"),
                        totalsemesters = I(reader, "total_semesters"),
                        versionid = S(reader, "version_id"),
                        versionname = S(reader, "version_name"),
                        isactive = true
                    });
                }
            }

            if (courses.Count == 0) return courses;
            var semesters = new List<(string VersionId, CollegeSemester Semester)>();
            var semCmd = db.GetCommand(@"
                SELECT id, course_version_id, semester_no, year_no, semester_name
                FROM course_semesters
                WHERE organization_id = @organization_id
                ORDER BY semester_no");
            db.AddParameter(semCmd, "organization_id", DbTypes.Types.String).Value = org;
            using (var reader = await db.Execute(semCmd))
            {
                while (await reader.ReadAsync())
                {
                    semesters.Add((S(reader, "course_version_id"), new CollegeSemester
                    {
                        id = S(reader, "id"),
                        semesterno = I(reader, "semester_no"),
                        yearno = I(reader, "year_no"),
                        semestername = S(reader, "semester_name")
                    }));
                }
            }

            var subjects = new List<CollegeSubject>();
            var subCmd = db.GetCommand(@"
                SELECT id, course_semester_id, subject_code, subject_name
                FROM course_subjects
                WHERE organization_id = @organization_id AND is_active = true
                ORDER BY subject_code");
            db.AddParameter(subCmd, "organization_id", DbTypes.Types.String).Value = org;
            using (var reader = await db.Execute(subCmd))
            {
                while (await reader.ReadAsync())
                {
                    subjects.Add(new CollegeSubject
                    {
                        id = S(reader, "id"),
                        organizationid = org,
                        coursesemesterid = S(reader, "course_semester_id"),
                        subjectcode = S(reader, "subject_code"),
                        subjectname = S(reader, "subject_name"),
                        isactive = true
                    });
                }
            }

            foreach (var course in courses)
            {
                course.semesters = semesters.Where(s => s.VersionId == course.versionid).Select(s => s.Semester).OrderBy(s => s.semesterno).ToList();
                foreach (var semester in course.semesters)
                    semester.subjects = subjects.Where(s => s.coursesemesterid == semester.id).ToList();
            }
            return courses;
        }

        private async Task<List<AdmissionBatch>> LoadBatches(IDb db, string org)
        {
            var list = new List<AdmissionBatch>();
            var cmd = db.GetCommand(@"
                SELECT b.id, b.course_id, b.course_version_id, b.batch_name, b.admission_academic_year_id,
                       b.expected_completion_date, b.status, c.course_name, c.course_code,
                       (SELECT COUNT(*) FROM batch_semester_progress p WHERE p.admission_batch_id = b.id) AS progress_count,
                       (SELECT s.semester_name FROM batch_semester_progress p
                          JOIN course_semesters s ON s.id = p.course_semester_id
                          WHERE p.admission_batch_id = b.id AND p.status = 'active'
                          LIMIT 1) AS current_semester
                FROM admission_batches b
                JOIN college_courses c ON c.id = b.course_id
                WHERE b.organization_id = @organization_id AND b.is_active = true
                ORDER BY c.course_name, b.batch_name");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                list.Add(new AdmissionBatch
                {
                    id = S(reader, "id"),
                    organizationid = org,
                    courseid = S(reader, "course_id"),
                    courseversionid = S(reader, "course_version_id"),
                    batchname = S(reader, "batch_name"),
                    admissionacademicyearid = S(reader, "admission_academic_year_id"),
                    expectedcompletiondate = D(reader, "expected_completion_date"),
                    status = S(reader, "status"),
                    coursename = S(reader, "course_name"),
                    coursecode = S(reader, "course_code"),
                    progresscount = I(reader, "progress_count"),
                    currentsemester = S(reader, "current_semester"),
                    isactive = true
                });
            }
            return list;
        }

        private async Task<List<BatchProgress>> LoadProgress(IDb db, string org)
        {
            var rows = new List<BatchProgress>();
            var cmd = db.GetCommand(@"
                SELECT p.id, p.admission_batch_id, b.batch_name, b.course_id, c.course_name, c.course_code,
                       p.course_semester_id, s.semester_no, s.year_no, s.semester_name,
                       COALESCE(p.academic_term_id, '') AS academic_term_id,
                       COALESCE(t.name, '') AS term_name, COALESCE(t.academic_year, '') AS academic_year,
                       p.start_date, p.end_date, p.status
                FROM batch_semester_progress p
                JOIN admission_batches b ON b.id = p.admission_batch_id AND b.is_active = true
                JOIN college_courses c ON c.id = b.course_id
                JOIN course_semesters s ON s.id = p.course_semester_id
                LEFT JOIN terms t ON t.id = p.academic_term_id
                WHERE p.organization_id = @organization_id
                ORDER BY c.course_name, b.batch_name, s.semester_no");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using (var reader = await db.Execute(cmd))
            {
                while (await reader.ReadAsync())
                {
                    rows.Add(new BatchProgress
                    {
                        id = S(reader, "id"),
                        organizationid = org,
                        admissionbatchid = S(reader, "admission_batch_id"),
                        batchname = S(reader, "batch_name"),
                        courseid = S(reader, "course_id"),
                        coursename = S(reader, "course_name"),
                        coursecode = S(reader, "course_code"),
                        coursesemesterid = S(reader, "course_semester_id"),
                        semesterno = I(reader, "semester_no"),
                        yearno = I(reader, "year_no"),
                        semestername = S(reader, "semester_name"),
                        academictermid = S(reader, "academic_term_id"),
                        termname = S(reader, "term_name"),
                        academicyear = S(reader, "academic_year"),
                        startdate = D(reader, "start_date"),
                        enddate = D(reader, "end_date"),
                        status = S(reader, "status")
                    });
                }
            }

            var classCmd = db.GetCommand(@"
                SELECT id, name, section, batch_semester_progress_id
                FROM classes
                WHERE organization_id = @organization_id AND is_active = true
                  AND COALESCE(batch_semester_progress_id, '') <> ''
                ORDER BY section");
            db.AddParameter(classCmd, "organization_id", DbTypes.Types.String).Value = org;
            using (var reader = await db.Execute(classCmd))
            {
                while (await reader.ReadAsync())
                {
                    var progressId = S(reader, "batch_semester_progress_id");
                    var row = rows.FirstOrDefault(r => r.id == progressId);
                    row?.classes.Add(new CollegeClassLink
                    {
                        id = S(reader, "id"),
                        name = S(reader, "name"),
                        section = S(reader, "section")
                    });
                }
            }
            return rows;
        }

        private async Task<List<ProgressRow>> LoadProgressRows(IDb db, string org, string batchId)
        {
            var list = new List<ProgressRow>();
            var cmd = db.GetCommand(@"
                SELECT p.id, p.course_semester_id, s.semester_no, s.semester_name, p.status,
                       COALESCE(p.academic_term_id, '') AS academic_term_id, p.start_date, p.end_date
                FROM batch_semester_progress p
                JOIN course_semesters s ON s.id = p.course_semester_id
                WHERE p.organization_id = @organization_id AND p.admission_batch_id = @batch_id
                ORDER BY s.semester_no");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(cmd, "batch_id", DbTypes.Types.String).Value = batchId;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                list.Add(new ProgressRow
                {
                    Id = S(reader, "id"),
                    SemesterId = S(reader, "course_semester_id"),
                    SemesterNo = I(reader, "semester_no"),
                    SemesterName = S(reader, "semester_name"),
                    Status = S(reader, "status"),
                    TermId = S(reader, "academic_term_id"),
                    Start = D(reader, "start_date"),
                    End = D(reader, "end_date")
                });
            }
            return list;
        }

        private async Task<List<string>> LoadSemesterIds(IDb db, string org, string versionId)
        {
            var list = new List<string>();
            var cmd = db.GetCommand(@"
                SELECT id FROM course_semesters
                WHERE organization_id = @organization_id AND course_version_id = @version_id
                ORDER BY semester_no");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(cmd, "version_id", DbTypes.Types.String).Value = versionId;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
                list.Add(S(reader, "id"));
            return list;
        }

        private async Task<List<TermRow>> LoadTerms(IDb db, string org)
        {
            var list = new List<TermRow>();
            var cmd = db.GetCommand(@"
                SELECT id, name, COALESCE(academic_year, '') AS academic_year, start_date, end_date
                FROM terms
                WHERE organization_id = @organization_id AND is_active = true
                ORDER BY start_date, name");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var start = reader["start_date"] == DBNull.Value ? DateTime.MinValue : Convert.ToDateTime(reader["start_date"], CultureInfo.InvariantCulture);
                var end = reader["end_date"] == DBNull.Value ? DateTime.MinValue : Convert.ToDateTime(reader["end_date"], CultureInfo.InvariantCulture);
                list.Add(new TermRow
                {
                    Id = S(reader, "id"),
                    AcademicYear = S(reader, "academic_year"),
                    Start = start,
                    End = end,
                    StartText = D(reader, "start_date"),
                    EndText = D(reader, "end_date")
                });
            }
            return list;
        }

        private async Task<HashSet<string>> YearKeys(IDb db, string yearId)
        {
            var keys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (!string.IsNullOrWhiteSpace(yearId)) keys.Add(yearId.Trim());
            var cmd = db.GetCommand(@"
                SELECT id::text AS id, COALESCE(name, '') AS name, COALESCE(code, '') AS code
                FROM reference_values
                WHERE category = 'academic_year' AND is_active = true
                  AND (id::text = @year OR LOWER(TRIM(name)) = LOWER(TRIM(@year)) OR LOWER(TRIM(COALESCE(code, ''))) = LOWER(TRIM(@year)))");
            db.AddParameter(cmd, "year", DbTypes.Types.String).Value = yearId ?? "";
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                keys.Add(S(reader, "id"));
                if (!string.IsNullOrWhiteSpace(S(reader, "name"))) keys.Add(S(reader, "name"));
                if (!string.IsNullOrWhiteSpace(S(reader, "code"))) keys.Add(S(reader, "code"));
            }
            return keys;
        }

        private async Task<string> YearLabel(IDb db, string yearId)
        {
            var cmd = db.GetCommand(@"
                SELECT COALESCE(name, '') AS name
                FROM reference_values
                WHERE category = 'academic_year' AND is_active = true AND id::text = @year
                LIMIT 1");
            db.AddParameter(cmd, "year", DbTypes.Types.String).Value = yearId ?? "";
            using var reader = await db.Execute(cmd);
            if (await reader.ReadAsync()) return S(reader, "name");
            return yearId ?? "";
        }

        private async Task<(string VersionId, int DurationYears)?> LoadCourseHead(IDb db, string org, string courseId)
        {
            var cmd = db.GetCommand(@"
                SELECT c.duration_years, COALESCE(v.id, '') AS version_id
                FROM college_courses c
                LEFT JOIN course_versions v ON v.course_id = c.id AND v.is_active = true
                WHERE c.id = @id AND c.organization_id = @organization_id AND c.is_active = true
                LIMIT 1");
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = courseId;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync()) return null;
            return (S(reader, "version_id"), I(reader, "duration_years"));
        }

        private async Task<ProgressClassInfo?> LoadProgressClassInfo(IDb db, string org, string progressId)
        {
            var cmd = db.GetCommand(@"
                SELECT b.id AS batch_id, b.batch_name, c.id AS course_id, c.course_code,
                       s.semester_no, p.course_semester_id, COALESCE(p.academic_term_id, '') AS term_id,
                       COALESCE(t.academic_year, '') AS academic_year
                FROM batch_semester_progress p
                JOIN admission_batches b ON b.id = p.admission_batch_id
                JOIN college_courses c ON c.id = b.course_id
                JOIN course_semesters s ON s.id = p.course_semester_id
                LEFT JOIN terms t ON t.id = p.academic_term_id
                WHERE p.id = @id AND p.organization_id = @organization_id
                LIMIT 1");
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = progressId;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync()) return null;
            return new ProgressClassInfo
            {
                BatchId = S(reader, "batch_id"),
                BatchName = S(reader, "batch_name"),
                CourseId = S(reader, "course_id"),
                CourseCode = S(reader, "course_code"),
                SemesterNo = I(reader, "semester_no"),
                SemesterId = S(reader, "course_semester_id"),
                TermId = S(reader, "term_id"),
                AcademicYear = S(reader, "academic_year")
            };
        }

        private async Task<ClassSeat?> LoadClassSeat(IDb db, string org, string classId)
        {
            var cmd = db.GetCommand(@"
                SELECT c.id, c.name, c.section, c.grade, c.academic_year, COALESCE(c.term_id, '') AS term_id,
                       COALESCE(t.name, '') AS term_name, COALESCE(c.admission_batch_id, '') AS batch_id,
                       COALESCE(c.course_semester_id, '') AS semester_id
                FROM classes c
                LEFT JOIN terms t ON t.id = c.term_id
                WHERE c.id = @id AND c.organization_id = @organization_id AND c.is_active = true
                LIMIT 1");
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = classId;
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            if (!await reader.ReadAsync()) return null;
            return new ClassSeat
            {
                Id = S(reader, "id"),
                Name = S(reader, "name"),
                Section = S(reader, "section"),
                Grade = S(reader, "grade"),
                AcademicYear = S(reader, "academic_year"),
                TermId = S(reader, "term_id"),
                TermName = S(reader, "term_name"),
                BatchId = S(reader, "batch_id"),
                SemesterId = S(reader, "semester_id")
            };
        }

        private async Task<List<ClassSeat>> LoadSeats(IDb db, string org, string progressId)
        {
            var list = new List<ClassSeat>();
            var cmd = db.GetCommand(@"
                SELECT c.id, c.name, c.section, c.grade, c.academic_year, COALESCE(c.term_id, '') AS term_id,
                       COALESCE(t.name, '') AS term_name, COALESCE(c.admission_batch_id, '') AS batch_id,
                       COALESCE(c.course_semester_id, '') AS semester_id
                FROM classes c
                LEFT JOIN terms t ON t.id = c.term_id
                WHERE c.organization_id = @organization_id AND c.batch_semester_progress_id = @progress_id AND c.is_active = true
                ORDER BY c.section");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(cmd, "progress_id", DbTypes.Types.String).Value = progressId;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                list.Add(new ClassSeat
                {
                    Id = S(reader, "id"),
                    Name = S(reader, "name"),
                    Section = S(reader, "section"),
                    Grade = S(reader, "grade"),
                    AcademicYear = S(reader, "academic_year"),
                    TermId = S(reader, "term_id"),
                    TermName = S(reader, "term_name"),
                    BatchId = S(reader, "batch_id"),
                    SemesterId = S(reader, "semester_id")
                });
            }
            return list;
        }

        private async Task<List<(string StudentId, int? Roll)>> LoadCurrentStudents(IDb db, string org, string classId)
        {
            var list = new List<(string, int?)>();
            var cmd = db.GetCommand(@"
                SELECT student_id, roll_number
                FROM student_enrollments
                WHERE organization_id = @organization_id AND class_id = @class_id AND is_current = true AND is_active = true");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(cmd, "class_id", DbTypes.Types.String).Value = classId;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                int? roll = reader["roll_number"] == DBNull.Value ? null : Convert.ToInt32(reader["roll_number"], CultureInfo.InvariantCulture);
                list.Add((S(reader, "student_id"), roll));
            }
            return list;
        }

        private async Task EnsureCourseCodeFree(IDb db, string org, string code, string exceptId)
        {
            var sql = @"
                SELECT COUNT(*) FROM college_courses
                WHERE organization_id = @organization_id AND LOWER(course_code) = LOWER(@course_code) AND is_active = true";
            var args = new List<(string Name, object Value)>
            {
                ("organization_id", org),
                ("course_code", code)
            };
            if (!string.IsNullOrWhiteSpace(exceptId))
            {
                sql += " AND id <> @id";
                args.Add(("id", exceptId));
            }
            var count = await ScalarInt(db, sql, args.ToArray());
            if (count > 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "That course code is already used.");
        }

        private async Task<string> OpenCollege(string? organizationId)
        {
            var org = Org(organizationId);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var type = await LoadInstitutionType(db, org);
            if (!IsCollege(type))
                throw new AppException(AppException.ErrorCodes.BadRequest, "College courses, batches, and semester progress are available when the organization type is college.");
            return org;
        }

        private async Task<string> LoadInstitutionType(IDb db, string org)
        {
            return await ScalarString(db, @"
                SELECT COALESCE(type, '') FROM organizations WHERE id::text = @organization_id LIMIT 1",
                ("organization_id", org));
        }

        private static bool IsCollege(string type)
        {
            var value = (type ?? "").Trim().ToLowerInvariant();
            return value is "college" or "university";
        }

        private static string Org(string? organizationId)
        {
            if (string.IsNullOrWhiteSpace(organizationId))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Organization is required.");
            return organizationId.Trim();
        }

        private string Actor()
        {
            var id = requeststate.usercontext?.userid ?? -1;
            return id > 0 ? id.ToString(CultureInfo.InvariantCulture) : "system";
        }

        private static string ExpectedCompletion(string yearLabel, int durationYears, string supplied)
        {
            if (!string.IsNullOrWhiteSpace(supplied) && DateTime.TryParse(supplied, CultureInfo.InvariantCulture, DateTimeStyles.None, out var given))
                return given.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            var match = Regex.Match(yearLabel ?? "", @"\d{4}");
            if (!match.Success) return "";
            var year = int.Parse(match.Value, CultureInfo.InvariantCulture) + durationYears;
            return year.ToString(CultureInfo.InvariantCulture) + "-05-31";
        }

        private static object ParseDateOrNull(string value)
        {
            if (DateTime.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
                return parsed.Date;
            return DBNull.Value;
        }

        private async Task Exec(IDb db, string sql, params (string Name, object Value)[] args)
        {
            await ExecCount(db, sql, args);
        }

        private async Task<int> ExecCount(IDb db, string sql, params (string Name, object Value)[] args)
        {
            var cmd = db.GetCommand(sql);
            foreach (var arg in args)
            {
                var type = DbTypes.Types.String;
                if (arg.Value is int) type = DbTypes.Types.Integer;
                else if (arg.Value is DateTime) type = DbTypes.Types.DateTime;
                else if (arg.Value is bool) type = DbTypes.Types.Boolean;
                else if (arg.Name is "subjects" or "schedule") type = DbTypes.Types.Json;
                else if (arg.Value == null || arg.Value is DBNull)
                {
                    if (arg.Name.Contains("date", StringComparison.OrdinalIgnoreCase)) type = DbTypes.Types.DateTime;
                    else if (arg.Name.Contains("roll", StringComparison.OrdinalIgnoreCase)) type = DbTypes.Types.Integer;
                }
                db.AddParameter(cmd, arg.Name, type).Value = arg.Value ?? DBNull.Value;
            }
            return await db.ExecuteNonQuery(cmd);
        }

        private async Task<string> ScalarString(IDb db, string sql, params (string Name, object Value)[] args)
        {
            var cmd = db.GetCommand(sql);
            Bind(db, cmd, args);
            using var reader = await db.Execute(cmd);
            if (await reader.ReadAsync() && reader[0] != DBNull.Value)
                return reader[0]?.ToString() ?? "";
            return "";
        }

        private async Task<int> ScalarInt(IDb db, string sql, params (string Name, object Value)[] args)
        {
            var text = await ScalarString(db, sql, args);
            return int.TryParse(text, NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) ? n : 0;
        }

        private static void Bind(IDb db, DbCommand cmd, (string Name, object Value)[] args)
        {
            foreach (var arg in args)
            {
                var type = arg.Value is int ? DbTypes.Types.Integer : DbTypes.Types.String;
                db.AddParameter(cmd, arg.Name, type).Value = arg.Value ?? "";
            }
        }

        private static void RememberStudent(Dictionary<string, CollegeBatchReport> batches, Dictionary<string, CollegeBatchStudent> students, DbDataReader reader)
        {
            var batchId = S(reader, "admission_batch_id");
            if (!batches.ContainsKey(batchId)) return;
            var studentId = S(reader, "student_id");
            if (string.IsNullOrWhiteSpace(studentId)) return;
            var key = batchId + "|" + studentId;
            if (!students.TryGetValue(key, out var student))
            {
                student = new CollegeBatchStudent
                {
                    admissionbatchid = batchId,
                    studentid = studentId,
                    studentcode = S(reader, "student_code"),
                    fullname = S(reader, "full_name").Trim(),
                    phone = S(reader, "phone"),
                    email = S(reader, "email"),
                    gender = S(reader, "gender"),
                    dateofbirth = D(reader, "date_of_birth"),
                    parentname = S(reader, "parent_name"),
                    parentphone = S(reader, "parent_phone"),
                    rollnumber = I(reader, "roll_number"),
                    coursestatus = S(reader, "course_status")
                };
                students[key] = student;
            }
            var className = S(reader, "class_name");
            var section = S(reader, "section");
            var semester = S(reader, "semester_name");
            if (!string.IsNullOrWhiteSpace(className)) student.classname = className;
            if (!string.IsNullOrWhiteSpace(section)) student.section = section;
            if (!string.IsNullOrWhiteSpace(semester)) student.semestername = semester;
        }

        private static string YearSpan(string yearName, int durationYears)
        {
            var match = Regex.Match(yearName ?? "", @"(\d{4})");
            if (!match.Success || durationYears < 1) return "";
            var start = int.Parse(match.Groups[1].Value, CultureInfo.InvariantCulture);
            return start + "–" + (start + durationYears);
        }

        private static decimal Money(DbDataReader reader, string name)
        {
            var value = reader[name];
            if (value == DBNull.Value || value == null) return 0m;
            return Convert.ToDecimal(value, CultureInfo.InvariantCulture);
        }

        private static string S(DbDataReader reader, string name)
        {
            var value = reader[name];
            return value == DBNull.Value ? "" : value?.ToString() ?? "";
        }

        private static int I(DbDataReader reader, string name)
        {
            var value = reader[name];
            return value == DBNull.Value ? 0 : Convert.ToInt32(value, CultureInfo.InvariantCulture);
        }

        private static string D(DbDataReader reader, string name)
        {
            var value = reader[name];
            if (value == DBNull.Value || value == null) return "";
            if (value is DateTime dt) return dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            var text = value.ToString() ?? "";
            return text.Length >= 10 ? text.Substring(0, 10) : text;
        }

        private sealed class TermRow
        {
            public string Id { get; set; } = "";
            public string AcademicYear { get; set; } = "";
            public DateTime Start { get; set; }
            public DateTime End { get; set; }
            public string StartText { get; set; } = "";
            public string EndText { get; set; } = "";
        }

        private sealed class ProgressRow
        {
            public string Id { get; set; } = "";
            public string SemesterId { get; set; } = "";
            public int SemesterNo { get; set; }
            public string SemesterName { get; set; } = "";
            public string Status { get; set; } = "";
            public string TermId { get; set; } = "";
            public string Start { get; set; } = "";
            public string End { get; set; } = "";
        }

        private sealed class ProgressClassInfo
        {
            public string BatchId { get; set; } = "";
            public string BatchName { get; set; } = "";
            public string CourseId { get; set; } = "";
            public string CourseCode { get; set; } = "";
            public int SemesterNo { get; set; }
            public string SemesterId { get; set; } = "";
            public string TermId { get; set; } = "";
            public string AcademicYear { get; set; } = "";
        }

        private sealed class ClassSeat
        {
            public string Id { get; set; } = "";
            public string Name { get; set; } = "";
            public string Section { get; set; } = "";
            public string Grade { get; set; } = "";
            public string AcademicYear { get; set; } = "";
            public string TermId { get; set; } = "";
            public string TermName { get; set; } = "";
            public string BatchId { get; set; } = "";
            public string SemesterId { get; set; } = "";
        }
    }
}
