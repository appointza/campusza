using Campusza.Utils;
using Campusza.Models;
using CampusModels = Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Microsoft.AspNetCore.Mvc;

namespace Campusza.Controllers.Campusza
{
    [Route("api/campusza/[controller]")]
    [ApiController]
    public class StaffLeaveController : ControllerBase
    {
        ILogger<StaffLeaveController> logger;
        StaffLeaveService staffLeaveService;
        StaffService staffService;
        OrganizationIdResolver organizationIdResolver;

        public StaffLeaveController(
            ILogger<StaffLeaveController> logger,
            StaffLeaveService staffLeaveService,
            StaffService staffService,
            OrganizationIdResolver organizationIdResolver)
        {
            this.logger = logger;
            this.staffLeaveService = staffLeaveService;
            this.staffService = staffService;
            this.organizationIdResolver = organizationIdResolver;
        }

        /// <summary>The signed-in teacher's own leave requests (any status), newest first.</summary>
        [HttpPost("SelectMine")]
        public async Task<ActionResult<ActionRes<List<CampusModels.StaffLeave>>>> SelectMine(ActionReq<CampusModels.StaffLeaveMineReq> req)
        {
            var email = req.item?.email?.Trim() ?? "";
            if (string.IsNullOrWhiteSpace(email))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Sign-in email is required.");
            var orgId = await organizationIdResolver.RequireTrustedAsync(req.item?.organizationid ?? "", email);
            var staffId = await staffService.ResolveStaffIdAsync(orgId, "", email);
            var result = new ActionRes<List<CampusModels.StaffLeave>> { item = new List<CampusModels.StaffLeave>() };
            if (string.IsNullOrWhiteSpace(staffId))
                return Ok(result);
            var rows = await staffLeaveService.Select(new CampusModels.StaffLeaveSelectReq
            {
                organizationid = orgId,
                staffid = staffId,
                academicyear = req.item?.academicyear ?? "",
            });
            result.item = rows
                .OrderByDescending(r => r.startdate)
                .ToList();
            return Ok(result);
        }

        [HttpPost("Select")]
        public async Task<ActionResult<ActionRes<List<CampusModels.StaffLeave>>>> Select(ActionReq<CampusModels.StaffLeaveSelectReq> req)
        {
            ActionRes<List<CampusModels.StaffLeave>> result = new ActionRes<List<CampusModels.StaffLeave>>();
            result.item = await staffLeaveService.Select(req.item);
            return Ok(result);
        }

        [HttpPost("Save")]
        public async Task<ActionResult<ActionRes<CampusModels.StaffLeave>>> Save(ActionReq<CampusModels.StaffLeave> req)
        {
            ActionRes<CampusModels.StaffLeave> result = new ActionRes<CampusModels.StaffLeave>();
            if (!string.IsNullOrWhiteSpace(req.item.id))
            {
                result.item = await staffLeaveService.Update(req.item);
            }
            else
            {
                result.item = await staffLeaveService.Insert(req.item);
            }
            return Ok(result);
        }

        [HttpPost("Delete")]
        public async Task<ActionResult<ActionRes<bool>>> Delete(ActionReq<CampusModels.StaffLeaveDeleteReq> req)
        {
            ActionRes<bool> result = new ActionRes<bool>();
            result.item = await staffLeaveService.Delete(req.item);
            return Ok(result);
        }
    }
}
