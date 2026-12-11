import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { referenceValueService } from "@/services/reference-value.service";
import { studentService } from "@/services/student.service";
import { staffService } from "@/services/staff.service";
import { termService } from "@/services/term.service";
import { studentFeeService } from "@/services/student-fee.service";
import { examService } from "@/services/exam.service";
import {
  collegeErrorMessage,
  collegeService,
  isCollegeInstitution,
  type AdmissionBatch,
  type BatchProgress,
  type CollegeCourse,
  type CollegeTeaching,
} from "@/services/college.service";
import {
  PromotionConfirmDialog,
  type PromotionConfirmDetails,
} from "@/components/promotion/PromotionConfirmDialog";
import { RecentPromotionsCard } from "@/components/promotion/RecentPromotionsCard";
import { ReferenceValueCategory, getReferenceValuesByCategory, type ReferenceValue } from "@/models/referencevalue.model";
import { toReferenceCode } from "@/models/onboarding.model";
import type { Student } from "@/models/student.model";
import type { Staff } from "@/models/staff.model";
import type { Term } from "@/models/term.model";
import { formatDateRange, formatShortDate } from "@/utils/date";
import { formatAcademicYear, formatYearsInText } from "@/utils/academic-year-format";

type Screen = "courses" | "batches" | "progress";

function screenFromPath(path: string): Screen {
  if (path.includes("admission-batches")) return "batches";
  if (path.includes("academic-progress")) return "progress";
  return "courses";
}

const AdminCollege = () => {
  const location = useLocation();
  const screen = screenFromPath(location.pathname);
  const { toast } = useToast();
  const [ready, setReady] = useState(false);
  const [isCollege, setIsCollege] = useState(false);

  useEffect(() => {
    let cancelled = false;
    collegeService
      .institution()
      .then((info) => {
        if (cancelled) return;
        setIsCollege(info.iscollege || isCollegeInstitution(info.institutiontype));
      })
      .catch(() => {
        if (!cancelled) setIsCollege(false);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const title = screen === "courses" ? "Courses" : screen === "batches" ? "Batches" : "Next semester";
  const subtitle =
    screen === "courses"
      ? "A course is the degree, such as B.Sc Computer Science. Add the subjects for each semester here."
      : screen === "batches"
        ? "A batch is one course and the year those students joined. Example: B.Sc 2026."
        : "Move a whole batch to the next semester. Students already in semester 1 stay until you do this.";

  return (
    <DashboardLayout role="admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {!ready ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading programme">
            <div className="h-8 w-56 animate-pulse rounded-md bg-muted" />
            <div className="h-32 animate-pulse rounded-lg bg-muted" />
            <div className="h-32 animate-pulse rounded-lg bg-muted" />
          </div>
        ) : null}
        {ready && !isCollege ? (
          <Card>
            <CardHeader>
              <CardTitle>School organization</CardTitle>
              <CardDescription>
                Courses, admission batches, and semester progress are for a college. This organization keeps the school path: academic year, grade, class, and section.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}
        {ready && isCollege && screen === "courses" ? <CoursesPanel toast={toast} /> : null}
        {ready && isCollege && screen === "batches" ? <BatchesPanel toast={toast} /> : null}
        {ready && isCollege && screen === "progress" ? <ProgressPanel toast={toast} /> : null}
      </div>
    </DashboardLayout>
  );
};

type SubjectChoice = { code: string; name: string };

function CoursesPanel({ toast }: { toast: ReturnType<typeof useToast>["toast"] }) {
  const [courses, setCourses] = useState<CollegeCourse[]>([]);
  const [catalog, setCatalog] = useState<SubjectChoice[]>([]);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [years, setYears] = useState("3");
  const [addingFor, setAddingFor] = useState<string | null>(null);
  const [subjectCode, setSubjectCode] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [savingSubject, setSavingSubject] = useState(false);

  const load = useCallback(async () => {
    const [courseRows, refs] = await Promise.all([
      collegeService.courses(),
      referenceValueService.getByCategory(ReferenceValueCategory.SUBJECT).catch(() => [] as ReferenceValue[]),
    ]);
    setCourses(courseRows);
    const byCode = new Map<string, SubjectChoice>();
    for (const ref of getReferenceValuesByCategory(refs, ReferenceValueCategory.SUBJECT)) {
      const subjectCode = (ref.code || ref.name || "").trim().toUpperCase();
      const subjectName = (ref.name || subjectCode).trim();
      if (subjectCode) byCode.set(subjectCode, { code: subjectCode, name: subjectName });
    }
    for (const course of courseRows) {
      for (const semester of course.semesters) {
        for (const subject of semester.subjects) {
          const subjectCode = subject.subjectcode.trim().toUpperCase();
          const subjectName = subject.subjectname.trim();
          if (subjectCode && !byCode.has(subjectCode)) byCode.set(subjectCode, { code: subjectCode, name: subjectName });
        }
      }
    }
    setCatalog([...byCode.values()].sort((a, b) => a.name.localeCompare(b.name)));
  }, []);

  useEffect(() => {
    load().catch((error) => toast({ title: "Courses", description: collegeErrorMessage(error, "Could not load courses."), variant: "destructive" }));
  }, [load, toast]);

  const save = async () => {
    try {
      await collegeService.saveCourse({ coursecode: code, coursename: name, durationyears: Number(years) });
      setOpen(false);
      setCode("");
      setName("");
      await load();
    } catch (error) {
      toast({ title: "Course", description: collegeErrorMessage(error, "Could not save the course."), variant: "destructive" });
    }
  };

  const rememberSubject = async (subjectCode: string, subjectName: string) => {
    const exists = catalog.some((item) => item.code === subjectCode);
    if (exists) return;
    try {
      await referenceValueService.create({
        category: ReferenceValueCategory.SUBJECT,
        name: subjectName,
        code: toReferenceCode(subjectCode) || subjectCode,
        displayOrder: catalog.length + 1,
        isSystem: false,
        isDefault: false,
        status: "active",
        isActive: true,
      });
    } catch {
      /* The course subject is already saved. The list still shows it from the course. */
    }
  };

  const attachSubject = async (semesterId: string, subjectCode: string, subjectName: string) => {
    const code = subjectCode.trim().toUpperCase();
    const label = subjectName.trim();
    if (!code || !label) {
      toast({ title: "Code and name are required", variant: "destructive" });
      return;
    }
    const semester = courses.flatMap((course) => course.semesters).find((item) => item.id === semesterId);
    if (semester?.subjects.some((subject) => subject.subjectcode.trim().toUpperCase() === code)) {
      toast({ title: "Already on this semester", description: `${code} ${label}` });
      return;
    }
    setSavingSubject(true);
    try {
      await collegeService.saveSubject({ coursesemesterid: semesterId, subjectcode: code, subjectname: label });
      await rememberSubject(code, label);
      setAddingFor(null);
      setSubjectCode("");
      setSubjectName("");
      await load();
    } catch (error) {
      toast({ title: "Subject", description: collegeErrorMessage(error, "Could not save the subject."), variant: "destructive" });
    } finally {
      setSavingSubject(false);
    }
  };

  const removeSubject = async (subjectId: string) => {
    setSavingSubject(true);
    try {
      await collegeService.deleteSubject(subjectId);
      await load();
    } catch (error) {
      toast({ title: "Subject", description: collegeErrorMessage(error, "Could not remove the subject."), variant: "destructive" });
    } finally {
      setSavingSubject(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}>Add course</Button>
      </div>
      {courses.length === 0 ? <p className="text-sm text-muted-foreground">No courses yet. A 3-year course gets 6 semesters. A 4-year course gets 8.</p> : null}
      {courses.map((course) => (
        <Card key={course.id}>
          <CardHeader>
            <CardTitle>{course.coursename}</CardTitle>
            <CardDescription>
              {course.coursecode} · {course.durationyears} years · {course.totalsemesters} semesters · {course.versionname}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {course.semesters.map((semester) => {
              const taken = new Set(semester.subjects.map((subject) => subject.subjectcode.trim().toUpperCase()));
              const choices = catalog.filter((item) => !taken.has(item.code));
              return (
              <div key={semester.id} className="rounded-md border p-3 space-y-2">
                <div className="font-medium">{semester.semestername} · Year {semester.yearno}</div>
                {semester.subjects.length === 0 ? <p className="text-sm text-muted-foreground">No subjects yet.</p> : (
                  <div className="flex flex-wrap gap-2">
                    {semester.subjects.map((subject) => (
                      <Badge key={subject.id} variant="secondary" className="gap-1 pr-1">
                        {subject.subjectcode} {subject.subjectname}
                        <button
                          type="button"
                          className="rounded-full p-0.5 hover:bg-background"
                          aria-label={`Remove ${subject.subjectcode} ${subject.subjectname}`}
                          disabled={savingSubject}
                          onClick={() => void removeSubject(subject.id)}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Select
                    key={`${semester.id}-${semester.subjects.length}`}
                    onValueChange={(value) => {
                      const picked = catalog.find((item) => item.code === value);
                      if (picked) void attachSubject(semester.id, picked.code, picked.name);
                    }}
                    disabled={savingSubject || choices.length === 0}
                  >
                    <SelectTrigger className="sm:max-w-xs">
                      <SelectValue placeholder={choices.length === 0 ? "No more subjects to pick" : "Choose a subject"} />
                    </SelectTrigger>
                    <SelectContent>
                      {choices.map((item) => (
                        <SelectItem key={item.code} value={item.code}>
                          {item.code} {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setAddingFor(semester.id);
                      setSubjectCode("");
                      setSubjectName("");
                    }}
                  >
                    Add subject
                  </Button>
                </div>
                {addingFor === semester.id ? (
                  <div className="grid gap-2 rounded-md border border-border bg-muted/30 p-2 sm:grid-cols-[1fr_1fr_auto]">
                    <Input
                      value={subjectCode}
                      onChange={(e) => setSubjectCode(e.target.value)}
                      placeholder="Code, such as CS101"
                      disabled={savingSubject}
                    />
                    <Input
                      value={subjectName}
                      onChange={(e) => setSubjectName(e.target.value)}
                      placeholder="Subject name"
                      disabled={savingSubject}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={savingSubject || !subjectCode.trim() || !subjectName.trim()}
                        onClick={() => void attachSubject(semester.id, subjectCode, subjectName)}
                      >
                        {savingSubject ? "Saving…" : "Save"}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={savingSubject} onClick={() => setAddingFor(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
              );
            })}
          </CardContent>
        </Card>
      ))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add course</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Code</Label><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="BSC-CS" /></div>
            <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="B.Sc Computer Science" /></div>
            <div>
              <Label>Duration</Label>
              <Select value={years} onValueChange={setYears}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">3 years · 6 semesters</SelectItem>
                  <SelectItem value="4">4 years · 8 semesters</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter><Button onClick={save}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BatchesPanel({ toast }: { toast: ReturnType<typeof useToast>["toast"] }) {
  const [courses, setCourses] = useState<CollegeCourse[]>([]);
  const [batches, setBatches] = useState<AdmissionBatch[]>([]);
  const [years, setYears] = useState<ReferenceValue[]>([]);
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [batchName, setBatchName] = useState("");
  const [yearId, setYearId] = useState("");

  const load = useCallback(async () => {
    const [courseList, batchList, yearList] = await Promise.all([
      collegeService.courses(),
      collegeService.batches(),
      referenceValueService.getByCategory(ReferenceValueCategory.ACADEMIC_YEAR),
    ]);
    setCourses(courseList);
    setBatches(batchList);
    setYears(yearList);
  }, []);

  useEffect(() => {
    load().catch((error) => toast({ title: "Batches", description: collegeErrorMessage(error, "Could not load batches."), variant: "destructive" }));
  }, [load, toast]);

  const yearName = (id: string) => formatAcademicYear(years.find((year) => String(year.id) === String(id))?.name || id);

  const save = async () => {
    try {
      await collegeService.saveBatch({ courseid: courseId, batchname: batchName, admissionacademicyearid: yearId });
      setOpen(false);
      setBatchName("");
      await load();
      toast({ title: "Batch saved", description: "Semesters are mapped onto the terms that already exist." });
    } catch (error) {
      toast({ title: "Batch", description: collegeErrorMessage(error, "Could not save the batch."), variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}>Add batch</Button>
      </div>
      <Card>
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Admission year</TableHead>
                <TableHead>Current semester</TableHead>
                <TableHead>Expected completion</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batches.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-muted-foreground">No admission batches yet.</TableCell></TableRow>
              ) : batches.map((batch) => (
                <TableRow key={batch.id}>
                  <TableCell className="font-medium">{batch.batchname}</TableCell>
                  <TableCell>{batch.coursecode} · {batch.coursename}</TableCell>
                  <TableCell>{yearName(batch.admissionacademicyearid)}</TableCell>
                  <TableCell>{batch.currentsemester || "Not started"}</TableCell>
                  <TableCell>
                    {batch.expectedcompletiondate ? formatShortDate(batch.expectedcompletiondate) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add admission batch</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Course</Label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger><SelectValue placeholder="Choose a course" /></SelectTrigger>
                <SelectContent>
                  {courses.map((course) => (
                    <SelectItem key={course.id} value={course.id}>{course.coursecode} · {course.coursename}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Batch name</Label><Input value={batchName} onChange={(e) => setBatchName(e.target.value)} placeholder="2023" /></div>
            <div>
              <Label>Admission academic year</Label>
              <Select value={yearId} onValueChange={setYearId}>
                <SelectTrigger><SelectValue placeholder="Choose a year" /></SelectTrigger>
                <SelectContent>
                  {years.map((year) => (
                    <SelectItem key={String(year.id)} value={String(year.id)}>{year.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter><Button onClick={save}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function isLastSemester(row: BatchProgress, rows: BatchProgress[]) {
  const last = rows.reduce((max, item) => (
    item.admissionbatchid === row.admissionbatchid ? Math.max(max, item.semesterno) : max
  ), 0);
  return row.semesterno === last && last > 0;
}

function nextProgressRow(row: BatchProgress, rows: BatchProgress[]) {
  return rows.find(
    (item) =>
      item.admissionbatchid === row.admissionbatchid && item.semesterno === row.semesterno + 1
  );
}

function progressStatusLabel(row: BatchProgress, rows: BatchProgress[]) {
  if (isLastSemester(row, rows) && row.status === "completed") return "Complete";
  if (row.status === "completed") return "Completed";
  if (row.status === "active") return "Active";
  if (row.status === "planned") return "Planned";
  return row.status;
}

function ProgressPanel({ toast }: { toast: ReturnType<typeof useToast>["toast"] }) {
  const [rows, setRows] = useState<BatchProgress[]>([]);
  const [teaching, setTeaching] = useState<CollegeTeaching[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [courses, setCourses] = useState<CollegeCourse[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [sectionName, setSectionName] = useState("B");
  const [studentId, setStudentId] = useState("");
  const [classId, setClassId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [teachClassId, setTeachClassId] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmDetails, setConfirmDetails] = useState<PromotionConfirmDetails | null>(null);
  const [pendingPromote, setPendingPromote] = useState<BatchProgress | null>(null);
  const [promoting, setPromoting] = useState(false);
  const [recentKey, setRecentKey] = useState(0);

  const load = useCallback(async () => {
    const [progress, assignments, courseList, termList] = await Promise.all([
      collegeService.progress(),
      collegeService.teaching(),
      collegeService.courses(),
      termService.getAll().catch(() => [] as Term[]),
    ]);
    setRows(progress);
    setTeaching(assignments);
    setCourses(courseList);
    setTerms(termList.filter((t) => t.isActive !== false));
  }, []);

  useEffect(() => {
    load().catch((error) => toast({ title: "Progress", description: collegeErrorMessage(error, "Could not load progress."), variant: "destructive" }));
    studentService.getAll().then(setStudents).catch(() => setStudents([]));
    staffService.getAll().then(setStaff).catch(() => setStaff([]));
  }, [load, toast]);

  useEffect(() => {
    const onFocus = () => {
      termService
        .getAll()
        .then((list) => setTerms(list.filter((t) => t.isActive !== false)))
        .catch(() => undefined);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const activeRows = useMemo(() => rows.filter((row) => row.status === "active"), [rows]);
  const activeClasses = activeRows.flatMap((row) => row.classes.map((cls) => ({ ...cls, batchId: row.admissionbatchid, semesterId: row.coursesemesterid, label: `${row.coursecode} · ${row.batchname} · ${cls.section}` })));

  const subjectsForClass = (id: string) => {
    const row = activeRows.find((item) => item.classes.some((cls) => cls.id === id));
    if (!row) return [];
    const course = courses.find((item) => item.id === row.courseid);
    return course?.semesters.find((semester) => semester.id === row.coursesemesterid)?.subjects ?? [];
  };

  const nextTermMissing = (row: BatchProgress) => {
    if (isLastSemester(row, rows)) return false;
    const next = nextProgressRow(row, rows);
    if (next?.academictermid) return false;
    const currentTerm = terms.find((t) => t.id === row.academictermid);
    const currentStartRaw = currentTerm?.startDate || row.startdate;
    if (!currentStartRaw) return true;
    const currentStart = new Date(currentStartRaw).getTime();
    if (!Number.isFinite(currentStart)) return true;
    const following = terms.some((t) => {
      const start = t.startDate ? new Date(t.startDate).getTime() : NaN;
      return Number.isFinite(start) && start > currentStart;
    });
    return !following;
  };

  const requestPromote = async (row: BatchProgress) => {
    if (nextTermMissing(row)) return;
    const lastSem = isLastSemester(row, rows);
    const next = nextProgressRow(row, rows);
    const fromLabel = `${row.coursecode} · ${row.batchname} · ${row.semestername}`;
    const toLabel = lastSem
      ? "Course complete"
      : next
        ? `${row.coursecode} · ${row.batchname} · ${next.semestername}`
        : "Next semester";
    let studentCount = 0;
    let unpaidFeeCount = 0;
    let unpublishedMarksCount = 0;
    try {
      const [batchPage, series] = await Promise.all([
        collegeService.batchStudents(row.admissionbatchid, "", 1, 100),
        examService.selectSeries().catch(() => []),
      ]);
      const batchStudents = batchPage.students ?? [];
      studentCount = Number(batchPage.totalcount ?? batchStudents.length);
      const classIds = new Set(row.classes.map((c) => c.id));
      const unpublishedSeriesIds = new Set(
        series
          .filter((s) => String(s.status || "").toLowerCase() !== "resultspublished")
          .map((s) => s.id)
      );

      await Promise.all(
        batchStudents.slice(0, 40).map(async (s) => {
          const hasBatchPending = (s.feepending ?? 0) > 0.009;
          const fees = hasBatchPending
            ? []
            : await studentFeeService
                .select({ studentId: s.studentid, listAllYears: true })
                .catch(() => []);
          if (
            hasBatchPending ||
            fees.some(
              (f) =>
                f.status === "unpaid" ||
                f.status === "partial" ||
                f.status === "overdue" ||
                f.totalAmount - f.paidAmount > 0.009
            )
          ) {
            unpaidFeeCount += 1;
          }
          if (unpublishedSeriesIds.size > 0 || classIds.size > 0) {
            const history = await examService.getStudentHistory(s.studentid).catch(() => []);
            if (
              history.some(
                (h) =>
                  !h.published &&
                  (classIds.has(h.classid) || unpublishedSeriesIds.has(h.examseriesid))
              )
            ) {
              unpublishedMarksCount += 1;
            }
          }
        })
      );
    } catch {
      // warnings are best-effort
    }
    setConfirmDetails({
      count: studentCount,
      fromLabel,
      toLabel,
      unpaidFeeCount,
      unpublishedMarksCount,
      modeLabel: lastSem ? "Confirm complete course" : "Confirm semester promotion",
      confirmLabel: lastSem ? "Complete" : "Promote",
      isCollege: true,
    });
    setPendingPromote(row);
    setConfirmOpen(true);
  };

  const promote = async () => {
    if (!pendingPromote) return;
    setPromoting(true);
    try {
      const result = await collegeService.promote(pendingPromote.admissionbatchid, pendingPromote.id);
      toast({ title: "Promotion", description: result.message });
      setConfirmOpen(false);
      setPendingPromote(null);
      setRecentKey((k) => k + 1);
      await load();
    } catch (error) {
      toast({ title: "Promotion", description: collegeErrorMessage(error, "Could not promote the batch."), variant: "destructive" });
    } finally {
      setPromoting(false);
    }
  };

  const sync = async (batchId: string) => {
    try {
      const result = await collegeService.initialize(batchId);
      toast({ title: "Calendar", description: result.message });
      await load();
    } catch (error) {
      toast({ title: "Calendar", description: collegeErrorMessage(error, "Could not map semesters."), variant: "destructive" });
    }
  };

  const addSection = async (progressId: string) => {
    try {
      const result = await collegeService.addSection(progressId, sectionName);
      toast({ title: "Section", description: result.message });
      await load();
    } catch (error) {
      toast({ title: "Section", description: collegeErrorMessage(error, "Could not add the section."), variant: "destructive" });
    }
  };

  const admit = async () => {
    const chosen = activeClasses.find((cls) => cls.id === classId);
    if (!chosen) return;
    try {
      const result = await collegeService.admit(studentId, chosen.batchId, chosen.id);
      toast({ title: "Student", description: result.message });
      setStudentId("");
    } catch (error) {
      toast({ title: "Student", description: collegeErrorMessage(error, "Could not place the student."), variant: "destructive" });
    }
  };

  const assign = async () => {
    try {
      await collegeService.saveTeaching({ staffid: staffId, coursesubjectid: subjectId, classid: teachClassId });
      toast({ title: "Faculty", description: "Teaching assignment saved." });
      await load();
    } catch (error) {
      toast({ title: "Faculty", description: collegeErrorMessage(error, "Could not assign the faculty member."), variant: "destructive" });
    }
  };

  const batches = useMemo(() => {
    const map = new Map<string, BatchProgress>();
    rows.forEach((row) => {
      if (!map.has(row.admissionbatchid)) map.set(row.admissionbatchid, row);
    });
    return Array.from(map.values());
  }, [rows]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Semesters</CardTitle>
          <CardDescription>
            Create two semesters for each academic year under Settings → References → Academic semesters. Semester 1 of a batch starts on the first term of its admission year. Promote moves the whole batch to the next semester and keeps the old section, attendance, and marks. The last semester says Complete.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch</TableHead>
                <TableHead>Semester</TableHead>
                <TableHead>Term</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Sections</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-muted-foreground">Create an admission batch first.</TableCell></TableRow>
              ) : rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.coursecode} · {row.batchname}</TableCell>
                  <TableCell>{row.semestername}</TableCell>
                  <TableCell>{formatYearsInText(row.termname) || "—"} {row.academicyear ? `· ${formatAcademicYear(row.academicyear)}` : ""}</TableCell>
                  <TableCell>{row.startdate && row.enddate ? formatDateRange(row.startdate, row.enddate) : "—"}</TableCell>
                  <TableCell>{progressStatusLabel(row, rows)}</TableCell>
                  <TableCell>{row.classes.map((cls) => cls.section).join(", ") || "—"}</TableCell>
                  <TableCell className="space-y-1 text-right">
                    {row.status === "active" && isLastSemester(row, rows) ? (
                      <Button size="sm" onClick={() => void requestPromote(row)}>
                        Complete
                      </Button>
                    ) : null}
                    {row.status === "active" && !isLastSemester(row, rows) ? (
                      nextTermMissing(row) ? (
                        <div className="inline-flex flex-col items-end gap-1 max-w-[14rem]">
                          <Button size="sm" disabled>
                            Promote
                          </Button>
                          <p className="text-[11px] text-amber-800 text-right leading-snug">
                            Add the next academic term before promoting.{" "}
                            <Link
                              to="/admin/settings?tab=references&ref=terms"
                              className="underline underline-offset-2 font-medium"
                            >
                              Create term
                            </Link>
                          </p>
                        </div>
                      ) : (
                        <Button size="sm" onClick={() => void requestPromote(row)}>
                          Promote
                        </Button>
                      )
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="mt-4 flex flex-wrap gap-2">
            {batches.map((batch) => (
              <Button key={batch.admissionbatchid} variant="outline" size="sm" onClick={() => sync(batch.admissionbatchid)}>
                Map {batch.batchname} to terms
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <RecentPromotionsCard refreshKey={recentKey} isCollege />
      <PromotionConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        details={confirmDetails}
        confirming={promoting}
        onConfirm={() => void promote()}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Add section</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Input value={sectionName} onChange={(e) => setSectionName(e.target.value)} placeholder="B" />
            {activeRows.map((row) => (
              <Button key={row.id} variant="outline" className="w-full" onClick={() => addSection(row.id)}>
                Add to {row.coursecode} {row.batchname} {row.semestername}
              </Button>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Place student</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Select value={studentId} onValueChange={setStudentId}>
              <SelectTrigger><SelectValue placeholder="Student" /></SelectTrigger>
              <SelectContent>
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>{student.fullName || `${student.firstName} ${student.lastName}`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
              <SelectContent>
                {activeClasses.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>{cls.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={admit} disabled={!studentId || !classId}>Admit</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Assign faculty</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger><SelectValue placeholder="Faculty" /></SelectTrigger>
              <SelectContent>
                {staff.map((person) => (
                  <SelectItem key={person.id} value={person.id}>{person.fullName || `${person.firstName} ${person.lastName}`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={teachClassId} onValueChange={setTeachClassId}>
              <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
              <SelectContent>
                {activeClasses.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>{cls.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger><SelectValue placeholder="Subject" /></SelectTrigger>
              <SelectContent>
                {subjectsForClass(teachClassId).map((subject) => (
                  <SelectItem key={subject.id} value={subject.id}>{subject.subjectcode} {subject.subjectname}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={assign} disabled={!staffId || !teachClassId || !subjectId}>Assign</Button>
            <div className="space-y-1 text-sm text-muted-foreground">
              {teaching.map((row) => (
                <div key={row.id}>{row.staffname} · {row.subjectname} · {row.classname}</div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default AdminCollege;
