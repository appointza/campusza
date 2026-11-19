using Campusza.Models;
using Campusza.Services.Campusza;
using CampusModels = Campusza.Models.Campusza;
using Microsoft.AspNetCore.Mvc;

namespace Campusza.Controllers.Campusza
{
    [Route("api/campusza/[controller]")]
    [ApiController]
    public class YearExportController : ControllerBase
    {
        private readonly YearExportService yearExportService;

        public YearExportController(YearExportService yearExportService)
        {
            this.yearExportService = yearExportService;
        }

        [HttpPost("SchoolYear")]
        public async Task<IActionResult> SchoolYear(ActionReq<CampusModels.YearExportReq> req)
        {
            var file = await yearExportService.SchoolYear(req.item);
            return Excel(file.Bytes, file.FileName);
        }

        [HttpPost("CollegeBatch")]
        public async Task<IActionResult> CollegeBatch(ActionReq<CampusModels.YearExportReq> req)
        {
            var file = await yearExportService.CollegeBatch(req.item);
            return Excel(file.Bytes, file.FileName);
        }

        private FileContentResult Excel(byte[] bytes, string fileName)
        {
            return File(
                bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                fileName);
        }
    }
}
