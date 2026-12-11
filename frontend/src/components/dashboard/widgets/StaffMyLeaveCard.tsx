import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CalendarClock } from "lucide-react";
import { staffLeaveService } from "@/services/staff-leave.service";
import type { StaffLeave } from "@/models/staff.model";
import { STAFF_LEAVE_SUBMITTED_EVENT } from "@/utils/staff-leave-events";
import { formatDisplayDate } from "@/utils/date";

function statusBadge(status: string) {
  const s = (status || "").toLowerCase();
  if (s === "approved") return <Badge className="bg-emerald-600 hover:bg-emerald-600">Approved</Badge>;
  if (s === "rejected") return <Badge variant="destructive">Rejected</Badge>;
  if (s === "cancelled") return <Badge variant="outline">Cancelled</Badge>;
  return <Badge variant="secondary">Pending</Badge>;
}

/** Teacher's own leave requests with their status (pending / approved / rejected). */
export function StaffMyLeaveCard() {
  const [leaves, setLeaves] = useState<StaffLeave[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const mine = await staffLeaveService.getMine();
      setLeaves(mine);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onSubmitted = () => void load();
    window.addEventListener(STAFF_LEAVE_SUBMITTED_EVENT, onSubmitted);
    return () => window.removeEventListener(STAFF_LEAVE_SUBMITTED_EVENT, onSubmitted);
  }, [load]);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="h-4 w-4" />
          My leave
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : error ? (
          <p className="text-sm text-destructive">Could not load your leave requests.</p>
        ) : leaves.length === 0 ? (
          <p className="text-sm text-muted-foreground">No leave requests yet. Use “Apply for leave” to ask for time off.</p>
        ) : (
          <ul className="divide-y">
            {leaves.slice(0, 8).map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium capitalize">{l.leaveType || "Leave"}</p>
                  <p className="text-muted-foreground">
                    {formatDisplayDate(l.startDate)}
                    {l.endDate && l.endDate !== l.startDate ? ` – ${formatDisplayDate(l.endDate)}` : ""}
                    {l.totalDays ? ` · ${l.totalDays} day${l.totalDays === 1 ? "" : "s"}` : ""}
                  </p>
                  {(l.status || "").toLowerCase() === "rejected" && l.rejectedReason ? (
                    <p className="text-xs text-destructive">Reason: {l.rejectedReason}</p>
                  ) : null}
                </div>
                {statusBadge(l.status)}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
