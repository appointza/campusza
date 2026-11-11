import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Eye, Loader2, RefreshCw, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import {
  getLeaveStatusColor,
  getLeaveTypeLabel,
  getStaffRoleLabel,
  type LeaveStatus,
  type LeaveType,
  type Staff,
  type StaffLeave,
  type StaffRole,
} from "@/models/staff.model";
import { staffLeaveService } from "@/services/staff-leave.service";
import { staffService } from "@/services/staff.service";
import { formatDateRange, formatShortDate, toDateInputValue } from "@/utils/date";
import { STAFF_LEAVE_SUBMITTED_EVENT } from "@/utils/staff-leave-events";
import { describeApiError } from "@/utils/api-error";

const POLL_MS = 25_000;

function appliedSortKey(leave: StaffLeave): number {
  const t = Date.parse(leave.appliedDate || "");
  return Number.isNaN(t) ? 0 : t;
}

function designationFor(staff: Staff | undefined): string {
  if (!staff) return "—";
  const role = staff.role ? getStaffRoleLabel(staff.role as StaffRole) : "";
  if (role && staff.department) return `${role} · ${staff.department}`;
  return role || staff.department || "—";
}

function leaveTypeLabel(type: string | undefined): string {
  if (!type) return "—";
  const labeled = getLeaveTypeLabel(type as LeaveType);
  return labeled || type;
}

type DetailMode = "view" | "reject" | null;

export function StaffLeaveRequestsWidget() {
  const { toast } = useToast();
  const [leaves, setLeaves] = useState<StaffLeave[]>([]);
  const [staffById, setStaffById] = useState<Record<string, Staff>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selected, setSelected] = useState<StaffLeave | null>(null);
  const [detailMode, setDetailMode] = useState<DetailMode>(null);
  const [rejectReason, setRejectReason] = useState("");

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    if (!opts?.soft) setLoading(true);
    setError(false);
    try {
      const [allLeaves, staffList] = await Promise.all([
        staffLeaveService.getAll(),
        staffService.getAll().catch(() => [] as Staff[]),
      ]);
      setLeaves(Array.isArray(allLeaves) ? allLeaves.filter((l) => l.isActive !== false) : []);
      const map: Record<string, Staff> = {};
      for (const s of staffList) {
        if (s.id) map[s.id] = s;
      }
      setStaffById(map);
    } catch (err) {
      console.error("Failed to load staff leave requests", err);
      setError(true);
      if (!opts?.soft) {
        toast({
          title: "Could not load leave requests",
          description: describeApiError(err, "Please try again."),
          variant: "destructive",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onSubmitted = () => void load({ soft: true });
    const onStorage = (e: StorageEvent) => {
      if (e.key === STAFF_LEAVE_SUBMITTED_EVENT) onSubmitted();
    };
    window.addEventListener(STAFF_LEAVE_SUBMITTED_EVENT, onSubmitted);
    window.addEventListener("storage", onStorage);
    const timer = window.setInterval(() => void load({ soft: true }), POLL_MS);
    return () => {
      window.removeEventListener(STAFF_LEAVE_SUBMITTED_EVENT, onSubmitted);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(timer);
    };
  }, [load]);

  const pending = useMemo(
    () =>
      leaves
        .filter((l) => l.status === "pending")
        .sort((a, b) => appliedSortKey(b) - appliedSortKey(a)),
    [leaves],
  );

  const history = useMemo(
    () =>
      leaves
        .filter((l) => l.status === "approved" || l.status === "rejected")
        .sort((a, b) => appliedSortKey(b) - appliedSortKey(a)),
    [leaves],
  );

  const closeDetail = () => {
    setSelected(null);
    setDetailMode(null);
    setRejectReason("");
  };

  const decide = async (leave: StaffLeave, status: "approved" | "rejected", reason?: string) => {
    setBusyId(leave.id);
    try {
      const updated = await staffLeaveService.update({
        ...leave,
        status,
        approvedBy: status === "approved" ? "Admin" : leave.approvedBy,
        approvedDate:
          status === "approved" ? new Date().toISOString().slice(0, 10) : leave.approvedDate,
        rejectedReason: status === "rejected" ? (reason || "").trim() : "",
      });
      setLeaves((prev) => prev.map((l) => (l.id === leave.id ? updated : l)));
      toast({
        title: status === "approved" ? "Leave approved" : "Leave rejected",
        description: `${leave.staffName || "Staff"} has been notified.`,
      });
      closeDetail();
      await load({ soft: true });
    } catch (err) {
      toast({
        title: status === "approved" ? "Approve failed" : "Reject failed",
        description: describeApiError(err, "Please try again."),
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  };

  const renderLeaveMeta = (leave: StaffLeave) => (
    <div className="space-y-1 text-sm">
      <div>
        <span className="font-medium">{leave.staffName || "—"}</span>
        <span className="text-muted-foreground">
          {" "}
          · {designationFor(staffById[leave.staffId])}
        </span>
      </div>
      <div className="text-muted-foreground">
        {leaveTypeLabel(leave.leaveType)} ·{" "}
        {formatDateRange(toDateInputValue(leave.startDate), toDateInputValue(leave.endDate))} ·{" "}
        {leave.totalDays || "—"} day{leave.totalDays === 1 ? "" : "s"}
      </div>
      <div className="text-xs text-muted-foreground">
        Submitted {formatShortDate(toDateInputValue(leave.appliedDate)) || "—"}
      </div>
      {leave.reason ? <p className="text-sm line-clamp-2">{leave.reason}</p> : null}
    </div>
  );

  return (
    <>
      <Card className="shadow-lg border-border/50 border-l-4 border-l-amber-500">
        <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-2">
          <div>
            <CardTitle className="font-display text-lg">Staff leave requests</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Pending applications awaiting admin decision.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge variant={pending.length > 0 ? "destructive" : "secondary"}>
              {loading ? "—" : pending.length} pending
            </Badge>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label="Refresh leave requests"
              onClick={() => void load({ soft: true })}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading leave requests…
            </p>
          ) : error ? (
            <div className="space-y-2">
              <p className="text-sm text-destructive">Could not load leave requests.</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
                Retry
              </Button>
            </div>
          ) : pending.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending leave applications.</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {pending.map((leave) => (
                <li key={leave.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    {renderLeaveMeta(leave)}
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === leave.id}
                        onClick={() => {
                          setSelected(leave);
                          setDetailMode("view");
                        }}
                      >
                        <Eye className="mr-1 h-3.5 w-3.5" />
                        View
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-emerald-700"
                        disabled={busyId === leave.id}
                        onClick={() => void decide(leave, "approved")}
                      >
                        {busyId === leave.id ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="mr-1 h-3.5 w-3.5" />
                        )}
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-rose-700"
                        disabled={busyId === leave.id}
                        onClick={() => {
                          setSelected(leave);
                          setRejectReason("");
                          setDetailMode("reject");
                        }}
                      >
                        <X className="mr-1 h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="pt-1">
            <Button type="button" variant="link" className="h-auto p-0" onClick={() => setHistoryOpen(true)}>
              View all leave history
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={detailMode === "view" && !!selected}
        onOpenChange={(open) => {
          if (!open) closeDetail();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Leave request</DialogTitle>
          </DialogHeader>
          {selected ? (
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">Staff</div>
                <div className="font-medium">{selected.staffName}</div>
                <div className="text-muted-foreground">
                  {designationFor(staffById[selected.staffId])}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-muted-foreground">Type</div>
                  <div>{leaveTypeLabel(selected.leaveType)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Days</div>
                  <div>{selected.totalDays}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-muted-foreground">Dates</div>
                  <div>
                    {formatDateRange(
                      toDateInputValue(selected.startDate),
                      toDateInputValue(selected.endDate),
                    )}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-muted-foreground">Submitted</div>
                  <div>{formatShortDate(toDateInputValue(selected.appliedDate)) || "—"}</div>
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Reason</div>
                <p className="whitespace-pre-wrap">{selected.reason || "—"}</p>
              </div>
              <Badge className={getLeaveStatusColor(selected.status as LeaveStatus)}>
                {selected.status}
              </Badge>
            </div>
          ) : null}
          <DialogFooter className="gap-2 sm:gap-0">
            {selected?.status === "pending" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busyId === selected.id}
                  onClick={() => void decide(selected, "approved")}
                >
                  Approve
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busyId === selected.id}
                  onClick={() => {
                    setDetailMode("reject");
                    setRejectReason("");
                  }}
                >
                  Reject
                </Button>
              </>
            ) : (
              <Button type="button" variant="outline" onClick={closeDetail}>
                Close
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={detailMode === "reject" && !!selected}
        onOpenChange={(open) => {
          if (!open) closeDetail();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject leave request</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Reject {selected?.staffName}&apos;s{" "}
              {selected ? leaveTypeLabel(selected.leaveType) : "leave"} request?
            </p>
            <div>
              <Label htmlFor="reject-reason">Reason (optional)</Label>
              <Textarea
                id="reject-reason"
                className="mt-1.5"
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Shared with the staff member via notice"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeDetail}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!selected || busyId === selected?.id}
              onClick={() => selected && void decide(selected, "rejected", rejectReason)}
            >
              Confirm reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Leave history</DialogTitle>
          </DialogHeader>
          <div className="overflow-auto flex-1 min-h-0">
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6">No approved or rejected leave yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Staff</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Dates</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Submitted</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map((leave) => (
                    <TableRow key={leave.id}>
                      <TableCell>
                        <div className="font-medium">{leave.staffName}</div>
                        <div className="text-xs text-muted-foreground">
                          {designationFor(staffById[leave.staffId])}
                        </div>
                      </TableCell>
                      <TableCell>{leaveTypeLabel(leave.leaveType)}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDateRange(
                          toDateInputValue(leave.startDate),
                          toDateInputValue(leave.endDate),
                        )}
                        <div className="text-xs text-muted-foreground">{leave.totalDays} day(s)</div>
                      </TableCell>
                      <TableCell>
                        <Badge className={getLeaveStatusColor(leave.status as LeaveStatus)}>
                          {leave.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatShortDate(toDateInputValue(leave.appliedDate)) || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setHistoryOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
