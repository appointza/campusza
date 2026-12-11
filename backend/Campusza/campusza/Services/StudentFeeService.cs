using System.Data.Common;
using System.Globalization;
using Campusza.Models;
using Campusza.Models.Campusza;
using Campusza.Utils;

namespace Campusza.Services.Campusza
{
    public class StudentFeeService
    {
        private readonly IDbProvider dbprovider;
        private readonly OrganizationIdResolver organizationIdResolver;
        private readonly StudentEnrollmentService enrollmentService;
        private readonly RequestState requeststate;

        public StudentFeeService(
            IDbProvider dbprovider,
            OrganizationIdResolver organizationIdResolver,
            StudentEnrollmentService enrollmentService,
            RequestState requeststate)
        {
            this.dbprovider = dbprovider;
            this.organizationIdResolver = organizationIdResolver;
            this.enrollmentService = enrollmentService;
            this.requeststate = requeststate;
        }

        public async Task<StudentFeePage> SelectPage(StudentFeeSelectReq req)
        {
            var size = req.pagesize <= 0 ? 50 : Math.Clamp(req.pagesize, 1, 100);
            var page = req.page <= 0 ? 1 : req.page;
            req.pagesize = size;
            req.page = page;
            var orgId = await organizationIdResolver.RequireTrustedAsync(req.organizationid, req.email);
            await FeeAccess.RequireAdminAsync(dbprovider, orgId, req.email);
            req.organizationid = orgId;
            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            var rows = await SelectTransaction(db, req);
            var totals = await FeeFilterTotals(db, req);
            return new StudentFeePage
            {
                fees = rows,
                totalcount = totals.Count,
                page = page,
                pagesize = size,
                pendingtotal = totals.Pending
            };
        }

        private async Task<(int Count, decimal Pending)> FeeFilterTotals(IDb db, StudentFeeSelectReq req)
        {
            var query = @"
                SELECT COUNT(*),
                       COALESCE(SUM(CASE WHEN LOWER(COALESCE(status, '')) = 'waived' THEN 0
                                         ELSE GREATEST(total_amount - paid_amount, 0) END), 0)
                FROM student_fees
                WHERE organization_id = @organization_id";
            if (!req.includeinactive)
                query += " AND is_active = true";
            if (!string.IsNullOrWhiteSpace(req.classid))
                query += " AND class_id = @class_id";
            if (!req.listallyears && !string.IsNullOrWhiteSpace(req.academicyear))
                query += " AND " + AcademicYearScope.MatchSql("academic_year");
            if (!string.IsNullOrWhiteSpace(req.termid))
                query += " AND term_id = @term_id";
            if (!string.IsNullOrWhiteSpace(req.search))
                query += " AND (student_name ILIKE @search OR title ILIKE @search OR COALESCE(class_name, '') ILIKE @search)";
            var command = db.GetCommand(query);
            db.AddParameter(command, "organization_id", DbTypes.Types.String).Value = req.organizationid;
            if (!string.IsNullOrWhiteSpace(req.classid))
                db.AddParameter(command, "class_id", DbTypes.Types.String).Value = req.classid;
            if (!req.listallyears && !string.IsNullOrWhiteSpace(req.academicyear))
                db.AddParameter(command, "academic_year", DbTypes.Types.String).Value = req.academicyear;
            if (!string.IsNullOrWhiteSpace(req.termid))
                db.AddParameter(command, "term_id", DbTypes.Types.String).Value = req.termid;
            if (!string.IsNullOrWhiteSpace(req.search))
                db.AddParameter(command, "search", DbTypes.Types.String).Value = "%" + req.search.Trim() + "%";
            using var reader = await db.Execute(command);
            if (await reader.ReadAsync())
            {
                var count = reader[0] == DBNull.Value ? 0 : Convert.ToInt32(reader[0], CultureInfo.InvariantCulture);
                var pending = reader[1] == DBNull.Value ? 0m : Convert.ToDecimal(reader[1], CultureInfo.InvariantCulture);
                return (count, pending);
            }
            return (0, 0m);
        }

        public async Task<List<StudentFee>> Select(StudentFeeSelectReq req)
        {
            var orgId = await organizationIdResolver.RequireTrustedAsync(req.organizationid, req.email);
            await FeeAccess.RequireAdminAsync(dbprovider, orgId, req.email);
            req.organizationid = orgId;

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            return await SelectTransaction(db, req);
        }

        internal async Task<List<StudentFee>> SelectTransaction(IDb db, StudentFeeSelectReq req)
        {
            var result = new List<StudentFee>();
            var query = @"
                SELECT id, organization_id, student_id, student_name, enrollment_id, academic_year,
                       term_id, term_name, class_id, class_name, fee_type, title, currency,
                       total_amount, paid_amount, status, due_date, notes, source, source_batch_id,
                       class_fee_configuration_id, is_active, created_at, updated_at, created_by, updated_by
                FROM student_fees
                WHERE organization_id = @organization_id";

            if (!req.includeinactive)
                query += " AND is_active = true";
            if (!string.IsNullOrWhiteSpace(req.id))
                query += " AND id = @id";
            if (!string.IsNullOrWhiteSpace(req.studentid))
                query += " AND student_id = @student_id";
            if (!string.IsNullOrWhiteSpace(req.classid))
                query += " AND class_id = @class_id";
            if (!req.listallyears && !string.IsNullOrWhiteSpace(req.academicyear))
                query += " AND " + AcademicYearScope.MatchSql("academic_year");
            if (!string.IsNullOrWhiteSpace(req.termid))
                query += " AND term_id = @term_id";
            if (!string.IsNullOrWhiteSpace(req.sourcebatchid))
                query += " AND source_batch_id = @source_batch_id";
            if (!string.IsNullOrWhiteSpace(req.search))
                query += " AND (student_name ILIKE @search OR title ILIKE @search OR COALESCE(class_name, '') ILIKE @search)";

            query += " ORDER BY due_date DESC NULLS LAST, created_at DESC";
            if (req.pagesize > 0)
                query += " LIMIT @limit OFFSET @offset";

            var command = db.GetCommand(query);
            db.AddParameter(command, "organization_id", DbTypes.Types.String).Value = req.organizationid;
            if (!string.IsNullOrWhiteSpace(req.id))
                db.AddParameter(command, "id", DbTypes.Types.String).Value = req.id;
            if (!string.IsNullOrWhiteSpace(req.studentid))
                db.AddParameter(command, "student_id", DbTypes.Types.String).Value = req.studentid;
            if (!string.IsNullOrWhiteSpace(req.classid))
                db.AddParameter(command, "class_id", DbTypes.Types.String).Value = req.classid;
            if (!req.listallyears && !string.IsNullOrWhiteSpace(req.academicyear))
                db.AddParameter(command, "academic_year", DbTypes.Types.String).Value = req.academicyear;
            if (!string.IsNullOrWhiteSpace(req.termid))
                db.AddParameter(command, "term_id", DbTypes.Types.String).Value = req.termid;
            if (!string.IsNullOrWhiteSpace(req.sourcebatchid))
                db.AddParameter(command, "source_batch_id", DbTypes.Types.String).Value = req.sourcebatchid;
            if (!string.IsNullOrWhiteSpace(req.search))
                db.AddParameter(command, "search", DbTypes.Types.String).Value = "%" + req.search.Trim() + "%";
            if (req.pagesize > 0)
            {
                var size = Math.Clamp(req.pagesize, 1, 100);
                var page = req.page <= 0 ? 1 : req.page;
                db.AddParameter(command, "limit", DbTypes.Types.Integer).Value = size;
                db.AddParameter(command, "offset", DbTypes.Types.Integer).Value = (page - 1) * size;
            }

            using var reader = await db.Execute(command);
            while (await reader.ReadAsync())
                result.Add(Map(reader));

            return result;
        }

        public async Task<StudentFee> Save(StudentFee fee)
        {
            var orgId = await organizationIdResolver.RequireTrustedAsync(fee.organizationid, fee.email);
            await FeeAccess.RequireAdminAsync(dbprovider, orgId, fee.email);
            fee.organizationid = orgId;

            if (string.IsNullOrWhiteSpace(fee.studentid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Student is required.");
            if (string.IsNullOrWhiteSpace(fee.title))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Fee title is required.");
            if (fee.totalamount < 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Amount must be zero or positive.");

            fee.paidamount = Math.Max(0, fee.paidamount);
            fee.status = ComputeStatus(fee.totalamount, fee.paidamount, fee.duedate);
            fee.source = string.IsNullOrWhiteSpace(fee.source) ? "manual" : fee.source.Trim();
            fee.isactive = true;

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await HydrateStudentNameAsync(db, fee);

            if (string.IsNullOrWhiteSpace(fee.id))
                return await InsertTransaction(db, fee);

            return await UpdateTransaction(db, fee);
        }

        public async Task<bool> Deactivate(StudentFeeDeactivateReq req)
        {
            if (string.IsNullOrWhiteSpace(req.id))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Fee id is required.");

            var orgId = await organizationIdResolver.RequireTrustedAsync(req.organizationid, req.email);
            await FeeAccess.RequireAdminAsync(dbprovider, orgId, req.email);

            using IDb db = await dbprovider.GetDb();
            await db.Connect();

            const string query = @"
                UPDATE student_fees
                SET is_active = false,
                    updated_at = @updated_at,
                    updated_by = @updated_by
                WHERE id = @id
                  AND organization_id = @organization_id
                  AND is_active = true";

            var command = db.GetCommand(query);
            db.AddParameter(command, "id", DbTypes.Types.String).Value = req.id;
            db.AddParameter(command, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(command, "updated_at", DbTypes.Types.DateTime).Value = DateTime.UtcNow;
            db.AddParameter(command, "updated_by", DbTypes.Types.String).Value = ResolveActor(req.email);

            return await db.ExecuteNonQuery(command) > 0;
        }

        public async Task<GenerateClassStudentFeesRes> GenerateForClass(GenerateClassStudentFeesReq req)
        {
            var orgId = await organizationIdResolver.RequireTrustedAsync(req.organizationid, req.email);
            await FeeAccess.RequireAdminAsync(dbprovider, orgId, req.email);
            req.organizationid = orgId;

            if (string.IsNullOrWhiteSpace(req.classid))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Class is required.");
            if (string.IsNullOrWhiteSpace(req.title))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Fee title is required.");
            if (req.totalamount < 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Amount must be zero or positive.");

            var enrollments = await enrollmentService.SelectWithProfile(new StudentEnrollmentSelectReq
            {
                organizationid = orgId,
                email = req.email,
                classid = req.classid,
                iscurrent = true,
            });

            if (enrollments.Count == 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "No current enrollments found for this class.");

            var batchId = Guid.NewGuid().ToString();
            var res = new GenerateClassStudentFeesRes { sourcebatchid = batchId };
            var actor = ResolveActor(req.email);

            using IDb db = await dbprovider.GetDb();
            await db.Connect();
            await db.BeginTransaction();

            try
            {
                foreach (var row in enrollments)
                {
                    var year = !string.IsNullOrWhiteSpace(req.academicyear)
                        ? req.academicyear
                        : row.academicyear;

                    if (req.skipexisting && await ActiveFeeExistsAsync(db, orgId, row.studentid, req.title, year, req.termid))
                    {
                        res.skippedcount++;
                        continue;
                    }

                    var fee = new StudentFee
                    {
                        id = Guid.NewGuid().ToString(),
                        organizationid = orgId,
                        studentid = row.studentid,
                        studentname = row.fullname,
                        enrollmentid = row.enrollmentid,
                        academicyear = year,
                        termid = req.termid ?? "",
                        termname = req.termname ?? "",
                        classid = row.classid,
                        classname = row.classname,
                        feetype = req.feetype ?? "tuition",
                        title = req.title.Trim(),
                        currency = string.IsNullOrWhiteSpace(req.currency) ? "INR" : req.currency.Trim(),
                        totalamount = req.totalamount,
                        paidamount = 0,
                        duedate = req.duedate,
                        notes = req.notes ?? "",
                        source = "class_bulk",
                        sourcebatchid = batchId,
                        classfeeconfigurationid = req.classfeeconfigurationid ?? "",
                        createdby = actor,
                        updatedby = actor,
                    };
                    fee.status = ComputeStatus(fee.totalamount, fee.paidamount, fee.duedate);

                    await InsertTransaction(db, fee, inTransaction: true);
                    res.fees.Add(fee);
                    res.createdcount++;
                }

                await db.CommitTransaction();
            }
            catch
            {
                await db.RollbackTransaction();
                throw;
            }

            return res;
        }

        private async Task<bool> ActiveFeeExistsAsync(
            IDb db, string orgId, string studentId, string title, string academicYear, string termId)
        {
            var query = @"
                SELECT 1 FROM student_fees
                WHERE organization_id = @organization_id
                  AND student_id = @student_id
                  AND is_active = true
                  AND lower(trim(title)) = lower(trim(@title))
                  AND academic_year = @academic_year";

            if (!string.IsNullOrWhiteSpace(termId))
                query += " AND term_id = @term_id";
            else
                query += " AND (term_id IS NULL OR trim(term_id) = '')";

            query += " LIMIT 1";

            var command = db.GetCommand(query);
            db.AddParameter(command, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(command, "student_id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(command, "title", DbTypes.Types.String).Value = title;
            db.AddParameter(command, "academic_year", DbTypes.Types.String).Value = academicYear ?? "";
            if (!string.IsNullOrWhiteSpace(termId))
                db.AddParameter(command, "term_id", DbTypes.Types.String).Value = termId;

            using var reader = await db.Execute(command);
            return await reader.ReadAsync();
        }

        private async Task<StudentFee> InsertTransaction(IDb db, StudentFee fee, bool inTransaction = false)
        {
            if (!inTransaction)
                await db.Connect();

            var now = DateTime.UtcNow;
            fee.createdat = now;
            fee.updatedat = now;
            if (string.IsNullOrWhiteSpace(fee.id))
                fee.id = Guid.NewGuid().ToString();
            if (string.IsNullOrWhiteSpace(fee.createdby))
                fee.createdby = ResolveActor(fee.email);
            fee.updatedby = fee.createdby;

            const string query = @"
                INSERT INTO student_fees (
                    id, organization_id, student_id, student_name, enrollment_id, academic_year,
                    term_id, term_name, class_id, class_name, fee_type, title, currency,
                    total_amount, paid_amount, status, due_date, notes, source, source_batch_id,
                    class_fee_configuration_id, is_active, created_at, updated_at, created_by, updated_by
                ) VALUES (
                    @id, @organization_id, @student_id, @student_name, @enrollment_id, @academic_year,
                    @term_id, @term_name, @class_id, @class_name, @fee_type, @title, @currency,
                    @total_amount, @paid_amount, @status, @due_date, @notes, @source, @source_batch_id,
                    @class_fee_configuration_id, true, @created_at, @updated_at, @created_by, @updated_by
                )";

            var command = db.GetCommand(query);
            BindFeeParams(command, db, fee);
            db.AddParameter(command, "created_at", DbTypes.Types.DateTime).Value = fee.createdat;
            db.AddParameter(command, "updated_at", DbTypes.Types.DateTime).Value = fee.updatedat;
            db.AddParameter(command, "created_by", DbTypes.Types.String).Value = fee.createdby ?? "";
            db.AddParameter(command, "updated_by", DbTypes.Types.String).Value = fee.updatedby ?? "";

            await db.ExecuteNonQuery(command);
            return fee;
        }

        private async Task<StudentFee> UpdateTransaction(IDb db, StudentFee fee)
        {
            fee.updatedat = DateTime.UtcNow;
            fee.updatedby = ResolveActor(fee.email);
            fee.status = ComputeStatus(fee.totalamount, fee.paidamount, fee.duedate);

            const string query = @"
                UPDATE student_fees
                SET student_name = @student_name, enrollment_id = @enrollment_id, academic_year = @academic_year,
                    term_id = @term_id, term_name = @term_name, class_id = @class_id, class_name = @class_name,
                    fee_type = @fee_type, title = @title, currency = @currency,
                    total_amount = @total_amount, paid_amount = @paid_amount, status = @status,
                    due_date = @due_date, notes = @notes,
                    updated_at = @updated_at, updated_by = @updated_by
                WHERE id = @id AND organization_id = @organization_id AND is_active = true";

            var command = db.GetCommand(query);
            BindFeeParams(command, db, fee);
            db.AddParameter(command, "updated_at", DbTypes.Types.DateTime).Value = fee.updatedat;
            db.AddParameter(command, "updated_by", DbTypes.Types.String).Value = fee.updatedby ?? "";

            if (await db.ExecuteNonQuery(command) <= 0)
                throw new AppException(AppException.ErrorCodes.BadRequest, "Fee record not found or inactive.");

            return fee;
        }

        private static void BindFeeParams(DbCommand command, IDb db, StudentFee fee)
        {
            db.AddParameter(command, "id", DbTypes.Types.String).Value = fee.id ?? "";
            db.AddParameter(command, "organization_id", DbTypes.Types.String).Value = fee.organizationid ?? "";
            db.AddParameter(command, "student_id", DbTypes.Types.String).Value = fee.studentid ?? "";
            db.AddParameter(command, "student_name", DbTypes.Types.String).Value = fee.studentname ?? "";
            db.AddParameter(command, "enrollment_id", DbTypes.Types.String).Value = fee.enrollmentid ?? "";
            db.AddParameter(command, "academic_year", DbTypes.Types.String).Value = fee.academicyear ?? "";
            db.AddParameter(command, "term_id", DbTypes.Types.String).Value = fee.termid ?? "";
            db.AddParameter(command, "term_name", DbTypes.Types.String).Value = fee.termname ?? "";
            db.AddParameter(command, "class_id", DbTypes.Types.String).Value = fee.classid ?? "";
            db.AddParameter(command, "class_name", DbTypes.Types.String).Value = fee.classname ?? "";
            db.AddParameter(command, "fee_type", DbTypes.Types.String).Value = fee.feetype ?? "tuition";
            db.AddParameter(command, "title", DbTypes.Types.String).Value = fee.title ?? "";
            db.AddParameter(command, "currency", DbTypes.Types.String).Value = fee.currency ?? "INR";
            db.AddParameter(command, "total_amount", DbTypes.Types.Decimal).Value = fee.totalamount;
            db.AddParameter(command, "paid_amount", DbTypes.Types.Decimal).Value = fee.paidamount;
            db.AddParameter(command, "status", DbTypes.Types.String).Value = fee.status ?? "unpaid";
            db.AddParameter(command, "due_date", DbTypes.Types.Date).Value =
                FeeDate.Unspecified(fee.duedate) is DateTime due ? due : DBNull.Value;
            db.AddParameter(command, "notes", DbTypes.Types.String).Value = fee.notes ?? "";
            db.AddParameter(command, "source", DbTypes.Types.String).Value = fee.source ?? "manual";
            db.AddParameter(command, "source_batch_id", DbTypes.Types.String).Value = fee.sourcebatchid ?? "";
            db.AddParameter(command, "class_fee_configuration_id", DbTypes.Types.String).Value =
                fee.classfeeconfigurationid ?? "";
        }

        private async Task HydrateStudentNameAsync(IDb db, StudentFee fee)
        {
            if (!string.IsNullOrWhiteSpace(fee.studentname))
                return;

            const string query = @"
                SELECT COALESCE(NULLIF(full_name, ''),
                    NULLIF(TRIM(CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, ''))), ''),
                    student_id) AS nm
                FROM students
                WHERE id = @id AND organization_id = @organization_id LIMIT 1";

            var command = db.GetCommand(query);
            db.AddParameter(command, "id", DbTypes.Types.String).Value = fee.studentid;
            db.AddParameter(command, "organization_id", DbTypes.Types.String).Value = fee.organizationid;

            using var reader = await db.Execute(command);
            if (await reader.ReadAsync())
                fee.studentname = reader["nm"]?.ToString() ?? "";
        }

        private static StudentFee Map(DbDataReader reader)
        {
            return new StudentFee
            {
                id = reader["id"]?.ToString() ?? "",
                organizationid = reader["organization_id"]?.ToString() ?? "",
                studentid = reader["student_id"]?.ToString() ?? "",
                studentname = reader["student_name"]?.ToString() ?? "",
                enrollmentid = reader["enrollment_id"]?.ToString() ?? "",
                academicyear = reader["academic_year"]?.ToString() ?? "",
                termid = reader["term_id"]?.ToString() ?? "",
                termname = reader["term_name"]?.ToString() ?? "",
                classid = reader["class_id"]?.ToString() ?? "",
                classname = reader["class_name"]?.ToString() ?? "",
                feetype = reader["fee_type"]?.ToString() ?? "",
                title = reader["title"]?.ToString() ?? "",
                currency = reader["currency"]?.ToString() ?? "",
                totalamount = reader["total_amount"] == DBNull.Value ? 0 : Convert.ToDecimal(reader["total_amount"]),
                paidamount = reader["paid_amount"] == DBNull.Value ? 0 : Convert.ToDecimal(reader["paid_amount"]),
                status = reader["status"]?.ToString() ?? "",
                duedate = reader["due_date"] == DBNull.Value ? null : Convert.ToDateTime(reader["due_date"]),
                notes = reader["notes"]?.ToString() ?? "",
                source = reader["source"]?.ToString() ?? "",
                sourcebatchid = reader["source_batch_id"]?.ToString() ?? "",
                classfeeconfigurationid = reader["class_fee_configuration_id"]?.ToString() ?? "",
                isactive = reader["is_active"] == DBNull.Value || Convert.ToBoolean(reader["is_active"]),
                createdat = reader["created_at"] == DBNull.Value ? DateTime.MinValue : Convert.ToDateTime(reader["created_at"]),
                updatedat = reader["updated_at"] == DBNull.Value ? DateTime.MinValue : Convert.ToDateTime(reader["updated_at"]),
                createdby = reader["created_by"]?.ToString() ?? "",
                updatedby = reader["updated_by"]?.ToString() ?? "",
            };
        }

        private static string ComputeStatus(decimal total, decimal paid, DateTime? dueDate)
        {
            if (paid >= total && total > 0)
                return "paid";
            if (paid > 0)
                return "partial";
            if (dueDate.HasValue && dueDate.Value.Date < DateTime.UtcNow.Date)
                return "overdue";
            return "unpaid";
        }

        private string ResolveActor(string email = "")
        {
            var fromReq = email?.Trim() ?? "";
            if (!string.IsNullOrWhiteSpace(fromReq))
                return fromReq;
            return requeststate.usercontext?.useremail?.Trim() ?? "system";
        }
    }
}
