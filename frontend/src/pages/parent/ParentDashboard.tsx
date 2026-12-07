import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ParentChildSelector } from "@/components/parent/ParentChildSelector";
import { useParentStudent } from "@/hooks/useParentStudent";
import { parentService, type ParentDashboardPage } from "@/services/parent.service";
import { BookOpen, CalendarCheck, TrendingUp, Wallet } from "lucide-react";
import { formatShortDate } from "@/utils/date";

const emptyDashboard = (): ParentDashboardPage => ({
  children: [],
  selectedstudentid: "",
  greetingdate: "",
  attendancepercent30d: "—",
  attendanceinsufficientdata: false,
  homeworkpendingcount: 0,
  latestpublishedresultpercent: "—",
  latestpublishedseriesname: "",
  feestatuslabel: "—",
  todayattendancestatus: "—",
  upcoming: [],
});

function sessionName(): string {
  try {
    const raw = JSON.parse(localStorage.getItem("campusza_user") || "{}") as Record<string, unknown>;
    return String(raw.displayname || raw.displayName || "").trim();
  } catch {
    return "";
  }
}

function localTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function ParentDashboard() {
  const { children, studentId, activeChild, loading: childrenLoading, selectStudent } = useParentStudent();
  const [page, setPage] = useState<ParentDashboardPage>(emptyDashboard);
  const [loading, setLoading] = useState(true);
  const childFirst = (activeChild?.studentname || "").trim().split(/\s+/)[0] || "";
  const parentName = sessionName();
  const parentGreeting = parentName && !parentName.includes(childFirst) ? parentName : "Parent";
  const parentLabel = childFirst ? `Parent · ${activeChild?.studentname || childFirst}` : "Parent";

  useEffect(() => {
    if (childrenLoading) return;
    if (!studentId) {
      setPage(emptyDashboard());
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    parentService
      .getDashboard(studentId)
      .then((res) => {
        if (!cancelled) setPage(res);
      })
      .catch(() => {
        if (!cancelled) setPage(emptyDashboard());
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, childrenLoading]);

  return (
    <DashboardLayout role="parent" userName={parentLabel}>
      <div className="mx-auto max-w-lg space-y-6">
        <div>
          <h1 className="text-2xl font-display font-bold">
            {localTimeGreeting()}, {parentGreeting}!
          </h1>
          <p className="text-muted-foreground text-sm">
            {childFirst ? `${activeChild?.studentname || childFirst}'s dashboard` : "Welcome to Campusza Parent Portal"}
          </p>
        </div>

        <ParentChildSelector
          children={children}
          value={studentId}
          onChange={selectStudent}
          loading={childrenLoading}
        />

        <div className="grid grid-cols-2 gap-3">
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <CalendarCheck className="w-4 h-4" /> Attendance
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="h-8 w-16 animate-pulse rounded bg-muted" />
              ) : (
                <p className="text-2xl font-bold">{page.attendancepercent30d}</p>
              )}
              <p className="text-[10px] text-muted-foreground mt-1">
                Last 30 days{page.attendanceinsufficientdata ? " · fewer than 5 recorded" : ""}
              </p>
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <BookOpen className="w-4 h-4" /> Homework
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="h-8 w-10 animate-pulse rounded bg-muted" />
              ) : (
                <p className="text-2xl font-bold">{page.homeworkpendingcount}</p>
              )}
              <p className="text-[10px] text-muted-foreground mt-1">Follow-up due</p>
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <TrendingUp className="w-4 h-4" /> Latest result
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="h-8 w-16 animate-pulse rounded bg-muted" />
              ) : (
                <p className="text-2xl font-bold">{page.latestpublishedresultpercent}</p>
              )}
              {page.latestpublishedseriesname ? (
                <p className="text-[10px] text-muted-foreground mt-1 truncate">{page.latestpublishedseriesname}</p>
              ) : null}
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Wallet className="w-4 h-4" /> Fee
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg font-bold truncate">{loading ? "—" : page.feestatuslabel}</p>
              <Link to="/parent/fees" className="text-[10px] text-primary hover:underline">
                View details
              </Link>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Today&apos;s attendance</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold">{loading ? "—" : page.todayattendancestatus}</p>
            <Link to="/parent/attendance" className="text-sm text-primary hover:underline mt-2 inline-block">
              View history
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Upcoming</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : page.upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing scheduled soon.</p>
            ) : (
              page.upcoming.map((item, i) => (
                <div key={`${item.kind}-${i}`} className="text-sm">
                  <p className="font-medium">{item.title}</p>
                  <p className="text-muted-foreground text-xs">
                    {item.subtitle}
                    {item.date ? ` · ${formatShortDate(item.date)}` : ""}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-3 text-sm">
          <Link to="/parent/notifications" className="text-primary hover:underline">
            Announcements
          </Link>
          <Link to="/parent/exams" className="text-primary hover:underline">
            Exam schedule
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
}
