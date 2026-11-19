using Campusza.Models;
using CampusModels = Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Microsoft.AspNetCore.Mvc;

namespace Campusza.Controllers.Campusza
{
    [Route("api/campusza/[controller]")]
    [ApiController]
    public class CollegeController : ControllerBase
    {
        private readonly CollegeService collegeService;

        public CollegeController(CollegeService collegeService)
        {
            this.collegeService = collegeService;
        }

        [HttpPost("Institution")]
        public async Task<ActionResult<ActionRes<CampusModels.CollegeInstitution>>> Institution(ActionReq<CampusModels.CollegeOrgReq> req)
        {
            return Ok(new ActionRes<CampusModels.CollegeInstitution> { item = await collegeService.Institution(req.item) });
        }

        [HttpPost("SelectCourses")]
        public async Task<ActionResult<ActionRes<List<CampusModels.CollegeCourse>>>> SelectCourses(ActionReq<CampusModels.CollegeOrgReq> req)
        {
            return Ok(new ActionRes<List<CampusModels.CollegeCourse>> { item = await collegeService.SelectCourses(req.item) });
        }

        [HttpPost("SaveCourse")]
        public async Task<ActionResult<ActionRes<CampusModels.CollegeCourse>>> SaveCourse(ActionReq<CampusModels.CollegeCourse> req)
        {
            return Ok(new ActionRes<CampusModels.CollegeCourse> { item = await collegeService.SaveCourse(req.item) });
        }

        [HttpPost("DeleteCourse")]
        public async Task<ActionResult<ActionRes<bool>>> DeleteCourse(ActionReq<CampusModels.CollegeSubjectDeleteReq> req)
        {
            return Ok(new ActionRes<bool> { item = await collegeService.DeleteCourse(req.item) });
        }

        [HttpPost("SaveSubject")]
        public async Task<ActionResult<ActionRes<CampusModels.CollegeSubject>>> SaveSubject(ActionReq<CampusModels.CollegeSubject> req)
        {
            return Ok(new ActionRes<CampusModels.CollegeSubject> { item = await collegeService.SaveSubject(req.item) });
        }

        [HttpPost("DeleteSubject")]
        public async Task<ActionResult<ActionRes<bool>>> DeleteSubject(ActionReq<CampusModels.CollegeSubjectDeleteReq> req)
        {
            return Ok(new ActionRes<bool> { item = await collegeService.DeleteSubject(req.item) });
        }

        [HttpPost("SelectBatchStudents")]
        public async Task<ActionResult<ActionRes<CampusModels.CollegeBatchStudentPage>>> SelectBatchStudents(ActionReq<CampusModels.CollegeBatchStudentPageReq> req)
        {
            return Ok(new ActionRes<CampusModels.CollegeBatchStudentPage> { item = await collegeService.SelectBatchStudents(req.item) });
        }

        [HttpPost("SelectBatchStudentFees")]
        public async Task<ActionResult<ActionRes<List<CampusModels.CollegeBatchFee>>>> SelectBatchStudentFees(ActionReq<CampusModels.CollegeBatchStudentPageReq> req)
        {
            return Ok(new ActionRes<List<CampusModels.CollegeBatchFee>> { item = await collegeService.SelectBatchStudentFees(req.item) });
        }

        [HttpPost("SelectBatchAnalytics")]
        public async Task<ActionResult<ActionRes<List<CampusModels.CollegeBatchReport>>>> SelectBatchAnalytics(ActionReq<CampusModels.CollegeOrgReq> req)
        {
            return Ok(new ActionRes<List<CampusModels.CollegeBatchReport>> { item = await collegeService.SelectBatchAnalytics(req.item) });
        }

        [HttpPost("SelectBatches")]
        public async Task<ActionResult<ActionRes<List<CampusModels.AdmissionBatch>>>> SelectBatches(ActionReq<CampusModels.CollegeOrgReq> req)
        {
            return Ok(new ActionRes<List<CampusModels.AdmissionBatch>> { item = await collegeService.SelectBatches(req.item) });
        }

        [HttpPost("SaveBatch")]
        public async Task<ActionResult<ActionRes<CampusModels.AdmissionBatch>>> SaveBatch(ActionReq<CampusModels.AdmissionBatch> req)
        {
            return Ok(new ActionRes<CampusModels.AdmissionBatch> { item = await collegeService.SaveBatch(req.item) });
        }

        [HttpPost("Initialize")]
        public async Task<ActionResult<ActionRes<CampusModels.CollegeActionResult>>> Initialize(ActionReq<CampusModels.CollegePromoteReq> req)
        {
            return Ok(new ActionRes<CampusModels.CollegeActionResult> { item = await collegeService.Initialize(req.item) });
        }

        [HttpPost("SelectProgress")]
        public async Task<ActionResult<ActionRes<List<CampusModels.BatchProgress>>>> SelectProgress(ActionReq<CampusModels.CollegeOrgReq> req)
        {
            return Ok(new ActionRes<List<CampusModels.BatchProgress>> { item = await collegeService.SelectProgress(req.item) });
        }

        [HttpPost("Promote")]
        public async Task<ActionResult<ActionRes<CampusModels.CollegeActionResult>>> Promote(ActionReq<CampusModels.CollegePromoteReq> req)
        {
            return Ok(new ActionRes<CampusModels.CollegeActionResult> { item = await collegeService.Promote(req.item) });
        }

        [HttpPost("AddSection")]
        public async Task<ActionResult<ActionRes<CampusModels.CollegeActionResult>>> AddSection(ActionReq<CampusModels.CollegeSectionReq> req)
        {
            return Ok(new ActionRes<CampusModels.CollegeActionResult> { item = await collegeService.AddSection(req.item) });
        }

        [HttpPost("SaveEnrollment")]
        public async Task<ActionResult<ActionRes<CampusModels.CollegeActionResult>>> SaveEnrollment(ActionReq<CampusModels.CollegeEnrollmentReq> req)
        {
            return Ok(new ActionRes<CampusModels.CollegeActionResult> { item = await collegeService.SaveEnrollment(req.item) });
        }

        [HttpPost("SelectTeaching")]
        public async Task<ActionResult<ActionRes<List<CampusModels.CollegeTeaching>>>> SelectTeaching(ActionReq<CampusModels.CollegeTeaching> req)
        {
            return Ok(new ActionRes<List<CampusModels.CollegeTeaching>> { item = await collegeService.SelectTeaching(req.item) });
        }

        [HttpPost("SaveTeaching")]
        public async Task<ActionResult<ActionRes<CampusModels.CollegeTeaching>>> SaveTeaching(ActionReq<CampusModels.CollegeTeaching> req)
        {
            return Ok(new ActionRes<CampusModels.CollegeTeaching> { item = await collegeService.SaveTeaching(req.item) });
        }

        [HttpPost("DeleteTeaching")]
        public async Task<ActionResult<ActionRes<bool>>> DeleteTeaching(ActionReq<CampusModels.CollegeSubjectDeleteReq> req)
        {
            return Ok(new ActionRes<bool> { item = await collegeService.DeleteTeaching(req.item) });
        }
    }
}
