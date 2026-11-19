import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import {
  collegeErrorMessage,
  collegeService,
  isCollegeInstitution,
  type CollegeBatchFee,
  type CollegeBatchReport,
  type CollegeBatchStudent,
} from "@/services/college.service";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function rupees(value: number) {
  return money.format(Number(value) || 0);
}

function attendanceLabel(student: CollegeBatchStudent) {
  if (!student.attendancemarked) return "No attendance yet";
  return `${student.attendancepresent} present of ${student.attendancemarked}`;
}

const AdminBatchAnalytics = () => {
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [ready, setReady] = useState(false);
  const [isCollege, setIsCollege] = useState(false);
  const [reports, setReports] = useState<CollegeBatchReport[]>([]);
  const [students, setStudents] = useState<CollegeBatchStudent[]>([]);
  const [studentTotal, setStudentTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [fees, setFees] = useState<CollegeBatchFee[]>([]);
  const [feesLoading, setFeesLoading] = useState(false);
  const pageSize = 50;

  useEffect(() => {
    let cancelled = false;
    collegeService
      .institution()
      .then(async (info) => {
        const college = info.iscollege || isCollegeInstitution(info.institutiontype);
        if (cancelled) return;
        setIsCollege(college);
        if (!college) return;
        const rows = await collegeService.batchAnalytics();
        if (!cancelled) setReports(rows);
      })
      .catch((error) => {
        if (!cancelled) {
          toast({
            title: "Analytics",
            description: collegeErrorMessage(error, "Could not load the batch."),
            variant: "destructive",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const selectedId = params.get("batch") || reports[0]?.admissionbatchid || "";
  const report = reports.find((item) => item.admissionbatchid === selectedId) ?? reports[0];
  const student = students.find((item) => item.studentid === studentId);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(query.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!report?.admissionbatchid) return;
    let cancelled = false;
    collegeService
      .batchStudents(report.admissionbatchid, appliedSearch, page, pageSize)
      .then((result) => {
        if (cancelled) return;
        setStudents(result.students);
        setStudentTotal(result.totalcount);
      })
      .catch((error) => {
        if (!cancelled) {
          toast({
            title: "Students",
            description: collegeErrorMessage(error, "Could not load this page of students."),
            variant: "destructive",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [report?.admissionbatchid, appliedSearch, page, toast]);

  useEffect(() => {
    if (!studentId) {
      setFees([]);
      return;
    }
    let cancelled = false;
    setFeesLoading(true);
    collegeService
      .batchStudentFees(studentId)
      .then((rows) => {
        if (!cancelled) setFees(rows);
      })
      .catch((error) => {
        if (!cancelled) {
          setFees([]);
          toast({
            title: "Fees",
            description: collegeErrorMessage(error, "Could not load this student's fees."),
            variant: "destructive",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setFeesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, toast]);

  const chooseBatch = (id: string) => {
    setQuery("");
    setAppliedSearch("");
    setPage(1);
    setStudentId("");
    setFees([]);
    setParams({ batch: id });
  };

  return (
    <DashboardLayout role="admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
          <p className="text-sm text-muted-foreground">
            One batch on one screen. Totals cover the whole batch. Students open 50 at a time, and fee lines open for the student you choose.
          </p>
        </div>
        {!ready ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
        {ready && !isCollege ? (
          <Card>
            <CardHeader>
              <CardTitle>School organization</CardTitle>
              <CardDescription>
                Batch analytics is for a college. This organization keeps the school path: academic year, grade, class, and section.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}
        {ready && isCollege && reports.length === 0 ? (
          <p className="text-sm text-muted-foreground">No batches yet. Add one under Batches first.</p>
        ) : null}
        {ready && isCollege && report ? (
          <>
            <div className="flex flex-wrap gap-2">
              {reports.map((item) => (
                <Button
                  key={item.admissionbatchid}
                  size="sm"
                  variant={item.admissionbatchid === report.admissionbatchid ? "default" : "outline"}
                  onClick={() => chooseBatch(item.admissionbatchid)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
            <div>
              <h2 className="text-xl font-semibold">{report.label}</h2>
              <p className="text-sm text-muted-foreground">
                {report.coursename}
                {report.currentsemester ? ` · Now on ${report.currentsemester}` : ""}
                {report.sections.length ? ` · Sections ${report.sections.join(", ")}` : ""}
                {report.status ? ` · ${report.status}` : ""}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="pb-2"><CardDescription>Students</CardDescription><CardTitle>{report.studentcount}</CardTitle></CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription>Fees billed</CardDescription><CardTitle>{rupees(report.feetotal)}</CardTitle></CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription>Fees paid</CardDescription><CardTitle>{rupees(report.feepaid)}</CardTitle></CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription>Fees pending</CardDescription><CardTitle>{rupees(report.feepending)}</CardTitle></CardHeader>
              </Card>
            </div>
            <Card>
              <CardHeader>
                <CardTitle>Students</CardTitle>
                <CardDescription>
                  {studentTotal === 0
                    ? "Choose a student to see the full record and each fee."
                    : `Page ${page} of ${Math.max(1, Math.ceil(studentTotal / pageSize))} · ${studentTotal} students`}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name, phone, parent, or section"
                />
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Section</TableHead>
                      <TableHead>Semester</TableHead>
                      <TableHead>Attendance</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {students.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-muted-foreground">
                          {report.studentcount === 0 ? "No students in this batch yet." : "No student matches that search."}
                        </TableCell>
                      </TableRow>
                    ) : students.map((item) => (
                      <TableRow
                        key={item.studentid}
                        data-state={student?.studentid === item.studentid ? "selected" : undefined}
                        className="cursor-pointer"
                        onClick={() => setStudentId(item.studentid)}
                      >
                        <TableCell>
                          <div className="font-medium">{item.fullname || item.studentcode}</div>
                          <div className="text-xs text-muted-foreground">{item.studentcode}{item.phone ? ` · ${item.phone}` : ""}</div>
                        </TableCell>
                        <TableCell>{item.section || "—"}</TableCell>
                        <TableCell>{item.semestername || "—"}</TableCell>
                        <TableCell>{attendanceLabel(item)}</TableCell>
                        <TableCell className="text-right">{rupees(item.feepending)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">
                    {studentTotal === 0 ? "No students on this page" : `${studentTotal} in this batch`}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setStudentId(""); setPage((current) => Math.max(1, current - 1)); }}>
                      Previous
                    </Button>
                    <Button variant="outline" size="sm" disabled={page * pageSize >= studentTotal} onClick={() => { setStudentId(""); setPage((current) => current + 1); }}>
                      Next
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
            {student ? (
              <Card>
                <CardHeader>
                  <CardTitle>{student.fullname || student.studentcode}</CardTitle>
                  <CardDescription>
                    <Link to={`/admin/students/${student.studentid}`} className="text-primary underline-offset-4 hover:underline">
                      Open the full student page
                    </Link>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Detail label="Student number" value={student.studentcode} />
                    <Detail label="Phone" value={student.phone} />
                    <Detail label="Email" value={student.email} />
                    <Detail label="Gender" value={student.gender} />
                    <Detail label="Date of birth" value={student.dateofbirth} />
                    <Detail label="Roll" value={student.rollnumber ? String(student.rollnumber) : ""} />
                    <Detail label="Parent" value={student.parentname} />
                    <Detail label="Parent phone" value={student.parentphone} />
                    <Detail label="Course status" value={student.coursestatus} />
                    <Detail label="Section" value={student.section} />
                    <Detail label="Class" value={student.classname} />
                    <Detail label="Semester" value={student.semestername} />
                    <Detail label="Attendance" value={attendanceLabel(student)} />
                    <Detail label="Fees billed" value={rupees(student.feetotal)} />
                    <Detail label="Fees paid" value={rupees(student.feepaid)} />
                    <Detail label="Fees pending" value={rupees(student.feepending)} />
                  </div>
                  <div>
                    <h3 className="mb-2 font-medium">Fees</h3>
                    {feesLoading ? (
                      <p className="text-sm text-muted-foreground">Loading fees…</p>
                    ) : fees.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No fees for this student yet.</p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Fee</TableHead>
                            <TableHead>Year</TableHead>
                            <TableHead>Term</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Billed</TableHead>
                            <TableHead className="text-right">Paid</TableHead>
                            <TableHead className="text-right">Pending</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {fees.map((fee, index) => (
                            <TableRow key={`${fee.title}-${fee.academicyear}-${index}`}>
                              <TableCell>{fee.title || "Fee"}</TableCell>
                              <TableCell>{fee.academicyear || "—"}</TableCell>
                              <TableCell>{fee.termname || "—"}</TableCell>
                              <TableCell><Badge variant="secondary" className="capitalize">{fee.status || "—"}</Badge></TableCell>
                              <TableCell className="text-right">{rupees(fee.totalamount)}</TableCell>
                              <TableCell className="text-right">{rupees(fee.paidamount)}</TableCell>
                              <TableCell className="text-right">{rupees(fee.pendingamount)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
};

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-sm">{value || "—"}</div>
    </div>
  );
}

export default AdminBatchAnalytics;
