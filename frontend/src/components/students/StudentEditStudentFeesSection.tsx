import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { studentFeeService } from "@/services/student-fee.service";
import { classConfigurationService } from "@/services/class-configuration.service";
import type { StudentFeeRecord } from "@/models/student-fee.model";
import { getFeeStatusLabel } from "@/models/fee.model";
import { formatShortDate } from "@/utils/date";
import { RecordFeePaymentDialog } from "@/components/admin/RecordFeePaymentDialog";
import type { StudentEnrollmentContext } from "@/components/students/StudentEditDialog";
import { useStudentCurrentEnrollment } from "@/components/students/useStudentCurrentEnrollment";
import { formatAcademicYearLabel } from "@/utils/academic-year-match";
import { orgTerms } from "@/utils/org-terminology";
import { Plus, Archive, FilePlus2, Banknote } from "lucide-react";

type StudentEditStudentFeesSectionProps = {
  studentId: string;
  studentName: string;
  enrollment: StudentEnrollmentContext;
  enabled: boolean;
  isCollege?: boolean;
};

export function StudentEditStudentFeesSection({
  studentId,
  studentName,
  enrollment,
  enabled,
  isCollege = false,
}: StudentEditStudentFeesSectionProps) {
  const { toast } = useToast();
  const termsMap = orgTerms(isCollege);
  const placement = useStudentCurrentEnrollment(studentId, enrollment, enabled);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<StudentFeeRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [receiptFeeId, setReceiptFeeId] = useState("");
  const [draft, setDraft] = useState({
    title: "",
    totalAmount: "",
    currency: "INR",
    dueDate: "",
    paidAmount: "",
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await studentFeeService.select({ studentId, listAllYears: true });
      setRows(list);
    } catch {
      toast({
        title: "Could not load fee records",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [studentId, toast]);

  useEffect(() => {
    if (enabled && studentId) void load();
  }, [enabled, studentId, load]);

  const handleAdd = async () => {
    if (!placement.placementReady) {
      toast({
        title: `No ${termsMap.classSingularLower} enrollment`,
        description: `Assign the student to a ${termsMap.classSingularLower} before adding fees.`,
        variant: "destructive",
      });
      return;
    }
    if (!draft.title.trim()) {
      toast({ title: "Title required", variant: "destructive" });
      return;
    }
    const total = Number(draft.totalAmount);
    if (Number.isNaN(total) || total < 0) {
      toast({ title: "Enter a valid amount", variant: "destructive" });
      return;
    }
    const e = placement.scopedEnrollment;
    setSaving(true);
    try {
      await studentFeeService.save({
        studentId,
        title: draft.title.trim(),
        academicYear: placement.academicYearName,
        termId: placement.termId,
        termName: placement.termName,
        enrollmentId: e.enrollmentId,
        classId: e.classId,
        className: e.className,
        currency: draft.currency || "INR",
        totalAmount: total,
        paidAmount: 0,
        dueDate: draft.dueDate || undefined,
        notes: draft.notes,
        source: "manual",
      });
      toast({ title: "Fee record created" });
      setDraft({ title: "", totalAmount: "", currency: "INR", dueDate: "", paidAmount: "", notes: "" });
      setShowForm(false);
      await load();
    } catch {
      toast({ title: "Could not save fee", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleFromClassConfig = async () => {
    if (!placement.placementReady) return;
    const e = placement.scopedEnrollment;
    setSaving(true);
    try {
      const [byClass, byGrade] = await Promise.all([
        e.classId
          ? classConfigurationService.getFeeConfigs({
              classId: e.classId,
              termId: placement.termId || undefined,
            })
          : Promise.resolve([]),
        e.grade
          ? classConfigurationService.getFeeConfigs({
              grade: e.grade,
              termId: placement.termId || undefined,
            })
          : Promise.resolve([]),
      ]);
      const config =
        [...byClass, ...byGrade].find(
          (c) => c.isActive && (!c.termId || !placement.termId || c.termId === placement.termId)
        ) ?? null;
      if (!config) {
        toast({
          title: `No ${termsMap.classSingularLower} fee template`,
          description: isCollege
            ? "Add a fee config for this section under Fee config."
            : "Add a fee config for this class/grade under Class config.",
          variant: "destructive",
        });
        return;
      }
      const gradeLabel = e.grade;
      const title =
        `${placement.termName ? `${placement.termName} · ` : ""}${config.className || gradeLabel || termsMap.classNoun} fee`.trim();
      await studentFeeService.save({
        studentId,
        title,
        academicYear: placement.academicYearName,
        termId: placement.termId,
        termName: placement.termName || config.termName,
        enrollmentId: e.enrollmentId,
        classId: e.classId || config.classId,
        className: e.className || config.className,
        currency: config.currency || "INR",
        totalAmount: config.totalAmount,
        dueDate: config.dueDate,
        source: "manual",
        classFeeConfigurationId: config.id,
        notes: `Created from ${termsMap.classSingularLower} fee template`,
      });
      toast({ title: `Fee created from ${termsMap.classSingularLower} template` });
      await load();
    } catch {
      toast({ title: "Could not create fee", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (id: string) => {
    try {
      await studentFeeService.deactivate(id);
      toast({ title: "Fee archived", description: "Record deactivated (not deleted)." });
      await load();
    } catch {
      toast({ title: "Could not archive", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Fee ledger</p>
          <p className="text-xs text-muted-foreground">
            All fee records for this student. Status is set from <strong className="font-medium text-foreground">paid amount</strong> —
            full amount = paid; less = partial.
            {placement.classLabel ? (
              <>
                {" "}
                Current {termsMap.classSingularLower}: <span className="text-foreground">{placement.classLabel}</span>.
              </>
            ) : null}{" "}
            New fees use the current enrollment.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={saving || !placement.placementReady}
            onClick={() => void handleFromClassConfig()}
          >
            <FilePlus2 className="h-4 w-4 mr-1" />
            From {termsMap.classSingularLower} template
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
            <Plus className="h-4 w-4 mr-1" />
            Add fee
          </Button>
        </div>
      </div>

      {showForm ? (
        <div className="rounded-lg border p-3 space-y-3 bg-muted/20">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label>Title *</Label>
              <Input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g. Term 1 tuition"
              />
            </div>
            <div>
              <Label>Amount *</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={draft.totalAmount}
                onChange={(e) => setDraft({ ...draft, totalAmount: e.target.value })}
              />
            </div>
            <div>
              <Label>Currency</Label>
              <Input value={draft.currency} onChange={(e) => setDraft({ ...draft, currency: e.target.value })} />
            </div>
            <div>
              <Label>Due date</Label>
              <Input
                type="date"
                value={draft.dueDate}
                onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
              />
            </div>
            <div className="col-span-2">
              <Label>Notes</Label>
              <Input value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={() => void handleAdd()} disabled={saving}>
              {saving ? "Saving…" : "Create record"}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Year</TableHead>
              <TableHead>Term</TableHead>
              <TableHead>{termsMap.classNoun}</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Paid</TableHead>
              <TableHead>Balance</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Due</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center text-muted-foreground text-sm py-6">
                  Loading…
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center text-muted-foreground text-sm py-6">
                  No fee records yet. Add manually, use a {termsMap.classSingularLower} template, or create from Admin → Fees.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-sm font-medium">{row.title}</TableCell>
                  <TableCell className="text-sm">
                    {formatAcademicYearLabel(row.academicYear, placement.academicYears)}
                  </TableCell>
                  <TableCell className="text-sm">{row.termName || "—"}</TableCell>
                  <TableCell className="text-sm">{row.className || "—"}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {row.currency} {row.totalAmount.toFixed(2)}
                  </TableCell>
                  <TableCell className="text-sm">{row.paidAmount.toFixed(2)}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap font-medium">
                    {row.currency} {Math.max(0, row.totalAmount - row.paidAmount).toFixed(2)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize text-xs">
                      {getFeeStatusLabel(row.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">
                    {row.dueDate ? formatShortDate(row.dueDate) : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-0.5">
                      {row.status !== "paid" && row.status !== "waived" && row.totalAmount > 0 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          title="Record payment"
                          onClick={() => setReceiptFeeId(row.id)}
                        >
                          <Banknote className="h-4 w-4" />
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground"
                        title="Archive"
                        onClick={() => void handleDeactivate(row.id)}
                      >
                        <Archive className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <RecordFeePaymentDialog
        feeId={receiptFeeId}
        summary={(() => {
          const row = rows.find((item) => item.id === receiptFeeId);
          return row
            ? { studentName: studentName || "Student", title: row.title, balance: row.totalAmount - row.paidAmount }
            : undefined;
        })()}
        open={!!receiptFeeId}
        onOpenChange={(open) => !open && setReceiptFeeId("")}
        onSaved={() => void load()}
      />
    </div>
  );
}
