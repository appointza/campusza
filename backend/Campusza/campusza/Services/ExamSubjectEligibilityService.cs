using Campusza.Models;
using Campusza.Models.Campusza;
using Campusza.Utils;
using System.Globalization;

namespace Campusza.Services.Campusza
{
    public class ExamSubjectEligibilityService
    {
        private readonly ReferenceValueService referenceValueService;
        private readonly ClassService classService;

        public ExamSubjectEligibilityService(ReferenceValueService referenceValueService, ClassService classService)
        {
            this.referenceValueService = referenceValueService;
            this.classService = classService;
        }

        public async Task EnsureSubjectAllowedForClassAsync(IDb db, string orgId, string classId, string subjectId)
        {
            if (string.IsNullOrWhiteSpace(subjectId))
                throw new AppException(AppException.ErrorCodes.BadRequest, "Subject is required.");

            var classes = await classService.SelectTransaction(db, new ClassSelectReq { id = classId, organizationid = orgId });
            var cls = classes.FirstOrDefault()
                ?? throw new AppException(AppException.ErrorCodes.BadRequest, "Class not found.");
            ExamTenantGuard.EnsureSameOrganization(orgId, cls.organizationid, "Class");

            var gradeRefs = await referenceValueService.SelectTransaction(db, new ReferenceValueSelectReq
            {
                organizationid = orgId,
                category = "grade",
            });
            var gradeRef = gradeRefs.FirstOrDefault(g =>
                string.Equals(g.code, cls.grade, StringComparison.OrdinalIgnoreCase)
                || string.Equals(g.name, cls.grade, StringComparison.OrdinalIgnoreCase)
                || string.Equals(g.id, cls.grade, StringComparison.OrdinalIgnoreCase));

            var metadata = gradeRef?.metadata_json;
            if (ExamSubjectEligibilityRules.IsSubjectAllowed(cls.subjects_json, metadata, subjectId))
                return;

            bool isCollege = !string.IsNullOrWhiteSpace(cls.admissionbatchid);
            string courseSemesterId = "";
            try
            {
                var colCmd = db.GetCommand(@"
                    SELECT COALESCE(course_semester_id, ''), COALESCE(course_id, ''), COALESCE(admission_batch_id, '')
                    FROM classes WHERE id = @id LIMIT 1");
                db.AddParameter(colCmd, "id", DbTypes.Types.String).Value = classId;
                using var r = await db.Execute(colCmd);
                if (await r.ReadAsync())
                {
                    courseSemesterId = r[0]?.ToString() ?? "";
                    var courseId = r[1]?.ToString() ?? "";
                    var batchId = r[2]?.ToString() ?? "";
                    if (!string.IsNullOrWhiteSpace(courseSemesterId) || !string.IsNullOrWhiteSpace(courseId) || !string.IsNullOrWhiteSpace(batchId))
                        isCollege = true;
                }
            }
            catch
            {
                // Undefined column if college columns not yet added
            }

            if (isCollege)
            {
                var subjectRefs = await referenceValueService.SelectTransaction(db, new ReferenceValueSelectReq
                {
                    organizationid = orgId,
                    category = "subject",
                });
                var refSub = subjectRefs.FirstOrDefault(s =>
                    string.Equals(s.id, subjectId, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(s.code, subjectId, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(s.name, subjectId, StringComparison.OrdinalIgnoreCase));
                var checkName = refSub?.name ?? subjectId;
                var checkCode = refSub?.code ?? subjectId;

                try
                {
                    var semFilter = string.IsNullOrWhiteSpace(courseSemesterId)
                        ? ""
                        : " AND course_semester_id = @course_semester_id";
                    var csCmd = db.GetCommand($@"
                        SELECT 1 FROM course_subjects
                        WHERE organization_id = @org_id AND is_active = true{semFilter}
                          AND (id = @sid OR lower(subject_code) = lower(@code) OR lower(subject_name) = lower(@name)
                               OR lower(subject_code) = lower(@sid) OR lower(subject_name) = lower(@sid))
                        LIMIT 1");
                    db.AddParameter(csCmd, "org_id", DbTypes.Types.String).Value = orgId;
                    if (!string.IsNullOrWhiteSpace(courseSemesterId))
                        db.AddParameter(csCmd, "course_semester_id", DbTypes.Types.String).Value = courseSemesterId;
                    db.AddParameter(csCmd, "sid", DbTypes.Types.String).Value = subjectId;
                    db.AddParameter(csCmd, "code", DbTypes.Types.String).Value = checkCode;
                    db.AddParameter(csCmd, "name", DbTypes.Types.String).Value = checkName;
                    using var csReader = await db.Execute(csCmd);
                    if (await csReader.ReadAsync())
                    {
                        return;
                    }
                }
                catch
                {
                }

                throw new AppException(AppException.ErrorCodes.BadRequest,
                    "Subject is not configured for this section or semester.");
            }

            throw new AppException(AppException.ErrorCodes.BadRequest,
                "Subject is not configured for this class or grade.");
        }
    }
}
