import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  GraduationCap,
  ClipboardList,
  BookOpen,
  CheckCircle,
  Clock,
  Calendar,
  FileText,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { pageService } from "@/services/page.service";
import { DashboardListCard } from "@/components/dashboard/widgets/DashboardListCard";
import { StaffLeaveApplyDialog } from "@/components/dashboard/widgets/StaffLeaveApplyDialog";
import { StaffMyLeaveCard } from "@/components/dashboard/widgets/StaffMyLeaveCard";
import type { StaffDashboardPage } from "@/models/staff-dashboard.model";
import { collegeService, isCollegeInstitution } from "@/services/college.service";
import { orgTerms, rememberInstitutionType } from "@/utils/org-terminology";

const emptyPage = (): StaffDashboardPage => ({
  totalstudents: 0,
  classestoday: 0,
  attendancemarked: "0/0",
  nextclassin: "—",
  todayclasses: [],
  attendancependingcount: 0,
  homeworkfollowupcount: 0,
  marksentrypendingcount: 0,
  attendancependingclasses: [],
  studentsneedingattention: [],
  marksentrypending: [],
  leave: { onleavetoday: false, leavetype: "", pendingrequests: 0 },
});

const statusColors: Record<string, string> = {
  completed: "bg-green-100 text-green-700",
  ongoing: "bg-primary/10 text-primary",
  upcoming: "bg-muted text-muted-foreground",
};

const StaffDashboard = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState<StaffDashboardPage>(emptyPage);
  const [terms, setTerms] = useState(orgTerms(false));

  useEffect(() => {
    let cancelled = false;
    void collegeService
      .institution()
      .then((info) => {
        if (cancelled) return;
        rememberInstitutionType(info.institutiontype || (info.iscollege ? "college" : "school"));
        setTerms(orgTerms(Boolean(info.iscollege) || isCollegeInstitution(info.institutiontype)));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(false);
      try {
        const data = await pageService.getStaffDashboardPage();
        setPage(data);
      } catch (err) {
        console.error("Failed to load staff dashboard:", err);
        setError(true);
        toast({
          title: "Error",
          description: "Failed to load dashboard data.",
          variant: "destructive",
        });
        setPage(emptyPage());
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [toast]);

  const firstPendingClass = page.attendancependingclasses[0]?.classid;

  return (
    <DashboardLayout role="staff" userName="Staff Member">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">My Dashboard</h1>
            <p className="text-muted-foreground mt-1">Daily teaching tasks and priorities.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StaffLeaveApplyDialog />
            <Button
              variant="cyan"
              onClick={() =>
                navigate(
                  firstPendingClass
                    ? `/staff/classes?classId=${encodeURIComponent(firstPendingClass)}&tab=attendance`
                    : "/staff/classes?tab=attendance"
                )
              }
            >
              <ClipboardList className="w-4 h-4 mr-2" />
              Mark attendance
            </Button>
          </div>
        </div>

        {error && !loading ? (
          <p className="text-sm text-destructive">Dashboard data may be incomplete.</p>
        ) : null}

        {page.leave.onleavetoday && !loading ? (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            You are on approved leave today{page.leave.leavetype ? ` (${page.leave.leavetype})` : ""}.
          </p>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard title="My Students" value={loading ? "—" : String(page.totalstudents)} icon={<GraduationCap className="w-6 h-6" />} color="primary" />
          <StatCard title={terms.classesToday} value={loading ? "—" : String(page.classestoday)} icon={<BookOpen className="w-6 h-6" />} color="secondary" />
          <StatCard title="Attendance Marked" value={loading ? "—" : page.attendancemarked} icon={<CheckCircle className="w-6 h-6" />} color="accent" />
          <StatCard title={`Next ${terms.classNoun} In`} value={loading ? "—" : page.nextclassin} icon={<Clock className="w-6 h-6" />} color="purple" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            title="Attendance pending"
            value={loading ? "—" : String(page.attendancependingcount)}
            icon={<ClipboardList className="w-6 h-6" />}
            color="primary"
          />
          <StatCard
            title="Homework follow-up due"
            value={loading ? "—" : String(page.homeworkfollowupcount)}
            icon={<BookOpen className="w-6 h-6" />}
            color="secondary"
          />
          <StatCard
            title="Marks entry pending"
            value={loading ? "—" : String(page.marksentrypendingcount)}
            icon={<FileText className="w-6 h-6" />}
            color="accent"
          />
        </div>

        <Card className="shadow-lg border-border/50">
          <CardHeader>
            <CardTitle className="font-display">Today&apos;s Schedule</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-muted-foreground">Loading…</p>
            ) : page.todayclasses.length === 0 ? (
              <p className="text-muted-foreground">
                {page.totalstudents === 0 && page.attendancemarked === "0/0"
                  ? `You have no ${terms.classesLower} yet. Ask your admin to make you the ${terms.classSingularLower} teacher (${terms.classes} → Edit), give you a subject on the ${terms.classSingularLower}, or add you to the Timetable.`
                  : `No ${terms.classesLower} scheduled for today.`}
              </p>
            ) : (
              <div className="space-y-4">
                {page.todayclasses.map((item, index) => (
                  <div
                    key={index}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-muted/50 gap-3"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl gradient-primary flex items-center justify-center text-primary-foreground font-bold">
                        {(item.classname.split("-")[1] || item.classname.charAt(0) || "?").slice(0, 2)}
                      </div>
                      <div>
                        <div className="font-semibold text-foreground">{item.subject}</div>
                        <div className="text-sm text-muted-foreground">{item.classname}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-muted-foreground">{item.time}</span>
                      <span className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${statusColors[item.status] ?? statusColors.upcoming}`}>
                        {item.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <DashboardListCard
            title={`${terms.classes} needing attendance`}
            count={page.attendancependingcount}
            loading={loading}
            emptyMessage={`All ${terms.classesLower} marked for today.`}
            footerHref="/staff/classes?tab=attendance"
            footerLabel={`Open ${terms.classesLower}`}
          >
            {!loading && page.attendancependingclasses.length === 0 ? (
              <p className="text-muted-foreground text-sm">All {terms.classesLower} marked for today.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {page.attendancependingclasses.map((c) => (
                  <li key={c.classid}>
                    <Link
                      to={`/staff/classes?classId=${encodeURIComponent(c.classid)}&tab=attendance`}
                      className="hover:text-primary"
                    >
                      {c.classname} · {c.subject} {c.timestart ? `· ${c.timestart}` : ""}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardListCard>

          <DashboardListCard
            title="Students needing attention"
            loading={loading}
            emptyMessage={`No flagged students in your ${terms.classesLower}.`}
            footerHref="/staff/students"
            footerLabel="My students"
          >
            {!loading && page.studentsneedingattention.length === 0 ? (
              <p className="text-muted-foreground text-sm">No flagged students in your {terms.classesLower}.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {page.studentsneedingattention.map((s) => (
                  <li key={s.studentid}>
                    <Link to={`/staff/students/${s.studentid}`} className="hover:text-primary">
                      {s.studentname} · {s.metriclabel}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardListCard>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => navigate("/staff/classes?tab=attendance")}>
            <ClipboardList className="w-6 h-6 text-primary" />
            <span>Take Attendance</span>
          </Button>
          <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => navigate("/staff/classes?tab=homework")}>
            <BookOpen className="w-6 h-6 text-secondary" />
            <span>Homework follow-up due</span>
          </Button>
          <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => navigate("/staff/exam-marks")}>
            <GraduationCap className="w-6 h-6 text-purple" />
            <span>Enter marks</span>
          </Button>
          <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => navigate("/staff/schedule")}>
            <Calendar className="w-6 h-6 text-accent" />
            <span>My Schedule</span>
          </Button>
        </div>

        <StaffMyLeaveCard />
      </div>
    </DashboardLayout>
  );
};

export default StaffDashboard;
