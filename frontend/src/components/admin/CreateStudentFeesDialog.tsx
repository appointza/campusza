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
import { studentService } from "@/services/student.service";
import { classConfigurationService } from "@/services/class-configuration.service";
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
  const [formStudentId, setFormStudentId] = useState(OPTIONAL);
  const [classStudents, setClassStudents] = useState<Student[]>([]);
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
    setFormStudentId(OPTIONAL);
    setFeeTargetType("class");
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
      setFormStudentId(OPTIONAL);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const list = await studentService.getByClass(formClassId);
        if (!cancelled) {
          setClassStudents(list);
          if (formStudentId !== OPTIONAL && !list.some((s) => s.id === formStudentId)) {
            setFormStudentId(OPTIONAL);
          }
        }
      } catch {
        if (!cancelled) setClassStudents([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [formClassId, formStudentId]);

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
      const student = classStudents.find((s) => s.id === formStudentId);
      parts.push(student ? (student.fullName || student.firstName) : "one student (select below)");
    } else {
      parts.push("all enrolled students in scope");
    }
    return parts.join(" · ");
  }, [
    formYearId,
    yearName,
    formTermId,
    formClassId,
    formStudentId,
    feeTargetType,
    classStudents,
    terms,
    allClasses,
    classesForForm.length,
    feeTerms.classOrClasses,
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
    if (!draft.title.trim() || Number.isNaN(total) || total < 0) {
      toast({ title: "Title and valid amount required", variant: "destructive" });
      return;
    }
    if (feeTargetType === "individual") {
      if (formClassId === OPTIONAL) {
        toast({ title: `Select a ${feeTerms.classSingularLower} for the student`, variant: "destructive" });
        return;
      }
      if (formStudentId === OPTIONAL) {
        toast({ title: "Select a student", description: "Choose a student for this one-off fee.", variant: "destructive" });
        return;
      }
    }
    const targets = classesForForm;
    if (formStudentId !== OPTIONAL) {
      if (formClassId === OPTIONAL) {
        toast({ title: "Select a class for the student", variant: "destructive" });
        return;
      }
      const cls = allClasses.find((c) => c.id === formClassId);
      const student = classStudents.find((s) => s.id === formStudentId);
      if (!cls || !student) return;
      const { termId, termName } = termForClass(cls);
      setCreating(true);
      try {
        await studentFeeService.save({
          studentId: formStudentId,
          studentName: student.fullName || student.firstName || "",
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
        toast({ title: "Fee record created" });
        onOpenChange(false);
        onCreated();
      } catch {
        toast({ title: "Could not create fee", variant: "destructive" });
      } finally {
        setCreating(false);
      }
      return;
    }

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
    } catch {
      toast({ title: "Could not create fees", variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">Add fee</DialogTitle>
          <DialogDescription>
            {feeTargetType === "class"
              ? `Generate fee ledger rows for an entire ${feeTerms.classSingularLower} or all ${feeTerms.classesLower} in the academic year.`
              : "Create a one-off fee ledger row for an individual student."}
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
                setFormStudentId(OPTIONAL);
              }}
            >
              For a whole {feeTerms.classSingularLower}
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
                if (formClassId === OPTIONAL && classPickerOptions.length > 0) {
                  setFormClassId(classPickerOptions[0].id);
                }
              }}
            >
              One-off student fee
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
              <Label>{feeTerms.classNoun} {feeTargetType === "individual" ? <span className="text-destructive">*</span> : "(optional)"}</Label>
              <Select
                value={formClassId}
                onValueChange={(v) => {
                  setFormClassId(v);
                  setFormStudentId(OPTIONAL);
                }}
                disabled={!formYearId}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder={feeTerms.allClasses} />
                </SelectTrigger>
                <SelectContent>
                  {feeTargetType === "class" ? (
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
            {feeTargetType === "individual" ? (
              <div className="space-y-2 sm:col-span-2">
                <Label>Student <span className="text-destructive">*</span></Label>
                <Select
                  value={formStudentId}
                  onValueChange={setFormStudentId}
                  disabled={formClassId === OPTIONAL || classStudents.length === 0}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue
                      placeholder={
                        formClassId === OPTIONAL
                          ? `Select a ${feeTerms.classSingularLower} first`
                          : classStudents.length
                            ? "Select student"
                            : `No students in this ${feeTerms.classSingularLower}`
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {classStudents.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.fullName || `${s.firstName} ${s.lastName}`.trim()} ({s.studentId})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 border-t pt-4">
            <div className="space-y-2 sm:col-span-2">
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
            <div className="space-y-2">
              <Label>Currency</Label>
              <Input
                className="h-9"
                value={draft.currency}
                onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
              />
            </div>
            {formStudentId !== OPTIONAL ? (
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
              <Label>Due date</Label>
              <Input
                className="h-9"
                type="date"
                value={draft.dueDate}
                onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Notes</Label>
              <Input
                className="h-9"
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={creating}>
            Cancel
          </Button>
          <Button type="button" variant="secondary" onClick={() => void loadTemplate()} disabled={creating}>
            {feeTerms.loadFromClassConfig}
          </Button>
          <Button type="button" onClick={() => void handleSubmit()} disabled={creating || !formYearId}>
            {creating ? "Adding…" : "Add fee"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
