namespace Campusza.Models.Campusza
{
    public class ParentPageReq
    {
        /// <summary>Caller email from session (required for all parent page APIs).</summary>
        public string email { get; set; } = "";
        /// <summary>Organization from session; must match parent user row.</summary>
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
        /// <summary>Selected child students.id — validated against parent_student_links server-side.</summary>
        public string studentid { get; set; } = "";
        public string date { get; set; } = "";
        public string examseriesid { get; set; } = "";
        /// <summary>Attendance history: yyyy-MM-dd</summary>
        public string fromdate { get; set; } = "";
        public string todate { get; set; } = "";
    }

    public class ParentChildSummary
    {
        public string studentid { get; set; } = "";
        public string studentname { get; set; } = "";
        public string classname { get; set; } = "";
        public string grade { get; set; } = "";
        public string section { get; set; } = "";
        public bool isprimary { get; set; }
        public string relationship { get; set; } = "";
    }

    public class ParentDashboardPageRes
    {
        public List<ParentChildSummary> children { get; set; } = new();
        public string selectedstudentid { get; set; } = "";
        public string greetingdate { get; set; } = "";
        public string attendancepercent30d { get; set; } = "—";
        public bool attendanceinsufficientdata { get; set; }
        public long homeworkpendingcount { get; set; }
        public string latestpublishedresultpercent { get; set; } = "—";
        public string latestpublishedseriesname { get; set; } = "";
        public string feestatuslabel { get; set; } = "—";
        public string todayattendancestatus { get; set; } = "—";
        public List<ParentUpcomingItem> upcoming { get; set; } = new();
    }

    public class ParentUpcomingItem
    {
        public string kind { get; set; } = "";
        public string title { get; set; } = "";
        public string subtitle { get; set; } = "";
        public string date { get; set; } = "";
    }

    public class ParentLinkedChildrenRes
    {
        public List<ParentChildSummary> children { get; set; } = new();
    }

    public class ParentAttendanceDayRow
    {
        public string date { get; set; } = "";
        public string status { get; set; } = "";
        public string label { get; set; } = "";
    }

    public class ParentAttendancePageRes
    {
        public string studentid { get; set; } = "";
        public string studentname { get; set; } = "";
        public string attendancepercent30d { get; set; } = "—";
        public bool insufficientdata { get; set; }
        public List<ParentAttendanceDayRow> days { get; set; } = new();
    }

    public class ParentStudentFeeLine
    {
        public string id { get; set; } = "";
        public string title { get; set; } = "";
        public string status { get; set; } = "";
        public string currency { get; set; } = "";
        public string totalamount { get; set; } = "";
        public string paidamount { get; set; } = "";
        public string pendingamount { get; set; } = "";
        public string duedate { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string termname { get; set; } = "";
    }

    public class ParentStudentFeeReceiptRow
    {
        public string receiptid { get; set; } = "";
        public string receiptnumber { get; set; } = "";
        public string studentname { get; set; } = "";
        public string classname { get; set; } = "";
        public string feeheads { get; set; } = "";
        public string paymentmode { get; set; } = "";
        public string paymentreference { get; set; } = "";
        public string paidon { get; set; } = "";
        public decimal amount { get; set; }
        public string status { get; set; } = "issued";
        public string cashier { get; set; } = "";
    }

    public class ParentFeePageRes
    {
        public string studentid { get; set; } = "";
        public string feestatuslabel { get; set; } = "—";
        public string feecategory { get; set; } = "";
        public string feeplan { get; set; } = "";
        public string scholarshiplabel { get; set; } = "";
        public string classfeetotal { get; set; } = "";
        public string classfeecurrency { get; set; } = "";
        public string pendingtotal { get; set; } = "";
        public string pendingcurrency { get; set; } = "";
        public List<ParentStudentFeeLine> lines { get; set; } = new();
        public List<ParentStudentFeeReceiptRow> receipts { get; set; } = new();
        public string notes { get; set; } = "";
    }

    public class ParentCreateAccountReq
    {
        public string email { get; set; } = "";
        public string displayname { get; set; } = "";
        public string mobile { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
        /// <summary>Admin/staff actor email from session.</summary>
        public string actoremail { get; set; } = "";
    }

    public class ParentCreateAccountRes
    {
        public string parentuserid { get; set; } = "";
        public string email { get; set; } = "";
        public bool setupemailsent { get; set; }
    }

    public class ParentStudentLinkSaveReq
    {
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string actoremail { get; set; } = "";
        public string parentuserid { get; set; } = "";
        public string studentid { get; set; } = "";
        public string relationship { get; set; } = "guardian";
        public bool isprimary { get; set; }
    }

    public class ParentStudentLinkRevokeReq
    {
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string actoremail { get; set; } = "";
        public string linkid { get; set; } = "";
    }

    public class ParentStudentLinkSelectReq
    {
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string actoremail { get; set; } = "";
        public string studentid { get; set; } = "";
    }

    public class ParentStudentLinkRow
    {
        public string id { get; set; } = "";
        public string parentuserid { get; set; } = "";
        public string parentemail { get; set; } = "";
        public string studentid { get; set; } = "";
        public string relationship { get; set; } = "";
        public bool isprimary { get; set; }
        public string status { get; set; } = "";
        public string linkedat { get; set; } = "";
    }

    public class ParentExamResultsListRes
    {
        public string studentid { get; set; } = "";
        public List<ParentPublishedSeriesItem> series { get; set; } = new();
    }

    public class ParentPublishedSeriesItem
    {
        public string examseriesid { get; set; } = "";
        public string name { get; set; } = "";
        public string publishedat { get; set; } = "";
    }
}
