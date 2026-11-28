import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { feeBillingService } from "@/services/fee-billing.service";
import { Loader2 } from "lucide-react";

export type FeePaymentSummary = {
  studentName: string;
  title: string;
  balance: number;
};

function todayDisplay() {
  const date = new Date();
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
}

function money(value: number) {
  return `INR ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function RecordFeePaymentDialog({
  feeId,
  summary,
  open,
  onOpenChange,
  onSaved,
}: {
  feeId: string;
  summary?: FeePaymentSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (receiptId: string) => void;
}) {
  const { toast } = useToast();
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("cash");
  const [date, setDate] = useState(todayDisplay);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ receiptid: string; receiptnumber: string; amount: number; balance: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setAmount("");
    setMode("cash");
    setDate(todayDisplay());
    setReference("");
    setReceipt(null);
    setBusy(false);
  }, [open, feeId]);

  const save = async () => {
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(date.trim())) {
      toast({ title: "Enter the date as dd/mm/yyyy", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const saved = await feeBillingService.recordPayment({
        studentfeeid: feeId,
        amount: Number(amount),
        mode,
        paidon: date.trim(),
        reference,
      });
      setReceipt(saved);
      toast({ title: "Payment saved", description: "Print the receipt. It cannot be edited later." });
      onSaved(saved.receiptid);
    } catch (error) {
      toast({ title: "Could not record the payment", description: error instanceof Error ? error.message : "", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{receipt ? "Receipt" : "Record payment"}</DialogTitle></DialogHeader>
        {receipt ? (
          <div className="space-y-3 text-sm">
            <p><span className="text-muted-foreground">Receipt no.</span> <span className="font-medium">{receipt.receiptnumber}</span></p>
            <p><span className="text-muted-foreground">Amount</span> <span className="font-medium">{money(receipt.amount)}</span></p>
            <p><span className="text-muted-foreground">Balance</span> <span className="font-medium">{money(receipt.balance)}</span></p>
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <p className="font-medium">{summary?.studentName || "Student"}</p>
              <p className="text-muted-foreground">{summary?.title || "Fee"} · Balance {money(summary?.balance ?? 0)}</p>
            </div>
            <div className="space-y-1">
              <Label>Amount</Label>
              <Input
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder={
                  summary?.balance != null && summary.balance > 0
                    ? String(summary.balance)
                    : "Amount pending"
                }
              />
            </div>
            <div className="space-y-1">
              <Label>How paid</Label>
              <Select value={mode} onValueChange={setMode}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                  <SelectItem value="bank_transfer">Bank transfer</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Date</Label>
              <Input
                value={date}
                onChange={(event) => setDate(event.target.value)}
                placeholder={todayDisplay()}
              />
              <p className="text-xs text-muted-foreground">Example: {todayDisplay()}</p>
            </div>
            <div className="space-y-1"><Label>Reference</Label><Input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="UPI or cheque number" /></div>
          </div>
        )}
        <DialogFooter className="gap-2">
          {receipt ? (
            <>
              <Button type="button" variant="outline" onClick={() => void feeBillingService.printReceipt(receipt.receiptid, "A4")}>Print receipt</Button>
              <Button type="button" onClick={() => onOpenChange(false)}>Done</Button>
            </>
          ) : (
            <Button type="button" disabled={busy || !feeId} onClick={() => void save()}>
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              {busy ? "Saving…" : "Save payment"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
