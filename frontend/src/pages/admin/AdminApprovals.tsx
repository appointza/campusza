import { describeApiError } from "@/utils/api-error";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useOrgType } from "@/hooks/use-org-type";
import { examService } from "@/services/exam.service";
import { CheckCircle2, Loader2, RefreshCw } from "lucide-react";

type PendingRow = {
  examSeriesId: string;
  seriesName: string;
  classId: string;
  className: string;
  marksStatus: string;
};

export default function AdminApprovals() {
  const { toast } = useToast();
  const { terms } = useOrgType();
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingKey, setApprovingKey] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const items = await examService.listPendingApprovals();
      setRows(items);
    } catch {
      toast({
        title: "Could not load approvals",
        description: "Check your connection, then try Refresh.",
        variant: "destructive",
      });
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const approve = async (row: PendingRow) => {
    const key = `${row.examSeriesId}:${row.classId}`;
    setApprovingKey(key);
    try {
      await examService.approveMarkRegister(row.examSeriesId, row.classId);
      toast({
        title: "Marks approved",
        description: `${row.className} is ready. You can publish results from Marks.`,
      });
      await load();
    } catch (err) {
      toast({
        title: "Approve failed",
        description: describeApiError(err, "Open Marks for this class, check every student has scores, then try again."),
        variant: "destructive",
      });
    } finally {
      setApprovingKey("");
    }
  };

  return (
    <DashboardLayout role="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-display font-bold">Approvals</h1>
            <p className="text-sm text-muted-foreground">
              {terms.markRegisters} waiting for your approval before results can be published.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
            Refresh
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Submitted marks</CardTitle>
            <CardDescription>
              Teachers submit from Exam marks. Approve here, or open the {terms.classNoun.toLowerCase()} register.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <div className="space-y-2" aria-busy="true" aria-label="Loading approvals">
                <div className="h-12 animate-pulse rounded-md bg-muted" />
                <div className="h-12 animate-pulse rounded-md bg-muted" />
              </div>
            ) : rows.length === 0 ? (
              <p className="text-sm text-muted-foreground flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                Nothing waiting. When a teacher submits marks, they appear here.
              </p>
            ) : (
              rows.map((row) => {
                const key = `${row.examSeriesId}:${row.classId}`;
                const busy = approvingKey === key;
                return (
                  <div
                    key={key}
                    className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-medium truncate">{row.className || terms.classNoun}</p>
                      <p className="text-sm text-muted-foreground truncate">{row.seriesName || "Exam series"}</p>
                      <Badge variant="secondary">{row.marksStatus || "Submitted"}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <Button variant="outline" size="sm" asChild>
                        <Link
                          to={`/admin/exam-marks?seriesId=${encodeURIComponent(row.examSeriesId)}&classId=${encodeURIComponent(row.classId)}`}
                        >
                          Open marks
                        </Link>
                      </Button>
                      <Button size="sm" disabled={busy} onClick={() => void approve(row)}>
                        {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                        Approve
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
