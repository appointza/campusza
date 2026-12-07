import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { studentPortalService } from "@/services/student-portal.service";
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

export default function StudentFees() {
  const [summary, setSummary] = useState<FamilyFeeSummary>(emptySummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    studentPortalService
      .getFeePage()
      .then((data) => {
        if (!cancelled) setSummary(mapFamilyFeeSummary(data as Record<string, unknown>));
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
          setSummary(emptySummary());
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DashboardLayout role="student" userName="Student">
      <div className="mx-auto max-w-lg space-y-4">
        <div>
          <h1 className="text-xl font-bold">Fees</h1>
          <p className="text-xs text-muted-foreground">Read-only summary. Contact your office for payments.</p>
        </div>
        {error && !loading ? (
          <p className="text-sm text-destructive">Could not load fee details. Try again shortly.</p>
        ) : (
          <FamilyFeeSummaryView summary={summary} loading={loading} />
        )}
      </div>
    </DashboardLayout>
  );
}
