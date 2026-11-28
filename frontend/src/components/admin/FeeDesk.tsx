import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { feeBillingService, type FeeDue } from "@/services/fee-billing.service";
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

export function FeeDesk({ classes, yearId }: { classes: Class[]; yearId: string }) {
  const { toast } = useToast();
  const [isCollege, setIsCollege] = useState(() => {
    const stored = readStoredInstitutionType();
    return stored ? isCollegeInstitution(stored) : false;
  });
  const [orgTypeReady, setOrgTypeReady] = useState(() => Boolean(readStoredInstitutionType()));
  const terms = orgTerms(isCollege);
  const [classId, setClassId] = useState("");
  const [head, setHead] = useState("tuition");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState("yearly");
  const [due, setDue] = useState("");
  const [lateFee, setLateFee] = useState("");
  const [planId, setPlanId] = useState("");
  const [students, setStudents] = useState<{ id: string; name: string }[]>([]);
  const [studentId, setStudentId] = useState("");
  const [dueHead, setDueHead] = useState("all");
  const [concessionKind, setConcessionKind] = useState("sibling");
  const [concessionAmount, setConcessionAmount] = useState("");
  const [reason, setReason] = useState("");
  const [overdue, setOverdue] = useState("0");
  const [dues, setDues] = useState<FeeDue[]>([]);
  const [duesReady, setDuesReady] = useState(false);
  const [payId, setPayId] = useState("");
  const [day, setDay] = useState("");
  const [report, setReport] = useState("");
  const [busy, setBusy] = useState(false);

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

  const savePlan = async () => {
    setBusy(true);
    try {
      const id = await feeBillingService.savePlan({
        academicyear: yearId,
        classid: classId,
        feehead: head,
        amount: Number(amount),
        frequency,
        latefee: Number(lateFee) || 0,
        instalments: due ? [{ duedate: due, amount: 0 }] : [],
      });
      setPlanId(id);
      toast({ title: "Fee plan saved", description: "Assign it to the class when the concession list is ready." });
    } catch (error) {
      toast({ title: "Could not save the plan", description: error instanceof Error ? error.message : "", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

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

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Fee plan</CardTitle>
          <CardDescription>
            Reusable template for a {terms.classSingularLower} (fee head, amount, schedule). Assigning the plan
            creates ledger rows. To add one-off ledger rows or custom {terms.classSingularLower} fees, use Add fee above.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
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
            <Label>Fee</Label>
            <Select value={head} onValueChange={setHead}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{heads.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>Amount</Label><Input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="12000" /></div>
          <div className="space-y-1">
            <Label>How often</Label>
            <Select value={frequency} onValueChange={setFrequency}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="quarterly">Every 3 months</SelectItem>
                <SelectItem value="term">Once a term</SelectItem>
                <SelectItem value="yearly">Once a year</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>First due date</Label><Input type="date" value={due} onChange={(event) => setDue(event.target.value)} /></div>
          <div className="space-y-1"><Label>Late fee</Label><Input value={lateFee} onChange={(event) => setLateFee(event.target.value)} placeholder="0" /></div>
          <div className="md:col-span-3 flex flex-wrap gap-2">
            <Button type="button" disabled={busy || !classId || !yearId} onClick={() => void savePlan()}>Save plan</Button>
            <Button type="button" variant="outline" disabled={busy || !planId} onClick={() => void feeBillingService.assignPlan(planId).then((count) => toast({ title: "Plan assigned", description: `${count} fee rows added.` })).catch((error) => toast({ title: "Could not assign", description: error instanceof Error ? error.message : "", variant: "destructive" }))}>Assign to {terms.classNoun.toLowerCase()}</Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Concession</CardTitle>
          <CardDescription>Sibling, staff child, or scholarship. Write the reason. Save this before you assign the plan.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-4">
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
          <Button type="button" disabled={busy} onClick={() => void feeBillingService.saveConcession({ studentid: studentId, planid: planId, kind: concessionKind, amount: Number(concessionAmount), reason }).then(() => toast({ title: "Concession saved" })).catch((error) => toast({ title: "Could not save", description: error instanceof Error ? error.message : "", variant: "destructive" }))}>Save concession</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Who still has to pay</CardTitle>
          <CardDescription>
            Filter by {terms.classSingularLower}, fee, and how many days late. Reminders are not texted or emailed.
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
            <Button type="button" variant="outline" onClick={() => void feeBillingService.sendReminder({ academicyear: yearId, classid: classId, feehead: dueHead === "all" ? "" : dueHead, overduedays: Number(overdue) || 0 }).then((count) => toast({ title: "Reminders recorded", description: `${count} reminders were not sent. Messaging is off.` }))}>Send reminder</Button>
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
                    <td className="p-2">{row.overduedays}</td>
                    <td className="p-2">{row.balance.toFixed(2)}</td>
                    <td className="p-2"><Button type="button" size="sm" onClick={() => setPayId(row.studentfeeid)}>Record payment</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : busy ? (
            <div className="h-16 animate-pulse rounded bg-muted" />
          ) : duesReady ? (
            <p className="text-sm text-muted-foreground">No fee rows</p>
          ) : null}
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
      <RecordFeePaymentDialog
        feeId={payId}
        summary={(() => {
          const row = dues.find((item) => item.studentfeeid === payId);
          return row ? { studentName: row.studentname, title: row.title, balance: row.balance } : undefined;
        })()}
        open={!!payId}
        onOpenChange={(open) => !open && setPayId("")}
        onSaved={() => void loadDues()}
      />
    </div>
  );
}
