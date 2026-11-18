using Campusza.Models;
using CampusModels = Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Microsoft.AspNetCore.Mvc;

namespace Campusza.Controllers.Campusza
{
    [Route("api/campusza/[controller]")]
    [ApiController]
    public class StudentFeeController : ControllerBase
    {
        private readonly StudentFeeService studentFeeService;

        public StudentFeeController(StudentFeeService studentFeeService)
        {
            this.studentFeeService = studentFeeService;
        }

        [HttpPost("SelectPage")]
        public async Task<ActionResult<ActionRes<CampusModels.StudentFeePage>>> SelectPage(
            ActionReq<CampusModels.StudentFeeSelectReq> req)
        {
            return Ok(new ActionRes<CampusModels.StudentFeePage> { item = await studentFeeService.SelectPage(req.item) });
        }

        [HttpPost("Select")]
        public async Task<ActionResult<ActionRes<List<CampusModels.StudentFee>>>> Select(
            ActionReq<CampusModels.StudentFeeSelectReq> req)
        {
            var result = new ActionRes<List<CampusModels.StudentFee>>
            {
                item = await studentFeeService.Select(req.item),
            };
            return Ok(result);
        }

        [HttpPost("Save")]
        public async Task<ActionResult<ActionRes<CampusModels.StudentFee>>> Save(
            ActionReq<CampusModels.StudentFee> req)
        {
            var result = new ActionRes<CampusModels.StudentFee>
            {
                item = await studentFeeService.Save(req.item),
            };
            return Ok(result);
        }

        [HttpPost("Deactivate")]
        public async Task<ActionResult<ActionRes<bool>>> Deactivate(
            ActionReq<CampusModels.StudentFeeDeactivateReq> req)
        {
            var result = new ActionRes<bool>
            {
                item = await studentFeeService.Deactivate(req.item),
            };
            return Ok(result);
        }

        [HttpPost("GenerateForClass")]
        public async Task<ActionResult<ActionRes<CampusModels.GenerateClassStudentFeesRes>>> GenerateForClass(
            ActionReq<CampusModels.GenerateClassStudentFeesReq> req)
        {
            var result = new ActionRes<CampusModels.GenerateClassStudentFeesRes>
            {
                item = await studentFeeService.GenerateForClass(req.item),
            };
            return Ok(result);
        }
    }
}
