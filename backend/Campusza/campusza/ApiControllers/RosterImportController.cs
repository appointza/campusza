using Campusza.Models;
using Campusza.Services.Campusza;
using Microsoft.AspNetCore.Mvc;

namespace Campusza.Controllers.Campusza
{
    [Route("api/campusza/[controller]")]
    [ApiController]
    public class RosterImportController : ControllerBase
    {
        private readonly RosterImportService rosterImportService;

        public RosterImportController(RosterImportService rosterImportService)
        {
            this.rosterImportService = rosterImportService;
        }

        [HttpPost("Preview")]
        public async Task<ActionResult<ActionRes<RosterPreviewRes>>> Preview(ActionReq<RosterImportReq> req)
        {
            var item = await rosterImportService.Preview(req.item);
            return Ok(new ActionRes<RosterPreviewRes> { item = item });
        }

        [HttpPost("Commit")]
        public async Task<ActionResult<ActionRes<RosterCommitRes>>> Commit(ActionReq<RosterImportReq> req)
        {
            var item = await rosterImportService.Commit(req.item);
            return Ok(new ActionRes<RosterCommitRes> { item = item });
        }

        [HttpPost("Template")]
        public async Task<IActionResult> Template(ActionReq<RosterImportReq> req)
        {
            var file = await rosterImportService.Template(req.item ?? new RosterImportReq());
            return Excel(file.Bytes, file.FileName);
        }

        [HttpPost("Export")]
        public async Task<IActionResult> Export(ActionReq<RosterImportReq> req)
        {
            var file = await rosterImportService.Export(req.item);
            return Excel(file.Bytes, file.FileName);
        }

        private FileContentResult Excel(byte[] bytes, string fileName)
        {
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
        }
    }
}
