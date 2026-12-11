import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus } from "lucide-react";
import type { Class } from "@/models/class.model";
import type { Term } from "@/models/term.model";
import { toReferenceCode } from "@/models/onboarding.model";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueName,
  type ReferenceValue,
} from "@/models/referencevalue.model";
import { academicYearsMatch } from "@/utils/academic-year-match";
import { referenceValueService } from "@/services/reference-value.service";
import { classService } from "@/services/class.service";
import { termService } from "@/services/term.service";
import { useOrgType } from "@/hooks/use-org-type";

function termMatchesAcademicYear(
  term: Term,
  academicYearRefId: string,
  values: ReferenceValue[]
): boolean {
  const selected = resolveReferenceValueName(values, ReferenceValueCategory.ACADEMIC_YEAR, academicYearRefId)
    .trim()
    .toLowerCase();
  if (!selected) return false;
  const raw = (term.academicYear || "").trim().toLowerCase();
  const resolved = resolveReferenceValueName(values, ReferenceValueCategory.ACADEMIC_YEAR, term.academicYear)
    .trim()
    .toLowerCase();
  return raw === selected || resolved === selected;
}

/** Stops Radix Select from stealing focus / closing when interacting with footer controls. */
const footerEventBlock = {
  onPointerDown: (e: React.PointerEvent) => e.preventDefault(),
  onPointerUp: (e: React.PointerEvent) => e.stopPropagation(),
};

type SetupCallbacks = {
  referenceValues: ReferenceValue[];
  classes: Class[];
  disabled?: boolean;
  onReferenceValuesChange: (next: ReferenceValue[]) => void;
  onClassesChange: (next: Class[]) => void;
};

export function usePromotionTargetSetup({
  referenceValues,
  classes,
  disabled,
  onReferenceValuesChange,
  onClassesChange,
}: SetupCallbacks) {
  const { toast } = useToast();
  const [terms, setTerms] = useState<Term[]>([]);
  const [yearSaving, setYearSaving] = useState(false);
  const [classSaving, setClassSaving] = useState(false);
  const [newYearName, setNewYearName] = useState("");
  const [classDraft, setClassDraft] = useState({ grade: "", section: "", termId: "", capacity: 40 });

  const academicYearOptions = useMemo(
    () => getReferenceValuesByCategory(referenceValues, ReferenceValueCategory.ACADEMIC_YEAR),
    [referenceValues]
  );
  const gradeOptions = useMemo(
    () => getReferenceValuesByCategory(referenceValues, ReferenceValueCategory.GRADE),
    [referenceValues]
  );
  const sectionOptions = useMemo(
    () => getReferenceValuesByCategory(referenceValues, ReferenceValueCategory.CLASS_SECTION),
    [referenceValues]
  );

  const loadTerms = useCallback(async (): Promise<Term[]> => {
    try {
      const list = await termService.getAll();
      const active = list.filter((t) => t.isActive !== false);
      setTerms(active);
      return active;
    } catch {
      setTerms([]);
      return [];
    }
  }, []);

  useEffect(() => {
    void loadTerms();
    const onFocus = () => {
      void loadTerms();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [loadTerms]);

  /** Call when the target year changes or the Add class footer opens so new terms appear. */
  const refreshTerms = useCallback(() => {
    void loadTerms();
  }, [loadTerms]);

  const resolveYearRefId = useCallback(
    (yearNameOrId: string) => {
      const needle = yearNameOrId.trim();
      if (!needle) return "";
      const byId = academicYearOptions.find((y) => y.id === needle);
      if (byId) return byId.id;
      const byName = academicYearOptions.find((y) => y.name === needle);
      return byName?.id ?? "";
    },
    [academicYearOptions]
  );

  const addAcademicYear = async (): Promise<string | null> => {
    const name = newYearName.trim();
    if (!name) {
      toast({ title: "Enter a year", description: "e.g. 2027-2028", variant: "destructive" });
      return null;
    }
    const exists = academicYearOptions.some(
      (y) => y.name.toLowerCase() === name.toLowerCase() || y.code.toLowerCase() === toReferenceCode(name).toLowerCase()
    );
    if (exists) {
      toast({ title: "Year exists", description: `${name} is already in the list.` });
      return name;
    }
    setYearSaving(true);
    try {
      const created = await referenceValueService.create({
        category: ReferenceValueCategory.ACADEMIC_YEAR,
        name,
        code: toReferenceCode(name),
        displayOrder: academicYearOptions.length + 1,
        isSystem: false,
        isDefault: false,
        status: "active",
        isActive: true,
      });
      onReferenceValuesChange([...referenceValues, created]);
      setNewYearName("");
      toast({ title: "Academic year added", description: created.name });
      return created.name;
    } catch {
      toast({ title: "Could not add year", variant: "destructive" });
      return null;
    } finally {
      setYearSaving(false);
    }
  };

  const addClassForYear = async (targetYearName: string): Promise<Class | null> => {
    const yearRefId = resolveYearRefId(targetYearName);
    if (!yearRefId || !classDraft.grade || !classDraft.section) {
      toast({
        title: "Missing fields",
        description: "Select a target year, grade, and section.",
        variant: "destructive",
      });
      return null;
    }
    let termsForYear = terms.filter((t) => termMatchesAcademicYear(t, yearRefId, referenceValues));
    if (termsForYear.length === 0) {
      const freshTerms = await loadTerms();
      termsForYear = freshTerms.filter((t) => termMatchesAcademicYear(t, yearRefId, referenceValues));
    }
    if (termsForYear.length === 0) {
      toast({
        title: "No term for this year",
        description: "Add a term under Settings → Academic terms first.",
        variant: "destructive",
      });
      return null;
    }
    if (termsForYear.length > 1 && !classDraft.termId) {
      toast({ title: "Pick a term", variant: "destructive" });
      return null;
    }
    const gradeName =
      resolveReferenceValueName(referenceValues, ReferenceValueCategory.GRADE, classDraft.grade) || classDraft.grade;
    const sectionName =
      resolveReferenceValueName(referenceValues, ReferenceValueCategory.CLASS_SECTION, classDraft.section) ||
      classDraft.section;
    const academicYearName =
      resolveReferenceValueName(referenceValues, ReferenceValueCategory.ACADEMIC_YEAR, yearRefId) || targetYearName;
    const termId = classDraft.termId || termsForYear[0]?.id || "";

    setClassSaving(true);
    try {
      const created = await classService.create({
        name: `${gradeName}-${sectionName.toUpperCase()}`,
        grade: classDraft.grade,
        section: classDraft.section,
        academicYear: academicYearName,
        termId,
        capacity: classDraft.capacity,
        currentEnrollment: 0,
        room: "",
        status: "active",
      });
      onClassesChange([...classes, created]);
      setClassDraft((f) => ({ ...f, grade: "", section: "" }));
      toast({ title: "Class created", description: created.name });
      return created;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Please try again.";
      toast({ title: "Create failed", description: message, variant: "destructive" });
      return null;
    } finally {
      setClassSaving(false);
    }
  };

  const termsForYear = useCallback(
    (yearRefId: string) => terms.filter((t) => termMatchesAcademicYear(t, yearRefId, referenceValues)),
    [terms, referenceValues]
  );

  return {
    academicYearOptions,
    gradeOptions,
    sectionOptions,
    newYearName,
    setNewYearName,
    classDraft,
    setClassDraft,
    yearSaving,
    classSaving,
    disabled,
    addAcademicYear,
    addClassForYear,
    resolveYearRefId,
    termsForYear,
    refreshTerms,
    academicYearsMatch: (stored: string, yearName: string) =>
      academicYearsMatch(stored, resolveYearRefId(yearName) || yearName, referenceValues),
  };
}

export function PromotionAcademicYearSelectFooter({
  newYearName,
  setNewYearName,
  onAdd,
  saving,
  disabled,
}: {
  newYearName: string;
  setNewYearName: (v: string) => void;
  onAdd: () => void;
  saving: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="border-t border-border bg-muted/30 p-2 space-y-2" {...footerEventBlock}>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground px-0.5">Add academic year</p>
      <div className="flex gap-1.5">
        <Input
          className="h-8 text-sm"
          placeholder="2027-2028"
          value={newYearName}
          onChange={(e) => setNewYearName(e.target.value)}
          disabled={disabled || saving}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onAdd();
            }
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-8 shrink-0"
          disabled={disabled || saving || !newYearName.trim()}
          onClick={onAdd}
        >
          <Plus className="w-3.5 h-3.5 mr-0.5" />
          Add
        </Button>
      </div>
    </div>
  );
}

export function PromotionClassSelectFooter({
  gradeOptions,
  sectionOptions,
  termsForYear,
  classDraft,
  setClassDraft,
  onAdd,
  saving,
  disabled,
  yearSelected,
  onOpen,
}: {
  gradeOptions: ReferenceValue[];
  sectionOptions: ReferenceValue[];
  termsForYear: Term[];
  classDraft: { grade: string; section: string; termId: string; capacity: number };
  setClassDraft: React.Dispatch<
    React.SetStateAction<{ grade: string; section: string; termId: string; capacity: number }>
  >;
  onAdd: () => void;
  saving: boolean;
  disabled?: boolean;
  yearSelected: boolean;
  /** Refresh terms when the footer is shown (e.g. after creating a term elsewhere). */
  onOpen?: () => void;
}) {
  const { isCollege, terms: orgWords } = useOrgType();
  useEffect(() => {
    if (yearSelected) onOpen?.();
  }, [yearSelected, onOpen]);

  if (!yearSelected) {
    return (
      <div className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        Select a target academic year first.
      </div>
    );
  }

  return (
    <div className="border-t border-border bg-muted/30 p-2 space-y-2" {...footerEventBlock}>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground px-0.5">Add class for this year</p>
      {termsForYear.length === 0 ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs text-amber-900 space-y-1">
          <p>No term for this year yet. Create a term first, then add the {orgWords.classSingularLower}.</p>
          <a
            href="/admin/settings?tab=references&ref=terms"
            className="font-medium underline underline-offset-2"
            onClick={(e) => e.stopPropagation()}
          >
            Open Academic terms
          </a>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-1.5">
        <Select
          value={classDraft.grade}
          onValueChange={(v) => setClassDraft((f) => ({ ...f, grade: v }))}
          disabled={disabled || saving || termsForYear.length === 0}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder={orgWords.grade} />
          </SelectTrigger>
          <SelectContent>
            {gradeOptions.map((g) => (
              <SelectItem key={g.id} value={g.id}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={classDraft.section}
          onValueChange={(v) => setClassDraft((f) => ({ ...f, section: v }))}
          disabled={disabled || saving || termsForYear.length === 0}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Section" />
          </SelectTrigger>
          <SelectContent>
            {sectionOptions.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {termsForYear.length > 1 ? (
        <Select
          value={classDraft.termId}
          onValueChange={(v) => setClassDraft((f) => ({ ...f, termId: v }))}
          disabled={disabled || saving}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Term" />
          </SelectTrigger>
          <SelectContent>
            {termsForYear.map((t) => (
              <SelectItem key={t.id} value={t.id ?? ""}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="w-full h-8"
        disabled={
          disabled || saving || !classDraft.grade || !classDraft.section || termsForYear.length === 0
        }
        onClick={onAdd}
      >
        <Plus className="w-3.5 h-3.5 mr-1" />
        {saving ? "Creating…" : "Add class"}
      </Button>
    </div>
  );
}
