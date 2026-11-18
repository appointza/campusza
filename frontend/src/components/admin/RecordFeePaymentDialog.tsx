import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { feeBillingService } from "@/services/fee-billing.service";

export function RecordFeePaymentDialog({
  feeId,
  open,
  onOpenChange,
  onSaved,
}: {
  feeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (receiptId: string) => void;
}) {
  const { toast } = useToast();
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("cash");
  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [receiptId, setReceiptId] = useState("");
  const [reason, setReason] = useState("");

  const save = async () => {
    setBusy(true);
    try {
      const id = await feeBillingService.recordPayment({ studentfeeid: feeId, amount: Number(amount), mode, paidon: date, reference });
      setReceiptId(id);
      toast({ title: "Payment saved", description: "Print the receipt. It cannot be edited later." });
      onSaved(id);
    } catch (error) {
      toast({ title: "Could not record the payment", description: error instanceof Error ? error.message : "", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Record payment</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-1"><Label>Amount</Label><Input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="5000" /></div>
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
          <div className="space-y-1"><Label>Date</Label><Input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div>
          <div className="space-y-1"><Label>Reference</Label><Input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="UPI or cheque number" /></div>
          {receiptId ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => void feeBillingService.printReceipt(receiptId, "A4")}>Print A4</Button>
                <Button type="button" variant="outline" onClick={() => void feeBillingService.printReceipt(receiptId, "A5")}>Print A5</Button>
              </div>
              <div className="space-y-1"><Label>Cancel reason</Label><Input value={reason} onChange={(event) => setReason(event.target.value)} /></div>
              <Button type="button" variant="outline" onClick={() => void feeBillingService.cancelReceipt(receiptId, reason).then(() => { toast({ title: "Receipt cancelled" }); onSaved(receiptId); }).catch((error) => toast({ title: "Could not cancel", description: error instanceof Error ? error.message : "", variant: "destructive" }))}>Cancel receipt</Button>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" disabled={busy || !feeId} onClick={() => void save()}>{busy ? "Saving…" : "Save payment"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
