using Campusza.Models;
using CampusModels = Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Microsoft.AspNetCore.Mvc;

namespace Campusza.Controllers.Campusza
{
    [Route("api/campusza/[controller]")]
    [ApiController]
    public class ParentController : ControllerBase
    {
        private readonly ParentAuthService parentAuthService;
        private readonly ParentStudentLinkService parentStudentLinkService;

        public ParentController(
            ParentAuthService parentAuthService,
            ParentStudentLinkService parentStudentLinkService)
        {
            this.parentAuthService = parentAuthService;
            this.parentStudentLinkService = parentStudentLinkService;
        }

        [HttpPost("CreateParentAccount")]
        public async Task<ActionResult<ActionRes<CampusModels.ParentCreateAccountRes>>> CreateParentAccount(
            ActionReq<CampusModels.ParentCreateAccountReq> req)
        {
            return Ok(new ActionRes<CampusModels.ParentCreateAccountRes>
            {
                item = await parentAuthService.CreateParentAccountAsync(req.item),
            });
        }

        [HttpPost("SaveStudentLink")]
        public async Task<ActionResult<ActionRes<CampusModels.ParentStudentLinkRow>>> SaveStudentLink(
            ActionReq<CampusModels.ParentStudentLinkSaveReq> req)
        {
            return Ok(new ActionRes<CampusModels.ParentStudentLinkRow>
            {
                item = await parentStudentLinkService.SaveLinkAsync(req.item),
            });
        }

        [HttpPost("RevokeStudentLink")]
        public async Task<ActionResult<ActionRes<bool>>> RevokeStudentLink(
            ActionReq<CampusModels.ParentStudentLinkRevokeReq> req)
        {
            await parentStudentLinkService.RevokeLinkAsync(req.item);
            return Ok(new ActionRes<bool> { item = true });
        }

        [HttpPost("SelectStudentLinks")]
        public async Task<ActionResult<ActionRes<List<CampusModels.ParentStudentLinkRow>>>> SelectStudentLinks(
            ActionReq<CampusModels.ParentStudentLinkSelectReq> req)
        {
            return Ok(new ActionRes<List<CampusModels.ParentStudentLinkRow>>
            {
                item = await parentStudentLinkService.SelectLinksForStudentAsync(req.item),
            });
        }

        [HttpPost("GetLinkedChildren")]
        public async Task<ActionResult<ActionRes<CampusModels.ParentLinkedChildrenRes>>> GetLinkedChildren(
            ActionReq<CampusModels.ParentPageReq> req)
        {
            return Ok(new ActionRes<CampusModels.ParentLinkedChildrenRes>
            {
                item = await parentStudentLinkService.GetLinkedChildrenForParentAsync(req.item),
            });
        }
    }
}
