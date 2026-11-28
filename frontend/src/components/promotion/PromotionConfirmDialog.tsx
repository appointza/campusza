import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2 } from "lucide-react";

export type PromotionConfirmDetails = {
  count: number;
  fromLabel: string;
  toLabel: string;
  unpaidFeeCount?: number;
  unpublishedMarksCount?: number;
  modeLabel?: string;
  confirmLabel?: string;
  isCollege?: boolean;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  details: PromotionConfirmDetails | null;
  confirming?: boolean;
  onConfirm: () => void;
};

export function PromotionConfirmDialog({
  open,
  onOpenChange,
  details,
  confirming,
  onConfirm,
}: Props) {
  if (!details) return null;
  const hasWarnings =
    (details.unpaidFeeCount ?? 0) > 0 || (details.unpublishedMarksCount ?? 0) > 0;
  const classNounLower = details.isCollege ? "section" : "class";
  const actionLabel = details.confirmLabel || "Promote";

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{details.modeLabel || "Confirm promotion"}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                Move <span className="font-medium text-foreground">{details.count}</span> student
                {details.count === 1 ? "" : "s"} from{" "}
                <span className="font-medium text-foreground">{details.fromLabel}</span> to{" "}
                <span className="font-medium text-foreground">{details.toLabel}</span>.
              </p>
              {hasWarnings ? (
                <ul className="list-disc pl-5 space-y-1 text-amber-800">
                  {(details.unpaidFeeCount ?? 0) > 0 ? (
                    <li>
                      {details.unpaidFeeCount}{" "}
                      {details.isCollege ? "enrolled" : "selected"} student
                      {details.unpaidFeeCount === 1 ? " has" : "s have"} unpaid fee balances.
                    </li>
                  ) : null}
                  {(details.unpublishedMarksCount ?? 0) > 0 ? (
                    <li>
                      {details.unpublishedMarksCount}{" "}
                      {details.isCollege ? "enrolled" : "selected"} student
                      {details.unpublishedMarksCount === 1 ? " has" : "s have"} unpublished exam
                      marks for the current {classNounLower}.
                    </li>
                  ) : null}
                </ul>
              ) : (
                <p>Prior enrollments, attendance, and marks stay on each student profile.</p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={confirming}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={confirming}
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
          >
            {confirming ? <Loader2 className="h-4 w-4 mr-2 animate-spin inline" /> : null}
            {confirming ? "Promoting…" : actionLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
