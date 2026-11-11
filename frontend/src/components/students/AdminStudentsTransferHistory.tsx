import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { ArrowRightLeft, RefreshCw } from "lucide-react";
import type { StudentTransfer } from "@/models/student-enrollment.model";
import { studentEnrollmentService } from "@/services/student-enrollment.service";
import { formatShortDate } from "@/utils/date";

type AdminStudentsTransferHistoryProps = {
  active: boolean;
};

export function AdminStudentsTransferHistory({ active }: AdminStudentsTransferHistoryProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [transfers, setTransfers] = useState<StudentTransfer[]>([]);

  const loadTransfers = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await studentEnrollmentService.selectTransfers();
      setTransfers(
        [...rows].sort((a, b) =>
          (b.effectiveDate || b.createdAt || "").localeCompare(a.effectiveDate || a.createdAt || "")
        )
      );
    } catch {
      toast({
        title: "Could not load transfer history",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (active) void loadTransfers();
  }, [active, loadTransfers]);

  const formatClass = (name: string, section: string) => {
    const n = name?.trim() || "—";
    const s = section?.trim();
    return s ? `${n} · ${s}` : n;
  };

  return (
    <Card className="shadow-lg border-border/50">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="font-display flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5" />
            Transfer history
          </CardTitle>
          <CardDescription>
            In-school class transfers from{" "}
            <Link to="/admin/promotion" className="text-primary underline-offset-4 hover:underline">
              Promotion &amp; transfer
            </Link>{" "}
            (Transfer tab). Stored in <span className="font-mono text-xs">student_transfers</span>. Open a student
            for enrollment and per-student transfer detail.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void loadTransfers()} disabled={loading}>
            <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          </Button>
          <Button type="button" variant="secondary" size="sm" asChild>
            <Link to="/admin/promotion">New transfer</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>From</TableHead>
              <TableHead>To</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Effective</TableHead>
              <TableHead className="hidden md:table-cell">Recorded by</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-10">
                  Loading…
                </TableCell>
              </TableRow>
            ) : transfers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-10">
                  No in-school transfers yet.
                </TableCell>
              </TableRow>
            ) : (
              transfers.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-medium">
                    <Link
                      to={`/admin/students/${t.studentId}`}
                      className="text-primary hover:underline underline-offset-4"
                    >
                      {t.studentName?.trim() || t.studentId}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm">{formatClass(t.fromClassName, t.fromSection)}</TableCell>
                  <TableCell className="text-sm">{formatClass(t.toClassName, t.toSection)}</TableCell>
                  <TableCell className="max-w-[220px] truncate text-sm" title={t.reason || undefined}>
                    {t.reason?.trim() || "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {t.effectiveDate ? formatShortDate(t.effectiveDate) : "—"}
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                    {t.createdBy?.trim() || "—"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
