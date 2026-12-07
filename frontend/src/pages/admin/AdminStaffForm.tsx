import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, Loader2, X } from "lucide-react";
import { StaffInviteLinkDialog } from "@/components/admin/StaffInviteLinkDialog";
import { useToast } from "@/hooks/use-toast";
import { staffService } from "@/services/staff.service";
import { describeApiError } from "@/utils/api-error";
import type { Staff, StaffRole, StaffStatus } from "@/models/staff.model";
import { cn } from "@/lib/utils";
import { pageService, mapReferenceValuesFromPage } from "@/services/page.service";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  normalizeReferenceValueIds,
  resolveReferenceValueId,
  resolveReferenceValueName,
  type ReferenceValue,
} from "@/models/referencevalue.model";
import { useOrgType } from "@/hooks/use-org-type";
import { getStaffRoleLabel } from "@/models/staff.model";

const BASE_ROLE_OPTIONS: { value: StaffRole; label: string }[] = [
  { value: "teacher", label: "Teacher" },
  { value: "administrator", label: "Administrator" },
  { value: "counselor", label: "Counselor" },
  { value: "coach", label: "Coach" },
  { value: "librarian", label: "Librarian" },
  { value: "nurse", label: "Nurse" },
  { value: "other", label: "Other" },
];

const COLLEGE_EXTRA_ROLES: { value: string; label: string }[] = [
  { value: "faculty", label: "Faculty" },
  { value: "hod", label: "HOD" },
  { value: "section_advisor", label: "Section advisor" },
];

const STATUS_OPTIONS: { value: StaffStatus; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "on_leave", label: "On Leave" },
  { value: "inactive", label: "Inactive" },
  { value: "suspended", label: "Suspended" },
];

type StaffFormValues = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: StaffRole;
  department: string;
  status: StaffStatus;
  subjects: string[];
};

const emptyForm = (): StaffFormValues => ({
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  role: "teacher",
  department: "",
  status: "active",
  subjects: [],
});

function asRole(value: string | undefined, roleOptions: { value: string }[]): StaffRole {
  return roleOptions.some((option) => option.value === value) ? (value as StaffRole) : "teacher";
}

function asStatus(value: string | undefined): StaffStatus {
  return STATUS_OPTIONS.some((option) => option.value === value) ? (value as StaffStatus) : "active";
}

function departmentValidationMessage(department: string, options: { id: string }[]): string | null {
  if (options.length === 0) {
    return "No departments available. Add departments in Settings first.";
  }
  if (!department?.trim() || !options.some((o) => o.id === department)) {
    return "Please select a department.";
  }
  return null;
}

const AdminStaffForm = ({ mode }: { mode: "create" | "edit" }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isCollege, terms } = useOrgType();
  const [referenceValues, setReferenceValues] = useState<ReferenceValue[]>([]);
  const [existing, setExisting] = useState<Staff | null>(null);
  const [form, setForm] = useState<StaffFormValues>(emptyForm);
  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const [missing, setMissing] = useState(false);
  const [departmentError, setDepartmentError] = useState<string | null>(null);
  const [inviteDialog, setInviteDialog] = useState<{
    open: boolean;
    email: string;
    url: string;
    message: string;
    navigateOnClose: boolean;
  }>({
    open: false,
    email: "",
    url: "",
    message: "",
    navigateOnClose: false,
  });

  const departmentOptions = useMemo(
    () => getReferenceValuesByCategory(referenceValues, ReferenceValueCategory.DEPARTMENT),
    [referenceValues]
  );
  const subjectOptions = useMemo(
    () => getReferenceValuesByCategory(referenceValues, ReferenceValueCategory.SUBJECT),
    [referenceValues]
  );
  const roleOptions = useMemo(() => {
    const college = Boolean(isCollege);
    const fromRefs = getReferenceValuesByCategory(referenceValues, ReferenceValueCategory.STAFF_ROLE)
      .map((r) => {
        let value = (r.code || r.name || "").trim().toLowerCase().replace(/[\s-]+/g, "_") || r.id;
        if (college && value === "teacher") {
          value = "faculty";
        }
        return {
          value,
          label: getStaffRoleLabel(r.name || r.code, college),
        };
      })
      .filter((r) => r.value);
    const base = college
      ? [
          ...COLLEGE_EXTRA_ROLES,
          ...BASE_ROLE_OPTIONS.filter((o) => o.value !== "teacher"),
          ...(existing?.role === "teacher" ? [{ value: "teacher" as StaffRole, label: "Faculty (legacy)" }] : []),
        ]
      : BASE_ROLE_OPTIONS;
    const merged: { value: string; label: string }[] = [];
    for (const opt of [...base, ...fromRefs]) {
      if (!merged.some((m) => m.value === opt.value)) {
        merged.push(opt);
      }
    }
    return merged.length > 0 ? merged : base;
  }, [referenceValues, isCollege, existing?.role]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setMissing(false);
      try {
        const page = await pageService.getAdminStaffPage();
        const refs = mapReferenceValuesFromPage(
          Array.isArray(page.referencevalues) ? page.referencevalues : []
        ) as ReferenceValue[];
        if (cancelled) return;
        setReferenceValues(refs);

        if (mode !== "edit") {
          if (isCollege) {
            setForm((prev) => ({
              ...prev,
              role: prev.role === "teacher" ? ("faculty" as StaffRole) : prev.role,
            }));
          }
          return;
        }
        if (!id) {
          setMissing(true);
          return;
        }
        const staff = await staffService.getById(id);
        if (cancelled) return;
        if (!staff?.id) {
          setMissing(true);
          return;
        }
        setExisting(staff);
        setForm({
          firstName: staff.firstName || "",
          lastName: staff.lastName || "",
          email: staff.email || "",
          phone: staff.phone || "",
          role: asRole(staff.role, [
            ...BASE_ROLE_OPTIONS,
            ...COLLEGE_EXTRA_ROLES,
            ...getReferenceValuesByCategory(refs, ReferenceValueCategory.STAFF_ROLE).map((r) => ({
              value: (r.code || r.name || "").trim().toLowerCase().replace(/[\s-]+/g, "_") || r.id,
            })),
          ]),
          department: resolveReferenceValueId(refs, ReferenceValueCategory.DEPARTMENT, staff.department),
          status: asStatus(staff.status),
          subjects: normalizeReferenceValueIds(
            refs,
            ReferenceValueCategory.SUBJECT,
            Array.isArray(staff.subjects) ? staff.subjects : []
          ),
        });
      } catch {
        if (!cancelled) {
          if (mode === "edit") setMissing(true);
          toast({
            title: mode === "edit" ? "Failed to load staff" : "Failed to load form",
            description: "Please try again.",
            variant: "destructive",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [id, mode, toast]);

  const goBack = () => navigate("/admin/staff");

  const handleSave = async (sendInvite: boolean) => {
    const deptErr = departmentValidationMessage(form.department, departmentOptions);
    setDepartmentError(deptErr);
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim() || !form.role || deptErr) {
      toast({
        title: "Missing fields",
        description: deptErr || "First name, last name, email, department, and role are required.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      if (mode === "create") {
        const created = await staffService.create({
          ...form,
          staffId: `STF-${Date.now()}`,
          fullName: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
          joiningDate: new Date().toISOString(),
          status: form.status || "active",
          subjects: form.subjects,
        });
        if (sendInvite) {
          try {
            const inviteRes = await staffService.invite(created);
            if (inviteRes.emailSent) {
              toast({ title: `Invite sent to ${created.email || form.email}` });
              goBack();
              return;
            }
            setInviteDialog({
              open: true,
              email: created.email || form.email,
              url: inviteRes.setupUrl,
              message: inviteRes.message,
              navigateOnClose: true,
            });
            return;
          } catch (error) {
            toast({ title: "Staff added, invite not sent", description: describeApiError(error, "Nothing was sent."), variant: "destructive" });
          }
        } else {
          toast({ title: "Staff added", description: `${created.fullName || form.firstName} is not invited yet.` });
        }
      } else if (existing) {
        const updated = await staffService.update({
          ...existing,
          ...form,
          id: existing.id,
          staffId: existing.staffId,
          fullName: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
        });
        toast({
          title: "Staff Updated",
          description: `${updated.fullName || form.firstName}'s information has been updated successfully.`,
        });
      }
      goBack();
    } catch (error: unknown) {
      toast({
        title: mode === "create" ? "Add failed" : "Update failed",
        description: describeApiError(error, "Please check the entered information and try again."),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const noun = isCollege ? "Faculty" : "Staff";
  const title = mode === "create" ? `Add ${noun}` : `Edit ${noun}`;

  return (
    <DashboardLayout role="admin" userName="Admin User">
      <div className="space-y-6 max-w-3xl">
        <div className="flex items-start gap-3">
          <Button variant="outline" size="icon" onClick={goBack} title={`Back to ${noun.toLowerCase()}`}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">{title}</h1>
            <p className="text-muted-foreground mt-1">
              {mode === "create"
                ? `Enter the ${noun.toLowerCase()} member details to add them to the system.`
                : `Update the ${noun.toLowerCase()} member's information.`}
            </p>
          </div>
        </div>

        {loading ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : missing ? (
          <Card className="shadow-lg border-border/50">
            <CardContent className="pt-6 space-y-4">
              <p className="text-foreground">This staff member could not be found.</p>
              <Button variant="outline" onClick={goBack}>
                Back to staff
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="shadow-lg border-border/50">
            <CardContent className="pt-6">
              <div className="grid gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="staff-first-name">First Name</Label>
                    <Input
                      id="staff-first-name"
                      placeholder="Sarah"
                      value={form.firstName}
                      onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="staff-last-name">Last Name</Label>
                    <Input
                      id="staff-last-name"
                      placeholder="Johnson"
                      value={form.lastName}
                      onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="staff-email">Email</Label>
                  <Input
                    id="staff-email"
                    type="email"
                    placeholder={terms.staffEmailPlaceholder}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="staff-phone">Phone</Label>
                  <Input
                    id="staff-phone"
                    placeholder="+1 234 567 890"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="staff-role">Role</Label>
                    <Select value={form.role} onValueChange={(value) => setForm({ ...form, role: value as StaffRole })}>
                      <SelectTrigger id="staff-role">
                        <SelectValue placeholder="Select role" />
                      </SelectTrigger>
                      <SelectContent>
                        {roleOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="staff-department">Department</Label>
                    <Select
                      value={form.department || undefined}
                      onValueChange={(value) => {
                        setForm({ ...form, department: value });
                        setDepartmentError(null);
                      }}
                    >
                      <SelectTrigger
                        id="staff-department"
                        className={cn(departmentError && "border-destructive focus:ring-destructive")}
                      >
                        <SelectValue placeholder="Select department" />
                      </SelectTrigger>
                      <SelectContent>
                        {departmentOptions.length === 0 ? (
                          <SelectItem value="no-departments" disabled>
                            No departments available
                          </SelectItem>
                        ) : (
                          departmentOptions.map((dept) => (
                            <SelectItem key={dept.id} value={dept.id}>
                              {dept.name}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    {departmentError ? <p className="text-sm text-destructive">{departmentError}</p> : null}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Subjects</Label>
                  <Select
                    value=""
                    onValueChange={(value) => {
                      if (!value || value === "no-subjects") return;
                      if (form.subjects.includes(value)) return;
                      setForm({ ...form, subjects: [...form.subjects, value] });
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select subject(s)" />
                    </SelectTrigger>
                    <SelectContent>
                      {subjectOptions.length === 0 ? (
                        <SelectItem value="no-subjects" disabled>
                          No subjects available
                        </SelectItem>
                      ) : (
                        subjectOptions.map((subject) => (
                          <SelectItem key={subject.id} value={subject.id}>
                            {subject.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  {form.subjects.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {form.subjects.map((subjectId) => {
                        const name = resolveReferenceValueName(
                          referenceValues,
                          ReferenceValueCategory.SUBJECT,
                          subjectId
                        );
                        return (
                          <Badge key={subjectId} variant="secondary" className="font-normal gap-1 pl-2 pr-1 py-1">
                            <span>{name || subjectId}</span>
                            <button
                              type="button"
                              title={`Remove ${name || "subject"}`}
                              onClick={() =>
                                setForm({
                                  ...form,
                                  subjects: form.subjects.filter((item) => item !== subjectId),
                                })
                              }
                              className="rounded-full p-0.5 hover:bg-destructive/15 hover:text-destructive"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        );
                      })}
                    </div>
                  )}
                </div>
                {mode === "edit" && (
                  <div className="space-y-2">
                    <Label htmlFor="staff-status">Status</Label>
                    <Select
                      value={form.status}
                      onValueChange={(value) => setForm({ ...form, status: value as StaffStatus })}
                    >
                      <SelectTrigger id="staff-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {isCollege
                  ? "Invite to app emails this faculty member a password-setup link (or provides a copyable link if email is turned off)."
                  : "Invite to app emails this teacher a password-setup link (or provides a copyable link if email is turned off)."}
              </p>
              <div className="flex justify-end gap-2 mt-6">
                <Button variant="outline" onClick={goBack} disabled={saving}>
                  Cancel
                </Button>
                {mode === "create" ? (
                  <Button variant="outline" onClick={() => void handleSave(true)} disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Invite to app"}
                  </Button>
                ) : existing?.appInviteStatus === "active" ? (
                  <span className="self-center text-sm text-muted-foreground">Active</span>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSaving(true);
                      void staffService
                        .invite(existing!)
                        .then((res) => {
                          if (res.emailSent) {
                            toast({ title: `Invite sent to ${existing?.email || ""}` });
                          } else {
                            setInviteDialog({
                              open: true,
                              email: existing?.email || "",
                              url: res.setupUrl,
                              message: res.message,
                              navigateOnClose: false,
                            });
                          }
                        })
                        .catch((error) =>
                          toast({
                            title: "Invite not sent",
                            description: describeApiError(error, "Nothing was sent."),
                            variant: "destructive",
                          })
                        )
                        .finally(() => setSaving(false));
                    }}
                    disabled={saving || !existing}
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : existing?.appInviteStatus === "invited" ? "Resend invite" : "Invite to app"}
                  </Button>
                )}
                <Button variant="hero" onClick={() => void handleSave(false)} disabled={saving}>
                  {saving ? "Saving..." : mode === "create" ? `Add ${noun}` : "Save Changes"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <StaffInviteLinkDialog
          open={inviteDialog.open}
          onOpenChange={(open) => {
            setInviteDialog((prev) => ({ ...prev, open }));
            if (!open && inviteDialog.navigateOnClose) {
              goBack();
            }
          }}
          recipientEmail={inviteDialog.email}
          inviteUrl={inviteDialog.url}
          message={inviteDialog.message}
        />
      </div>
    </DashboardLayout>
  );
};

export default AdminStaffForm;
