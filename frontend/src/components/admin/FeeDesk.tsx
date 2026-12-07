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

export function FeeDesk({ classes, yearId, onPaymentRecorded }: { classes: Class[]; yearId: string; onPaymentRecorded?: () => void }) {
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
  const [dueHead, setDueHead] = useState("all");
  const [overdue, setOverdue] = useState("0");
  const [dues, setDues] = useState<FeeDue[]>([]);
  const [duesReady, setDuesReady] = useState(false);
  const [payId, setPayId] = useState("");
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
          <CardTitle>Outstanding dues</CardTitle>
          <CardDescription>
            Find students with unpaid fees. Send reminder creates an in-app notification visible to the student's guardian.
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
          onPaymentRecorded?.();
        }}
      />
    </div>
  );
}
