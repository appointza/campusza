import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { collegeService, isCollegeInstitution } from "@/services/college.service";
import { studentFeeService } from "@/services/student-fee.service";
import { feeBillingService } from "@/services/fee-billing.service";
import { studentService } from "@/services/student.service";
import { classConfigurationService } from "@/services/class-configuration.service";
import { describeApiError } from "@/utils/api-error";
import {
  ReferenceValueCategory,
  resolveReferenceValueName,
  type ReferenceValue,
} from "@/models/referencevalue.model";
import { academicYearsMatch } from "@/utils/academic-year-match";
import { cn } from "@/lib/utils";
import { readablePart } from "@/utils/class-label";
import { orgTerms } from "@/utils/org-terminology";
import type { Term } from "@/models/term.model";
import type { Class } from "@/models/class.model";
import type { Student } from "@/models/student.model";

const OPTIONAL = "__none__";

const FEE_HEADS = [
  { id: "tuition", label: "Tuition" },
  { id: "transport", label: "Transport" },
  { id: "admission", label: "Admission" },
  { id: "exam", label: "Exam" },
  { id: "other", label: "Other" },
] as const;

type FeeScheduleFrequency = "one_time" | "monthly" | "quarterly" | "term" | "yearly";

type CreateStudentFeesDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
  academicYears: Array<{ id: string; name: string }>;
  terms: Term[];
  allClasses: Class[];
  referenceValues: ReferenceValue[];
  /** Prefill from list filters when opening */
  initialYearId?: string;
  initialTermId?: string;
  initialClassId?: string;
};

function resolveClasses(
  allClasses: Class[],
  yearId: string,
  termId: string,
  classId: string,
  referenceValues: ReferenceValue[],
  shareClassesAcrossTerms: boolean
): Class[] {
  if (!yearId) return [];
  if (classId && classId !== OPTIONAL) {
    const c = allClasses.find((x) => x.id === classId);
    if (!c || !academicYearsMatch(c.academicYear, yearId, referenceValues)) return [];
    if (!shareClassesAcrossTerms && termId && termId !== OPTIONAL && c.termId && c.termId !== termId) return [];
    return [c];
  }
  let list = allClasses.filter((c) => academicYearsMatch(c.academicYear, yearId, referenceValues));
  if (!shareClassesAcrossTerms && termId && termId !== OPTIONAL) {
    list = list.filter((c) => !c.termId || c.termId === termId);
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export function CreateStudentFeesDialog({
  open,
  onOpenChange,
  onCreated,
  academicYears,
  terms,
  allClasses,
  referenceValues,
  initialYearId,
  initialTermId,
  initialClassId,
}: CreateStudentFeesDialogProps) {
  const { toast } = useToast();
  const [creating, setCreating] = useState(false);
  const [shareClassesAcrossTerms, setShareClassesAcrossTerms] = useState(true);
  const [isCollege, setIsCollege] = useState(false);
  const feeTerms = orgTerms(isCollege);
  const [feeTargetType, setFeeTargetType] = useState<"class" | "individual">("class");
  const [formYearId, setFormYearId] = useState("");
  const [formTermId, setFormTermId] = useState(OPTIONAL);
  const [formClassId, setFormClassId] = useState(OPTIONAL);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [classStudents, setClassStudents] = useState<Student[]>([]);
  const [feeHead, setFeeHead] = useState("tuition");
  const [frequency, setFrequency] = useState<FeeScheduleFrequency>("one_time");
  const [lateFee, setLateFee] = useState("");
  const [draft, setDraft] = useState({
    title: "",
    totalAmount: "",
    currency: "INR",
    dueDate: "",
    paidAmount: "",
    notes: "",
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    collegeService
      .institution()
      .then((info) => {
        if (!cancelled) {
          const college = Boolean(info.iscollege) || isCollegeInstitution(info.institutiontype);
          setIsCollege(college);
          setShareClassesAcrossTerms(!college);
        }
      })
      .catch(() => {
        if (!cancelled) setShareClassesAcrossTerms(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const year =
      initialYearId && initialYearId !== "all"
        ? initialYearId
        : academicYears[0]?.id ?? "";
    setFormYearId(year);
    setFormTermId(initialTermId && initialTermId !== "all" ? initialTermId : OPTIONAL);
    setFormClassId(initialClassId && initialClassId !== "all" ? initialClassId : OPTIONAL);
    setSelectedStudentIds([]);
    setFeeTargetType("class");
    setFeeHead("tuition");
    setFrequency("one_time");
    setLateFee("");
    setDraft({
      title: "",
      totalAmount: "",
      currency: "INR",
      dueDate: "",
      paidAmount: "",
      notes: "",
    });
  }, [open, initialYearId, initialTermId, initialClassId, academicYears]);

  const yearName = useMemo(() => {
    if (!formYearId) return "";
    return (
      resolveReferenceValueName(referenceValues, ReferenceValueCategory.ACADEMIC_YEAR, formYearId) ||
      academicYears.find((y) => y.id === formYearId)?.name ||
      formYearId
    );
  }, [formYearId, referenceValues, academicYears]);

  const termsForYear = useMemo(() => {
    if (!formYearId) return [];
    const yName = academicYears.find((y) => y.id === formYearId)?.name ?? "";
    return terms.filter(
      (t) => t.academicYear === formYearId || (yName && t.academicYear === yName)
    );
  }, [terms, formYearId, academicYears]);

  useEffect(() => {
    if (formTermId === OPTIONAL) return;
    if (!termsForYear.some((t) => t.id === formTermId)) setFormTermId(OPTIONAL);
  }, [termsForYear, formTermId]);

  const classesForForm = useMemo(
    () => resolveClasses(allClasses, formYearId, formTermId, formClassId, referenceValues, shareClassesAcrossTerms),
    [allClasses, formYearId, formTermId, formClassId, referenceValues, shareClassesAcrossTerms]
  );

  const classPickerOptions = useMemo(
    () =>
      resolveClasses(allClasses, formYearId, formTermId, OPTIONAL, referenceValues, shareClassesAcrossTerms),
    [allClasses, formYearId, formTermId, referenceValues, shareClassesAcrossTerms]
  );

  useEffect(() => {
    if (formClassId === OPTIONAL) {
      setClassStudents([]);
      setSelectedStudentIds([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const list = await studentService.getByClass(formClassId);
        if (!cancelled) {
          setClassStudents(list);
          const validIds = new Set(list.map((s) => s.id));
          setSelectedStudentIds((prev) => prev.filter((id) => validIds.has(id)));
        }
      } catch {
        if (!cancelled) setClassStudents([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [formClassId]);

  const scopeSummary = useMemo(() => {
    if (!formYearId) return "Academic year is required.";
    const parts: string[] = [yearName];
    if (formTermId !== OPTIONAL) {
      parts.push(terms.find((t) => t.id === formTermId)?.name ?? "term");
    }
    if (formClassId !== OPTIONAL) {
      const c = allClasses.find((x) => x.id === formClassId);
      parts.push(c?.name ?? "class");
    } else {
      parts.push(`${classesForForm.length} ${feeTerms.classOrClasses}`);
    }
    if (feeTargetType === "individual") {
      parts.push(
        selectedStudentIds.length > 0
          ? `${selectedStudentIds.length} student${selectedStudentIds.length === 1 ? "" : "s"} selected`
          : "select students below"
      );
    } else if (frequency !== "one_time") {
      parts.push(`${frequency} fee plan for ${feeTerms.classSingularLower}`);
    } else {
      parts.push("all enrolled students in scope");
    }
    return parts.join(" · ");
  }, [
    formYearId,
    yearName,
    formTermId,
    formClassId,
    selectedStudentIds.length,
    feeTargetType,
    frequency,
    terms,
    allClasses,
    classesForForm.length,
    feeTerms.classOrClasses,
    feeTerms.classSingularLower,
  ]);

  const termForClass = (cls: Class) => {
    if (formTermId !== OPTIONAL) {
      const termName = terms.find((t) => t.id === formTermId)?.name ?? "";
      return { termId: formTermId, termName };
    }
    const termName = terms.find((t) => t.id === cls.termId)?.name ?? "";
    return { termId: cls.termId ?? "", termName };
  };

  const loadTemplate = async () => {
    const cls =
      formClassId !== OPTIONAL
        ? allClasses.find((c) => c.id === formClassId)
        : classesForForm[0];
    if (!cls) {
      toast({
        title: "Pick a class",
        description: "Select a class to load its fee template, or choose only year.",
        variant: "destructive",
      });
      return;
    }
    const { termId } = termForClass(cls);
    const configs = await classConfigurationService.getFeeConfigs({
      classId: cls.id,
      grade: cls.grade,
      termId: termId || undefined,
    });
    const config = configs.find((c) => c.isActive && (!termId || !c.termId || c.termId === termId));
    if (!config) {
      toast({
        title: "No template",
        description: `Add fee config under ${feeTerms.classNoun} config for this ${feeTerms.classSingularLower}/term.`,
        variant: "destructive",
      });
      return;
    }
    const termLabel = terms.find((t) => t.id === termId)?.name ?? "";
    setDraft((d) => ({
      ...d,
      title: `${termLabel ? `${termLabel} · ` : ""}${cls.name} fee`.trim(),
      totalAmount: String(config.totalAmount),
      currency: config.currency || "INR",
      dueDate: config.dueDate ? config.dueDate.split("T")[0] : d.dueDate,
    }));
    toast({ title: "Template loaded" });
  };

  const handleSubmit = async () => {
    if (!formYearId) {
      toast({ title: "Academic year is required", variant: "destructive" });
      return;
    }
    const total = Number(draft.totalAmount);
    if (!draft.title.trim() || Number.isNaN(total) || total <= 0) {
      toast({ title: "Title and valid amount required", variant: "destructive" });
      return;
    }
    if (feeTargetType === "individual") {
      if (formClassId === OPTIONAL) {
        toast({ title: `Select a ${feeTerms.classSingularLower} for the students`, variant: "destructive" });
        return;
      }
      if (selectedStudentIds.length === 0) {
        toast({
          title: "Select at least one student",
          description: "Choose one or more students for this one-off fee.",
          variant: "destructive",
        });
        return;
      }
      const cls = allClasses.find((c) => c.id === formClassId);
      if (!cls) return;
      const { termId, termName } = termForClass(cls);
      setCreating(true);
      try {
        let count = 0;
        for (const sid of selectedStudentIds) {
          const student = classStudents.find((s) => s.id === sid);
          if (!student) continue;
          await studentFeeService.save({
            studentId: sid,
            studentName: student.fullName || `${student.firstName} ${student.lastName}`.trim() || "",
            title: draft.title.trim(),
            academicYear: yearName,
            termId,
            termName,
            classId: cls.id,
            className: cls.name,
            currency: draft.currency || "INR",
            totalAmount: total,
            paidAmount: Number(draft.paidAmount) || 0,
            dueDate: draft.dueDate || undefined,
            notes: draft.notes,
            source: "manual",
          });
          count += 1;
        }
        toast({
          title: count === 1 ? "Fee record created" : `${count} fee records created`,
          description: `Added "${draft.title.trim()}" for ${count} selected student${count === 1 ? "" : "s"}.`,
        });
        onOpenChange(false);
        onCreated();
      } catch (error) {
        toast({
          title: "Could not create fee",
          description: describeApiError(error, "Please try again."),
          variant: "destructive",
        });
      } finally {
        setCreating(false);
      }
      return;
    }

    if (frequency !== "one_time") {
      if (formClassId === OPTIONAL) {
        toast({
          title: `Select a ${feeTerms.classSingularLower}`,
          description: `Recurring fee plans apply to a single ${feeTerms.classSingularLower}.`,
          variant: "destructive",
        });
        return;
      }
      if (!draft.dueDate) {
        toast({
          title: "First due date is required",
          description: "Pick when the first instalment is due.",
          variant: "destructive",
        });
        return;
      }
      setCreating(true);
      try {
        const planId = await feeBillingService.savePlan({
          academicyear: yearName,
          classid: formClassId,
          feehead: feeHead,
          title: draft.title.trim(),
          amount: total,
          frequency,
          latefee: Number(lateFee) || 0,
          instalments: [{ duedate: draft.dueDate, amount: 0 }],
        });
        const assignedCount = await feeBillingService.assignPlan(planId);
        toast({
          title: "Fee plan assigned",
          description: `${assignedCount} instalment row${assignedCount === 1 ? "" : "s"} created.`,
        });
        onOpenChange(false);
        onCreated();
      } catch (error) {
        toast({
          title: "Could not create fee plan",
          description: describeApiError(error, "Please check the class students and try again."),
          variant: "destructive",
        });
      } finally {
        setCreating(false);
      }
      return;
    }

    const targets = classesForForm;
    if (targets.length === 0) {
      toast({ title: "No classes match this scope", variant: "destructive" });
      return;
    }

    setCreating(true);
    try {
      let created = 0;
      let skipped = 0;
      for (const cls of targets) {
        const { termId, termName } = termForClass(cls);
        const result = await studentFeeService.generateForClass({
          classId: cls.id,
          academicYear: yearName,
          termId,
          termName,
          title: draft.title.trim(),
          totalAmount: total,
          currency: draft.currency || "INR",
          dueDate: draft.dueDate || undefined,
          notes: draft.notes || undefined,
        });
        created += result.createdCount;
        skipped += result.skippedCount;
      }
      toast({
        title: "Fees created",
        description: `${created} created across ${targets.length} ${feeTerms.classOrClasses}; ${skipped} skipped.`,
      });
      onOpenChange(false);
      onCreated();
    } catch (error) {
      toast({
        title: "Could not create fees",
        description: describeApiError(error, "Please try again."),
        variant: "destructive",
      });
    } finally {
      setCreating(false);
    }
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">Add fee</DialogTitle>
          <DialogDescription>
            {feeTargetType === "class"
              ? `Create fees or a scheduled fee plan for a whole ${feeTerms.classSingularLower} in one step.`
              : "Create a one-off fee for one or more selected students."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid grid-cols-2 gap-1 p-1 bg-muted/60 rounded-lg border text-sm">
            <button
              type="button"
              className={cn(
                "py-1.5 px-3 rounded-md font-medium text-xs sm:text-sm transition-colors text-center",
                feeTargetType === "class"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
              onClick={() => {
                setFeeTargetType("class");
                setSelectedStudentIds([]);
              }}
            >
              Whole {feeTerms.classSingularLower} (fee plan)
            </button>
            <button
              type="button"
              className={cn(
                "py-1.5 px-3 rounded-md font-medium text-xs sm:text-sm transition-colors text-center",
                feeTargetType === "individual"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
              onClick={() => {
                setFeeTargetType("individual");
                setFrequency("one_time");
                if (formClassId === OPTIONAL && classPickerOptions.length > 0) {
                  setFormClassId(classPickerOptions[0].id);
                }
              }}
            >
              One-off for selected students
            </button>
          </div>

          <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Scope: </span>
            {scopeSummary}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>
                Academic year <span className="text-destructive">*</span>
              </Label>
              <Select value={formYearId} onValueChange={setFormYearId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Select year" />
                </SelectTrigger>
                <SelectContent>
                  {academicYears.map((y) => (
                    <SelectItem key={y.id} value={y.id}>
                      {y.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Term (optional)</Label>
              <Select value={formTermId} onValueChange={setFormTermId} disabled={!formYearId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Any term" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={OPTIONAL}>Any term</SelectItem>
                  {termsForYear.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>
                {feeTerms.classNoun}{" "}
                {feeTargetType === "individual" || frequency !== "one_time" ? (
                  <span className="text-destructive">*</span>
                ) : (
                  "(optional)"
                )}
              </Label>
              <Select
                value={formClassId}
                onValueChange={(v) => {
                  setFormClassId(v);
                  setSelectedStudentIds([]);
                }}
                disabled={!formYearId}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder={feeTerms.allClasses} />
                </SelectTrigger>
                <SelectContent>
                  {feeTargetType === "class" && frequency === "one_time" ? (
                    <SelectItem value={OPTIONAL}>All {feeTerms.classesLower} in scope</SelectItem>
                  ) : null}
                  {classPickerOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {readablePart(c.section) ? ` · ${readablePart(c.section)}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {feeTargetType === "class" ? (
              <div className="space-y-2 sm:col-span-2">
                <Label>Schedule / frequency</Label>
                <Select
                  value={frequency}
                  onValueChange={(val) => {
                    const next = val as FeeScheduleFrequency;
                    setFrequency(next);
                    if (next !== "one_time" && formClassId === OPTIONAL && classPickerOptions.length > 0) {
                      setFormClassId(classPickerOptions[0].id);
                    }
                  }}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="one_time">One-time fee (single row per student)</SelectItem>
                    <SelectItem value="monthly">Monthly fee plan (12 instalments)</SelectItem>
                    <SelectItem value="quarterly">Every 3 months fee plan (4 instalments)</SelectItem>
                    <SelectItem value="term">Once a term fee plan</SelectItem>
                    <SelectItem value="yearly">Once a year fee plan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {feeTargetType === "individual" ? (
              <div className="space-y-2 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <Label>
                    Students <span className="text-destructive">*</span>
                  </Label>
                  {classStudents.length > 0 ? (
                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => setSelectedStudentIds(classStudents.map((s) => s.id))}
                      >
                        Select all
                      </button>
                      {selectedStudentIds.length > 0 ? (
                        <button
                          type="button"
                          className="text-muted-foreground hover:underline"
                          onClick={() => setSelectedStudentIds([])}
                        >
                          Clear ({selectedStudentIds.length})
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                {formClassId === OPTIONAL ? (
                  <p className="text-xs text-muted-foreground rounded-md border px-3 py-2">
                    Select a {feeTerms.classSingularLower} first to list students.
                  </p>
                ) : classStudents.length === 0 ? (
                  <p className="text-xs text-muted-foreground rounded-md border px-3 py-2">
                    No students in this {feeTerms.classSingularLower}.
                  </p>
                ) : (
                  <div className="max-h-40 overflow-y-auto rounded-md border divide-y">
                    {classStudents.map((s) => {
                      const checked = selectedStudentIds.includes(s.id);
                      const label = s.fullName || `${s.firstName} ${s.lastName}`.trim();
                      return (
                        <label
                          key={s.id}
                          className="flex items-center gap-2.5 px-3 py-2 text-sm cursor-pointer hover:bg-muted/40"
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-input accent-primary"
                            checked={checked}
                            onChange={() => toggleStudent(s.id)}
                          />
                          <span className="flex-1 truncate">{label}</span>
                          {s.studentId ? (
                            <span className="text-xs text-muted-foreground">{s.studentId}</span>
                          ) : null}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 border-t pt-4">
            {feeTargetType === "class" && frequency !== "one_time" ? (
              <div className="space-y-2">
                <Label>Fee head</Label>
                <Select value={feeHead} onValueChange={setFeeHead}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FEE_HEADS.map((h) => (
                      <SelectItem key={h.id} value={h.id}>
                        {h.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className={cn("space-y-2", feeTargetType === "class" && frequency !== "one_time" ? "" : "sm:col-span-2")}>
              <Label>
                Title <span className="text-destructive">*</span>
              </Label>
              <Input
                className="h-9"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g. Annual tuition"
              />
            </div>
            <div className="space-y-2">
              <Label>
                Amount <span className="text-destructive">*</span>
              </Label>
              <Input
                className="h-9"
                type="number"
                min={0}
                step="0.01"
                value={draft.totalAmount}
                onChange={(e) => setDraft({ ...draft, totalAmount: e.target.value })}
              />
            </div>
            {feeTargetType === "class" && frequency !== "one_time" ? (
              <div className="space-y-2">
                <Label>Late fee (optional)</Label>
                <Input
                  className="h-9"
                  type="number"
                  min={0}
                  step="0.01"
                  value={lateFee}
                  onChange={(e) => setLateFee(e.target.value)}
                  placeholder="0"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Currency</Label>
                <Input
                  className="h-9"
                  value={draft.currency}
                  onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
                />
              </div>
            )}
            {feeTargetType === "individual" && selectedStudentIds.length === 1 ? (
              <div className="space-y-2">
                <Label>Paid so far</Label>
                <Input
                  className="h-9"
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.paidAmount}
                  onChange={(e) => setDraft({ ...draft, paidAmount: e.target.value })}
                />
              </div>
            ) : null}
            <div className="space-y-2">
              <Label>
                {feeTargetType === "class" && frequency !== "one_time" ? "First due date *" : "Due date"}
              </Label>
              <Input
                className="h-9"
                type="date"
                value={draft.dueDate}
                onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
              />
            </div>
            {feeTargetType === "class" && frequency === "one_time" || feeTargetType === "individual" ? (
              <div className="space-y-2 sm:col-span-2">
                <Label>Notes</Label>
                <Input
                  className="h-9"
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground sm:col-span-2">
                Saves the fee plan and assigns it to the {feeTerms.classSingularLower}. Any student concessions saved below apply automatically.
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={creating}>
            Cancel
          </Button>
          {frequency === "one_time" ? (
            <Button type="button" variant="secondary" onClick={() => void loadTemplate()} disabled={creating}>
              {feeTerms.loadFromClassConfig}
            </Button>
          ) : null}
          <Button type="button" onClick={() => void handleSubmit()} disabled={creating || !formYearId}>
            {creating ? "Adding…" : feeTargetType === "class" && frequency !== "one_time" ? "Save & assign plan" : "Add fee"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
