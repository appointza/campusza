import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ParentChildSelector } from "@/components/parent/ParentChildSelector";
import { useParentStudent } from "@/hooks/useParentStudent";
import { parentService } from "@/services/parent.service";
import { Badge } from "@/components/ui/badge";
import { formatShortDate } from "@/utils/date";

type FeeLine = {
  id: string;
  title: string;
  status: string;
  currency: string;
  totalamount: string;
  paidamount: string;
  pendingamount: string;
  duedate: string;
  academicyear: string;
  termname: string;
};

export default function ParentFees() {
  const { children, studentId, loading: childLoading, selectStudent } = useParentStudent();
  const [summary, setSummary] = useState<Record<string, string>>({});
  const [lines, setLines] = useState<FeeLine[]>([]);

  useEffect(() => {
    if (!studentId) return;
    parentService.getFeePage(studentId).then((data) => {
      const raw = data as Record<string, unknown>;
      setSummary({
        feestatuslabel: String(raw.feestatuslabel ?? "—"),
        feeplan: String(raw.feeplan ?? ""),
        feecategory: String(raw.feecategory ?? ""),
        pendingtotal: String(raw.pendingtotal ?? ""),
        pendingcurrency: String(raw.pendingcurrency ?? ""),
        notes: String(raw.notes ?? ""),
      });
      const list = raw.lines;
      if (Array.isArray(list)) {
        setLines(
          list.map((row) => {
            const r = row as Record<string, unknown>;
            return {
              id: String(r.id ?? ""),
              title: String(r.title ?? ""),
              status: String(r.status ?? ""),
              currency: String(r.currency ?? ""),
              totalamount: String(r.totalamount ?? ""),
              paidamount: String(r.paidamount ?? ""),
              pendingamount: String(r.pendingamount ?? ""),
              duedate: String(r.duedate ?? ""),
              academicyear: String(r.academicyear ?? ""),
              termname: String(r.termname ?? ""),
            };
          })
        );
      } else {
        setLines([]);
      }
    });
  }, [studentId]);

  return (
    <DashboardLayout role="parent" userName="Parent">
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="text-xl font-bold">Fee information</h1>
        <p className="text-xs text-muted-foreground">Read-only. Online payment is not available.</p>
        <ParentChildSelector children={children} value={studentId} onChange={selectStudent} loading={childLoading} />
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Status</dt>
            <dd className="font-medium capitalize">{summary.feestatuslabel}</dd>
          </div>
          {summary.pendingtotal ? (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Pending total</dt>
              <dd className="font-medium">
                {summary.pendingcurrency} {summary.pendingtotal}
              </dd>
            </div>
          ) : null}
          {summary.feeplan ? (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Plan</dt>
              <dd>{summary.feeplan}</dd>
            </div>
          ) : null}
        </dl>
        {lines.length > 0 ? (
          <ul className="space-y-2 border rounded-lg p-3">
            {lines.map((line) => (
              <li key={line.id} className="text-sm flex flex-col gap-1 border-b last:border-0 pb-2 last:pb-0">
                <span className="font-medium flex justify-between gap-2">
                  <span>{line.title}</span>
                  <Badge variant="outline" className="capitalize text-xs shrink-0">
                    {line.status}
                  </Badge>
                </span>
                <span className="text-muted-foreground text-xs">
                  Due {line.pendingamount} {line.currency} of {line.totalamount} · paid {line.paidamount}
                  {line.duedate ? ` · due ${formatShortDate(line.duedate)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {summary.notes ? <p className="text-xs text-muted-foreground">{summary.notes}</p> : null}
      </div>
    </DashboardLayout>
  );
}
