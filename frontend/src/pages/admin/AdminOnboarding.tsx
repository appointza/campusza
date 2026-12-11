import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import logo from "@/assets/logo.jpg";
import { referenceValueService } from "@/services/reference-value.service";
import { termService } from "@/services/term.service";
import { pageService, mapReferenceValuesFromPage } from "@/services/page.service";
import { onboardingService } from "@/services/onboarding.service";
import { staffService } from "@/services/staff.service";
import { schoolRoomApi } from "@/services/school-room.service";
import { classService } from "@/services/class.service";
import { useOrgType } from "@/hooks/use-org-type";
import { collegeErrorMessage, collegeService, isCollegeInstitution } from "@/services/college.service";
import { rememberInstitutionType } from "@/utils/org-terminology";
import { useAdminAcademicYear } from "@/contexts/AdminAcademicYearContext";
import { shortYear } from "@/utils/class-label";
import { formatShortDate } from "@/utils/date";
import { formatDateIndian } from "@/utils/format-date-india";
import { orgTerms } from "@/utils/org-terminology";
import { writeAcademicYearId } from "@/utils/academic-year-session";
import { withGradeSubjectIdsForScope } from "@/utils/grade-period-scope";
import type { SchoolRoom } from "@/models/school-room.model";
import type { Staff } from "@/models/staff.model";
import type { ClassSubject } from "@/models/class.model";
import type { ReferenceValue } from "@/models/referencevalue.model";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueName,
} from "@/models/referencevalue.model";
import { termMatchesAcademicYear } from "@/utils/academic-year-match";
import type { Term } from "@/models/term.model";
import {
  ONBOARDING_CATEGORIES,
  collegeOnboardingSpec,
  categoryHasValues,
  countByCategory,
  getOnboardingStatus,
  toReferenceCode,
  type OnboardingCategorySpec,
} from "@/models/onboarding.model";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  DoorOpen,
  GraduationCap,
  Loader2,
  Plus,
  Sparkles,
  Users,
  X,
} from "lucide-react";

const STAFF_STEP_CATEGORIES: ReferenceValueCategory[] = [
  ReferenceValueCategory.STAFF_ROLE,
  ReferenceValueCategory.DEPARTMENT,
  ReferenceValueCategory.LEAVE_TYPE,
];

const SCHOOL_GROUPS: { title: string; description: string; categories: ReferenceValueCategory[] }[] = [
  {
    title: "Academic structure",
    description: "Years, grades, and sections used everywhere else.",
    categories: [
      ReferenceValueCategory.ACADEMIC_YEAR,
      ReferenceValueCategory.GRADE,
      ReferenceValueCategory.CLASS_SECTION,
    ],
  },
  {
    title: "Teaching setup",
    description: "Subjects for the timetable and class schedules.",
    categories: [
      ReferenceValueCategory.SUBJECT,
    ],
  },
  {
    title: "Grading",
    description: "Exam types and mark-sheet columns for mark entry.",
    categories: [ReferenceValueCategory.ASSESSMENT, ReferenceValueCategory.ASSESSMENT_COMPONENT],
  },
];

const COLLEGE_GROUPS: { title: string; description: string; categories: ReferenceValueCategory[] }[] = [
  {
    title: "Academic structure",
    description: "Years and section letters used with programmes and batches.",
    categories: [ReferenceValueCategory.ACADEMIC_YEAR, ReferenceValueCategory.CLASS_SECTION],
  },
  {
    title: "Teaching setup",
    description: "Subjects for the timetable and semester schedules.",
    categories: [ReferenceValueCategory.SUBJECT],
  },
  {
    title: "Exams and marks",
    description: "Exam types and mark-sheet columns for mark entry.",
    categories: [ReferenceValueCategory.ASSESSMENT, ReferenceValueCategory.ASSESSMENT_COMPONENT],
  },
];

const STEP_COUNT = SCHOOL_GROUPS.length + 6; // welcome + staff + groups + rooms + term + class + done

function academicYearStartEnd(yearLabel: string): { startDate: string; endDate: string } {
  const match = (yearLabel || "").match(/(\d{4})/);
  const now = new Date();
  const defaultStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const startYear = match ? Number(match[1]) : defaultStartYear;
  const endYear = startYear + 1;
  return {
    startDate: `${startYear}-06-01`,
    endDate: `${endYear}-03-31`,
  };
}

function buildSchoolTermPlan(
  yearLabel: string,
  count: 1 | 2 | 3
): Array<{ name: string; startDate: string; endDate: string }> {
  const bounds = academicYearStartEnd(yearLabel);
  const startYear = Number(bounds.startDate.slice(0, 4));
  const endYear = startYear + 1;
  if (count === 1) {
    return [{ name: "Term 1", startDate: `${startYear}-06-01`, endDate: `${endYear}-03-31` }];
  }
  if (count === 2) {
    return [
      { name: "Term 1", startDate: `${startYear}-06-01`, endDate: `${startYear}-10-31` },
      { name: "Term 2", startDate: `${startYear}-11-01`, endDate: `${endYear}-03-31` },
    ];
  }
  return [
    { name: "Term 1", startDate: `${startYear}-06-01`, endDate: `${startYear}-09-30` },
    { name: "Term 2", startDate: `${startYear}-10-01`, endDate: `${startYear}-12-31` },
    { name: "Term 3", startDate: `${endYear}-01-01`, endDate: `${endYear}-03-31` },
  ];
}

function suggestTermNameForYear(
  terms: Term[],
  yearRefId: string,
  refs: ReferenceValue[],
  isCollege = false
): string {
  const noun = isCollege ? "Semester" : "Term";
  const forYear = terms.filter((t) => termMatchesAcademicYear(t, yearRefId, refs));
  if (forYear.length === 0) return `${noun} 1`;
  const names = new Set(forYear.map((t) => t.name.trim().toLowerCase()));
  if (!names.has(`${noun.toLowerCase()} 1`)) return `${noun} 1`;
  for (let i = 2; i <= 12; i++) {
    const label = `${noun.toLowerCase()} ${i}`;
    if (!names.has(label)) return `${noun} ${i}`;
  }
  return `${noun} ${forYear.length + 1}`;
}

function termNameTakenForYear(
  terms: Term[],
  yearRefId: string,
  termName: string,
  refs: ReferenceValue[],
  exceptTermId?: string
): boolean {
  const needle = termName.trim().toLowerCase();
  if (!needle) return false;
  return terms.some(
    (t) =>
      t.id !== exceptTermId &&
      termMatchesAcademicYear(t, yearRefId, refs) &&
      t.name.trim().toLowerCase() === needle
  );
}

function classHasAssignedRoom(room: string | undefined | null): boolean {
  const value = String(room ?? "").trim();
  return Boolean(value) && value.toLowerCase() !== "not set";
}

function CategoryBlock({
  spec,
  existing,
  busy,
  dismissedSuggestionCodes,
  onAdd,
  onAddSuggested,
  onRemove,
  onDismissSuggestion,
}: {
  spec: OnboardingCategorySpec;
  existing: ReferenceValue[];
  busy: boolean;
  dismissedSuggestionCodes: string[];
  onAdd: (name: string, code: string) => Promise<void>;
  onAddSuggested: (items: { code: string; name: string }[]) => Promise<void>;
  onRemove: (id: string, name: string) => Promise<void>;
  onDismissSuggestion: (code: string) => void;
}) {
  const [name, setName] = useState("");
  const dismissed = new Set(dismissedSuggestionCodes.map((c) => c.toUpperCase()));
  const missingSuggested = spec.suggestions.filter(
    (s) =>
      !dismissed.has(s.code.toUpperCase()) &&
      !existing.some(
        (e) =>
          e.code.toUpperCase() === s.code.toUpperCase() ||
          e.name.toLowerCase() === s.name.toLowerCase()
      )
  );

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    await onAdd(trimmed, toReferenceCode(trimmed));
    setName("");
  };

  return (
    <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-foreground">{spec.label}</h3>
            {spec.required ? (
              <Badge variant="secondary" className="text-[10px]">Required</Badge>
            ) : (
              <Badge variant="outline" className="text-[10px]">Optional</Badge>
            )}
            {existing.length > 0 ? (
              <CheckCircle2 className="h-4 w-4 text-green-600" />
            ) : spec.required ? (
              <Circle className="h-4 w-4 text-muted-foreground" />
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground mt-1">{spec.why}</p>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground shrink-0">{existing.length} value{existing.length === 1 ? "" : "s"}</span>
      </div>

      {existing.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {existing.map((v) => (
            <Badge
              key={v.id}
              variant="outline"
              className="font-normal gap-1 pl-2 pr-1 py-1 max-w-full"
            >
              <span className="truncate">{v.name}</span>
              {!v.isSystem ? (
                <button
                  type="button"
                  disabled={busy}
                  title={`Remove ${v.name}`}
                  onClick={() => void onRemove(v.id, v.name)}
                  className="rounded-full p-0.5 hover:bg-destructive/15 hover:text-destructive shrink-0"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </Badge>
          ))}
        </div>
      ) : spec.required ? (
        <p className="text-xs text-amber-700 bg-amber-50 rounded-md px-2 py-1">None yet — add at least one to continue.</p>
      ) : (
        <p className="text-xs text-muted-foreground rounded-md border bg-muted/40 px-2 py-1">
          Optional — add later under Settings → References.
        </p>
      )}

      <div className="flex gap-2">
        <Input
          placeholder={`Add ${spec.label.toLowerCase()}…`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void submit();
            }
          }}
          disabled={busy}
        />
        <Button type="button" variant="hero" size="sm" className="shrink-0" onClick={() => void submit()} disabled={busy || !name.trim()}>
          <Plus className="h-4 w-4 mr-1" />
          Add
        </Button>
      </div>

      {missingSuggested.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            disabled={busy}
            onClick={() => void onAddSuggested(missingSuggested.slice(0, 12))}
          >
            <Sparkles className="h-3 w-3 mr-1" />
            Add suggested ({Math.min(missingSuggested.length, 12)})
          </Button>
          {missingSuggested.slice(0, 12).map((s) => (
            <span
              key={s.code}
              className="inline-flex items-center text-xs rounded-full border border-dashed overflow-hidden"
            >
              <button
                type="button"
                disabled={busy}
                onClick={() => void onAdd(s.name, s.code)}
                className="px-2 py-0.5 text-muted-foreground hover:bg-primary/10 hover:text-primary"
              >
                + {s.name}
              </button>
              <button
                type="button"
                disabled={busy}
                title={`Hide suggestion ${s.name}`}
                onClick={() => onDismissSuggestion(s.code)}
                className="px-1.5 py-0.5 border-l border-dashed text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const AdminOnboarding = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { reloadYears } = useAdminAcademicYear();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refs, setRefs] = useState<ReferenceValue[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [termForm, setTermForm] = useState({
    name: "Term 1",
    startDate: "",
    endDate: "",
    academicYear: "",
    description: "",
  });
  const [termCountChoice, setTermCountChoice] = useState<1 | 2 | 3>(1);
  const [plannedTerms, setPlannedTerms] = useState<Array<{ name: string; startDate: string; endDate: string }>>([]);
  const [dismissedSuggestions, setDismissedSuggestions] = useState<Record<string, string[]>>({});
  const [rooms, setRooms] = useState<SchoolRoom[]>([]);
  const [roomForm, setRoomForm] = useState({ name: "", capacity: "40" });
  const { isCollege: hookIsCollege, ready: orgReady } = useOrgType();
  const [resolvedCollege, setResolvedCollege] = useState<boolean | null>(null);
  const isCollege = resolvedCollege ?? hookIsCollege;
  const [setupClasses, setSetupClasses] = useState<{ id: string; name: string }[]>([]);
  const [programmeForm, setProgrammeForm] = useState({
    department: "Computer Science",
    code: "BSC-CS",
    name: "B.Sc Computer Science",
    years: "3",
    batch: "2026-29",
    section: "A",
    subject: "Programming in C",
    roomId: "",
  });
  const [classForm, setClassForm] = useState({ grade: "", section: "", roomId: "" });
  const [firstPlacementHasRoom, setFirstPlacementHasRoom] = useState(false);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [staffForm, setStaffForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    role: "teacher" as Staff["role"],
    department: "",
  });

  const reload = useCallback(async () => {
    const page = await pageService.getAdminOnboardingPage();
    const values = mapReferenceValuesFromPage(Array.isArray(page.referencevalues) ? page.referencevalues : []) as ReferenceValue[];
    const termList = (Array.isArray(page.terms) ? page.terms : []).map((row) => {
      const item = row as Record<string, unknown>;
      return {
        id: String(item.id ?? ""),
        name: String(item.name ?? ""),
        startDate: String(item.startdate ?? ""),
        endDate: String(item.enddate ?? ""),
        status: String(item.status ?? "active") as Term["status"],
        academicYear: String(item.academicyear ?? ""),
        description: String(item.description ?? ""),
        organizationId: "",
        isActive: true,
        createdAt: "",
        updatedAt: "",
        createdBy: "",
      };
    });
    setRefs(values);
    setTerms(termList);
    try {
      const staff = await staffService.getAll();
      setStaffList(staff);
    } catch {
      setStaffList([]);
    }
    let college = false;
    try {
      const info = await collegeService.institution();
      rememberInstitutionType(info.institutiontype);
      college = Boolean(info.iscollege) || isCollegeInstitution(info.institutiontype);
      setResolvedCollege(college);
    } catch {
      setResolvedCollege(false);
    }
    let programmeSections: { id: string; name: string }[] = [];
    let placementHasRoom = false;
    let roomCount = 0;
    try {
      const loadedRooms = await schoolRoomApi.select(true);
      setRooms(loadedRooms);
      roomCount = loadedRooms.length;
    } catch {
      setRooms([]);
    }
    try {
      const classes = await classService.getAll();
      programmeSections = college
        ? classes
            .filter((c) => String(c.admissionBatchId || "").trim())
            .map((c) => ({ id: c.id, name: c.name }))
        : classes.map((c) => ({ id: c.id, name: c.name }));
      placementHasRoom = classes.some((c) => classHasAssignedRoom(c.room));
      setFirstPlacementHasRoom(placementHasRoom);
      if (programmeSections.length > 0) setSetupClasses(programmeSections);
    } catch {
      /* keep existing setupClasses */
    }
    return {
      values,
      termList,
      isComplete: Boolean(page.iscomplete),
      college,
      hasProgrammeSection: programmeSections.length > 0,
      hasRoom: roomCount > 0,
      hasFirstPlacementRoom: placementHasRoom,
    };
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const { values, termList, isComplete, college, hasProgrammeSection, hasRoom, hasFirstPlacementRoom } =
          await reload();
        const nextStatus = getOnboardingStatus(
          values,
          termList.length,
          college,
          hasProgrammeSection,
          hasRoom,
          hasFirstPlacementRoom
        );
        if (isComplete || nextStatus.complete) {
          onboardingService.markCompleteLocally();
          navigate("/admin", { replace: true });
        }
      } catch {
        toast({
          title: "Could not load setup data",
          description: "Check your connection and try again.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [navigate, reload, toast]);

  useEffect(() => {
    if (rooms.length === 0) return;
    const preferred = rooms.length === 1 ? rooms[0].id : rooms[0]?.id;
    if (!preferred) return;
    setClassForm((f) => (f.roomId ? f : { ...f, roomId: preferred }));
    setProgrammeForm((f) => (f.roomId ? f : { ...f, roomId: preferred }));
  }, [rooms]);

  const counts = useMemo(() => countByCategory(refs), [refs]);
  const GROUPS = isCollege ? COLLEGE_GROUPS : SCHOOL_GROUPS;
  const categories = useMemo(
    () =>
      (isCollege ? ONBOARDING_CATEGORIES.map(collegeOnboardingSpec) : ONBOARDING_CATEGORIES).filter(
        (c) => !(isCollege && c.category === ReferenceValueCategory.GRADE)
      ),
    [isCollege],
  );
  const hasProgrammeSection = setupClasses.length > 0;
  const hasRoom = rooms.length > 0;
  const hasPlacementRoom =
    firstPlacementHasRoom || Boolean(classForm.roomId || programmeForm.roomId);
  const status = useMemo(
    () =>
      getOnboardingStatus(
        refs,
        terms.length,
        isCollege,
        hasProgrammeSection,
        hasRoom,
        hasProgrammeSection ? firstPlacementHasRoom || hasPlacementRoom : false
      ),
    [refs, terms.length, isCollege, hasProgrammeSection, hasRoom, firstPlacementHasRoom, hasPlacementRoom],
  );
  const academicYears = useMemo(
    () => getReferenceValuesByCategory(refs, ReferenceValueCategory.ACADEMIC_YEAR),
    [refs]
  );

  const termsForSelectedYear = useMemo(() => {
    if (!termForm.academicYear) return [];
    return terms.filter((t) => termMatchesAcademicYear(t, termForm.academicYear, refs));
  }, [terms, termForm.academicYear, refs]);

  const termNameConflict = useMemo(
    () => termNameTakenForYear(terms, termForm.academicYear, termForm.name, refs),
    [terms, termForm.academicYear, termForm.name, refs]
  );

  useEffect(() => {
    if (academicYears.length === 0 || termForm.academicYear) return;
    const def =
      academicYears.find((y) => y.isDefault && y.status === "active") ??
      academicYears.find((y) => y.status === "active") ??
      academicYears[0];
    if (!def) return;
    const nextName = suggestTermNameForYear(terms, def.id, refs, isCollege);
    const bounds = academicYearStartEnd(def.name);
    const existingForYear = terms.filter((t) => termMatchesAcademicYear(t, def.id, refs));
    setTermForm((f) => ({
      ...f,
      academicYear: def.id,
      name: nextName,
      startDate: f.startDate || (existingForYear.length === 0 ? bounds.startDate : f.startDate),
      endDate: f.endDate || (existingForYear.length === 0 ? bounds.endDate : f.endDate),
    }));
    if (existingForYear.length === 0) {
      setPlannedTerms(buildSchoolTermPlan(def.name, termCountChoice));
    }
  }, [academicYears, termForm.academicYear, refs, terms, isCollege, termCountChoice]);
  const departmentOptions = useMemo(
    () => getReferenceValuesByCategory(refs, ReferenceValueCategory.DEPARTMENT),
    [refs]
  );

  const progress = Math.round(((step + 1) / STEP_COUNT) * 100);

  const addValue = async (spec: OnboardingCategorySpec, name: string, code: string) => {
    const exists = getReferenceValuesByCategory(refs, spec.category).some(
      (e) => e.code.toUpperCase() === code.toUpperCase() || e.name.toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      toast({ title: "Already added", description: `${name} is already in this list.` });
      return;
    }
    setBusy(true);
    try {
      const created = await referenceValueService.create({
        category: spec.category,
        name,
        code: code || toReferenceCode(name),
        displayOrder: (counts[spec.category] ?? 0) + 1,
        isSystem: false,
        isDefault: false,
        status: "active",
        isActive: true,
      });
      setRefs((prev) => [...prev, created]);
    } catch {
      toast({
        title: "Could not add value",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const removeValue = async (id: string, name: string) => {
    const item = refs.find((r) => r.id === id);
    if (item?.isSystem) {
      toast({
        title: "Cannot remove",
        description: "System values cannot be deleted.",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      await referenceValueService.delete(id);
      setRefs((prev) => prev.filter((r) => r.id !== id));
      toast({ title: "Removed", description: `${name} was removed from this list.` });
    } catch {
      toast({
        title: "Could not remove",
        description: "This value may be in use elsewhere.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const dismissSuggestion = (category: ReferenceValueCategory, code: string) => {
    setDismissedSuggestions((prev) => {
      const key = category;
      const codes = prev[key] ?? [];
      if (codes.some((c) => c.toUpperCase() === code.toUpperCase())) return prev;
      return { ...prev, [key]: [...codes, code] };
    });
  };

  const addSuggested = async (spec: OnboardingCategorySpec, items: { code: string; name: string }[]) => {
    setBusy(true);
    try {
      let order = counts[spec.category] ?? 0;
      const created: ReferenceValue[] = [];
      for (const item of items) {
        order += 1;
        try {
          const row = await referenceValueService.create({
            category: spec.category,
            name: item.name,
            code: item.code,
            displayOrder: order,
            isSystem: false,
            isDefault: false,
            status: "active",
            isActive: true,
          });
          created.push(row);
        } catch {
          /* skip duplicates */
        }
      }
      if (created.length) setRefs((prev) => [...prev, ...created]);
      toast({
        title: created.length ? "Suggested values added" : "Nothing new to add",
        description: created.length ? `${created.length} item(s) created.` : "They may already exist.",
      });
    } finally {
      setBusy(false);
    }
  };

  const groupReady = (groupIndex: number) => {
    const group = GROUPS[groupIndex];
    return group.categories.every((cat) => {
      const spec = categories.find((c) => c.category === cat);
      if (!spec?.required) return true;
      return categoryHasValues(counts, cat);
    });
  };

  const staffStepReady = () =>
    [ReferenceValueCategory.STAFF_ROLE, ReferenceValueCategory.DEPARTMENT].every((cat) =>
      categoryHasValues(counts, cat)
    );

  const addStaffMember = async () => {
    if (
      !staffForm.firstName.trim() ||
      !staffForm.lastName.trim() ||
      !staffForm.email.trim() ||
      !staffForm.department
    ) {
      toast({
        title: "Missing fields",
        description: "First name, last name, email, and department are required.",
        variant: "destructive",
      });
      return;
    }
    if (!staffStepReady()) {
      toast({
        title: "Add roles and departments first",
        description: "Use the lists above so each staff member can pick a department.",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const created = await staffService.create({
        firstName: staffForm.firstName.trim(),
        lastName: staffForm.lastName.trim(),
        email: staffForm.email.trim(),
        phone: staffForm.phone.trim(),
        role: staffForm.role,
        department: staffForm.department,
        staffId: `STF-${Date.now()}`,
        fullName: `${staffForm.firstName.trim()} ${staffForm.lastName.trim()}`,
        joiningDate: new Date().toISOString(),
        status: "active",
        subjects: [],
      });
      setStaffList((prev) => [created, ...prev]);
      setStaffForm({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        role: "teacher",
        department: "",
      });
      toast({
        title: "Staff added",
        description: `${created.fullName || created.firstName} can sign in with the email you provided.`,
      });
      if (created.generatedPassword) {
        toast({
          title: "Temporary password",
          description: created.generatedPassword,
        });
      }
    } catch {
      toast({
        title: "Could not add staff",
        description: "Check the email is unique and try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const saveRoom = async () => {
    const name = roomForm.name.trim();
    const capacity = Number(roomForm.capacity);
    if (!name) {
      toast({ title: "Room name is required", description: "Example: Room 101.", variant: "destructive" });
      return;
    }
    if (!Number.isFinite(capacity) || capacity < 1) {
      toast({ title: "Capacity is required", description: "Enter how many students fit in this room.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const saved = await schoolRoomApi.save({ name, capacity, isActive: true });
      const nextRooms = await schoolRoomApi.select(true);
      setRooms(nextRooms);
      const roomId = saved.id || nextRooms.find((r) => r.name === name)?.id || nextRooms[0]?.id || "";
      if (roomId) {
        setClassForm((f) => (f.roomId ? f : { ...f, roomId }));
        setProgrammeForm((f) => (f.roomId ? f : { ...f, roomId }));
        try {
          const allClasses = await classService.getAll({ listallyears: true });
          const unassigned = allClasses.filter((c) => !classHasAssignedRoom(c.room));
          for (const cls of unassigned) {
            await classService.update({
              ...cls,
              room: roomId,
              capacity: Number(capacity) || cls.capacity || 40,
            });
            try {
              await schoolRoomApi.save({ ...saved, linkedClassId: cls.id });
            } catch {
              /* best effort */
            }
          }
          if (unassigned.length > 0) {
            setFirstPlacementHasRoom(true);
          }
        } catch {
          /* best effort class room auto-assignment */
        }
      }
      setRoomForm({ name: "", capacity: "40" });
      toast({ title: "Room saved", description: name });
    } catch {
      toast({ title: "Could not save room", description: "Try a different room name.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const saveTerm = async () => {
    if (!termForm.academicYear) {
      toast({
        title: "Academic year required",
        description: "Select an academic year first.",
        variant: "destructive",
      });
      return;
    }

    const yearName =
      academicYears.find((y) => y.id === termForm.academicYear)?.name || termForm.academicYear;

    if (!isCollege && termsForSelectedYear.length === 0 && termCountChoice > 1) {
      const items = plannedTerms.length === termCountChoice ? plannedTerms : buildSchoolTermPlan(yearName, termCountChoice);
      for (const item of items) {
        if (!item.name.trim() || !item.startDate || !item.endDate) {
          toast({
            title: "Missing fields",
            description: "Each term needs a name, start date, and end date.",
            variant: "destructive",
          });
          return;
        }
        if (new Date(item.endDate) < new Date(item.startDate)) {
          toast({
            title: "Invalid dates",
            description: `${item.name}: end date must be on or after start date.`,
            variant: "destructive",
          });
          return;
        }
        if (termNameTakenForYear(terms, termForm.academicYear, item.name, refs)) {
          toast({
            title: "Term already exists",
            description: `"${item.name.trim()}" is already defined for this academic year.`,
            variant: "destructive",
          });
          return;
        }
      }

      setBusy(true);
      try {
        const createdTerms: Term[] = [];
        for (let idx = 0; idx < items.length; idx++) {
          const item = items[idx];
          const saved = await termService.save({
            name: item.name.trim(),
            startDate: item.startDate,
            endDate: item.endDate,
            status: idx === 0 ? "active" : "upcoming",
            academicYear: yearName,
            description: idx === 0 ? termForm.description : "",
          });
          createdTerms.push(saved);
        }
        const createdIds = new Set(createdTerms.map((t) => t.id));
        const nextTerms = [...createdTerms, ...terms.filter((t) => !createdIds.has(t.id))];
        setTerms(nextTerms);
        const nextName = suggestTermNameForYear(nextTerms, termForm.academicYear, refs, isCollege);
        setTermForm((f) => ({
          ...f,
          name: nextName,
          startDate: "",
          endDate: "",
          description: "",
        }));
        writeAcademicYearId(termForm.academicYear);
        try {
          await reloadYears(termForm.academicYear);
        } catch {
          /* finish() will retry */
        }
        toast({
          title: `${createdTerms.length} terms created`,
          description: `${createdTerms.map((t) => t.name).join(", ")} are ready to use.`,
        });
      } catch {
        toast({
          title: "Could not save terms",
          description: "Please try again.",
          variant: "destructive",
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!termForm.name || !termForm.startDate || !termForm.endDate) {
      toast({
        title: "Missing fields",
        description: "Name, academic year, start date, and end date are required.",
        variant: "destructive",
      });
      return;
    }
    if (new Date(termForm.endDate) < new Date(termForm.startDate)) {
      toast({
        title: "Invalid dates",
        description: "End date must be on or after start date.",
        variant: "destructive",
      });
      return;
    }
    if (termNameTakenForYear(terms, termForm.academicYear, termForm.name, refs)) {
      toast({
        title: "Term already exists",
        description: `"${termForm.name.trim()}" is already defined for this academic year. Pick another name or change the year.`,
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const saved = await termService.save({
        name: termForm.name,
        startDate: termForm.startDate,
        endDate: termForm.endDate,
        status: termsForSelectedYear.length === 0 ? "active" : "upcoming",
        academicYear: yearName,
        description: termForm.description,
      });
      const nextTerms = [saved, ...terms.filter((t) => t.id !== saved.id)];
      setTerms(nextTerms);
      const nextName = suggestTermNameForYear(nextTerms, termForm.academicYear, refs, isCollege);
      setTermForm((f) => ({
        ...f,
        name: nextName,
        startDate: "",
        endDate: "",
        description: "",
      }));
      if (termForm.academicYear) {
        writeAcademicYearId(termForm.academicYear);
        try {
          await reloadYears(termForm.academicYear);
        } catch {
          /* finish() will retry */
        }
      }
      toast({
        title: isCollege ? "Semester created" : "Term created",
        description: `${saved.name} is ready to use.`,
      });
    } catch {
      toast({
        title: "Could not save term",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    try {
      const allClasses = await classService.getAll({ listallyears: true });
      const unassigned = allClasses.filter((c) => !classHasAssignedRoom(c.room));
      if (unassigned.length > 0) {
        const roomToAssign = rooms.find((r) => r.id === (programmeForm.roomId || classForm.roomId)) || rooms[0];
        if (roomToAssign?.id) {
          for (const cls of unassigned) {
            await classService.update({
              ...cls,
              room: roomToAssign.id,
              capacity: Number(roomToAssign.capacity) || cls.capacity || 40,
            });
            try {
              await schoolRoomApi.save({ ...roomToAssign, linkedClassId: cls.id });
            } catch {
              /* best effort */
            }
          }
          setFirstPlacementHasRoom(true);
        } else {
          toast({
            title: isCollege ? "Assign a room to the first section" : "Assign a room to the first class",
            description: isCollege
              ? "Create a room in the Rooms step and assign it before finishing."
              : "Create a room in the Rooms step and assign it before finishing.",
            variant: "destructive",
          });
          return;
        }
      }
    } catch {
      /* continue to status evaluation */
    }

    const hasRoom = rooms.length > 0;
    const hasPlacement =
      setupClasses.length > 0 && (firstPlacementHasRoom || Boolean(classForm.roomId || programmeForm.roomId));
    const latest = getOnboardingStatus(
      refs,
      terms.length,
      isCollege,
      setupClasses.length > 0,
      hasRoom,
      hasPlacement
    );
    if (!latest.complete) {
      if (!hasRoom || !hasPlacement) {
        toast({
          title: isCollege ? "Assign a room to the first section" : "Assign a room to the first class",
          description: isCollege
            ? "Create a room in the Rooms step and pick it when you save the programme."
            : "Create a room in the Rooms step and pick it when you save the first class.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Setup is incomplete",
        description: isCollege
          ? "Add the required lists, a term, and the first programme and batch."
          : "Add the required lists and at least one term first.",
        variant: "destructive",
      });
      return;
    }
    const yearId = termForm.academicYear || academicYears[0]?.id || "";
    if (!yearId) {
      toast({
        title: "Add an academic year first",
        description: "Create the year under Academic structure, then finish setup.",
        variant: "destructive",
      });
      return;
    }
    writeAcademicYearId(yearId);
    try {
      await reloadYears(yearId);
    } catch {
      toast({
        title: "Could not refresh the academic year list",
        description: "Open Settings → References if Students still asks you to add a year.",
        variant: "destructive",
      });
    }
    onboardingService.markCompleteLocally();
    navigate("/admin", { replace: true });
  };

  const saveProgramme = async () => {
    const code = programmeForm.code.trim();
    const name = programmeForm.name.trim();
    const batch = programmeForm.batch.trim();
    const section = programmeForm.section.trim() || "A";
    const years = Number(programmeForm.years) || 3;
    const roomId =
      programmeForm.roomId ||
      (rooms.length === 1 ? rooms[0].id : "") ||
      rooms[0]?.id ||
      "";
    const room = rooms.find((item) => item.id === roomId);
    if (!code || !name || !batch || !termForm.academicYear) {
      toast({
        title: "Programme needs a code, name, and batch",
        description: "Create the academic year and term first.",
        variant: "destructive",
      });
      return;
    }
    if (!room) {
      toast({
        title: "Assign a room to the first section",
        description: "Create a room in the Rooms step and pick it here.",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      if (programmeForm.department.trim()) {
        const existing = getReferenceValuesByCategory(refs, ReferenceValueCategory.DEPARTMENT)
          .some((item) => item.name.trim().toLowerCase() === programmeForm.department.trim().toLowerCase());
        if (!existing) {
          await referenceValueService.create({
            category: ReferenceValueCategory.DEPARTMENT,
            name: programmeForm.department.trim(),
            code: toReferenceCode(programmeForm.department),
            isActive: true,
          });
        }
      }
      const course = await collegeService.saveCourse({ coursecode: code, coursename: name, durationyears: years });
      const semester = course.semesters.find((item) => item.semesterno === 1) ?? course.semesters[0];
      if (semester && programmeForm.subject.trim()) {
        await collegeService.saveSubject({
          coursesemesterid: semester.id,
          subjectcode: toReferenceCode(programmeForm.subject),
          subjectname: programmeForm.subject.trim(),
        });
      }
      const savedBatch = await collegeService.saveBatch({
        courseid: course.id,
        courseversionid: course.versionid,
        batchname: batch,
        admissionacademicyearid: termForm.academicYear,
      });
      const progress = await collegeService.progress();
      const active = progress.find((row) => row.admissionbatchid === savedBatch.id && row.status === "active")
        ?? progress.find((row) => row.admissionbatchid === savedBatch.id);
      if (active && section.toUpperCase() !== "A") await collegeService.addSection(active.id, section);

      const allClasses = await classService.getAll({ listallyears: true });
      const sectionKey = section.trim().toLowerCase();
      const sectionClasses = allClasses.filter(
        (c) =>
          String(c.admissionBatchId || "").trim() === savedBatch.id &&
          (!sectionKey ||
            String(c.section || "").trim().toLowerCase() === sectionKey ||
            String(c.name || "").toLowerCase().includes(` ${sectionKey}`) ||
            String(c.name || "").toLowerCase().endsWith(`-${sectionKey}`))
      );
      let targets = sectionClasses.length > 0 ? sectionClasses : allClasses.filter((c) => String(c.admissionBatchId || "").trim() === savedBatch.id);
      if (targets.length === 0) {
        targets = allClasses.filter(
          (c) =>
            (c.name && c.name.includes(code) && c.name.includes(batch)) ||
            (!classHasAssignedRoom(c.room))
        );
      }
      let linkedClassId = "";
      for (const cls of targets) {
        const updated = await classService.update({
          ...cls,
          room: room.id,
          capacity: Number(room.capacity) || cls.capacity || 40,
        });
        linkedClassId = updated.id || cls.id;
      }
      if (linkedClassId) {
        await schoolRoomApi.save({ ...room, linkedClassId });
      }

      const label = `${name} · ${batch} · ${section}`;
      setSetupClasses((current) => {
        const next = [{ id: linkedClassId || savedBatch.id, name: label }, ...current.filter((item) => item.id !== savedBatch.id && item.id !== linkedClassId)];
        return next;
      });
      setFirstPlacementHasRoom(true);
      setProgrammeForm((f) => ({ ...f, roomId: room.id }));
      onboardingService.markCompleteLocally();
      toast({ title: "Programme saved", description: `${label} is the section students join.` });
    } catch (error) {
      toast({
        title: "Could not save the programme",
        description: collegeErrorMessage(error, "Check the year and term, then try again."),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const saveClass = async () => {
    const grade = getReferenceValuesByCategory(refs, ReferenceValueCategory.GRADE).find((item) => item.id === classForm.grade);
    const section = getReferenceValuesByCategory(refs, ReferenceValueCategory.CLASS_SECTION).find((item) => item.id === classForm.section);
    const roomId = classForm.roomId || (rooms.length === 1 ? rooms[0].id : "") || rooms[0]?.id || "";
    const room = rooms.find((item) => item.id === roomId);
    const yearId = termForm.academicYear || academicYears[0]?.id || "";
    const yearName = academicYears.find((item) => item.id === yearId)?.name || "";
    const term = terms.find((item) => termMatchesAcademicYear(item, yearId, refs));
    if (!grade || !section || !room || !yearName || !term) {
      toast({
        title: "Class needs a grade, section, and room",
        description: "Create the term for this year first.",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const subjectRefs = getReferenceValuesByCategory(refs, ReferenceValueCategory.SUBJECT).filter(
        (s) => s.isActive !== false
      );
      const subjectIds = subjectRefs.map((s) => s.id);
      // Save grade subjects so exams can use these subjects immediately.
      if (subjectIds.length > 0) {
        const updatedGrade = await referenceValueService.update({
          ...grade,
          metadata: withGradeSubjectIdsForScope(
            grade.metadata as Record<string, unknown> | undefined,
            yearId,
            term.id,
            subjectIds
          ),
        });
        setRefs((prev) => prev.map((r) => (r.id === updatedGrade.id ? updatedGrade : r)));
      }

      // Assign all subjects for exam marks to work
      const classSubjects: ClassSubject[] = subjectRefs.map((s) => ({
        id: crypto.randomUUID(),
        subjectId: s.id,
        subjectName: s.name,
        teacherId: "",
        teacherName: "",
        weeklyHours: 0,
        isOptional: false,
        organizationId: "",
        isActive: true,
      }));

      const created = await classService.create({
        name: `${grade.name}-${section.name}`,
        grade: grade.id,
        section: section.id,
        room: room.id,
        capacity: Number(room.capacity) || 40,
        academicYear: yearName,
        termId: term.id,
        status: "active",
        subjects: classSubjects,
      });
      try {
        await schoolRoomApi.save({ ...room, linkedClassId: created.id });
      } catch {
        /* room link is best-effort */
      }
      setSetupClasses((current) => [{ id: created.id, name: created.name || `${grade.name}-${section.name}` }, ...current]);
      setFirstPlacementHasRoom(true);
      setClassForm({ grade: "", section: "", roomId: rooms.length === 1 ? rooms[0].id : room.id });
      toast({
        title: "Class created",
        description: subjectIds.length > 0
          ? `${grade.name}-${section.name} is ready with ${subjectIds.length} subject(s) for exams.`
          : `${grade.name}-${section.name} is ready.`,
      });
    } catch {
      toast({ title: "Could not create the class", description: "Check the room and term, then try again.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const goNext = () => {
    if (step === 0) {
      setStep(1);
      return;
    }
    if (step === 1) {
      if (!staffStepReady()) {
        toast({
          title: "Staff lists missing",
          description: "Add at least one staff role and one department before continuing.",
          variant: "destructive",
        });
        return;
      }
      setStep(2);
      return;
    }
    if (step >= 2 && step <= GROUPS.length + 1) {
      if (!groupReady(step - 2)) {
        toast({
          title: "Required lists missing",
          description: "Add at least one value to each required category on this step.",
          variant: "destructive",
        });
        return;
      }
      setStep(step + 1);
      return;
    }
    if (step === GROUPS.length + 2) {
      if (rooms.length === 0) {
        toast({
          title: "Add a room",
          description: "Each class needs a room. Add at least one before you continue.",
          variant: "destructive",
        });
        return;
      }
      setStep(step + 1);
      return;
    }
    if (step === GROUPS.length + 3) {
      if (terms.length === 0) {
        toast({
          title: "Create a term",
          description: "The app needs at least one academic term.",
          variant: "destructive",
        });
        return;
      }
      setStep(step + 1);
      return;
    }
    if (step === GROUPS.length + 4) {
      if (setupClasses.length === 0) {
        toast({
          title: isCollege ? "Create a programme and batch" : "Create a class",
          description: isCollege
            ? "Add the first programme, batch, and section before you continue."
            : "Add the first class, such as 1-A, before you continue.",
          variant: "destructive",
        });
        return;
      }
      if (!firstPlacementHasRoom) {
        toast({
          title: isCollege ? "Assign a room to the first section" : "Assign a room to the first class",
          description: isCollege
            ? "Pick a room when you save the programme."
            : "Pick a room when you save the first class.",
          variant: "destructive",
        });
        return;
      }
      onboardingService.markCompleteLocally();
      setStep(step + 1);
    }
  };

  if (loading || !orgReady) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Checking setup…
      </div>
    );
  }

  const isStaffStep = step === 1;
  const groupIndex = step >= 2 && step <= GROUPS.length + 1 ? step - 2 : -1;
  const isRoomStep = step === GROUPS.length + 2;
  const isTermStep = step === GROUPS.length + 3;
  const isClassStep = step === GROUPS.length + 4;
  const isDoneStep = step === GROUPS.length + 5;

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-secondary/10 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto max-w-3xl px-4 py-8">
        <div className="flex items-center gap-3 mb-6">
          <img src={logo} alt="Campusza" className="h-10 w-10 rounded-xl object-cover shadow" />
          <div>
            <p className="text-sm text-muted-foreground">Campusza</p>
            <h1 className="text-xl font-display font-bold">{isCollege ? "College setup" : "School setup"}</h1>
          </div>
        </div>

        <Progress value={progress} className="h-2 mb-6" />

        {step === 0 && (
          <Card className="shadow-xl border-border/50">
            <CardHeader>
              <CardTitle className="font-display text-2xl">{isCollege ? "Set up your college" : "Welcome — let’s set up your school"}</CardTitle>
              <CardDescription>
                {isCollege
                  ? "Start with faculty, then the lists, a room, and the first term. A section needs a room."
                  : "Start with staff, then the lists, a room, and the first term. A class needs a room."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="space-y-3">
                <li className="flex gap-3 text-sm">
                  {staffList.length > 0 ? (
                    <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                  ) : (
                    <Circle className="h-5 w-5 text-muted-foreground shrink-0" />
                  )}
                  <div>
                    <span className="font-medium">{isCollege ? "Faculty team" : "Staff team"}</span>
                    <span className="text-xs text-muted-foreground"> · start here</span>
                    <p className="text-muted-foreground text-xs">
                      {isCollege
                        ? "Add roles, departments, and your first faculty or admin users."
                        : "Add roles, departments, and your first teachers or admin users."}
                    </p>
                  </div>
                </li>
                {categories.map((c) => {
                  const ok = categoryHasValues(counts, c.category);
                  return (
                    <li key={c.category} className="flex gap-3 text-sm">
                      {ok ? (
                        <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                      ) : (
                        <Circle className="h-5 w-5 text-muted-foreground shrink-0" />
                      )}
                      <div>
                        <span className="font-medium">{c.label}</span>
                        {c.required ? (
                          <span className="text-xs text-muted-foreground"> · required</span>
                        ) : (
                          <span className="text-xs text-muted-foreground"> · optional</span>
                        )}
                        <p className="text-muted-foreground text-xs">{c.why}</p>
                      </div>
                    </li>
                  );
                })}
                <li className="flex gap-3 text-sm">
                  {rooms.length > 0 ? (
                    <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                  ) : (
                    <Circle className="h-5 w-5 text-muted-foreground shrink-0" />
                  )}
                  <div>
                    <span className="font-medium">Rooms</span>
                    <span className="text-xs text-muted-foreground"> · required</span>
                    <p className="text-muted-foreground text-xs">
                      {isCollege
                        ? "Add at least one room, such as Room 101. The first section needs a room."
                        : "Add at least one room, such as Room 101. The first class needs a room."}
                    </p>
                  </div>
                </li>
                <li className="flex gap-3 text-sm">
                  {status.hasTerm ? (
                    <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                  ) : (
                    <Circle className="h-5 w-5 text-muted-foreground shrink-0" />
                  )}
                  <div>
                    <span className="font-medium">{isCollege ? "First academic semester" : "First academic term"}</span>
                    <span className="text-xs text-muted-foreground"> · required</span>
                    <p className="text-muted-foreground text-xs">
                      {isCollege
                        ? "Sections, attendance, fees, and grades attach to a semester."
                        : "Classes, attendance, fees, and grades attach to a term."}
                    </p>
                  </div>
                </li>
                <li className="flex gap-3 text-sm">
                  {setupClasses.length > 0 ? (
                    <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                  ) : (
                    <Circle className="h-5 w-5 text-muted-foreground shrink-0" />
                  )}
                  <div>
                    <span className="font-medium">{isCollege ? "First programme and batch" : "First class"}</span>
                    <span className="text-xs text-muted-foreground"> · required</span>
                    <p className="text-muted-foreground text-xs">
                      {isCollege
                        ? "Create a programme, admission batch, and section after the room and the term."
                        : "Create one class, such as 1-A, after the room and the term."}
                    </p>
                  </div>
                </li>
              </ul>
              <p className="text-xs text-muted-foreground">
                Gender, blood group, attendance status, and similar system lists are already provided.
              </p>
              <Button variant="hero" className="w-full h-11" onClick={goNext}>
                Start setup
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        )}

        {isStaffStep && (
          <Card className="shadow-xl border-border/50">
            <CardHeader>
              <CardTitle className="font-display flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                Add staff
              </CardTitle>
              <CardDescription>
                Set up staff roles and departments, then invite your team. You can add more later under Staff.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {STAFF_STEP_CATEGORIES.map((cat) => {
                const spec = categories.find((c) => c.category === cat)!;
                return (
                  <CategoryBlock
                    key={cat}
                    spec={spec}
                    existing={getReferenceValuesByCategory(refs, cat)}
                    busy={busy}
                    dismissedSuggestionCodes={dismissedSuggestions[cat] ?? []}
                    onAdd={(name, code) => addValue(spec, name, code)}
                    onAddSuggested={(items) => addSuggested(spec, items)}
                    onRemove={removeValue}
                    onDismissSuggestion={(code) => dismissSuggestion(cat, code)}
                  />
                );
              })}

              <div className="rounded-lg border border-border/60 p-4 space-y-4">
                <div>
                  <h3 className="font-semibold text-foreground">Staff member</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Optional now — add at least one role and department above to enable this form.
                  </p>
                </div>
                {staffList.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {staffList.map((s) => (
                      <Badge key={s.id} variant="secondary" className="font-normal">
                        {s.fullName || `${s.firstName} ${s.lastName}`.trim()}
                      </Badge>
                    ))}
                  </div>
                ) : null}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>First name</Label>
                    <Input
                      value={staffForm.firstName}
                      onChange={(e) => setStaffForm({ ...staffForm, firstName: e.target.value })}
                      placeholder="Sarah"
                      disabled={busy || !staffStepReady()}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Last name</Label>
                    <Input
                      value={staffForm.lastName}
                      onChange={(e) => setStaffForm({ ...staffForm, lastName: e.target.value })}
                      placeholder="Johnson"
                      disabled={busy || !staffStepReady()}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={staffForm.email}
                    onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                    placeholder={isCollege ? orgTerms(true).staffEmailPlaceholder : orgTerms(false).staffEmailPlaceholder}
                    disabled={busy || !staffStepReady()}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Role</Label>
                    <Select
                      value={staffForm.role}
                      onValueChange={(v) => setStaffForm({ ...staffForm, role: v as Staff["role"] })}
                      disabled={busy || !staffStepReady()}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="teacher">{isCollege ? "Faculty" : "Teacher"}</SelectItem>
                        <SelectItem value="administrator">Administrator</SelectItem>
                        <SelectItem value="counselor">Counselor</SelectItem>
                        <SelectItem value="coach">Coach</SelectItem>
                        <SelectItem value="librarian">Librarian</SelectItem>
                        <SelectItem value="nurse">Nurse</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Department</Label>
                    <Select
                      value={staffForm.department}
                      onValueChange={(v) => setStaffForm({ ...staffForm, department: v })}
                      disabled={busy || !staffStepReady()}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select department" />
                      </SelectTrigger>
                      <SelectContent>
                        {departmentOptions.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  className="w-full"
                  disabled={busy || !staffStepReady()}
                  onClick={() => void addStaffMember()}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add staff member
                </Button>
              </div>

              <div className="flex justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(step - 1)}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
                <Button variant="hero" onClick={goNext} disabled={busy}>
                  Continue
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {groupIndex >= 0 && (
          <Card className="shadow-xl border-border/50">
            <CardHeader>
              <CardTitle className="font-display">{GROUPS[groupIndex].title}</CardTitle>
              <CardDescription>{GROUPS[groupIndex].description}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {GROUPS[groupIndex].categories.map((cat) => {
                const spec = categories.find((c) => c.category === cat)!;
                return (
                  <CategoryBlock
                    key={cat}
                    spec={spec}
                    existing={getReferenceValuesByCategory(refs, cat)}
                    busy={busy}
                    dismissedSuggestionCodes={dismissedSuggestions[cat] ?? []}
                    onAdd={(name, code) => addValue(spec, name, code)}
                    onAddSuggested={(items) => addSuggested(spec, items)}
                    onRemove={removeValue}
                    onDismissSuggestion={(code) => dismissSuggestion(cat, code)}
                  />
                );
              })}
              <div className="flex justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(step - 1)}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
                <Button variant="hero" onClick={goNext} disabled={busy}>
                  Continue
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {isRoomStep && (
          <Card className="shadow-xl border-border/50">
            <CardHeader>
              <CardTitle className="font-display flex items-center gap-2">
                <DoorOpen className="h-5 w-5 text-primary" />
                Add rooms
              </CardTitle>
              <CardDescription>
                {isCollege
                  ? "A room is where a section meets, like Room 101. Add at least one. You can add more later on Sections."
                  : "A room is where a class meets, like Room 101. Add at least one. You can add more later on Classes."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {rooms.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {rooms.map((room) => (
                    <Badge key={room.id} variant="secondary" className="font-normal">
                      {room.name}
                      {room.capacity > 0 ? ` · ${room.capacity}` : ""}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No rooms yet. Add one to continue.</p>
              )}
              <div className="space-y-2">
                <Label htmlFor="setup-room-name">Room name *</Label>
                <Input
                  id="setup-room-name"
                  placeholder="Room 101"
                  value={roomForm.name}
                  onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="setup-room-capacity">How many students fit *</Label>
                <Input
                  id="setup-room-capacity"
                  type="number"
                  min={1}
                  value={roomForm.capacity}
                  onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
                />
              </div>
              <Button variant="hero" className="w-full" onClick={() => void saveRoom()} disabled={busy}>
                <Plus className="h-4 w-4 mr-2" />
                Save room
              </Button>
              <div className="flex justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(step - 1)}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
                <Button variant="hero" onClick={goNext} disabled={busy || rooms.length === 0}>
                  Continue
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {isTermStep && (
          <Card className="shadow-xl border-border/50">
            <CardHeader>
              <CardTitle className="font-display flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" />
                {isCollege ? "Year and semester" : "Create your first term"}
              </CardTitle>
              <CardDescription>
                {isCollege
                  ? "Name the semester, for example Odd semester 2026, and set its dates. Semester 1 of the programme uses this term."
                  : "Example: Term 1 for this academic year. Add Term 2 and Term 3 later with the same year."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {terms.length > 0 ? (
                <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
                  {terms.length} term{terms.length === 1 ? "" : "s"} already created
                  {terms[0] ? ` (latest: ${terms[0].name})` : ""}.
                </div>
              ) : null}

              <div className="space-y-2">
                <Label>Academic year</Label>
                <Select
                  value={termForm.academicYear}
                  onValueChange={(v) => {
                    const nextName = suggestTermNameForYear(terms, v, refs, isCollege);
                    const yName = academicYears.find((y) => y.id === v)?.name || v;
                    const existingForYear = terms.filter((t) => termMatchesAcademicYear(t, v, refs));
                    const bounds = academicYearStartEnd(yName);
                    setTermForm((prev) => ({
                      ...prev,
                      academicYear: v,
                      name: nextName,
                      startDate: existingForYear.length === 0 ? bounds.startDate : prev.startDate,
                      endDate: existingForYear.length === 0 ? bounds.endDate : prev.endDate,
                    }));
                    if (existingForYear.length === 0) {
                      setPlannedTerms(buildSchoolTermPlan(yName, termCountChoice));
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select academic year" />
                  </SelectTrigger>
                  <SelectContent>
                    {academicYears.map((y) => (
                      <SelectItem key={y.id} value={y.id}>
                        {shortYear(y.name) || y.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!isCollege && termsForSelectedYear.length === 0 ? (
                <div className="space-y-2">
                  <Label>How many terms in this academic year?</Label>
                  <Select
                    value={String(termCountChoice)}
                    onValueChange={(v) => {
                      const count = Number(v) as 1 | 2 | 3;
                      setTermCountChoice(count);
                      const yName =
                        academicYears.find((y) => y.id === termForm.academicYear)?.name ||
                        termForm.academicYear;
                      const plan = buildSchoolTermPlan(yName, count);
                      setPlannedTerms(plan);
                      if (count === 1 && plan[0]) {
                        setTermForm((prev) => ({
                          ...prev,
                          name: plan[0].name,
                          startDate: plan[0].startDate,
                          endDate: plan[0].endDate,
                        }));
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 term (covers full year: 1 Jun – 31 Mar)</SelectItem>
                      <SelectItem value="2">2 terms (Term 1 &amp; Term 2)</SelectItem>
                      <SelectItem value="3">3 terms (Term 1, Term 2 &amp; Term 3)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Default covers the whole school year so exams and calendars fit right away.
                  </p>
                </div>
              ) : null}
              {!isCollege && termsForSelectedYear.length === 0 && termCountChoice > 1 ? (
                <div className="space-y-3">
                  {(plannedTerms.length === termCountChoice
                    ? plannedTerms
                    : buildSchoolTermPlan(
                        academicYears.find((y) => y.id === termForm.academicYear)?.name || termForm.academicYear,
                        termCountChoice
                      )
                  ).map((item, idx) => (
                    <div key={idx} className="rounded-lg border p-3 space-y-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Term {idx + 1} name</Label>
                        <Input
                          value={item.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPlannedTerms((prev) =>
                              prev.map((row, rIdx) => (rIdx === idx ? { ...row, name: val } : row))
                            );
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Start date</Label>
                          <Input
                            type="date"
                            value={item.startDate}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPlannedTerms((prev) =>
                                prev.map((row, rIdx) => (rIdx === idx ? { ...row, startDate: val } : row))
                              );
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">End date</Label>
                          <Input
                            type="date"
                            value={item.endDate}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPlannedTerms((prev) =>
                                prev.map((row, rIdx) => (rIdx === idx ? { ...row, endDate: val } : row))
                              );
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label>Term name</Label>
                    <Input
                      value={termForm.name}
                      onChange={(e) => setTermForm({ ...termForm, name: e.target.value })}
                      placeholder="Term 1"
                    />
                  </div>
                  {termNameConflict ? (
                    <p className="text-xs text-destructive">
                      &quot;{termForm.name.trim()}&quot; already exists for this academic year — choose another name or
                      year.
                    </p>
                  ) : null}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label>Start date</Label>
                      <Input
                        type="date"
                        value={termForm.startDate}
                        onChange={(e) => setTermForm({ ...termForm, startDate: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>End date</Label>
                      <Input
                        type="date"
                        value={termForm.endDate}
                        onChange={(e) => setTermForm({ ...termForm, endDate: e.target.value })}
                      />
                    </div>
                  </div>
                </>
              )}
              {termForm.academicYear && termsForSelectedYear.length > 0 ? (
                <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground">
                    Terms for{" "}
                    {shortYear(resolveReferenceValueName(refs, ReferenceValueCategory.ACADEMIC_YEAR, termForm.academicYear)) ||
                      shortYear(termForm.academicYear) ||
                      "this year"}
                  </p>
                  <ul className="list-disc pl-4">
                    {termsForSelectedYear.map((t) => (
                      <li key={t.id}>
                        {t.name}
                        {t.startDate && t.endDate ? ` (${formatDateIndian(t.startDate)} → ${formatDateIndian(t.endDate)})` : ""}
                      </li>
                    ))}
                  </ul>
                  <p>
                    {isCollege
                      ? "An academic year can hold Semester 1, Semester 2. Each name is unique in that year. The next year can use Semester 1 again."
                      : "A school year can hold Term 1, Term 2, and Term 3. Each name is unique in that year. The next year can use Term 1 again."}
                  </p>
                </div>
              ) : null}
              <div className="space-y-2">
                <Label>Notes (optional)</Label>
                <Textarea
                  rows={2}
                  value={termForm.description}
                  onChange={(e) => setTermForm({ ...termForm, description: e.target.value })}
                />
              </div>
              <Button
                variant="hero"
                className="w-full"
                onClick={() => void saveTerm()}
                disabled={busy || (!(!isCollege && termsForSelectedYear.length === 0 && termCountChoice > 1) && termNameConflict)}
              >
                <Plus className="h-4 w-4 mr-2" />
                {!isCollege && termsForSelectedYear.length === 0 && termCountChoice > 1
                  ? `Save ${termCountChoice} terms`
                  : "Save term"}
              </Button>
              <div className="flex justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(step - 1)}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
                <Button variant="hero" onClick={goNext} disabled={busy || terms.length === 0}>
                  Continue
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {isClassStep && isCollege && (
          <Card className="shadow-xl border-border/50">
            <CardHeader>
              <CardTitle className="font-display flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-primary" />
                Create your first programme and batch
              </CardTitle>
              <CardDescription>
                Department, then the degree, the batch, and section A. Semester 1 is created with the programme. Its subject is used on the timetable, exams, marks, and fees for that section.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {setupClasses.length > 0 ? (
                <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
                  {setupClasses.map((item) => item.name).join(", ")} saved.
                </div>
              ) : null}
              <div className="space-y-2">
                <Label>Department *</Label>
                <Input value={programmeForm.department} onChange={(e) => setProgrammeForm({ ...programmeForm, department: e.target.value })} placeholder="Computer Science" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Programme code *</Label>
                  <Input value={programmeForm.code} onChange={(e) => setProgrammeForm({ ...programmeForm, code: e.target.value })} placeholder="BSC-CS" />
                </div>
                <div className="space-y-2">
                  <Label>Years *</Label>
                  <Select value={programmeForm.years} onValueChange={(years) => setProgrammeForm({ ...programmeForm, years })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3">3 years · 6 semesters</SelectItem>
                      <SelectItem value="4">4 years · 8 semesters</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Programme *</Label>
                <Input value={programmeForm.name} onChange={(e) => setProgrammeForm({ ...programmeForm, name: e.target.value })} placeholder="B.Sc Computer Science" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Batch *</Label>
                  <Input value={programmeForm.batch} onChange={(e) => setProgrammeForm({ ...programmeForm, batch: e.target.value })} placeholder="2026-29" />
                </div>
                <div className="space-y-2">
                  <Label>Section *</Label>
                  <Input value={programmeForm.section} onChange={(e) => setProgrammeForm({ ...programmeForm, section: e.target.value })} placeholder="A" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>First semester subject</Label>
                <Input value={programmeForm.subject} onChange={(e) => setProgrammeForm({ ...programmeForm, subject: e.target.value })} placeholder="Programming in C" />
              </div>
              <div className="space-y-2">
                <Label>Room *</Label>
                <Select
                  value={programmeForm.roomId}
                  onValueChange={(roomId) => setProgrammeForm({ ...programmeForm, roomId })}
                >
                  <SelectTrigger><SelectValue placeholder="Choose a room" /></SelectTrigger>
                  <SelectContent>
                    {rooms.map((room) => (
                      <SelectItem key={room.id} value={room.id}>{room.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button variant="hero" className="w-full" onClick={() => void saveProgramme()} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
                {busy ? "Saving programme…" : "Save programme"}
              </Button>
              <div className="flex justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(step - 1)}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
                <Button variant="hero" onClick={goNext} disabled={busy || setupClasses.length === 0 || !firstPlacementHasRoom}>
                  Continue
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {isClassStep && !isCollege && (
          <Card className="shadow-xl border-border/50">
            <CardHeader>
              <CardTitle className="font-display flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-primary" />
                Create your first class
              </CardTitle>
              <CardDescription>
                Example: grade 1, section A, in {rooms[0]?.name || "Room 101"}. The year is {shortYear(academicYears.find((item) => item.id === termForm.academicYear)?.name) || "2026-27"}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {setupClasses.length > 0 ? (
                <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
                  {setupClasses.map((item) => item.name).join(", ")} saved.
                </div>
              ) : null}
              <div className="space-y-2">
                <Label>Grade *</Label>
                <Select value={classForm.grade} onValueChange={(grade) => setClassForm({ ...classForm, grade })}>
                  <SelectTrigger><SelectValue placeholder="Choose a grade" /></SelectTrigger>
                  <SelectContent>
                    {getReferenceValuesByCategory(refs, ReferenceValueCategory.GRADE).map((item) => (
                      <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Section *</Label>
                <Select value={classForm.section} onValueChange={(section) => setClassForm({ ...classForm, section })}>
                  <SelectTrigger><SelectValue placeholder="Choose a section" /></SelectTrigger>
                  <SelectContent>
                    {getReferenceValuesByCategory(refs, ReferenceValueCategory.CLASS_SECTION).map((item) => (
                      <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Room *</Label>
                <Select value={classForm.roomId} onValueChange={(roomId) => setClassForm({ ...classForm, roomId })}>
                  <SelectTrigger><SelectValue placeholder="Choose a room" /></SelectTrigger>
                  <SelectContent>
                    {rooms.map((room) => (
                      <SelectItem key={room.id} value={room.id}>{room.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button variant="hero" className="w-full" onClick={() => void saveClass()} disabled={busy}>
                <Plus className="h-4 w-4 mr-2" />
                Save class
              </Button>
              <div className="flex justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(step - 1)}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
                <Button variant="hero" onClick={goNext} disabled={busy || setupClasses.length === 0 || !firstPlacementHasRoom}>
                  Continue
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {isDoneStep && (
          <Card className="shadow-xl border-border/50">
            <CardHeader>
              <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-green-100">
                <Check className="h-7 w-7 text-green-700" />
              </div>
              <CardTitle className="font-display text-center">You’re ready to use Campusza</CardTitle>
              <CardDescription className="text-center">
                {isCollege
                  ? "Reference lists and a term are in place. Add more sections, faculty, and students."
                  : "Reference lists and a term are in place. Add more classes, staff, and students."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button variant="hero" className="w-full h-11" onClick={() => void finish()}>
                <GraduationCap className="h-4 w-4 mr-2" />
                Go to dashboard
              </Button>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Button variant="outline" asChild>
                  <Link to="/admin/staff">{isCollege ? "Add faculty" : "Add staff"}</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/admin/classes">{isCollege ? "Add sections" : "Add classes"}</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/admin/students">Add students</Link>
                </Button>
              </div>
              <p className="text-center text-xs text-muted-foreground">
                You can change these lists anytime under Settings → References.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default AdminOnboarding;
