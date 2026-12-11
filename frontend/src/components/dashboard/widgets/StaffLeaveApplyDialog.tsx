import { useState } from "react";
import axios from "axios";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { staffLeaveService } from "@/services/staff-leave.service";
import { emitStaffLeaveSubmitted } from "@/utils/staff-leave-events";
import { describeApiError } from "@/utils/api-error";
import { CalendarDays } from "lucide-react";
import type { LeaveType } from "@/models/staff.model";

type LeaveFieldErrors = {
  leaveType?: string;
  startDate?: string;
  endDate?: string;
  reason?: string;
  form?: string;
};

function parseServerLeaveErrors(error: unknown): LeaveFieldErrors {
  const next: LeaveFieldErrors = {};
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { errors?: Record<string, string[]>; message?: string; title?: string }
      | undefined;
    if (data?.errors && typeof data.errors === "object") {
      for (const [key, messages] of Object.entries(data.errors)) {
        const msg = Array.isArray(messages) ? messages[0] : String(messages || "");
        if (!msg) continue;
        const lower = key.toLowerCase();
        if (lower.includes("leavetype")) next.leaveType = msg;
        else if (lower.includes("startdate")) next.startDate = msg;
        else if (lower.includes("enddate")) next.endDate = msg;
        else if (lower.includes("reason")) next.reason = msg;
        else if (!next.form) next.form = msg;
      }
    }
  }
  if (!next.leaveType && !next.startDate && !next.endDate && !next.reason && !next.form) {
    next.form = describeApiError(error, "Could not submit your leave request. Please try again.");
  }
  return next;
}

export function StaffLeaveApplyDialog() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveType>("casual");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<LeaveFieldErrors>({});

  const validate = (): LeaveFieldErrors => {
    const next: LeaveFieldErrors = {};
    if (!leaveType) next.leaveType = "Pick a leave type.";
    if (!startDate) next.startDate = "Pick a start date.";
    if (!endDate) next.endDate = "Pick an end date.";
    if (startDate && endDate && endDate < startDate) {
      next.endDate = "End date must be on or after the start date.";
    }
    if (!reason.trim()) next.reason = "Enter a reason for your leave.";
    return next;
  };

  const submit = async () => {
    const fieldErrors = validate();
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await staffLeaveService.create({
        leaveType,
        startDate,
        endDate,
        reason: reason.trim(),
        status: "pending",
      });
      toast({ title: "Leave submitted", description: "Pending admin approval." });
      emitStaffLeaveSubmitted();
      setOpen(false);
      setReason("");
      setErrors({});
    } catch (error) {
      const parsed = parseServerLeaveErrors(error);
      setErrors(parsed);
      toast({
        title: "Could not submit leave",
        description: parsed.form || parsed.startDate || parsed.endDate || parsed.reason || parsed.leaveType,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setErrors({});
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <CalendarDays className="w-4 h-4 mr-2" />
          Apply for leave
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Apply for leave</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label>Leave type</Label>
            <Select
              value={leaveType}
              onValueChange={(v) => {
                setLeaveType(v as LeaveType);
                setErrors((prev) => ({ ...prev, leaveType: undefined, form: undefined }));
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="casual">Casual</SelectItem>
                <SelectItem value="sick">Sick</SelectItem>
                <SelectItem value="earned">Earned</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
            {errors.leaveType ? <p className="text-xs text-destructive mt-1">{errors.leaveType}</p> : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Start date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (!endDate) setEndDate(val);
                  setErrors((prev) => ({ ...prev, startDate: undefined, endDate: undefined, form: undefined }));
                }}
              />
              {errors.startDate ? <p className="text-xs text-destructive mt-1">{errors.startDate}</p> : null}
            </div>
            <div>
              <Label>End date</Label>
              <Input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setErrors((prev) => ({ ...prev, endDate: undefined, form: undefined }));
                }}
              />
              {errors.endDate ? <p className="text-xs text-destructive mt-1">{errors.endDate}</p> : null}
            </div>
          </div>
          <div>
            <Label>Reason</Label>
            <Textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setErrors((prev) => ({ ...prev, reason: undefined, form: undefined }));
              }}
              rows={3}
            />
            {errors.reason ? <p className="text-xs text-destructive mt-1">{errors.reason}</p> : null}
          </div>
          {errors.form ? <p className="text-xs text-destructive">{errors.form}</p> : null}
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={saving}>
            {saving ? "Submitting…" : "Submit request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
