import { useState } from "react";
import axios from "axios";
import { Plus } from "lucide-react";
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
import { staffService } from "@/services/staff.service";
import type { Staff, StaffRole } from "@/models/staff.model";

const ROLE_OPTIONS: { value: StaffRole; label: string }[] = [
  { value: "teacher", label: "Teacher" },
  { value: "administrator", label: "Administrator" },
  { value: "counselor", label: "Counselor" },
  { value: "coach", label: "Coach" },
  { value: "librarian", label: "Librarian" },
  { value: "nurse", label: "Nurse" },
  { value: "other", label: "Other" },
];

/** Keep the list open, and still let each box in the form be clicked. */
function keepFooterOpen(event: React.PointerEvent) {
  event.stopPropagation();
  const target = event.target as HTMLElement;
  const field = target.closest("input, textarea, select");
  if (field instanceof HTMLSelectElement) return;
  if (field instanceof HTMLElement) {
    event.preventDefault();
    field.focus();
    return;
  }
  if (!target.closest("button")) event.preventDefault();
}

function saveErrorMessage(err: unknown): string {
  if (!axios.isAxiosError(err)) return "Could not save staff";
  const data = err.response?.data;
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data) as { message?: string };
      if (parsed.message) return parsed.message;
    } catch {
      /* ignore */
    }
  }
  if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
    return data.message;
  }
  return "Could not save staff";
}

export type ClassStaffOption = { id: string; name: string; department?: string };

type ClassStaffPickerProps = {
  staffId?: string;
  staffName?: string;
  emptyLabel: string;
  placeholder: string;
  staffOptions: ClassStaffOption[];
  departmentOptions: Array<{ id: string; name: string }>;
  selectValue: (staffId?: string, staffName?: string) => string;
  onStaffChange: (staff: ClassStaffOption | null) => void;
  onStaffListRefresh: () => Promise<ClassStaffOption[]>;
  triggerClassName?: string;
  contentClassName?: string;
};

/** Staff dropdown. The last row adds a person without leaving the list. */
export function ClassStaffPicker({
  staffId,
  staffName,
  emptyLabel,
  placeholder,
  staffOptions,
  departmentOptions,
  selectValue,
  onStaffChange,
  onStaffListRefresh,
  triggerClassName,
  contentClassName,
}: ClassStaffPickerProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [role, setRole] = useState<StaffRole>("teacher");

  const startAdd = () => {
    setFirstName("");
    setLastName("");
    setEmail("");
    setDepartment("");
    setRole("teacher");
    setAdding(true);
    setOpen(false);
  };

  const handleSave = async () => {
    const first = firstName.trim();
    const last = lastName.trim();
    const mail = email.trim();
    if (!first || !last || !mail) {
      toast({ title: "First name, last name, and email are required", variant: "destructive" });
      return;
    }
    if (!mail.includes("@")) {
      toast({ title: "Enter a real email", variant: "destructive" });
      return;
    }
    if (departmentOptions.length === 0 || !department) {
      toast({
        title: "Pick a department",
        description: departmentOptions.length === 0 ? "Add a department in Settings first." : undefined,
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const created: Staff = await staffService.create({
        staffId: `STF-${Date.now()}`,
        firstName: first,
        lastName: last,
        fullName: `${first} ${last}`,
        email: mail,
        phone: "",
        role,
        department,
        subjects: [],
        joiningDate: new Date().toISOString(),
        status: "active",
      });
      const list = await onStaffListRefresh();
      const optionId = created.staffId || created.id;
      const option =
        list.find((s) => s.id === optionId || s.id === created.id) ??
        ({
          id: optionId,
          name: created.fullName || `${first} ${last}`,
          department: created.department,
        } satisfies ClassStaffOption);
      onStaffChange(option);
      toast({
        title: "Staff added",
        description: `${option.name} is selected. They get an email to set a password.`,
      });
      setAdding(false);
      setOpen(false);
    } catch (err) {
      toast({ title: saveErrorMessage(err), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <Select
        open={open}
        onOpenChange={setOpen}
        value={selectValue(staffId, staffName)}
        onValueChange={(value) => {
          if (value === "none") {
            onStaffChange(null);
            return;
          }
          onStaffChange(staffOptions.find((staff) => staff.id === value) ?? null);
        }}
      >
        <SelectTrigger className={triggerClassName ?? "w-full min-w-0"}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className={contentClassName ?? "max-h-80"}>
          <SelectItem value="none">{emptyLabel}</SelectItem>
          {staffOptions.length === 0 ? (
            <div className="px-2 py-1.5 text-sm text-muted-foreground">No staff yet</div>
          ) : (
            staffOptions.map((staff) => (
              <SelectItem key={staff.id} value={staff.id}>
                {staff.department?.trim() ? `${staff.name} - ${staff.department.trim()}` : staff.name}
              </SelectItem>
            ))
          )}
          <div
            className="sticky bottom-0 border-t border-border bg-popover p-1"
            onPointerDown={keepFooterOpen}
            onPointerUp={(event) => event.stopPropagation()}
          >
            <Button type="button" variant="ghost" size="sm" className="h-8 w-full justify-start" onClick={startAdd}>
              <Plus className="h-4 w-4 mr-2" />
              Add staff
            </Button>
          </div>
        </SelectContent>
      </Select>
      {adding ? (
        <div className="space-y-2 rounded-md border border-border bg-muted/30 p-2">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Add staff</p>
          <div className="grid grid-cols-2 gap-1.5">
            <Input
              className="h-8 text-sm"
              placeholder="First name"
              value={firstName}
              autoFocus
              disabled={saving}
              onChange={(e) => setFirstName(e.target.value)}
            />
            <Input
              className="h-8 text-sm"
              placeholder="Last name"
              value={lastName}
              disabled={saving}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
          <Input
            className="h-8 text-sm"
            type="email"
            placeholder="Email"
            value={email}
            disabled={saving}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSave();
              }
            }}
          />
          <select
            className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={department}
            disabled={saving}
            onChange={(e) => setDepartment(e.target.value)}
          >
            <option value="">Department</option>
            {departmentOptions.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>
          <select
            className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={role}
            disabled={saving}
            onChange={(e) => setRole(e.target.value as StaffRole)}
          >
            {ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 flex-1"
              disabled={saving}
              onClick={() => setAdding(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 flex-1"
              disabled={saving || !firstName.trim() || !lastName.trim() || !email.trim()}
              onClick={() => void handleSave()}
            >
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
