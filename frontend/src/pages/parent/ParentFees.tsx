import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ParentChildSelector } from "@/components/parent/ParentChildSelector";
import { useParentStudent } from "@/hooks/useParentStudent";
import { parentService } from "@/services/parent.service";
import {
  FamilyFeeSummaryView,
  mapFamilyFeeSummary,
  type FamilyFeeSummary,
} from "@/components/fees/FamilyFeeSummaryView";

const emptySummary = (): FamilyFeeSummary => ({
  feestatuslabel: "—",
  feeplan: "",
  feecategory: "",
  pendingtotal: "",
  pendingcurrency: "",
  notes: "",
  lines: [],
});

export default function ParentFees() {
  const { children, studentId, loading: childLoading, selectStudent } = useParentStudent();
  const [summary, setSummary] = useState<FamilyFeeSummary>(emptySummary);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (childLoading || !studentId) {
      if (!childLoading) setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    parentService
      .getFeePage(studentId)
      .then((data) => {
        if (!cancelled) setSummary(mapFamilyFeeSummary(data as Record<string, unknown>));
      })
      .catch(() => {
        if (!cancelled) setSummary(emptySummary());
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, childLoading]);

  return (
    <DashboardLayout role="parent" userName="Parent">
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="text-xl font-bold">Fee information</h1>
        <p className="text-xs text-muted-foreground">Read-only. Online payment is not available.</p>
        <ParentChildSelector children={children} value={studentId} onChange={selectStudent} loading={childLoading} />
        <FamilyFeeSummaryView summary={summary} loading={loading || childLoading} />
      </div>
    </DashboardLayout>
  );
}
