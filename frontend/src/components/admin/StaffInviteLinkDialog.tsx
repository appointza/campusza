import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Check, Copy } from "lucide-react";

type StaffInviteLinkDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipientEmail: string;
  inviteUrl: string;
  message?: string;
};

export function StaffInviteLinkDialog({
  open,
  onOpenChange,
  recipientEmail,
  inviteUrl,
  message,
}: StaffInviteLinkDialogProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast({ title: "Invite link copied", description: `Share it with ${recipientEmail || "the staff member"}.` });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Copy failed", description: "Select the link box and copy it manually.", variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share password setup link</DialogTitle>
          <DialogDescription>
            {message || "Email is turned off right now. Send this one-time link directly so they can set their password and sign in."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          {recipientEmail ? (
            <p className="text-sm text-muted-foreground">
              For <strong className="font-medium text-foreground">{recipientEmail}</strong>
            </p>
          ) : null}
          <div className="flex gap-2">
            <Input
              readOnly
              value={inviteUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="font-mono text-xs"
              aria-label="Password setup link"
            />
            <Button type="button" variant="outline" onClick={() => void handleCopy()} className="shrink-0">
              {copied ? <Check className="h-4 w-4 mr-1.5" /> : <Copy className="h-4 w-4 mr-1.5" />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Once they open this link and set a password, they can sign in on the Staff tab.
          </p>
        </div>
        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
