import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { feeBillingService } from "@/services/fee-billing.service";
import { formatShortDate, localDateYmd } from "@/utils/date";
import { Download, Printer } from "lucide-react";

export type FamilyFeeLine = {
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

export type FamilyFeeReceipt = {
  receiptid: string;
  receiptnumber: string;
  feeheads: string;
  paymentmode: string;
  paymentreference: string;
  paidon: string;
  amount: number;
  status: string;
};

export type FamilyFeeSummary = {
  feestatuslabel: string;
  feeplan: string;
  feecategory: string;
  pendingtotal: string;
  pendingcurrency: string;
  notes: string;
  lines: FamilyFeeLine[];
  receipts?: FamilyFeeReceipt[];
};

export function mapFamilyFeeSummary(raw: Record<string, unknown>): FamilyFeeSummary {
  const list = raw.lines;
  const receiptsRaw = raw.receipts;
  return {
    feestatuslabel: String(raw.feestatuslabel ?? "—"),
    feeplan: String(raw.feeplan ?? ""),
    feecategory: String(raw.feecategory ?? ""),
    pendingtotal: String(raw.pendingtotal ?? ""),
    pendingcurrency: String(raw.pendingcurrency ?? ""),
    notes: String(raw.notes ?? ""),
    lines: Array.isArray(list)
      ? list.map((row) => {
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
      : [],
    receipts: Array.isArray(receiptsRaw)
      ? receiptsRaw.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            receiptid: String(r.receiptid ?? ""),
            receiptnumber: String(r.receiptnumber ?? ""),
            feeheads: String(r.feeheads ?? ""),
            paymentmode: String(r.paymentmode ?? ""),
            paymentreference: String(r.paymentreference ?? ""),
            paidon: String(r.paidon ?? ""),
            amount: Number(r.amount ?? 0),
            status: String(r.status ?? "issued"),
          };
        })
      : [],
  };
}

function pendingOf(line: FamilyFeeLine): number {
  const n = Number(line.pendingamount);
  return Number.isFinite(n) ? n : 0;
}

/** Outstanding fees first (earliest due date first, including fees not due yet), then settled ones. */
function sortFeeLines(lines: FamilyFeeLine[]): FamilyFeeLine[] {
  return [...lines].sort((a, b) => {
    const pa = pendingOf(a) > 0 ? 0 : 1;
    const pb = pendingOf(b) > 0 ? 0 : 1;
    if (pa !== pb) return pa - pb;
    const da = a.duedate || "9999-12-31";
    const db = b.duedate || "9999-12-31";
    return pa === 0 ? da.localeCompare(db) : db.localeCompare(da);
  });
}

function dueLabel(line: FamilyFeeLine): string {
  if (pendingOf(line) <= 0) return "was due";
  const due = line.duedate.slice(0, 10);
  const today = localDateYmd();
  if (due < today) return "overdue since";
  if (due === today) return "due today,";
  return "due on";
}

export function FamilyFeeSummaryView({
  summary,
  loading,
}: {
  summary: FamilyFeeSummary;
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-16 animate-pulse rounded-lg bg-muted" />
        <div className="h-24 animate-pulse rounded-lg bg-muted" />
      </div>
    );
  }

  const receipts = summary.receipts ?? [];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-5">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Status</dt>
              <dd className="font-medium capitalize">{summary.feestatuslabel || "—"}</dd>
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
        </CardContent>
      </Card>

      {summary.lines.length > 0 ? (
        <ul className="space-y-2 border rounded-lg p-3 bg-card">
          {sortFeeLines(summary.lines).map((line) => (
            <li key={line.id} className="text-sm flex flex-col gap-1 border-b last:border-0 pb-2 last:pb-0">
              <span className="font-medium flex justify-between gap-2">
                <span>{line.title}</span>
                <Badge variant="outline" className="capitalize text-xs shrink-0">
                  {line.status}
                </Badge>
              </span>
              <span className="text-muted-foreground text-xs">
                Due {line.pendingamount} {line.currency} of {line.totalamount} · paid {line.paidamount}
                {line.duedate ? " · " + dueLabel(line) + " " + formatShortDate(line.duedate) : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No fee records yet.</p>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Payment history &amp; receipts</CardTitle>
        </CardHeader>
        <CardContent>
          {receipts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {receipts.map((r) => (
                <li
                  key={r.receiptid}
                  className="flex flex-col gap-2 border-b last:border-0 pb-3 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5 text-sm min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{r.receiptnumber}</span>
                      {r.status === "cancelled" ? (
                        <Badge variant="destructive" className="text-[11px]">Cancelled</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[11px]">{r.paymentmode}</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {r.feeheads ? `${r.feeheads} · ` : ""}
                      INR {r.amount.toFixed(2)}
                      {r.paidon ? ` · ${formatShortDate(r.paidon)}` : ""}
                      {r.paymentreference ? ` · Ref ${r.paymentreference}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void feeBillingService.printReceipt(r.receiptid, "A4", r.receiptnumber)}
                    >
                      <Printer className="w-3.5 h-3.5 mr-1" />
                      View
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void feeBillingService.downloadReceipt(r.receiptid, r.receiptnumber)}
                    >
                      <Download className="w-3.5 h-3.5 mr-1" />
                      Download
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {summary.notes ? <p className="text-xs text-muted-foreground">{summary.notes}</p> : null}
    </div>
  );
}
