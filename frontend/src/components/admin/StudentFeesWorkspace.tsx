import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Archive, Plus, RefreshCw, Search } from "lucide-react";
import { CreateStudentFeesDialog } from "@/components/admin/CreateStudentFeesDialog";

export function StudentFeesWorkspace() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<StudentFeeRecord[]>([]);
  const [search, setSearch] = useState("");
  const [filterYearId, setFilterYearId] = useState("all");
  const [filterTermId, setFilterTermId] = useState("all");
  const [filterClassId, setFilterClassId] = useState("all");
  const [academicYears, setAcademicYears] = useState<{ id: string; name: string }[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [allClasses, setAllClasses] = useState<Class[]>([]);
  const [referenceValues, setReferenceValues] = useState<ReferenceValue[]>([]);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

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
  }, []);

  const loadFees = useCallback(async () => {
    setLoading(true);
    try {
      const yearName =
        filterYearId === "all"
          ? ""
          : resolveReferenceValueName(referenceValues, ReferenceValueCategory.ACADEMIC_YEAR, filterYearId) ||
            academicYears.find((y) => y.id === filterYearId)?.name ||
            filterYearId;
      const list = await studentFeeService.select({
        academicYear: filterYearId === "all" ? undefined : yearName,
        termId: filterTermId === "all" ? undefined : filterTermId,
        classId: filterClassId === "all" ? undefined : filterClassId,
      });
      setRows(list);
    } catch {
      toast({ title: "Could not load fees", variant: "destructive" });
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [filterYearId, filterTermId, filterClassId, referenceValues, academicYears, toast]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (referenceValues.length === 0) return;
    void loadFees();
  }, [loadFees, referenceValues.length]);

  const termsForYear = useMemo(() => {
    if (filterYearId === "all") return terms;
    const yearName = academicYears.find((y) => y.id === filterYearId)?.name ?? "";
    return terms.filter(
      (t) => t.academicYear === filterYearId || (yearName && t.academicYear === yearName)
    );
  }, [terms, filterYearId, academicYears]);

  useEffect(() => {
    if (filterTermId === "all") return;
    if (!termsForYear.some((t) => t.id === filterTermId)) setFilterTermId("all");
  }, [termsForYear, filterTermId]);

  const yearSelected = filterYearId !== "all";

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const hay = [
        r.studentName,
        r.title,
        r.className,
        r.academicYear,
        r.termName,
        r.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rows, search]);

  const totals = useMemo(() => {
    let pending = 0;
    filtered.forEach((r) => {
      pending += Math.max(0, r.totalAmount - r.paidAmount);
    });
    return { count: filtered.length, pending };
  }, [filtered]);

  const handleDeactivate = async (id: string) => {
    try {
      await studentFeeService.deactivate(id);
      toast({ title: "Fee archived" });
      await loadFees();
    } catch {
      toast({ title: "Archive failed", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-display font-bold">Student fees</h2>
          <p className="text-sm text-muted-foreground">
            Ledger by academic year and term. Use <strong className="font-medium">Create fees</strong> to add
            records (year required; term and class optional).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => setCreateDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-1" />
            Create fees
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadFees()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <Card className="border-border/50 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-display">Filters</CardTitle>
          <CardDescription>Scope the ledger list (separate from the create dialog).</CardDescription>
        </CardHeader>
        <CardContent className="pt-0 pb-6">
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
                  placeholder="Student, title, or class…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2 md:col-span-4 lg:col-span-2">
              <Label className="text-xs font-medium text-muted-foreground">Academic year</Label>
              <Select value={filterYearId} onValueChange={setFilterYearId}>
                <SelectTrigger className="h-9 w-full">
                  <SelectValue placeholder="All years" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All years</SelectItem>
                  {academicYears.map((y) => (
                    <SelectItem key={y.id} value={y.id}>
                      {y.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 md:col-span-4 lg:col-span-2">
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
              <Label className="text-xs font-medium text-muted-foreground">Class</Label>
              <Select
                value={filterClassId}
                onValueChange={setFilterClassId}
                disabled={!yearSelected}
              >
                <SelectTrigger className="h-9 w-full">
                  <SelectValue
                    placeholder={
                      yearSelected
                        ? classesForScope.length
                          ? "All classes"
                          : "No classes for this year"
                        : "Select academic year"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {filterTermId === "all"
                      ? "All classes in this year"
                      : "All classes in this term"}
                  </SelectItem>
                  {classesForScope.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {c.section ? ` · ${c.section}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {yearSelected ? (
                <p className="text-[11px] text-muted-foreground">
                  {classesForScope.length} class{classesForScope.length === 1 ? "" : "es"}
                  {filterTermId !== "all" ? " for this term" : " in this academic year"}
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">Pick an academic year to list classes</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        {totals.count} record{totals.count === 1 ? "" : "s"} · pending total approx.{" "}
        <strong className="text-foreground">{totals.pending.toFixed(2)}</strong> (mixed currencies not split)
      </p>

      <Card className="border-border/50 shadow-lg overflow-hidden">
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Year / Term</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Due</TableHead>
                <TableHead className="text-right"> </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-10 text-muted-foreground text-sm">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-10 text-muted-foreground text-sm">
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
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-xs">
                        {getFeeStatusLabel(row.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {row.dueDate ? formatShortDate(row.dueDate) : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground"
                        onClick={() => void handleDeactivate(row.id)}
                        title="Archive"
                      >
                        <Archive className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
