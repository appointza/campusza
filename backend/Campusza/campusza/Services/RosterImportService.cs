using System.Data.Common;
using System.Globalization;
using System.Text;
using System.Text.Json;
using Campusza.Models.Campusza;
using Campusza.Utils;
using ClosedXML.Excel;

namespace Campusza.Services.Campusza
{
    public class RosterWireRow
    {
        public int rownumber { get; set; }
        public string status { get; set; } = "";
        public string reason { get; set; } = "";
        public string name { get; set; } = "";
        public string gender { get; set; } = "";
        public string dateofbirth { get; set; } = "";
        public string classlabel { get; set; } = "";
        public string section { get; set; } = "";
        public string rollno { get; set; } = "";
        public string admissionno { get; set; } = "";
        public string parentname { get; set; } = "";
        public string parentphone { get; set; } = "";
        public string parentemail { get; set; } = "";
        public string address { get; set; } = "";
        public string role { get; set; } = "";
        public string subjects { get; set; } = "";
        public string phone { get; set; } = "";
        public string email { get; set; } = "";
        public string joiningdate { get; set; } = "";
        public string classid { get; set; } = "";
        public string gradestored { get; set; } = "";
        public string sectionstored { get; set; } = "";
        public string termid { get; set; } = "";
        public string termname { get; set; } = "";
        public string classdisplay { get; set; } = "";
        public string temporarypassword { get; set; } = "";
    }

    public class RosterImportReq
    {
        public string organizationid { get; set; } = "";
        public string email { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string kind { get; set; } = "";
        public string filename { get; set; } = "";
        public string filebase64 { get; set; } = "";
        public List<RosterWireRow> rows { get; set; } = new();
    }

    public class RosterPreviewRes
    {
        public int validcount { get; set; }
        public int errorcount { get; set; }
        public int duplicatecount { get; set; }
        public List<RosterWireRow> rows { get; set; } = new();
    }

    public class RosterCommitRes
    {
        public int saved { get; set; }
        public int skipped { get; set; }
        public List<RosterWireRow> passwords { get; set; } = new();
        public List<RosterWireRow> errors { get; set; } = new();
    }

    public class RosterImportService
    {
        private readonly IDbProvider dbprovider;
        private readonly OrganizationIdResolver organizationIdResolver;
        private readonly StudentService studentService;
        private readonly StudentEnrollmentService studentEnrollmentService;
        private readonly StaffService staffService;
        private readonly CustomCryptography cryptography;

        public RosterImportService(
            IDbProvider dbprovider,
            OrganizationIdResolver organizationIdResolver,
            StudentService studentService,
            StudentEnrollmentService studentEnrollmentService,
            StaffService staffService,
            CustomCryptography cryptography)
        {
            this.dbprovider = dbprovider;
            this.organizationIdResolver = organizationIdResolver;
            this.studentService = studentService;
            this.studentEnrollmentService = studentEnrollmentService;
            this.staffService = staffService;
            this.cryptography = cryptography;
        }

        public async Task<RosterPreviewRes> Preview(RosterImportReq req)
        {
            var org = await organizationIdResolver.RequireTrustedAsync(req.organizationid, req.email);
            var year = AcademicYearScope.Require(req.academicyear);
            var kind = Kind(req.kind);
            var parsed = ReadRows(req);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var reviewed = kind == "staff"
                ? RosterImportRules.PreviewStaff(parsed, await ExistingEmails(db, org))
                : RosterImportRules.PreviewStudents(
                    parsed,
                    await LoadClasses(db, org, year),
                    await ExistingAdmissions(db, org),
                    await ExistingIdentities(db, org),
                    await ExistingRolls(db, org));
            return Pack(reviewed);
        }

        public async Task<RosterCommitRes> Commit(RosterImportReq req)
        {
            var org = await organizationIdResolver.RequireTrustedAsync(req.organizationid, req.email);
            var year = AcademicYearScope.Require(req.academicyear);
            var kind = Kind(req.kind);
            var incoming = (req.rows ?? new List<RosterWireRow>()).Where(r => string.Equals(r.status, "valid", StringComparison.OrdinalIgnoreCase)).ToList();
            if (incoming.Count == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "There are no valid rows to save.");
            if (incoming.Count > RosterImportRules.CommitBatchSize)
                throw new AppException(AppException.ErrorCodes.BadRequest, $"Save at most {RosterImportRules.CommitBatchSize} rows at a time.");

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var result = new RosterCommitRes();
            await db.BeginTransaction();
            try
            {
                if (kind == "staff")
                    await CommitStaff(db, org, req.email, incoming, result);
                else
                    await CommitStudents(db, org, year, req.email, incoming, result);
                await db.CommitTransaction();
            }
            catch
            {
                await db.RollbackTransaction();
                throw;
            }
            return result;
        }

        public async Task<(byte[] Bytes, string FileName)> Template(RosterImportReq req)
        {
            var kind = Kind(req?.kind ?? "");
            var staff = kind == "staff";
            var college = false;
            try
            {
                var org = await organizationIdResolver.RequireTrustedAsync(req?.organizationid, req?.email ?? "");
                using IDb db = await dbprovider.GetDb();
                await db.Connect();
                var cmd = db.GetCommand(@"SELECT COALESCE(type, '') FROM organizations WHERE id::text = @organization_id LIMIT 1");
                db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
                using var reader = await db.Execute(cmd);
                if (await reader.ReadAsync())
                {
                    var type = (reader[0]?.ToString() ?? "").Trim().ToLowerInvariant();
                    college = type is "college" or "university";
                }
            }
            catch
            {
                college = false;
            }

            if (staff)
            {
                var staffSample = new[] { "Ravi Kumar", college ? "Faculty" : "Teacher", "Mathematics, Science", "9876543210", college ? "ravi@college.edu" : "ravi@school.edu", "01-06-2026" };
                return Workbook(RosterImportRules.StaffHeaders, new[] { staffSample }, "Staff-template.xlsx");
            }

            if (college)
            {
                var collegeSample = new[]
                {
                    "Ananya Rao", "female", "12-04-2010",
                    "BSC-CS · 2026-29 · Sem 1 · A", "BSC-CS", "2026-29", "Sem 1", "A",
                    "1", "A1001", "Meera Rao", "9876543210", "meera@email.com", "12 Lake Road",
                };
                return Workbook(RosterImportRules.CollegeStudentHeaders, new[] { collegeSample }, "Student-template.xlsx");
            }

            var sample = new[] { "Ananya Rao", "female", "12-04-2010", "1", "A", "1", "A1001", "Meera Rao", "+91 9876543210", "meera@email.com", "12 Lake Road" };
            return Workbook(RosterImportRules.StudentHeaders, new[] { sample }, "Student-template.xlsx");
        }

        public async Task<(byte[] Bytes, string FileName)> Export(RosterImportReq req)
        {
            var org = await organizationIdResolver.RequireTrustedAsync(req.organizationid, req.email);
            var year = AcademicYearScope.Require(req.academicyear);
            var kind = Kind(req.kind);
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            if (kind == "staff")
            {
                var rows = await ExportStaff(db, org);
                return Workbook(RosterImportRules.StaffHeaders, rows, "Staff.xlsx");
            }
            var students = await ExportStudents(db, org, year);
            return Workbook(RosterImportRules.StudentHeaders, students, "Students.xlsx");
        }

        private async Task CommitStudents(IDb db, string org, string year, string actor, List<RosterWireRow> incoming, RosterCommitRes result)
        {
            var classes = await LoadClasses(db, org, year);
            var admissions = await ExistingAdmissions(db, org);
            var identities = await ExistingIdentities(db, org);
            var rolls = await ExistingRolls(db, org);
            var phones = await ExistingLoginPhones(db, org);
            var parsed = incoming.Select(ToDictionary).ToList();
            var reviewed = RosterImportRules.PreviewStudents(parsed, classes, admissions, identities, rolls);
            foreach (var row in reviewed)
            {
                if (!string.Equals(row.Status, "valid", StringComparison.OrdinalIgnoreCase))
                {
                    result.skipped++;
                    result.errors.Add(ToWire(row));
                    continue;
                }
                var password = RosterImportRules.NewTemporaryPassword();
                var student = BuildStudent(org, year, actor, row);
                var enrollment = BuildEnrollment(org, year, actor, row);
                var createLogin = phones.Add(row.ParentPhone);
                if (!createLogin)
                    password = "";
                await studentEnrollmentService.ImportPreparedStudentTransaction(db, student, enrollment, password, createLogin, actor);
                result.saved++;
                if (createLogin)
                {
                    var saved = ToWire(row);
                    saved.temporarypassword = password;
                    result.passwords.Add(saved);
                }
            }
        }

        private async Task CommitStaff(IDb db, string org, string actor, List<RosterWireRow> incoming, RosterCommitRes result)
        {
            var emails = await ExistingEmails(db, org);
            var parsed = incoming.Select(ToDictionary).ToList();
            var reviewed = RosterImportRules.PreviewStaff(parsed, emails);
            foreach (var row in reviewed)
            {
                if (!string.Equals(row.Status, "valid", StringComparison.OrdinalIgnoreCase))
                {
                    result.skipped++;
                    result.errors.Add(ToWire(row));
                    continue;
                }
                var staff = BuildStaff(org, actor, row);
                await staffService.InsertTransaction(db, staff);
                var password = RosterImportRules.NewTemporaryPassword();
                await InsertStaffUser(db, staff, password, actor);
                result.saved++;
                var saved = ToWire(row);
                saved.temporarypassword = password;
                result.passwords.Add(saved);
            }
        }

        private static Student BuildStudent(string org, string year, string actor, RosterImportRow row)
        {
            var parts = row.Name.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
            RosterImportRules.TryParseDate(row.DateOfBirth, out var dob);
            return new Student
            {
                organizationid = org,
                studentid = row.AdmissionNo.Trim(),
                firstname = parts.Length > 0 ? parts[0] : row.Name,
                lastname = parts.Length > 1 ? parts[1] : "",
                fullname = row.Name.Trim(),
                gender = row.Gender,
                dateofbirth = dob,
                phone = row.ParentPhone,
                addressstreet = row.Address,
                parentguardianname = row.ParentName,
                parentguardianphone = row.ParentPhone,
                parentguardianemail = row.ParentEmail,
                parentguardianrelationship = "parent",
                admissiondate = DateTime.UtcNow.Date,
                currentacademicyear = year,
                status = "active",
                createdby = actor,
                updatedby = actor,
            };
        }

        private static StudentEnrollment BuildEnrollment(string org, string year, string actor, RosterImportRow row)
        {
            int.TryParse(row.RollNo, out var roll);
            return new StudentEnrollment
            {
                organizationid = org,
                academicyear = year,
                classid = row.ClassId,
                classname = string.IsNullOrWhiteSpace(row.ClassDisplay) ? row.ClassLabel : row.ClassDisplay,
                grade = row.GradeStored,
                section = row.SectionStored,
                rollnumber = roll,
                termid = row.TermId,
                termname = row.TermName,
                createdby = actor,
                updatedby = actor,
            };
        }

        private static Staff BuildStaff(string org, string actor, RosterImportRow row)
        {
            var parts = row.Name.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
            RosterImportRules.TryParseDate(row.JoiningDate, out var joined);
            var subjects = row.Subjects.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            return new Staff
            {
                organizationid = org,
                firstname = parts.Length > 0 ? parts[0] : row.Name,
                lastname = parts.Length > 1 ? parts[1] : "",
                fullname = row.Name.Trim(),
                role = row.Role.Trim(),
                phone = row.Phone,
                email = row.Email.Trim(),
                joiningdate = joined,
                subjects_json = JsonSerializer.Serialize(subjects),
                status = "active",
                createdby = actor,
                updatedby = actor,
            };
        }

        private async Task InsertStaffUser(IDb db, Staff staff, string password, string actor)
        {
            string query = @"
                INSERT INTO users (
                    id, email, username, password_hash,
                    role, status, organization_id, profile_id,
                    mobile, last_login_at, last_login_ip,
                    email_verified, email_verified_at, two_factor_enabled,
                    password_setup_required,
                    is_active, created_at, updated_at, created_by
                ) VALUES (
                    @id, @email, @username, @password_hash,
                    @role, @status, @organization_id, @profile_id,
                    @mobile, @last_login_at, @last_login_ip,
                    @email_verified, @email_verified_at, @two_factor_enabled,
                    @password_setup_required,
                    @is_active, @created_at, @updated_at, @created_by
                );";
            var now = DateTime.UtcNow;
            var cmd = db.GetCommand(query);
            db.AddParameter(cmd, "id", DbTypes.Types.String).Value = Guid.NewGuid().ToString();
            db.AddParameter(cmd, "email", DbTypes.Types.String).Value = staff.email;
            db.AddParameter(cmd, "username", DbTypes.Types.String).Value = staff.email;
            db.AddParameter(cmd, "password_hash", DbTypes.Types.String).Value = cryptography.CalculateSHA256Hash(password);
            db.AddParameter(cmd, "role", DbTypes.Types.String).Value = StaffUserRoleMapper.MapStaffJobRoleToUserRole(staff.role);
            db.AddParameter(cmd, "status", DbTypes.Types.String).Value = "active";
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = staff.organizationid;
            db.AddParameter(cmd, "profile_id", DbTypes.Types.String).Value = staff.staffid;
            db.AddParameter(cmd, "mobile", DbTypes.Types.String).Value = staff.phone ?? "";
            db.AddParameter(cmd, "last_login_at", DbTypes.Types.DateTime).Value = DBNull.Value;
            db.AddParameter(cmd, "last_login_ip", DbTypes.Types.String).Value = "";
            db.AddParameter(cmd, "email_verified", DbTypes.Types.Boolean).Value = false;
            db.AddParameter(cmd, "email_verified_at", DbTypes.Types.DateTime).Value = DBNull.Value;
            db.AddParameter(cmd, "two_factor_enabled", DbTypes.Types.Boolean).Value = false;
            db.AddParameter(cmd, "password_setup_required", DbTypes.Types.Boolean).Value = false;
            db.AddParameter(cmd, "is_active", DbTypes.Types.Boolean).Value = true;
            db.AddParameter(cmd, "created_at", DbTypes.Types.DateTime).Value = now;
            db.AddParameter(cmd, "updated_at", DbTypes.Types.DateTime).Value = now;
            db.AddParameter(cmd, "created_by", DbTypes.Types.String).Value = actor ?? "";
            await db.ExecuteNonQuery(cmd);
        }

        private async Task<List<ImportClassOption>> LoadClasses(IDb db, string org, string year)
        {
            var names = await ReferenceNames(db, org);
            string sql = @"
                SELECT id, name, grade, section, academic_year, term_id
                FROM classes
                WHERE organization_id = @organization_id
                  AND is_active = true
                  AND " + AcademicYearScope.MatchSql("academic_year");
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(cmd, "academic_year", DbTypes.Types.String).Value = year;
            var list = new List<ImportClassOption>();
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var gradeStored = reader["grade"]?.ToString() ?? "";
                var sectionStored = reader["section"]?.ToString() ?? "";
                var name = reader["name"]?.ToString() ?? "";
                var gradeName = Lookup(names, gradeStored);
                var sectionName = Lookup(names, sectionStored);
                var display = !string.IsNullOrWhiteSpace(gradeName) && !string.IsNullOrWhiteSpace(sectionName)
                    ? $"{gradeName}-{sectionName}"
                    : name;
                var option = new ImportClassOption
                {
                    Id = reader["id"]?.ToString() ?? "",
                    Display = display,
                    GradeStored = gradeStored,
                    SectionStored = sectionStored,
                    Year = reader["academic_year"]?.ToString() ?? "",
                    TermId = reader["term_id"]?.ToString() ?? "",
                };
                foreach (var key in new[] { name, display, $"{gradeName}-{sectionName}", $"{gradeName}{sectionName}", $"{gradeStored}-{sectionStored}" })
                {
                    var normalized = RosterImportRules.NormalizeKey(key);
                    if (!string.IsNullOrWhiteSpace(normalized))
                        option.Keys.Add(normalized);
                }
                list.Add(option);
            }
            return list;
        }

        private static async Task<Dictionary<string, string>> ReferenceNames(IDb db, string org)
        {
            var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            var cmd = db.GetCommand(@"
                SELECT id::text AS id, name
                FROM reference_values
                WHERE is_active = true
                  AND (organization_id = @organization_id OR COALESCE(organization_id, '') = '')
                  AND category IN ('grade', 'class_section')");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var id = reader["id"]?.ToString() ?? "";
                var name = reader["name"]?.ToString() ?? "";
                if (!string.IsNullOrWhiteSpace(id) && !string.IsNullOrWhiteSpace(name))
                    map[id] = name;
            }
            return map;
        }

        private static string Lookup(Dictionary<string, string> names, string stored) =>
            names.TryGetValue(stored ?? "", out var name) && !string.IsNullOrWhiteSpace(name) ? name : stored ?? "";

        private static async Task<HashSet<string>> ExistingAdmissions(IDb db, string org)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var cmd = db.GetCommand("SELECT student_id FROM students WHERE organization_id = @organization_id AND is_active = true");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var id = reader["student_id"]?.ToString()?.Trim() ?? "";
                if (id != "") set.Add(id);
            }
            return set;
        }

        private static async Task<HashSet<string>> ExistingIdentities(IDb db, string org)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var cmd = db.GetCommand(@"
                SELECT full_name, date_of_birth, parent_guardian_phone
                FROM students WHERE organization_id = @organization_id AND is_active = true");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var name = reader["full_name"]?.ToString() ?? "";
                var dob = reader["date_of_birth"] == DBNull.Value ? "" : RosterImportRules.FormatDate(Convert.ToDateTime(reader["date_of_birth"]));
                var phone = reader["parent_guardian_phone"]?.ToString() ?? "";
                if (name != "" && dob != "")
                    set.Add(RosterImportRules.Identity(name, dob, phone));
            }
            return set;
        }

        private static async Task<HashSet<string>> ExistingRolls(IDb db, string org)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var cmd = db.GetCommand(@"
                SELECT class_id, roll_number FROM student_enrollments
                WHERE organization_id = @organization_id AND is_active = true AND is_current = true AND roll_number > 0");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
                set.Add((reader["class_id"]?.ToString() ?? "") + ":" + Convert.ToInt32(reader["roll_number"]));
            return set;
        }

        private static async Task<HashSet<string>> ExistingLoginPhones(IDb db, string org)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var cmd = db.GetCommand(@"
                SELECT mobile FROM users
                WHERE organization_id = @organization_id AND role = 'student' AND is_active = true AND COALESCE(mobile, '') <> ''");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var phone = RosterImportRules.Digits(reader["mobile"]?.ToString() ?? "");
                if (phone != "") set.Add(phone);
            }
            return set;
        }

        private static async Task<HashSet<string>> ExistingEmails(IDb db, string org)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var cmd = db.GetCommand("SELECT email FROM staff WHERE organization_id = @organization_id AND is_active = true");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var email = reader["email"]?.ToString()?.Trim() ?? "";
                if (email != "") set.Add(email);
            }
            return set;
        }

        private async Task<List<string[]>> ExportStudents(IDb db, string org, string year)
        {
            var classes = await LoadClasses(db, org, year);
            var byId = classes.ToDictionary(c => c.Id, c => c.Display, StringComparer.OrdinalIgnoreCase);
            string sql = @"
                SELECT s.full_name, s.gender, s.date_of_birth, e.class_id, e.section, e.roll_number, s.student_id,
                       s.parent_guardian_name, s.parent_guardian_phone, s.parent_guardian_email, s.address_street
                FROM students s
                JOIN student_enrollments e ON e.student_id = s.id AND e.organization_id = s.organization_id
                WHERE s.organization_id = @organization_id AND s.is_active = true AND e.is_active = true AND e.is_current = true
                  AND " + AcademicYearScope.MatchSql("e.academic_year") + @"
                ORDER BY s.full_name";
            var cmd = db.GetCommand(sql);
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            db.AddParameter(cmd, "academic_year", DbTypes.Types.String).Value = year;
            var rows = new List<string[]>();
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var classId = reader["class_id"]?.ToString() ?? "";
                var display = byId.TryGetValue(classId, out var label) ? label : "";
                var parts = display.Split('-', 2);
                var dob = reader["date_of_birth"] == DBNull.Value ? "" : RosterImportRules.FormatDate(Convert.ToDateTime(reader["date_of_birth"]));
                rows.Add(new[]
                {
                    reader["full_name"]?.ToString() ?? "",
                    reader["gender"]?.ToString() ?? "",
                    dob,
                    parts.Length > 0 ? parts[0] : "",
                    parts.Length > 1 ? parts[1] : reader["section"]?.ToString() ?? "",
                    Convert.ToString(reader["roll_number"], CultureInfo.InvariantCulture) ?? "",
                    reader["student_id"]?.ToString() ?? "",
                    reader["parent_guardian_name"]?.ToString() ?? "",
                    reader["parent_guardian_phone"]?.ToString() ?? "",
                    reader["parent_guardian_email"]?.ToString() ?? "",
                    reader["address_street"]?.ToString() ?? "",
                });
            }
            return rows;
        }

        private static async Task<List<string[]>> ExportStaff(IDb db, string org)
        {
            var cmd = db.GetCommand(@"
                SELECT full_name, role, subjects, phone, email, joining_date
                FROM staff WHERE organization_id = @organization_id AND is_active = true
                ORDER BY full_name");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = org;
            var rows = new List<string[]>();
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var subjects = reader["subjects"]?.ToString() ?? "[]";
                string subjectText = subjects;
                try
                {
                    var list = JsonSerializer.Deserialize<List<string>>(subjects) ?? new List<string>();
                    if (list.Count > 0) subjectText = string.Join(", ", list);
                }
                catch { /* keep the stored text */ }
                var joined = reader["joining_date"] == DBNull.Value ? "" : RosterImportRules.FormatDate(Convert.ToDateTime(reader["joining_date"]));
                rows.Add(new[]
                {
                    reader["full_name"]?.ToString() ?? "",
                    reader["role"]?.ToString() ?? "",
                    subjectText,
                    reader["phone"]?.ToString() ?? "",
                    reader["email"]?.ToString() ?? "",
                    joined,
                });
            }
            return rows;
        }

        private static List<Dictionary<string, string>> ReadRows(RosterImportReq req)
        {
            if (!string.IsNullOrWhiteSpace(req.filebase64))
            {
                var bytes = Convert.FromBase64String(req.filebase64);
                if (bytes.Length >= 2 && bytes[0] == 0x50 && bytes[1] == 0x4B)
                    return ReadExcel(bytes);
                return RosterImportRules.ParseCsv(Encoding.UTF8.GetString(bytes));
            }
            if (req.rows == null || req.rows.Count == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Choose a CSV or Excel file.");
            return req.rows.Select(ToDictionary).ToList();
        }

        private static List<Dictionary<string, string>> ReadExcel(byte[] bytes)
        {
            using var stream = new MemoryStream(bytes);
            using var book = new XLWorkbook(stream);
            var sheet = book.Worksheets.First();
            var headerRow = sheet.FirstRowUsed();
            if (headerRow == null)
                return new List<Dictionary<string, string>>();
            var headers = new List<string>();
            foreach (var cell in headerRow.CellsUsed())
                headers.Add(cell.GetString());
            var rows = new List<Dictionary<string, string>>();
            foreach (var row in sheet.RowsUsed().Skip(1))
            {
                var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (var i = 0; i < headers.Count; i++)
                {
                    var cell = row.Cell(i + 1);
                    var text = cell.DataType == XLDataType.DateTime
                        ? RosterImportRules.FormatDate(cell.GetDateTime())
                        : cell.GetString().Trim();
                    dict[headers[i]] = text;
                }
                rows.Add(dict);
            }
            if (rows.Count > RosterImportRules.MaxRows)
                throw new AppException(AppException.ErrorCodes.BadRequest, $"A file can have at most {RosterImportRules.MaxRows} rows.");
            return rows;
        }

        private static Dictionary<string, string> ToDictionary(RosterWireRow row) => new(StringComparer.OrdinalIgnoreCase)
        {
            ["Name"] = row.name ?? "",
            ["Gender"] = row.gender ?? "",
            ["Date of birth"] = row.dateofbirth ?? "",
            ["Class"] = row.classlabel ?? "",
            ["Section"] = row.section ?? "",
            ["Roll no"] = row.rollno ?? "",
            ["Admission no"] = row.admissionno ?? "",
            ["Parent name"] = row.parentname ?? "",
            ["Sign-in mobile"] = row.parentphone ?? "",
            ["Parent phone"] = row.parentphone ?? "",
            ["Parent email"] = row.parentemail ?? "",
            ["Address"] = row.address ?? "",
            ["Role"] = row.role ?? "",
            ["Subjects"] = row.subjects ?? "",
            ["Phone"] = row.phone ?? "",
            ["Email"] = row.email ?? "",
            ["Joining date"] = row.joiningdate ?? "",
        };

        private static RosterPreviewRes Pack(List<RosterImportRow> rows)
        {
            return new RosterPreviewRes
            {
                validcount = rows.Count(r => r.Status == "valid"),
                errorcount = rows.Count(r => r.Status == "error"),
                duplicatecount = rows.Count(r => r.Status == "duplicate"),
                rows = rows.Select(ToWire).ToList(),
            };
        }

        private static RosterWireRow ToWire(RosterImportRow row) => new()
        {
            rownumber = row.RowNumber,
            status = row.Status,
            reason = row.Reason,
            name = row.Name,
            gender = row.Gender,
            dateofbirth = row.DateOfBirth,
            classlabel = row.ClassLabel,
            section = row.Section,
            rollno = row.RollNo,
            admissionno = row.AdmissionNo,
            parentname = row.ParentName,
            parentphone = row.ParentPhone,
            parentemail = row.ParentEmail,
            address = row.Address,
            role = row.Role,
            subjects = row.Subjects,
            phone = row.Phone,
            email = row.Email,
            joiningdate = row.JoiningDate,
            classid = row.ClassId,
            gradestored = row.GradeStored,
            sectionstored = row.SectionStored,
            termid = row.TermId,
            termname = row.TermName,
            classdisplay = row.ClassDisplay,
        };

        private static (byte[] Bytes, string FileName) Workbook(string[] headers, IEnumerable<string[]> data, string fileName)
        {
            using var book = new XLWorkbook();
            var sheet = book.AddWorksheet("List");
            for (var i = 0; i < headers.Length; i++)
                sheet.Cell(1, i + 1).Value = headers[i];
            var rowIndex = 2;
            foreach (var row in data)
            {
                for (var i = 0; i < row.Length && i < headers.Length; i++)
                    sheet.Cell(rowIndex, i + 1).Value = row[i] ?? "";
                rowIndex++;
            }
            sheet.Row(1).Style.Font.Bold = true;
            using var stream = new MemoryStream();
            book.SaveAs(stream);
            return (stream.ToArray(), fileName);
        }

        private static string Kind(string? kind)
        {
            var value = (kind ?? "").Trim().ToLowerInvariant();
            if (value is "student" or "staff")
                return value;
            throw new AppException(AppException.ErrorCodes.BadRequest, "Choose students or staff.");
        }
    }
}
