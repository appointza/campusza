import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Users,
  GraduationCap,
  Calendar,
  FileText,
  UserPlus,
  TrendingUp,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  dashboardService,
  type AdminDashboardPage,
} from "@/services/dashboard.service";
import { DashboardListCard } from "@/components/dashboard/widgets/DashboardListCard";
import { StaffLeaveRequestsWidget } from "@/components/dashboard/widgets/StaffLeaveRequestsWidget";
import { describeApiError } from "@/utils/api-error";
import { collegeService, isCollegeInstitution } from "@/services/college.service";
import { orgTerms, rememberInstitutionType } from "@/utils/org-terminology";
import { formatDateRange } from "@/utils/date";

const emptyPage = (): AdminDashboardPage => ({
  totalstudents: 0,
  totalstaff: 0,
  classestoday: 0,
  attendancerate: "—",
  recentactivities: [],
  absentstudentstoday: 0,
  staffabsenttoday: 0,
  lowattendancecount: 0,
  academicallyweakcount: 0,
  insufficientattendancedatacount: 0,
  marksentrypendingcount: 0,
  absentstudentstodaylist: [],
  staffabsenttodaylist: [],
  upcomingexams: [],
  lowattendancestudents: [],
  academicallyweakstudents: [],
  importantannouncements: [],
});

const AdminDashboard = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState<AdminDashboardPage>(emptyPage);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [isCollege, setIsCollege] = useState(false);
  const terms = orgTerms(isCollege);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(false);
      try {
        const [data, info] = await Promise.all([
          dashboardService.getAdminDashboardPage(),
          collegeService.institution().catch(() => ({ iscollege: false, institutiontype: "" })),
        ]);
        setPage(data);
        const college = Boolean(info.iscollege) || isCollegeInstitution(info.institutiontype);
        setIsCollege(college);
        rememberInstitutionType(info.institutiontype || (college ? "college" : "school"));
      } catch (err) {
        console.error("Failed to load admin dashboard data", err);
        setError(true);
        toast({
          title: "Error",
          description: describeApiError(err, "Failed to load dashboard statistics. Sign out and sign in again as admin."),
          variant: "destructive",
        });
        setPage(emptyPage());
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [toast]);

  return (
    <DashboardLayout role="admin" userName="Admin User">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">Dashboard</h1>
            <p className="text-muted-foreground mt-1">
              Today at a glance. The year in the sidebar chooses which {terms.classesLower} you see.
            </p>
          </div>
          <Button variant="hero" onClick={() => navigate("/admin/students")}>
            <UserPlus className="w-4 h-4 mr-2" />
            Add Student
          </Button>
        </div>

        {error && !loading ? (
          <p className="text-sm text-destructive">Some dashboard data could not be loaded.</p>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard
            title="Total Students"
            value={loading ? "—" : String(page.totalstudents)}
            icon={<GraduationCap className="w-6 h-6" />}
            color="primary"
          />
          <StatCard
            title="Staff Members"
            value={loading ? "—" : String(page.totalstaff)}
            icon={<Users className="w-6 h-6" />}
            color="secondary"
          />
          <StatCard
            title={terms.classesToday}
            value={loading ? "—" : String(page.classestoday)}
            icon={<Calendar className="w-6 h-6" />}
            color="accent"
          />
          <StatCard
            title="Attendance Rate"
            value={loading ? "—" : page.attendancerate}
            icon={<TrendingUp className="w-6 h-6" />}
            color="purple"
          />
        </div>

        <StaffLeaveRequestsWidget />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <DashboardListCard
            title="Absent today"
            count={page.absentstudentstoday}
            loading={loading}
            emptyMessage="No absences recorded today."
            footerHref="/admin/attendance"
            footerLabel="Open attendance"
          >
            {!loading && page.absentstudentstodaylist.length === 0 ? (
              <p className="text-muted-foreground text-sm">No absences recorded today.</p>
            ) : (
              <ul className="space-y-2">
                {page.absentstudentstodaylist.map((row) => (
                  <li key={`${row.studentid}-${row.classid}`}>
                    <Link
                      to={`/admin/students/${row.studentid}`}
                      className="block text-sm hover:text-primary"
                    >
                      <span className="font-medium">{row.studentname || row.studentid}</span>
                      <span className="text-muted-foreground"> · {row.classname || "Class"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardListCard>

          <DashboardListCard
            title="Staff on leave today"
            count={page.staffabsenttoday}
            loading={loading}
            emptyMessage="No approved leave today."
            footerHref="/admin/schedule"
            footerLabel="Manage leave"
          >
            {!loading && page.staffabsenttodaylist.length === 0 ? (
              <p className="text-muted-foreground text-sm">No approved leave today.</p>
            ) : (
              <ul className="space-y-2">
                {page.staffabsenttodaylist.map((row) => (
                  <li key={row.staffid} className="text-sm">
                    <span className="font-medium">{row.staffname}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {row.leavetype} ({formatDateRange(row.startdate, row.enddate)})
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </DashboardListCard>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <DashboardListCard
            title="Upcoming examinations"
            loading={loading}
            emptyMessage="No upcoming published exams."
            footerHref="/admin/exams"
            footerLabel="Exam series"
          >
            {!loading && page.upcomingexams.length === 0 ? (
              <p className="text-muted-foreground text-sm">No upcoming published exams.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {page.upcomingexams.map((exam) => (
                  <li key={exam.sessionid}>
                    <Link to={`/admin/exams/${exam.seriesid}`} className="hover:text-primary">
                      <span className="font-medium">{exam.subjectname}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {exam.examdate} {exam.starttime}
                        {exam.classname ? ` · ${exam.classname}` : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardListCard>

          <DashboardListCard
            title="Low attendance (30 days)"
            count={page.lowattendancecount}
            loading={loading}
            emptyMessage="No students below 85% with enough recorded days."
            footerHref="/admin/attendance"
            footerLabel="Attendance reports"
          >
            {!loading && page.insufficientattendancedatacount > 0 ? (
              <p className="text-xs text-muted-foreground mb-2">
                {page.insufficientattendancedatacount} student(s) have fewer than 5 recorded days (not
                flagged).
              </p>
            ) : null}
            {!loading && page.lowattendancestudents.length === 0 ? (
              <p className="text-muted-foreground text-sm">No students below threshold.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {page.lowattendancestudents.map((row) => (
                  <li key={row.studentid}>
                    <Link to={`/admin/students/${row.studentid}`} className="hover:text-primary">
                      {row.studentname} · {row.metriclabel}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardListCard>

          <DashboardListCard
            title="Academic risk (published results)"
            count={page.academicallyweakcount}
            loading={loading}
            emptyMessage="No weak performance on latest published results."
            footerHref="/admin/exam-marks"
            footerLabel="Exam marks"
          >
            {!loading && page.academicallyweakstudents.length === 0 ? (
              <p className="text-muted-foreground text-sm">No students flagged.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {page.academicallyweakstudents.map((row) => (
                  <li key={row.studentid}>
                    <Link to={`/admin/students/${row.studentid}`} className="hover:text-primary">
                      {row.studentname} · {row.metriclabel}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardListCard>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <DashboardListCard
            title="Important announcements"
            loading={loading}
            emptyMessage="No active notices."
            footerHref="/admin/notifications"
            footerLabel="All notifications"
          >
            {!loading && page.importantannouncements.length === 0 ? (
              <p className="text-muted-foreground text-sm">No active notices.</p>
            ) : (
              <ul className="space-y-3">
                {page.importantannouncements.map((n) => (
                  <li key={n.id}>
                    <div className="font-medium text-sm">{n.title || "Notice"}</div>
                    <p className="text-xs text-muted-foreground">{n.bodypreview}</p>
                  </li>
                ))}
              </ul>
            )}
          </DashboardListCard>

          <Card className="shadow-lg border-border/50">
            <CardHeader>
              <CardTitle className="font-display">Operations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>
                Marks entry pending (Draft registers):{" "}
                <span className="font-semibold">{loading ? "—" : page.marksentrypendingcount}</span>
              </p>
              <Link to="/admin/exam-marks" className="text-primary hover:underline block">
                Open exam marks
              </Link>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="shadow-lg border-border/50">
            <CardHeader>
              <CardTitle className="font-display">Recent Activity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading ? (
                <p className="text-muted-foreground">Loading…</p>
              ) : page.recentactivities.length === 0 ? (
                <p className="text-muted-foreground">No recent activity.</p>
              ) : (
                page.recentactivities.map((activity, index) => (
                  <div
                    key={`${activity.action}-${activity.name}-${index}`}
                    className="flex items-center justify-between py-3 border-b border-border/50 last:border-0"
                  >
                    <div>
                      <div className="font-medium text-foreground">{activity.action}</div>
                      <div className="text-sm text-muted-foreground">{activity.name}</div>
                    </div>
                    <span className="text-xs text-muted-foreground">{activity.timeago}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="shadow-lg border-border/50">
            <CardHeader>
              <CardTitle className="font-display">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4">
              <Button variant="outline" className="h-20 flex-col gap-2" onClick={() => navigate("/admin/students")}>
                <GraduationCap className="w-6 h-6 text-primary" />
                <span>Add Student</span>
              </Button>
              <Button variant="outline" className="h-20 flex-col gap-2" onClick={() => navigate("/admin/staff/new")}>
                <Users className="w-6 h-6 text-secondary" />
                <span>Add Staff</span>
              </Button>
              <Button variant="outline" className="h-20 flex-col gap-2" onClick={() => navigate("/admin/reports")}>
                <FileText className="w-6 h-6 text-accent" />
                <span>Reports</span>
              </Button>
              <Button variant="outline" className="h-20 flex-col gap-2" onClick={() => navigate("/admin/notifications")}>
                <Calendar className="w-6 h-6 text-purple" />
                <span>Notifications</span>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AdminDashboard;
