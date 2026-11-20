namespace Campusza.Models.Campusza
{
    public class StudentFee
    {
        public string id { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string studentid { get; set; } = "";
        public string studentname { get; set; } = "";
        public string enrollmentid { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string termid { get; set; } = "";
        public string termname { get; set; } = "";
        public string classid { get; set; } = "";
        public string classname { get; set; } = "";
        public string feetype { get; set; } = "tuition";
        public string title { get; set; } = "";
        public string currency { get; set; } = "INR";
        public decimal totalamount { get; set; }
        public decimal paidamount { get; set; }
        public string status { get; set; } = "unpaid";
        public DateTime? duedate { get; set; }
        public string notes { get; set; } = "";
        public string source { get; set; } = "manual";
        public string sourcebatchid { get; set; } = "";
        public string classfeeconfigurationid { get; set; } = "";
        public bool isactive { get; set; } = true;
        public DateTime createdat { get; set; }
        public DateTime updatedat { get; set; }
        public string createdby { get; set; } = "";
        public string updatedby { get; set; } = "";
        public string email { get; set; } = "";
    }

    public class StudentFeeSelectReq
    {
        public string id { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string email { get; set; } = "";
        public string studentid { get; set; } = "";
        public string classid { get; set; } = "";
        public string academicyear { get; set; } = "";
        public bool listallyears { get; set; }
        public string termid { get; set; } = "";
        public string sourcebatchid { get; set; } = "";
        public bool includeinactive { get; set; }
        public string search { get; set; } = "";
        public int page { get; set; }
        public int pagesize { get; set; }
    }

    public class StudentFeePage
    {
        public List<StudentFee> fees { get; set; } = new();
        public int totalcount { get; set; }
        public int page { get; set; }
        public int pagesize { get; set; }
        public decimal pendingtotal { get; set; }
    }

    public class StudentFeeDeactivateReq
    {
        public string id { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string email { get; set; } = "";
    }

    public class GenerateClassStudentFeesReq
    {
        public string organizationid { get; set; } = "";
        public string email { get; set; } = "";
        public string classid { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string termid { get; set; } = "";
        public string termname { get; set; } = "";
        public string feetype { get; set; } = "tuition";
        public string title { get; set; } = "";
        public string currency { get; set; } = "INR";
        public decimal totalamount { get; set; }
        public DateTime? duedate { get; set; }
        public string notes { get; set; } = "";
        public string classfeeconfigurationid { get; set; } = "";
        /// <summary>Skip students who already have an active row with same title + year + term.</summary>
        public bool skipexisting { get; set; } = true;
    }

    public class GenerateClassStudentFeesRes
    {
        public string sourcebatchid { get; set; } = "";
        public int createdcount { get; set; }
        public int skippedcount { get; set; }
        public List<StudentFee> fees { get; set; } = new();
    }
}
