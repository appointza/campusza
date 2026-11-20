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

export type PromotionConfirmDetails = {
  count: number;
  fromLabel: string;
  toLabel: string;
  unpaidFeeCount?: number;
  unpublishedMarksCount?: number;
  modeLabel?: string;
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
                      {details.unpaidFeeCount} selected student
                      {details.unpaidFeeCount === 1 ? " has" : "s have"} unpaid fee balances.
                    </li>
                  ) : null}
                  {(details.unpublishedMarksCount ?? 0) > 0 ? (
                    <li>
                      {details.unpublishedMarksCount} selected student
                      {details.unpublishedMarksCount === 1 ? " has" : "s have"} unpublished exam
                      marks for the current class.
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
            {confirming ? "Promoting…" : "Promote"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
