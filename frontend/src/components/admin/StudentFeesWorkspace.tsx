import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { useToast } from "@/hooks/use-toast";
import { studentFeeService } from "@/services/student-fee.service";
import { classService } from "@/services/class.service";
import { referenceValueService } from "@/services/reference-value.service";
import { termService } from "@/services/term.service";
import type { StudentFeeRecord } from "@/models/student-fee.model";
import { getFeeStatusLabel } from "@/models/fee.model";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueName,
  type ReferenceValue,
} from "@/models/referencevalue.model";
import { academicYearsMatch, formatAcademicYearLabel } from "@/utils/academic-year-match";
import type { Term } from "@/models/term.model";
import type { Class } from "@/models/class.model";
import { formatShortDate } from "@/utils/date";
import { readablePart } from "@/utils/class-label";
import { Plus, RefreshCw, Search } from "lucide-react";
import { CreateStudentFeesDialog } from "@/components/admin/CreateStudentFeesDialog";
import { collegeService, isCollegeInstitution } from "@/services/college.service";
import {
  orgTerms,
  readStoredInstitutionType,
  rememberInstitutionType,
} from "@/utils/org-terminology";
import { FeeDesk } from "@/components/admin/FeeDesk";
import { RecordFeePaymentDialog } from "@/components/admin/RecordFeePaymentDialog";
import { useAdminAcademicYear } from "@/contexts/AdminAcademicYearContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function StudentFeesWorkspace() {
  const { toast } = useToast();
  const { selectedYearId, selectedYearName, ready: yearReady } = useAdminAcademicYear();
  const [loading, setLoading] = useState(true);
  const [classesReady, setClassesReady] = useState(false);
  const [rows, setRows] = useState<StudentFeeRecord[]>([]);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [pendingTotal, setPendingTotal] = useState(0);
  const pageSize = 50;
  const filterYearId = selectedYearId;
  const [filterTermId, setFilterTermId] = useState("all");
  const [filterClassId, setFilterClassId] = useState("all");
  const [academicYears, setAcademicYears] = useState<{ id: string; name: string }[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [allClasses, setAllClasses] = useState<Class[]>([]);
  const [referenceValues, setReferenceValues] = useState<ReferenceValue[]>([]);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [payFeeId, setPayFeeId] = useState("");
  const [isCollege, setIsCollege] = useState<boolean | null>(() => {
    const stored = readStoredInstitutionType();
    return stored ? isCollegeInstitution(stored) : null;
  });
  const termsMap = orgTerms(Boolean(isCollege));

  useEffect(() => {
    let cancelled = false;
    collegeService
      .institution()
      .then((info) => {
        if (cancelled) return;
        const college = Boolean(info.iscollege) || isCollegeInstitution(info.institutiontype);
        rememberInstitutionType(info.institutiontype || (college ? "college" : "school"));
        setIsCollege(college);
      })
      .catch(() => {
        if (!cancelled) setIsCollege((prev) => (prev === null ? false : prev));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMeta = useCallback(async () => {
    const [refs, classes, termList] = await Promise.all([
      referenceValueService.getAll(),
      classService.getAll(),
      termService.getAll(),
    ]);
    setReferenceValues(refs);
    setTerms(termList);
    const years = getReferenceValuesByCategory(refs, ReferenceValueCategory.ACADEMIC_YEAR);
    setAcademicYears(years.map((y) => ({ id: y.id, name: y.name })));
    setAllClasses(classes.filter((c) => c.isActive !== false));
    setClassesReady(true);
  }, []);

  const loadFees = useCallback(async () => {
    setLoading(true);
    try {
      const yearName =
        resolveReferenceValueName(referenceValues, ReferenceValueCategory.ACADEMIC_YEAR, filterYearId) ||
        academicYears.find((y) => y.id === filterYearId)?.name ||
        selectedYearName ||
        filterYearId;
      const list = await studentFeeService.selectPage({
        academicYear: yearName || undefined,
        termId: filterTermId === "all" ? undefined : filterTermId,
        classId: filterClassId === "all" ? undefined : filterClassId,
        search: appliedSearch,
        page,
        pageSize,
      });
      setRows(list.fees);
      setTotalCount(list.totalCount);
      setPendingTotal(list.pendingTotal);
    } catch {
      toast({ title: "Could not load fees", variant: "destructive" });
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [filterYearId, filterTermId, filterClassId, referenceValues, academicYears, selectedYearName, appliedSearch, page, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [filterYearId, filterTermId, filterClassId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (referenceValues.length === 0 || !yearReady) return;
    if (!filterYearId) return;
    void loadFees();
  }, [loadFees, referenceValues.length, yearReady, filterYearId]);

  const termsForYear = useMemo(() => {
    if (!filterYearId) return terms;
    const yearName = academicYears.find((y) => y.id === filterYearId)?.name ?? "";
    return terms.filter(
      (t) => t.academicYear === filterYearId || (yearName && t.academicYear === yearName)
    );
  }, [terms, filterYearId, academicYears]);

  useEffect(() => {
    if (filterTermId === "all") return;
    if (!termsForYear.some((t) => t.id === filterTermId)) setFilterTermId("all");
  }, [termsForYear, filterTermId]);

  const yearSelected = Boolean(filterYearId);

  const classesForYear = useMemo(() => {
    if (!yearSelected) return [];
    return allClasses
      .filter((c) => academicYearsMatch(c.academicYear, filterYearId, referenceValues))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allClasses, filterYearId, referenceValues, yearSelected]);

  const classesForScope = useMemo(() => {
    if (!yearSelected) return [];
    if (filterTermId === "all") return classesForYear;
    return classesForYear.filter((c) => !c.termId || c.termId === filterTermId);
  }, [classesForYear, filterTermId, yearSelected]);

  useEffect(() => {
    if (filterClassId === "all") return;
    if (!classesForScope.some((c) => c.id === filterClassId)) {
      setFilterClassId("all");
    }
  }, [classesForScope, filterClassId]);

  const filtered = rows;

  const totals = { count: totalCount, pending: pendingTotal };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-display font-bold">Student fees</h2>
          <p className="text-sm text-muted-foreground">
            Ledger for <strong className="font-medium text-foreground">{selectedYearName || "—"}</strong> (sidebar).
            Use <strong className="font-medium">Add fee</strong> to create fees for a {termsMap.classSingularLower} or selected students.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => setCreateDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-1" />
            Add fee
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadFees()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <Tabs defaultValue="fees" className="w-full">
        <TabsList className="grid w-full grid-cols-3 lg:w-auto lg:inline-flex">
          <TabsTrigger value="fees">Fees</TabsTrigger>
          <TabsTrigger value="dues">Dues &amp; Reminders</TabsTrigger>
          <TabsTrigger value="setup">Setup</TabsTrigger>
        </TabsList>

        <TabsContent value="fees" className="space-y-4">
          <Card className="border-border/50 shadow-sm">
            <CardContent className="pt-6 pb-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
                <div className="space-y-2 md:col-span-12 lg:col-span-5">
                  <Label htmlFor="fees-search" className="text-xs font-medium text-muted-foreground">
                    Search
                  </Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="fees-search"
                      className="h-9 pl-10"
                      placeholder={`Student, title, or ${termsMap.classSingularLower}…`}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2 md:col-span-4 lg:col-span-3">
                  <Label className="text-xs font-medium text-muted-foreground">Term</Label>
                  <Select value={filterTermId} onValueChange={setFilterTermId}>
                    <SelectTrigger className="h-9 w-full">
                      <SelectValue placeholder="All terms" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All terms</SelectItem>
                      {termsForYear.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 md:col-span-4 lg:col-span-3">
                  <Label className="text-xs font-medium text-muted-foreground">
                    {isCollege === null ? "…" : termsMap.classNoun}
                  </Label>
                  <Select
                    value={filterClassId}
                    onValueChange={setFilterClassId}
                    disabled={!yearSelected || isCollege === null}
                  >
                    <SelectTrigger className="h-9 w-full">
                      <SelectValue
                        placeholder={
                          yearSelected
                            ? !classesReady
                              ? `Loading ${termsMap.classesLower}…`
                              : classesForScope.length
                              ? termsMap.allClasses
                              : `No ${termsMap.classesLower} for this year`
                            : "Select academic year"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {filterTermId === "all"
                          ? termsMap.allClassesInYear
                          : `All ${termsMap.classesLower} in this term`}
                      </SelectItem>
                      {classesForScope.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                          {readablePart(c.section) ? ` · ${readablePart(c.section)}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {yearSelected && classesReady ? (
                    <p className="text-[11px] text-muted-foreground">
                      {classesForScope.length} {classesForScope.length === 1 ? termsMap.classSingularLower : termsMap.classesLower}
                      {filterTermId !== "all" ? " for this term" : " in this academic year"}
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Pick an academic year to list {termsMap.classesLower}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <p className="text-xs text-muted-foreground">
            {loading || !classesReady ? (
              "Loading fees…"
            ) : (
              <>
                {totals.count} record{totals.count === 1 ? "" : "s"} · pending total approx.{" "}
                <strong className="text-foreground">{totals.pending.toFixed(2)}</strong> (mixed currencies not split)
              </>
            )}
          </p>

          <Card className="border-border/50 shadow-lg overflow-hidden">
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>{termsMap.classNoun}</TableHead>
                <TableHead>Year / Term</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Due</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-6">
                    <div className="space-y-2">
                      <div className="h-8 animate-pulse rounded bg-muted" />
                      <div className="h-8 animate-pulse rounded bg-muted" />
                      <div className="h-8 animate-pulse rounded bg-muted" />
                    </div>
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-10 text-muted-foreground text-sm">
                    No fee records for these filters.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-sm font-medium">{row.studentName || row.studentId}</TableCell>
                    <TableCell className="text-sm">{row.className || "—"}</TableCell>
                    <TableCell className="text-sm">
                      {formatAcademicYearLabel(row.academicYear, referenceValues)}
                      {row.termName ? ` · ${row.termName}` : row.termId ? ` · ${row.termId}` : ""}
                    </TableCell>
                    <TableCell className="text-sm">{row.title}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {row.currency} {row.totalAmount.toFixed(2)}
                    </TableCell>
                    <TableCell className="text-sm">{row.paidAmount.toFixed(2)}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {row.currency} {Math.max(0, row.totalAmount - row.paidAmount).toFixed(2)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-xs">
                        {getFeeStatusLabel(row.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {row.dueDate ? formatShortDate(row.dueDate) : "—"}
                    </TableCell>
                    <TableCell>
                      {row.status !== "paid" && row.status !== "waived" ? (
                        <Button type="button" size="sm" variant="outline" onClick={() => setPayFeeId(row.id)}>Record payment</Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
            </Table>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="text-sm text-muted-foreground">
                {loading ? "Loading fees…" : totalCount === 0 ? "No fee rows" : `Page ${page} of ${Math.max(1, Math.ceil(totalCount / pageSize))}`}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={loading || page * pageSize >= totalCount} onClick={() => setPage((current) => current + 1)}>
                  Next
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
        </TabsContent>

        <TabsContent value="dues" className="space-y-4">
          <FeeDesk classes={classesForScope} yearId={filterYearId} onPaymentRecorded={() => void loadFees()} />
        </TabsContent>

        <TabsContent value="setup" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Fee plans &amp; concessions</CardTitle>
              <CardDescription>
                Use <strong className="font-medium">Add fee</strong> above to create fee plans or one-off fees. Concessions (sibling discounts, scholarships) are entered before assigning a plan.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Fee setup is managed via the <strong className="font-medium">Add fee</strong> button. Advanced configuration will be added in a future update.
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <RecordFeePaymentDialog
        feeId={payFeeId}
        summary={(() => {
          const row = rows.find((item) => item.id === payFeeId);
          return row
            ? { studentName: row.studentName || "Student", title: row.title, balance: row.totalAmount - row.paidAmount }
            : undefined;
        })()}
        open={!!payFeeId}
        onOpenChange={(open) => !open && setPayFeeId("")}
        onSaved={() => void loadFees()}
      />
      <CreateStudentFeesDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onCreated={() => void loadFees()}
        academicYears={academicYears}
        terms={terms}
        allClasses={allClasses}
        referenceValues={referenceValues}
        initialYearId={filterYearId}
        initialTermId={filterTermId}
        initialClassId={filterClassId}
      />
    </div>
  );
}
