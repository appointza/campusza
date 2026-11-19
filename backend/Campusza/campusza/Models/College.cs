namespace Campusza.Models.Campusza
{
    public class CollegeInstitution
    {
        public string organizationid { get; set; } = "";
        public string institutiontype { get; set; } = "school";
        public bool iscollege { get; set; }
    }

    public class CollegeOrgReq
    {
        public string? organizationid { get; set; }
        public string? email { get; set; }
        public string? academicyear { get; set; }
    }

    public class CollegeCourse
    {
        public string id { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string coursecode { get; set; } = "";
        public string coursename { get; set; } = "";
        public int durationyears { get; set; }
        public int totalsemesters { get; set; }
        public string versionid { get; set; } = "";
        public string versionname { get; set; } = "";
        public bool isactive { get; set; } = true;
        public List<CollegeSemester> semesters { get; set; } = new();
    }

    public class CollegeSemester
    {
        public string id { get; set; } = "";
        public int semesterno { get; set; }
        public int yearno { get; set; }
        public string semestername { get; set; } = "";
        public List<CollegeSubject> subjects { get; set; } = new();
    }

    public class CollegeSubject
    {
        public string id { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string coursesemesterid { get; set; } = "";
        public string subjectcode { get; set; } = "";
        public string subjectname { get; set; } = "";
        public bool isactive { get; set; } = true;
    }

    public class CollegeSubjectDeleteReq : CollegeOrgReq
    {
        public string id { get; set; } = "";
    }

    public class AdmissionBatch
    {
        public string id { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string courseid { get; set; } = "";
        public string courseversionid { get; set; } = "";
        public string coursename { get; set; } = "";
        public string coursecode { get; set; } = "";
        public string batchname { get; set; } = "";
        public string admissionacademicyearid { get; set; } = "";
        public string expectedcompletiondate { get; set; } = "";
        public string status { get; set; } = "active";
        public string currentsemester { get; set; } = "";
        public int progresscount { get; set; }
        public bool isactive { get; set; } = true;
    }

    public class BatchProgress
    {
        public string id { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string admissionbatchid { get; set; } = "";
        public string batchname { get; set; } = "";
        public string courseid { get; set; } = "";
        public string coursename { get; set; } = "";
        public string coursecode { get; set; } = "";
        public string coursesemesterid { get; set; } = "";
        public int semesterno { get; set; }
        public int yearno { get; set; }
        public string semestername { get; set; } = "";
        public string academictermid { get; set; } = "";
        public string termname { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string startdate { get; set; } = "";
        public string enddate { get; set; } = "";
        public string status { get; set; } = "";
        public List<CollegeClassLink> classes { get; set; } = new();
    }

    public class CollegeClassLink
    {
        public string id { get; set; } = "";
        public string name { get; set; } = "";
        public string section { get; set; } = "";
    }

    public class CollegePromoteReq : CollegeOrgReq
    {
        public string admissionbatchid { get; set; } = "";
        public string progressid { get; set; } = "";
    }

    public class CollegeSectionReq : CollegeOrgReq
    {
        public string progressid { get; set; } = "";
        public string sectionname { get; set; } = "";
    }

    public class CollegeEnrollmentReq : CollegeOrgReq
    {
        public string studentid { get; set; } = "";
        public string admissionbatchid { get; set; } = "";
        public string classid { get; set; } = "";
    }

    public class CollegeTeaching
    {
        public string id { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string staffid { get; set; } = "";
        public string staffname { get; set; } = "";
        public string coursesubjectid { get; set; } = "";
        public string subjectname { get; set; } = "";
        public string classid { get; set; } = "";
        public string classname { get; set; } = "";
        public string academictermid { get; set; } = "";
        public string status { get; set; } = "active";
    }

    public class CollegeActionResult
    {
        public string message { get; set; } = "";
        public string progressid { get; set; } = "";
        public int createdclasses { get; set; }
        public int movedstudents { get; set; }
    }

    public class CollegeBatchReport
    {
        public string admissionbatchid { get; set; } = "";
        public string coursecode { get; set; } = "";
        public string coursename { get; set; } = "";
        public string batchname { get; set; } = "";
        public string yearspan { get; set; } = "";
        public string label { get; set; } = "";
        public int durationyears { get; set; }
        public string currentsemester { get; set; } = "";
        public string status { get; set; } = "";
        public int studentcount { get; set; }
        public decimal feetotal { get; set; }
        public decimal feepaid { get; set; }
        public decimal feepending { get; set; }
        public List<string> sections { get; set; } = new();
        public List<CollegeBatchStudent> students { get; set; } = new();
    }

    public class CollegeBatchStudent
    {
        public string admissionbatchid { get; set; } = "";
        public string studentid { get; set; } = "";
        public string studentcode { get; set; } = "";
        public string fullname { get; set; } = "";
        public string phone { get; set; } = "";
        public string email { get; set; } = "";
        public string gender { get; set; } = "";
        public string dateofbirth { get; set; } = "";
        public string parentname { get; set; } = "";
        public string parentphone { get; set; } = "";
        public int rollnumber { get; set; }
        public string coursestatus { get; set; } = "";
        public string classname { get; set; } = "";
        public string section { get; set; } = "";
        public string semestername { get; set; } = "";
        public int attendancemarked { get; set; }
        public int attendancepresent { get; set; }
        public decimal feetotal { get; set; }
        public decimal feepaid { get; set; }
        public decimal feepending { get; set; }
        public List<CollegeBatchFee> fees { get; set; } = new();
    }

    public class CollegeBatchStudentPageReq : CollegeOrgReq
    {
        public string admissionbatchid { get; set; } = "";
        public string studentid { get; set; } = "";
        public string search { get; set; } = "";
        public int page { get; set; } = 1;
        public int pagesize { get; set; } = 50;
    }

    public class CollegeBatchStudentPage
    {
        public string admissionbatchid { get; set; } = "";
        public int page { get; set; }
        public int pagesize { get; set; }
        public int totalcount { get; set; }
        public List<CollegeBatchStudent> students { get; set; } = new();
    }

    public class CollegeBatchFee
    {
        public string title { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string termname { get; set; } = "";
        public string classname { get; set; } = "";
        public string status { get; set; } = "";
        public string duedate { get; set; } = "";
        public decimal totalamount { get; set; }
        public decimal paidamount { get; set; }
        public decimal pendingamount { get; set; }
    }
}
