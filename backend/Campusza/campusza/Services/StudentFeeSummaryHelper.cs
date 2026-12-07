using System.Globalization;
using System.Text.Json;
using Campusza.Models.Campusza;
using Campusza.Utils;

namespace Campusza.Services.Campusza
{
    internal static class StudentFeeSummaryHelper
    {
        public static async Task<ParentFeePageRes> BuildFeePageAsync(
            IDb db,
            string orgId,
            string studentId,
            StudentEnrollmentWithProfile? enrollment,
            ClassConfigurationService classConfigurationService,
            StudentFeeService studentFeeService)
        {
            var res = new ParentFeePageRes
            {
                studentid = studentId,
                notes = "Read-only summary. Payment is not available in the app.",
            };

            const string profileSql = @"
                SELECT extended_profile FROM students
                WHERE id = @id AND organization_id = @organization_id LIMIT 1";
            var profileCmd = db.GetCommand(profileSql);
            db.AddParameter(profileCmd, "id", DbTypes.Types.String).Value = studentId;
            db.AddParameter(profileCmd, "organization_id", DbTypes.Types.String).Value = orgId;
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
                    organizationid = orgId,
                    classid = enrollment.classid,
                });
                var cfg = feeConfigs.FirstOrDefault(c => c.isactive);
                if (cfg != null)
                {
                    res.classfeetotal = cfg.totalamount.ToString(CultureInfo.InvariantCulture);
                    res.classfeecurrency = cfg.currency ?? "";
                }
            }

            var ledger = await studentFeeService.SelectTransaction(db, new StudentFeeSelectReq
            {
                organizationid = orgId,
                studentid = studentId,
            });

            decimal pendingSum = 0;
            foreach (var row in ledger)
            {
                var pending = string.Equals(row.status, "waived", StringComparison.OrdinalIgnoreCase)
                    ? 0m
                    : Math.Max(0, row.totalamount - row.paidamount);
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
                var worst = ledger
                    .OrderByDescending(f => string.Equals(f.status, "overdue", StringComparison.OrdinalIgnoreCase))
                    .ThenByDescending(f => string.Equals(f.status, "unpaid", StringComparison.OrdinalIgnoreCase))
                    .ThenByDescending(f => string.Equals(f.status, "partial", StringComparison.OrdinalIgnoreCase))
                    .First();
                res.feestatuslabel = worst.status;
            }
            else if (string.IsNullOrWhiteSpace(res.feestatuslabel) || res.feestatuslabel == "—")
            {
                res.feestatuslabel = InferFeeStatusFromProfile(res);
            }

            await FillReceiptsAsync(db, orgId, studentId, res);

            return res;
        }

        private static async Task FillReceiptsAsync(IDb db, string orgId, string studentId, ParentFeePageRes res)
        {
            var cmd = db.GetCommand(@"
                SELECT id, receipt_number, student_name, class_name, fee_heads,
                       payment_mode, payment_reference, paid_on, amount, status, cashier
                FROM fee_receipts
                WHERE organization_id = @organization_id
                  AND student_id = @student_id
                ORDER BY paid_on DESC, created_at DESC
                LIMIT 100");
            db.AddParameter(cmd, "organization_id", DbTypes.Types.String).Value = orgId;
            db.AddParameter(cmd, "student_id", DbTypes.Types.String).Value = studentId;
            using var reader = await db.Execute(cmd);
            while (await reader.ReadAsync())
            {
                var modeRaw = reader["payment_mode"]?.ToString() ?? "";
                var modeLabel = modeRaw.ToLowerInvariant() switch
                {
                    "cash" => "Cash",
                    "upi" => "UPI",
                    "card" => "Card",
                    "bank" => "Bank transfer",
                    "cheque" => "Cheque",
                    _ => modeRaw,
                };
                res.receipts.Add(new ParentStudentFeeReceiptRow
                {
                    receiptid = reader["id"]?.ToString() ?? "",
                    receiptnumber = reader["receipt_number"]?.ToString() ?? "",
                    studentname = reader["student_name"]?.ToString() ?? "",
                    classname = reader["class_name"]?.ToString() ?? "",
                    feeheads = reader["fee_heads"]?.ToString() ?? "",
                    paymentmode = modeLabel,
                    paymentreference = reader["payment_reference"]?.ToString() ?? "",
                    paidon = reader["paid_on"] == DBNull.Value
                        ? ""
                        : Convert.ToDateTime(reader["paid_on"]).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    amount = reader["amount"] == DBNull.Value ? 0m : Convert.ToDecimal(reader["amount"]),
                    status = reader["status"]?.ToString() ?? "issued",
                    cashier = reader["cashier"]?.ToString() ?? "",
                });
            }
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
    }
}
