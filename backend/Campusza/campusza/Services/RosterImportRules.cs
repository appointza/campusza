using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Campusza.Utils;

namespace Campusza.Services.Campusza
{
    public sealed class ImportClassOption
    {
        public string Id { get; set; } = "";
        public string Display { get; set; } = "";
        public string GradeStored { get; set; } = "";
        public string SectionStored { get; set; } = "";
        public string Year { get; set; } = "";
        public string TermId { get; set; } = "";
        public string TermName { get; set; } = "";
        public HashSet<string> Keys { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    }

    public sealed class RosterImportRow
    {
        public int RowNumber { get; set; }
        public string Status { get; set; } = "";
        public string Reason { get; set; } = "";
        public string Name { get; set; } = "";
        public string Gender { get; set; } = "";
        public string DateOfBirth { get; set; } = "";
        public string ClassLabel { get; set; } = "";
        public string Section { get; set; } = "";
        public string RollNo { get; set; } = "";
        public string AdmissionNo { get; set; } = "";
        public string ParentName { get; set; } = "";
        public string ParentPhone { get; set; } = "";
        public string ParentEmail { get; set; } = "";
        public string Address { get; set; } = "";
        public string Role { get; set; } = "";
        public string Subjects { get; set; } = "";
        public string Phone { get; set; } = "";
        public string Email { get; set; } = "";
        public string JoiningDate { get; set; } = "";
        public string ClassId { get; set; } = "";
        public string GradeStored { get; set; } = "";
        public string SectionStored { get; set; } = "";
        public string TermId { get; set; } = "";
        public string TermName { get; set; } = "";
        public string ClassDisplay { get; set; } = "";
    }

    public static class RosterImportRules
    {
        public const int MaxRows = 5000;
        public const int CommitBatchSize = 80;

        public static readonly string[] StudentHeaders =
        {
            "Name", "Gender", "Date of birth", "Class", "Section", "Roll no",
            "Admission no", "Parent name", "Sign-in mobile", "Parent email", "Address",
        };

        /** College template: one Section column with the full section name. */
        public static readonly string[] CollegeStudentHeaders =
        {
            "Name", "Gender", "Date of birth", "Section", "Programme", "Batch", "Semester", "Section letter",
            "Roll no", "Admission no", "Guardian name", "Sign-in mobile", "Guardian email", "Address",
        };

        public static readonly string[] StaffHeaders =
        {
            "Name", "Role", "Subjects", "Phone", "Email", "Joining date",
        };

        public static string NewTemporaryPassword()
        {
            const string alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
            var bytes = RandomNumberGenerator.GetBytes(10);
            var chars = new char[bytes.Length];
            for (var i = 0; i < bytes.Length; i++)
                chars[i] = alphabet[bytes[i] % alphabet.Length];
            var password = new string(chars);
            if (TryParseDate(password, out _))
                return "K7M2P9Q4R8";
            return password;
        }

        public static string ClassKey(string? classLabel, string? section)
        {
            var combined = string.IsNullOrWhiteSpace(section)
                ? classLabel ?? ""
                : $"{classLabel}-{section}";
            return NormalizeKey(combined);
        }

        public static string NormalizeKey(string? value)
        {
            var text = (value ?? "").Trim().ToLowerInvariant();
            text = text.Replace("grade", "").Replace("class", "").Replace("section", "");
            var chars = text.Where(c => char.IsLetterOrDigit(c)).ToArray();
            return new string(chars);
        }

        public static bool TryParseDate(string? value, out DateTime date)
        {
            date = default;
            var text = (value ?? "").Trim();
            if (string.IsNullOrWhiteSpace(text))
                return false;
            string[] formats = { "dd-MM-yyyy", "d-M-yyyy", "dd/MM/yyyy", "d/M/yyyy", "yyyy-MM-dd" };
            if (!DateTime.TryParseExact(text, formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out date))
                return false;
            if (date.Year < 1900 || date.Date > DateTime.UtcNow.Date.AddDays(1))
                return false;
            return true;
        }

        public static string FormatDate(DateTime date) => date.ToString("dd-MM-yyyy", CultureInfo.InvariantCulture);

        public static List<RosterImportRow> PreviewStudents(
            IReadOnlyList<Dictionary<string, string>> rows,
            IReadOnlyList<ImportClassOption> classes,
            ISet<string> existingAdmissionNumbers,
            ISet<string> existingIdentities,
            ISet<string> existingRolls)
        {
            var result = new List<RosterImportRow>();
            var seenAdmission = new HashSet<string>(existingAdmissionNumbers, StringComparer.OrdinalIgnoreCase);
            var seenIdentity = new HashSet<string>(existingIdentities, StringComparer.OrdinalIgnoreCase);
            var seenRolls = new HashSet<string>(existingRolls, StringComparer.OrdinalIgnoreCase);
            var number = 1;
            foreach (var raw in rows)
            {
                number++;
                if (IsBlank(raw))
                    continue;
                result.Add(CheckStudent(number, raw, classes, seenAdmission, seenIdentity, seenRolls));
            }
            return result;
        }

        public static List<RosterImportRow> PreviewStaff(
            IReadOnlyList<Dictionary<string, string>> rows,
            ISet<string> existingEmails)
        {
            var result = new List<RosterImportRow>();
            var seen = new HashSet<string>(existingEmails, StringComparer.OrdinalIgnoreCase);
            var number = 1;
            foreach (var raw in rows)
            {
                number++;
                if (IsBlank(raw))
                    continue;
                result.Add(CheckStaff(number, raw, seen));
            }
            return result;
        }

        public static List<Dictionary<string, string>> ParseCsv(string text)
        {
            var lines = ReadCsvRecords(text);
            if (lines.Count == 0)
                return new List<Dictionary<string, string>>();
            var headers = lines[0].Select(NormalizeHeader).ToList();
            var rows = new List<Dictionary<string, string>>();
            for (var i = 1; i < lines.Count; i++)
            {
                var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (var c = 0; c < headers.Count; c++)
                {
                    if (string.IsNullOrWhiteSpace(headers[c]))
                        continue;
                    dict[headers[c]] = c < lines[i].Count ? lines[i][c].Trim() : "";
                }
                rows.Add(dict);
            }
            if (rows.Count > MaxRows)
                throw new AppException(AppException.ErrorCodes.BadRequest, $"A file can have at most {MaxRows} rows.");
            return rows;
        }

        public static string ErrorCsv(string kind, IEnumerable<RosterImportRow> rows)
        {
            var student = !string.Equals(kind, "staff", StringComparison.OrdinalIgnoreCase);
            var headers = student ? StudentHeaders : StaffHeaders;
            var sb = new StringBuilder();
            sb.AppendLine(string.Join(",", headers.Append("Row").Append("Problem")));
            foreach (var row in rows.Where(r => r.Status != "valid"))
            {
                var cells = student
                    ? new[]
                    {
                        row.Name, row.Gender, row.DateOfBirth, row.ClassLabel, row.Section, row.RollNo,
                        row.AdmissionNo, row.ParentName, row.ParentPhone, row.ParentEmail, row.Address,
                        row.RowNumber.ToString(CultureInfo.InvariantCulture), row.Reason,
                    }
                    : new[]
                    {
                        row.Name, row.Role, row.Subjects, row.Phone, row.Email, row.JoiningDate,
                        row.RowNumber.ToString(CultureInfo.InvariantCulture), row.Reason,
                    };
                sb.AppendLine(string.Join(",", cells.Select(Csv)));
            }
            return sb.ToString();
        }

        private static RosterImportRow CheckStudent(
            int rowNumber,
            Dictionary<string, string> raw,
            IReadOnlyList<ImportClassOption> classes,
            HashSet<string> seenAdmission,
            HashSet<string> seenIdentity,
            HashSet<string> seenRolls)
        {
            var classLabel = FirstFilled(raw, "Class", "Section (full name)");
            var section = FirstFilled(raw, "Section letter", "Section");
            var programme = Cell(raw, "Programme");
            var batch = Cell(raw, "Batch");
            var semester = Cell(raw, "Semester");
            // College: prefer the full section name in Section when Class is empty.
            if (string.IsNullOrWhiteSpace(classLabel) && !string.IsNullOrWhiteSpace(section) && section.Contains('·'))
            {
                classLabel = section;
                section = "";
            }
            if (string.IsNullOrWhiteSpace(classLabel) && !string.IsNullOrWhiteSpace(programme))
            {
                classLabel = string.Join(" · ", new[] { programme, batch, semester, FirstFilled(raw, "Section letter", "Section") }
                    .Where(part => !string.IsNullOrWhiteSpace(part)));
                section = "";
            }
            var row = new RosterImportRow
            {
                RowNumber = rowNumber,
                Name = Cell(raw, "Name"),
                Gender = Cell(raw, "Gender"),
                DateOfBirth = Cell(raw, "Date of birth"),
                ClassLabel = classLabel,
                Section = section,
                RollNo = Cell(raw, "Roll no"),
                AdmissionNo = Cell(raw, "Admission no"),
                ParentName = FirstFilled(raw, "Guardian name", "Parent name"),
                ParentPhone = FirstFilled(raw, "Sign-in mobile", "Parent phone"),
                ParentEmail = FirstFilled(raw, "Guardian email", "Parent email"),
                Address = Cell(raw, "Address"),
            };

            if (string.IsNullOrWhiteSpace(row.Name))
                return Fail(row, "Enter a name.");
            if (!TryParseDate(row.DateOfBirth, out var dob))
                return Fail(row, "Date of birth must look like 12-04-2010.");
            row.DateOfBirth = FormatDate(dob);
            var gender = NormalizeGender(row.Gender);
            if (gender == "")
                return Fail(row, "Gender must be male, female, or other.");
            row.Gender = gender;
            if (!int.TryParse(row.RollNo.Trim(), out var roll) || roll < 1)
                return Fail(row, "Enter a roll number.");
            if (string.IsNullOrWhiteSpace(row.AdmissionNo))
                return Fail(row, "Enter an admission number.");
            var phone = Digits(row.ParentPhone);
            if (phone.Length != 10)
                return Fail(row, "Sign-in mobile needs 10 digits. Use the same number as Add Student.");
            row.ParentPhone = phone;
            if (!string.IsNullOrWhiteSpace(row.ParentEmail) && !row.ParentEmail.Contains('@'))
                return Fail(row, "Parent email must contain @.");

            var match = FindClass(classes, row.ClassLabel, row.Section);
            if (match == null)
            {
                var label = string.IsNullOrWhiteSpace(row.Section) ? row.ClassLabel : $"{row.ClassLabel}-{row.Section}";
                return Fail(row, $"No section named {label.Trim()}. Create the programme section first.");
            }
            row.ClassId = match.Id;
            row.ClassDisplay = match.Display;
            row.GradeStored = match.GradeStored;
            row.SectionStored = match.SectionStored;
            row.TermId = match.TermId;
            row.TermName = match.TermName;

            var admission = row.AdmissionNo.Trim();
            if (!seenAdmission.Add(admission))
                return Duplicate(row, "This admission number is already in the file or the school.");

            var identity = Identity(row.Name, row.DateOfBirth, phone);
            if (!seenIdentity.Add(identity))
                return Duplicate(row, "This name, date of birth, and sign-in mobile are already in the file or the school.");

            var rollKey = match.Id + ":" + roll;
            if (!seenRolls.Add(rollKey))
                return Fail(row, "This roll number is already used in that class.");

            row.Status = "valid";
            return row;
        }

        private static RosterImportRow CheckStaff(int rowNumber, Dictionary<string, string> raw, HashSet<string> seenEmails)
        {
            var row = new RosterImportRow
            {
                RowNumber = rowNumber,
                Name = Cell(raw, "Name"),
                Role = Cell(raw, "Role"),
                Subjects = Cell(raw, "Subjects"),
                Phone = Cell(raw, "Phone"),
                Email = Cell(raw, "Email"),
                JoiningDate = Cell(raw, "Joining date"),
            };
            if (string.IsNullOrWhiteSpace(row.Name))
                return Fail(row, "Enter a name.");
            if (string.IsNullOrWhiteSpace(row.Role))
                return Fail(row, "Enter a role.");
            var phone = Digits(row.Phone);
            if (phone.Length != 10)
                return Fail(row, "Phone needs 10 digits.");
            row.Phone = phone;
            if (string.IsNullOrWhiteSpace(row.Email) || !row.Email.Contains('@'))
                return Fail(row, "Enter an email.");
            if (!TryParseDate(row.JoiningDate, out var joined))
                return Fail(row, "Joining date must look like 01-06-2026.");
            row.JoiningDate = FormatDate(joined);
            if (!seenEmails.Add(row.Email.Trim()))
                return Duplicate(row, "This email is already in the file or the school.");
            row.Status = "valid";
            return row;
        }

        public static ImportClassOption? FindClass(IReadOnlyList<ImportClassOption> classes, string? classLabel, string? section)
        {
            var label = (classLabel ?? "").Trim();
            var sectionPart = (section ?? "").Trim();
            // Full college section name in one column (ignore a trailing letter-only Section).
            if (!string.IsNullOrWhiteSpace(label) && (string.IsNullOrWhiteSpace(sectionPart) || sectionPart.Length <= 2))
            {
                var fullKey = NormalizeKey(label);
                var byFull = classes.FirstOrDefault(c => c.Keys.Contains(fullKey));
                if (byFull != null) return byFull;
            }
            var key = ClassKey(classLabel, section);
            if (string.IsNullOrWhiteSpace(key))
                return null;
            return classes.FirstOrDefault(c => c.Keys.Contains(key));
        }

        public static string Identity(string name, string dob, string phone) =>
            NormalizeKey(name) + "|" + dob + "|" + Digits(phone);

        public static string Digits(string? phone)
        {
            var digits = new string((phone ?? "").Where(char.IsDigit).ToArray());
            if (digits.Length > 10)
                digits = digits[^10..];
            return digits;
        }

        private static string NormalizeGender(string value)
        {
            var text = value.Trim().ToLowerInvariant();
            return text switch
            {
                "m" or "male" or "boy" => "male",
                "f" or "female" or "girl" => "female",
                "other" => "other",
                _ => "",
            };
        }

        private static string FirstFilled(Dictionary<string, string> raw, params string[] keys)
        {
            foreach (var key in keys)
            {
                var value = Cell(raw, key);
                if (!string.IsNullOrWhiteSpace(value))
                    return value;
            }
            return "";
        }

        private static string Cell(Dictionary<string, string> raw, string key)
        {
            foreach (var pair in raw)
            {
                if (string.Equals(NormalizeHeader(pair.Key), NormalizeHeader(key), StringComparison.OrdinalIgnoreCase))
                    return pair.Value?.Trim() ?? "";
            }
            return "";
        }

        private static string NormalizeHeader(string header)
        {
            var chars = (header ?? "").Trim().ToLowerInvariant().Where(c => char.IsLetterOrDigit(c) || c == ' ').ToArray();
            return string.Join(' ', new string(chars).Split(' ', StringSplitOptions.RemoveEmptyEntries));
        }

        private static bool IsBlank(Dictionary<string, string> raw) =>
            raw.Values.All(v => string.IsNullOrWhiteSpace(v));

        private static RosterImportRow Fail(RosterImportRow row, string reason)
        {
            row.Status = "error";
            row.Reason = reason;
            return row;
        }

        private static RosterImportRow Duplicate(RosterImportRow row, string reason)
        {
            row.Status = "duplicate";
            row.Reason = reason;
            return row;
        }

        private static string Csv(string value)
        {
            var text = value ?? "";
            if (text.Contains('"') || text.Contains(',') || text.Contains('\n'))
                return "\"" + text.Replace("\"", "\"\"") + "\"";
            return text;
        }

        private static List<List<string>> ReadCsvRecords(string text)
        {
            var records = new List<List<string>>();
            var row = new List<string>();
            var cell = new StringBuilder();
            var quoted = false;
            var source = (text ?? "").Replace("\r\n", "\n").Replace('\r', '\n');
            for (var i = 0; i < source.Length; i++)
            {
                var ch = source[i];
                if (quoted)
                {
                    if (ch == '"' && i + 1 < source.Length && source[i + 1] == '"')
                    {
                        cell.Append('"');
                        i++;
                    }
                    else if (ch == '"')
                    {
                        quoted = false;
                    }
                    else
                    {
                        cell.Append(ch);
                    }
                    continue;
                }
                if (ch == '"')
                {
                    quoted = true;
                    continue;
                }
                if (ch == ',')
                {
                    row.Add(cell.ToString());
                    cell.Clear();
                    continue;
                }
                if (ch == '\n')
                {
                    row.Add(cell.ToString());
                    cell.Clear();
                    if (row.Any(part => !string.IsNullOrWhiteSpace(part)))
                        records.Add(row);
                    row = new List<string>();
                    continue;
                }
                cell.Append(ch);
            }
            if (cell.Length > 0 || row.Count > 0)
            {
                row.Add(cell.ToString());
                if (row.Any(part => !string.IsNullOrWhiteSpace(part)))
                    records.Add(row);
            }
            return records;
        }
    }
}
