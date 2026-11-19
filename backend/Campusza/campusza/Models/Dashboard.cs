using System.Text.Json.Serialization;
using System.Text.Json;
using Campusza.Models;

namespace Campusza.Models.Campusza
{
    // For persisting dashboard configuration/layout
    public class DashboardConfig
    {
        public long id { get; set; }
        public long organisationid { get; set; }
        public string role { get; set; } // admin, staff, student, parent
        public string layout { get; set; } // grid, list
        public string widgets_json { get; set; } // DashboardWidget[]
        
        public int version { get; set; }
        public long createdby { get; set; }
        public DateTime createdon { get; set; }
        public long modifiedby { get; set; }
        public DateTime modifiedon { get; set; }
        public bool isactive { get; set; }
        public bool issuspended { get; set; }
        
        public AttributesData attributes { get; set; } = new AttributesData();
        [JsonIgnore]
        public string attributes_json
        {
            get { return JsonSerializer.Serialize(attributes); }
            set
            {
                if (!string.IsNullOrEmpty(value) && value != "null")
                    attributes = JsonSerializer.Deserialize<AttributesData>(value);
            }
        }
        
        public class AttributesData
        {
        }
    }

    public class DashboardStatsDTO
    {
        public long totalstudents { get; set; }
        public long totalstaff { get; set; }
        public long totalclasses { get; set; }
        public double attendancerate { get; set; }
        public long pendingtasks { get; set; }
        public long upcomingevents { get; set; }
        
        // Admin specific
        public double totalfees { get; set; }
        public double collectedfees { get; set; }
        public double pendingfees { get; set; }
        
        public List<DashboardActivityDTO> recentactivities { get; set; } = new List<DashboardActivityDTO>();
    }

    public class DashboardActivityDTO
    {
        public string action { get; set; }
        public string entity { get; set; }
        public string description { get; set; }
        public DateTime timestamp { get; set; }
        public string performedby { get; set; }
    }

    public class DashboardSelectReq
    {
        public long organisationid { get; set; }
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string role { get; set; } = "";
    }

    public class AdminDashboardPageReq
    {
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
    }

    public class AdminDashboardPageRes
    {
        public long totalstudents { get; set; }
        public long totalstaff { get; set; }
        public long classestoday { get; set; }
        public string attendancerate { get; set; } = "—";
        public List<AdminDashboardActivityItem> recentactivities { get; set; } = new();

        public long absentstudentstoday { get; set; }
        public long staffabsenttoday { get; set; }
        public long lowattendancecount { get; set; }
        public long academicallyweakcount { get; set; }
        public long insufficientattendancedatacount { get; set; }
        public long marksentrypendingcount { get; set; }

        public List<DashboardStudentDayRow> absentstudentstodaylist { get; set; } = new();
        public List<DashboardStaffLeaveRow> staffabsenttodaylist { get; set; } = new();
        public List<DashboardUpcomingExamRow> upcomingexams { get; set; } = new();
        public List<DashboardStudentRiskRow> lowattendancestudents { get; set; } = new();
        public List<DashboardStudentRiskRow> academicallyweakstudents { get; set; } = new();
        public List<DashboardNoticeRow> importantannouncements { get; set; } = new();
    }

    public class AdminDashboardActivityItem
    {
        public string action { get; set; } = "";
        public string name { get; set; } = "";
        public string timeago { get; set; } = "";
    }

    public class DashboardStudentDayRow
    {
        public string studentid { get; set; } = "";
        public string studentname { get; set; } = "";
        public string classid { get; set; } = "";
        public string classname { get; set; } = "";
        public string status { get; set; } = "";
        public int rollnumber { get; set; }
    }

    public class DashboardStaffLeaveRow
    {
        public string staffid { get; set; } = "";
        public string staffname { get; set; } = "";
        public string leavetype { get; set; } = "";
        public string startdate { get; set; } = "";
        public string enddate { get; set; } = "";
    }

    public class DashboardUpcomingExamRow
    {
        public string sessionid { get; set; } = "";
        public string seriesid { get; set; } = "";
        public string seriesname { get; set; } = "";
        public string subjectname { get; set; } = "";
        public string examdate { get; set; } = "";
        public string starttime { get; set; } = "";
        public string classname { get; set; } = "";
    }

    public class DashboardStudentRiskRow
    {
        public string studentid { get; set; } = "";
        public string studentname { get; set; } = "";
        public string classid { get; set; } = "";
        public string classname { get; set; } = "";
        public string reason { get; set; } = "";
        public string metriclabel { get; set; } = "";
    }

    public class DashboardNoticeRow
    {
        public string id { get; set; } = "";
        public string title { get; set; } = "";
        public string bodypreview { get; set; } = "";
        public string audience { get; set; } = "";
        public string publishfrom { get; set; } = "";
    }

    public class DashboardPendingMarkRow
    {
        public string examseriesid { get; set; } = "";
        public string seriesname { get; set; } = "";
        public string classid { get; set; } = "";
        public string classname { get; set; } = "";
        public string marksstatus { get; set; } = "";
    }

    public class DashboardStaffLeaveSummary
    {
        public bool onleavetoday { get; set; }
        public string leavetype { get; set; } = "";
        public long pendingrequests { get; set; }
    }

    public class AttendancePendingClassItem
    {
        public string classid { get; set; } = "";
        public string classname { get; set; } = "";
        public string subject { get; set; } = "";
        public string timestart { get; set; } = "";
    }

    /// <summary>Platform super admin (users.isfactory) — registered schools overview.</summary>
    public class PlatformDashboardPageRes
    {
        public long totalorganizations { get; set; }
        public long totalschools { get; set; }
        public List<PlatformOrganizationListItem> organizations { get; set; } = new();
    }

    /// <summary>Campusza platform license: amount charged per active student.</summary>
    public class PlatformStudentPricingConfig
    {
        /// <summary>per_year | per_term</summary>
        public string billingperiod { get; set; } = "per_year";
        public string currencycode { get; set; } = "INR";
        public decimal amountperstudentyearly { get; set; }
        public List<PlatformStudentPricingTermItem> termamounts { get; set; } = new();
    }

    public class PlatformStudentPricingTermItem
    {
        public string label { get; set; } = "";
        public decimal amount { get; set; }
    }

    public class PlatformStudentPricingSaveReq
    {
        public string email { get; set; } = "";
        public string organizationid { get; set; } = "";
        public string academicyear { get; set; } = "";
        public string billingperiod { get; set; } = "per_year";
        public string currencycode { get; set; } = "INR";
        public decimal amountperstudentyearly { get; set; }
        public List<PlatformStudentPricingTermItem> termamounts { get; set; } = new();
    }

    public class PlatformOrganizationListItem
    {
        public string id { get; set; } = "";
        public string name { get; set; } = "";
        public string slug { get; set; } = "";
        public string status { get; set; } = "";
        public string type { get; set; } = "";
        public long studentcount { get; set; }
        public long staffcount { get; set; }
        public string createdat { get; set; } = "";
        public string adminname { get; set; } = "";
        public string adminmobile { get; set; } = "";
        public PlatformStudentPricingConfig studentpricing { get; set; } = new();
    }
    
    public class DashboardConfigSelectReq
    {
        public long id { get; set; }
        public long organisationid { get; set; }
        public string academicyear { get; set; } = "";
        public string role { get; set; }
    }
    
    public class DashboardConfigDeleteReq
    {
        public long id { get; set; }
         public int version { get; set; }
        public long organisationid { get; set; }
        public string academicyear { get; set; } = "";
    }
}
