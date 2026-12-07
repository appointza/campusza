import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { userService } from "@/services/user.service";
import { clearMustChooseSecret, readAuthSessionOrClear } from "@/utils/auth-session";
import { describeApiError } from "@/utils/api-error";
import { validatePin } from "@/utils/pin-validation";

export default function ChooseSecretPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const session = readAuthSessionOrClear();
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  const finish = () => {
    clearMustChooseSecret();
    setReady(true);
    toast({ title: "Saved", description: "Use this next time. The date of birth is no longer the password." });
  };

  const savePinOrPassword = async () => {
    if (!session?.userId) {
      navigate("/signin");
      return;
    }
    
    const pinTrimmed = pin.trim();
    const passwordTrimmed = password.trim();
    
    if (pinTrimmed && !passwordTrimmed) {
      if (pinTrimmed !== confirmPin.trim()) {
        toast({ title: "PINs don't match", description: "Please enter the same PIN in both fields.", variant: "destructive" });
        return;
      }
      
      const validation = validatePin(pinTrimmed);
      if (!validation.valid) {
        toast({ title: "Invalid PIN", description: validation.message, variant: "destructive" });
        return;
      }
    }
    
    setBusy(true);
    try {
      await userService.setFamilySecret(session.userId, pinTrimmed, passwordTrimmed);
      finish();
    } catch (error) {
      toast({ title: "Could not save", description: describeApiError(error, "Try a PIN of 4 to 6 digits."), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async () => {
    if (!session?.userId) return;
    setBusy(true);
    try {
      await userService.sendFamilyCode(session.userId);
      toast({ title: "Code sent", description: "Enter the 6 digit code from the text." });
    } catch (error) {
      toast({ title: "No text was sent", description: describeApiError(error, "Choose a PIN instead."), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const confirmCode = async () => {
    if (!session?.userId) return;
    setBusy(true);
    try {
      await userService.confirmFamilyCode(session.userId, code.trim());
      finish();
    } catch (error) {
      toast({ title: "Code not accepted", description: describeApiError(error, "Ask for a new code or choose a PIN."), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-start justify-center p-4 pt-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Choose how you will sign in</CardTitle>
          <CardDescription>The date of birth works only the first time.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {ready ? (
            <div className="space-y-2">
              <Button className="w-full" onClick={() => navigate("/student")}>Open the student app</Button>
              <Button className="w-full" variant="outline" onClick={() => navigate("/parent")}>Open the parent view</Button>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <Label>PIN</Label>
                <Input value={pin} onChange={(event) => setPin(event.target.value)} inputMode="numeric" placeholder="4 to 6 digits" />
              </div>
              <div className="space-y-1">
                <Label>Confirm PIN</Label>
                <Input value={confirmPin} onChange={(event) => setConfirmPin(event.target.value)} inputMode="numeric" placeholder="Enter PIN again" />
              </div>
              <div className="space-y-1">
                <Label>Or a password</Label>
                <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 letters" />
              </div>
              <Button className="w-full" disabled={busy} onClick={() => void savePinOrPassword()}>{busy ? "Saving…" : "Save"}</Button>
              <div className="space-y-2 border-t pt-4">
                <p className="text-sm text-muted-foreground">Or use a code sent to the phone.</p>
                <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void sendCode()}>Text me a code</Button>
                <Input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" placeholder="6 digit code" />
                <Button type="button" variant="outline" className="w-full" disabled={busy || code.trim().length !== 6} onClick={() => void confirmCode()}>Use this code</Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
