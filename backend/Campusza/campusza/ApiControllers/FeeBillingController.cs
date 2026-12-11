using Campusza.Models;
using Campusza.Services.Campusza;
using Microsoft.AspNetCore.Mvc;

namespace Campusza.Controllers.Campusza
{
    [Route("api/campusza/[controller]")]
    [ApiController]
    public class FeeBillingController : ControllerBase
    {
        private readonly FeeBillingService feeBillingService;

        public FeeBillingController(FeeBillingService feeBillingService)
        {
            this.feeBillingService = feeBillingService;
        }

        [HttpPost("SavePlan")]
        public async Task<ActionResult<ActionRes<string>>> SavePlan(ActionReq<FeePlanReq> req) =>
            Ok(new ActionRes<string> { item = await feeBillingService.SavePlan(req.item) });

        [HttpPost("AssignPlan")]
        public async Task<ActionResult<ActionRes<int>>> AssignPlan(ActionReq<FeeAssignReq> req) =>
            Ok(new ActionRes<int> { item = await feeBillingService.AssignPlan(req.item) });

        [HttpPost("SaveConcession")]
        public async Task<ActionResult<ActionRes<bool>>> SaveConcession(ActionReq<FeeConcessionReq> req)
        {
            await feeBillingService.SaveConcession(req.item);
            return Ok(new ActionRes<bool> { item = true });
        }

        [HttpPost("RecordPayment")]
        public async Task<ActionResult<ActionRes<FeePaymentSaved>>> RecordPayment(ActionReq<FeePaymentReq> req) =>
            Ok(new ActionRes<FeePaymentSaved> { item = await feeBillingService.RecordPayment(req.item) });

        [HttpPost("CancelReceipt")]
        public async Task<ActionResult<ActionRes<bool>>> CancelReceipt(ActionReq<FeeReceiptReq> req)
        {
            await feeBillingService.CancelReceipt(req.item);
            return Ok(new ActionRes<bool> { item = true });
        }

        [HttpPost("Receipt")]
        public async Task<ContentResult> Receipt(ActionReq<FeeReceiptReq> req)
        {
            var html = await feeBillingService.ReceiptHtml(req.item);
            return Content(html, "text/html; charset=utf-8");
        }

        [HttpPost("ReceiptPdf")]
        public async Task<IActionResult> ReceiptPdf(ActionReq<FeeReceiptReq> req)
        {
            var bytes = await feeBillingService.ReceiptPdf(req.item);
            var name = "Receipt-" + (req.item.receiptid ?? "fee") + ".pdf";
            return File(bytes, "application/pdf", name);
        }

        [HttpPost("Receipts")]
        public async Task<ActionResult<ActionRes<List<FeeReceiptRow>>>> Receipts(ActionReq<FeeDuesReq> req) =>
            Ok(new ActionRes<List<FeeReceiptRow>> { item = await feeBillingService.Receipts(req.item) });

        [HttpPost("ClassStudents")]
        public async Task<ActionResult<ActionRes<List<FeeStudentOption>>>> ClassStudents(ActionReq<FeeDuesReq> req) =>
            Ok(new ActionRes<List<FeeStudentOption>> { item = await feeBillingService.StudentsForClass(req.item) });

        [HttpPost("Dues")]
        public async Task<ActionResult<ActionRes<List<FeeDueRow>>>> Dues(ActionReq<FeeDuesReq> req) =>
            Ok(new ActionRes<List<FeeDueRow>> { item = await feeBillingService.Dues(req.item) });

        [HttpPost("DuesExcel")]
        public async Task<IActionResult> DuesExcel(ActionReq<FeeDuesReq> req)
        {
            var file = await feeBillingService.DuesExcel(req.item);
            return File(file.Bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", file.FileName);
        }

        [HttpPost("SendReminder")]
        public async Task<ActionResult<ActionRes<int>>> SendReminder(ActionReq<FeeDuesReq> req) =>
            Ok(new ActionRes<int> { item = await feeBillingService.SendReminders(req.item) });

        [HttpPost("Daily")]
        public async Task<ActionResult<ActionRes<FeeDayReport>>> Daily(ActionReq<FeeDuesReq> req) =>
            Ok(new ActionRes<FeeDayReport> { item = await feeBillingService.Daily(req.item) });
    }
}
