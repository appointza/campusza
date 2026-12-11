import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { feeBillingService, type FeeDue, type FeeReceiptRow } from "@/services/fee-billing.service";
import type { Class } from "@/models/class.model";
import { RecordFeePaymentDialog } from "@/components/admin/RecordFeePaymentDialog";
import { formatShortDate } from "@/utils/date";
import { readablePart } from "@/utils/class-label";
import { collegeService, isCollegeInstitution } from "@/services/college.service";
import { orgTerms, readStoredInstitutionType, rememberInstitutionType } from "@/utils/org-terminology";

const heads = [
  { id: "tuition", label: "Tuition" },
  { id: "transport", label: "Transport" },
  { id: "admission", label: "Admission" },
  { id: "exam", label: "Exam" },
  { id: "other", label: "Other" },
];

export function FeeDesk({ 
  classes, 
  yearId, 
  onPaymentRecorded,
  showOnlyReceipts = false,
  showOnlyDues = false,
  showOnlySetup = false,
}: { 
  classes: Class[]; 
  yearId: string; 
  onPaymentRecorded?: () => void;
  showOnlyReceipts?: boolean;
  showOnlyDues?: boolean;
  showOnlySetup?: boolean;
}) {
  const { toast } = useToast();
  const [isCollege, setIsCollege] = useState(() => {
    const stored = readStoredInstitutionType();
    return stored ? isCollegeInstitution(stored) : false;
  });
  const [orgTypeReady, setOrgTypeReady] = useState(() => Boolean(readStoredInstitutionType()));
  const terms = orgTerms(isCollege);
  const [classId, setClassId] = useState("");
  const [students, setStudents] = useState<{ id: string; name: string }[]>([]);
  const [studentId, setStudentId] = useState("");
  const [concessionKind, setConcessionKind] = useState("sibling");
  const [concessionAmount, setConcessionAmount] = useState("");
  const [reason, setReason] = useState("");
  const [dueHead, setDueHead] = useState("all");
  const [overdue, setOverdue] = useState("0");
  const [dues, setDues] = useState<FeeDue[]>([]);
  const [duesReady, setDuesReady] = useState(false);
  const [payId, setPayId] = useState("");
  const [day, setDay] = useState("");
  const [report, setReport] = useState("");
  const [receiptSearch, setReceiptSearch] = useState("");
  const [receipts, setReceipts] = useState<FeeReceiptRow[]>([]);
  const [receiptsLoading, setReceiptsLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadReceipts = useCallback(async (q = "") => {
    setReceiptsLoading(true);
    try {
      setReceipts(await feeBillingService.receipts(q.trim()));
    } catch {
      setReceipts([]);
    } finally {
      setReceiptsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!receiptSearch.trim()) {
      void loadReceipts("");
      return;
    }
    const timer = window.setTimeout(() => {
      void loadReceipts(receiptSearch);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [receiptSearch, loadReceipts]);

  const className = (item: Class) => {
    const sectionLabel = readablePart(item.section);
    const section = sectionLabel ? ` · ${sectionLabel}` : "";
    const name =
      item.name && !/^\d+$/.test(item.name) ? item.name : orgTypeReady ? terms.classNoun : "…";
    return `${name}${section}`;
  };

  useEffect(() => {
    let cancelled = false;
    collegeService
      .institution()
      .then((info) => {
        if (cancelled) return;
        const college = Boolean(info.iscollege) || isCollegeInstitution(info.institutiontype);
        rememberInstitutionType(info.institutiontype || (college ? "college" : "school"));
        setIsCollege(college);
        setOrgTypeReady(true);
      })
      .catch(() => {
        if (!cancelled) setOrgTypeReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!classId || !yearId) {
      setStudents([]);
      setStudentId("");
      return;
    }
    void feeBillingService.classStudents(yearId, classId).then((rows) => {
      setStudents(rows);
      setStudentId("");
    }).catch(() => setStudents([]));
  }, [classId, yearId]);

  const loadDues = async () => {
    setBusy(true);
    setDuesReady(false);
    try {
      setDues(await feeBillingService.dues({ academicyear: yearId, classid: classId, feehead: dueHead === "all" ? "" : dueHead, overduedays: Number(overdue) || 0 }));
      setDuesReady(true);
    } catch (error) {
      toast({ title: "Could not load dues", description: error instanceof Error ? error.message : "", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  // Show only the requested section based on props
  if (showOnlySetup) {
    return (
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Concession</CardTitle>
          <CardDescription>
            Sibling, staff child, or scholarship discount. Save this before assigning a whole-{terms.classSingularLower} fee plan via Add fee above.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-5">
          <div className="space-y-1">
            <Label>{terms.classNoun}</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger><SelectValue placeholder={terms.chooseClass} /></SelectTrigger>
              <SelectContent>
                {classes.map((item) => <SelectItem key={item.id} value={item.id}>{className(item)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Student</Label>
            <Select value={studentId} onValueChange={setStudentId}>
              <SelectTrigger><SelectValue placeholder={classId ? "Choose a student" : `${terms.chooseClass} first`} /></SelectTrigger>
              <SelectContent>
                {students.map((student) => <SelectItem key={student.id} value={student.id}>{student.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Kind</Label>
            <Select value={concessionKind} onValueChange={setConcessionKind}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sibling">Sibling</SelectItem>
                <SelectItem value="staff_child">Staff child</SelectItem>
                <SelectItem value="scholarship">Scholarship</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>Amount off</Label><Input value={concessionAmount} onChange={(event) => setConcessionAmount(event.target.value)} /></div>
          <div className="space-y-1"><Label>Reason</Label><Input value={reason} onChange={(event) => setReason(event.target.value)} /></div>
          <Button type="button" disabled={busy} onClick={() => void feeBillingService.saveConcession({ studentid: studentId, planid: "", kind: concessionKind, amount: Number(concessionAmount), reason }).then(() => toast({ title: "Concession saved" })).catch((error) => toast({ title: "Could not save", description: error instanceof Error ? error.message : "", variant: "destructive" }))}>Save concession</Button>
        </CardContent>
      </Card>
      </div>
    );
  }

  if (showOnlyDues) {
    return (
      <div className="space-y-4">
        <Card>
        <CardHeader>
          <CardTitle>Outstanding dues</CardTitle>
          <CardDescription>
            Every unpaid fee with its due date, including fees not due yet. Enter days late to see only overdue fees. Send reminder (only fees already due) creates an in-app notification visible to the student's guardian.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label>Fee</Label>
              <Select value={dueHead} onValueChange={setDueHead}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All fees</SelectItem>
                  {heads.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Days late</Label><Input className="w-28" value={overdue} onChange={(event) => setOverdue(event.target.value)} /></div>
            <Button type="button" variant="outline" onClick={() => void loadDues()}>Show dues</Button>
            <Button type="button" variant="outline" onClick={() => void feeBillingService.duesExcel({ academicyear: yearId, classid: classId, feehead: dueHead === "all" ? "" : dueHead, overduedays: Number(overdue) || 0 })}>Download Excel</Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || dues.length === 0}
              onClick={() =>
                void feeBillingService
                  .sendReminder({
                    academicyear: yearId,
                    classid: classId,
                    feehead: dueHead === "all" ? "" : dueHead,
                    overduedays: Number(overdue) || 0,
                  })
                  .then((count) =>
                    toast({
                      title: count > 0 ? "Reminders sent" : "Nothing to remind",
                      description:
                        count > 0
                          ? `${count} guardian notice${count === 1 ? "" : "s"} posted under Notices.`
                          : "Show dues first, then try again.",
                    })
                  )
                  .catch(() =>
                    toast({
                      title: "Reminder failed",
                      description: "Check the filters and try again.",
                      variant: "destructive",
                    })
                  )
              }
            >
              Send reminder
            </Button>
          </div>
          {dues.length > 0 ? (
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left"><th className="p-2">Student</th><th className="p-2">{terms.classNoun}</th><th className="p-2">Fee</th><th className="p-2">Due</th><th className="p-2">Days</th><th className="p-2">Balance</th><th /></tr></thead>
              <tbody>
                {dues.map((row) => (
                  <tr key={row.studentfeeid} className="border-b">
                    <td className="p-2">{row.studentname}</td>
                    <td className="p-2">{row.classname}</td>
                    <td className="p-2">{row.title}</td>
                    <td className="p-2">{row.duedate ? formatShortDate(row.duedate) : "—"}</td>
                    <td className="p-2">{row.duestatus === "upcoming" ? <span className="text-muted-foreground">Not due yet</span> : row.duestatus === "due-today" ? "Due today" : row.duestatus === "no-due-date" ? "—" : row.overduedays}</td>
                    <td className="p-2">{row.balance.toFixed(2)}</td>
                    <td className="p-2"><Button type="button" size="sm" onClick={() => setPayId(row.studentfeeid)}>Record payment</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : busy ? (
            <div className="h-16 animate-pulse rounded bg-muted" />
          ) : duesReady ? (
            <p className="text-sm text-muted-foreground">No outstanding dues found.</p>
          ) : null}
        </CardContent>
      </Card>
        <RecordFeePaymentDialog
          feeId={payId}
          summary={(() => {
            const row = dues.find((item) => item.studentfeeid === payId);
            return row ? { studentName: row.studentname, title: row.title, balance: row.balance } : undefined;
          })()}
          open={!!payId}
          onOpenChange={(open) => !open && setPayId("")}
          onSaved={() => {
            void loadDues();
            void loadReceipts();
            onPaymentRecorded?.();
          }}
        />
      </div>
    );
  }

  if (showOnlyReceipts) {
    return (
      <div className="space-y-4">
        <Card>
        <CardHeader>
          <CardTitle>Receipts</CardTitle>
          <CardDescription>Search by receipt number, student, {terms.classSingularLower}, or fee.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1 flex-1 min-w-[220px] max-w-sm">
              <Label htmlFor="receipt-search">Search receipts</Label>
              <Input
                id="receipt-search"
                placeholder="Receipt no., student name, fee..."
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
              />
            </div>
            <Button type="button" variant="outline" onClick={() => void loadReceipts(receiptSearch)}>
              Search
            </Button>
          </div>
          {receiptsLoading ? (
            <div className="h-16 animate-pulse rounded bg-muted" />
          ) : receipts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {receiptSearch.trim() ? "No matching receipts." : "No receipts recorded yet."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-2">Receipt no.</th>
                    <th className="p-2">Date</th>
                    <th className="p-2">Student</th>
                    <th className="p-2">Roll</th>
                    <th className="p-2">{terms.classNoun}</th>
                    <th className="p-2">Fee</th>
                    <th className="p-2">Paid by</th>
                    <th className="p-2">Cashier</th>
                    <th className="p-2">Amount</th>
                    <th className="p-2">Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((r) => (
                    <tr key={r.receiptid} className="border-b">
                      <td className="p-2 font-medium whitespace-nowrap">{r.receiptnumber}</td>
                      <td className="p-2 whitespace-nowrap">{r.paidon ? formatShortDate(r.paidon) : "—"}</td>
                      <td className="p-2">{r.studentname}</td>
                      <td className="p-2">{r.rollnumber || "—"}</td>
                      <td className="p-2">{r.classname}</td>
                      <td className="p-2">{r.feeheads}</td>
                      <td className="p-2">{r.paymentmode}</td>
                      <td className="p-2">{r.cashier || "—"}</td>
                      <td className="p-2 whitespace-nowrap">INR {r.amount.toFixed(2)}</td>
                      <td className="p-2">
                        <Badge variant={r.status === "cancelled" ? "destructive" : "outline"} className="capitalize">
                          {r.status}
                        </Badge>
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        <div className="flex gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void feeBillingService.printReceipt(r.receiptid, "A4", r.receiptnumber)}
                          >
                            Print
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void feeBillingService.downloadReceipt(r.receiptid, r.receiptnumber)}
                          >
                            Download
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Money collected</CardTitle>
          <CardDescription>Total by how it was paid, and by who recorded it.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-2">
          <div className="space-y-1"><Label>Date</Label><Input type="date" value={day} onChange={(event) => setDay(event.target.value)} /></div>
          <Button type="button" variant="outline" onClick={() => void feeBillingService.daily(day).then((result) => setReport(`Total INR ${result.total.toFixed(2)}. By payment: ${result.bymode.map((item) => `${item.label} ${item.amount.toFixed(2)}`).join(", ") || "none"}. By person: ${result.bycashier.map((item) => `${item.label} ${item.amount.toFixed(2)}`).join(", ") || "none"}.`))}>Show</Button>
          {report ? <p className="text-sm">{report}</p> : null}
        </CardContent>
      </Card>
      </div>
    );
  }

  // Default: show nothing (all content is now in tabs)
  return null;
}
