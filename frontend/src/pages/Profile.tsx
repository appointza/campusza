import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { userService, type UserLoginRes } from "@/services/user.service";
import { studentPortalService } from "@/services/student-portal.service";
import type { UserRole } from "@/config/navigation";
import { Eye, EyeOff } from "lucide-react";
import { describeApiError } from "@/utils/api-error";

function readStoredUser(): UserLoginRes | null {
  const raw = localStorage.getItem("campusza_user");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as UserLoginRes & Record<string, unknown>;
    return {
      ...parsed,
      displayName: String(parsed.displayName || parsed.displayname || ""),
      phone: String(parsed.phone || ""),
      className: String(parsed.className || parsed.classname || ""),
      rollNumber: String(parsed.rollNumber || parsed.rollnumber || ""),
      photoUrl: String(parsed.photoUrl || parsed.photourl || ""),
      passwordSetupRequired: parsed.passwordSetupRequired === true || parsed.passwordsetuprequired === true,
    };
  } catch {
    return null;
  }
}

function layoutRoleFromUser(u: UserLoginRes | null): UserRole {
  const r = (u?.role || "").toLowerCase();
  if (r === "admin") return "admin";
  if (r === "admin_staff") return "admin_staff";
  if (r === "staff") return "staff";
  if (r === "student") return "student";
  if (r === "parent") return "parent";
  return "staff";
}

const TRIVIAL_PINS = new Set(["0000", "1111", "1234", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999", "1212"]);

/** Student "Change PIN": proves identity with the current PIN; the server never takes a user id. */
function StudentChangePinCard({ session }: { session: UserLoginRes }) {
  const { toast } = useToast();
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const next = newPin.trim();
    if (!currentPin.trim()) return setError("Enter your current PIN.");
    if (!/^\d{4,6}$/.test(next)) return setError("Your new PIN must be 4 to 6 digits.");
    if (TRIVIAL_PINS.has(next) || /^(\d)\1+$/.test(next)) return setError("That PIN is too easy. Avoid codes like 1234 or 0000.");
    if (next !== confirmPin.trim()) return setError("The new PINs do not match.");
    const mobile = String((session as unknown as Record<string, unknown>).mobile ?? "").trim();
    if (!mobile) return setError("Sign out and sign in again, then change your PIN.");
    setSaving(true);
    try {
      await userService.changePin({
        mobile,
        organizationId: session.organizationId || "",
        currentPin: currentPin.trim(),
        newPin: next,
      });
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      toast({ title: "PIN changed", description: "Use your new PIN next time you sign in." });
    } catch (err) {
      setError(describeApiError(err, "Could not change your PIN. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="shadow-lg border-border/50">
      <CardHeader className="pb-2">
        <CardTitle className="font-display text-lg">Change PIN</CardTitle>
        <CardDescription>The PIN you use with your mobile number to sign in.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="pin-current">Current PIN</Label>
            <Input id="pin-current" type="password" inputMode="numeric" autoComplete="current-password"
              value={currentPin} onChange={(e) => setCurrentPin(e.target.value)} className="h-11" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pin-new">New PIN (4 to 6 digits)</Label>
            <Input id="pin-new" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6}
              value={newPin} onChange={(e) => setNewPin(e.target.value)} className="h-11" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pin-confirm">Type the new PIN again</Label>
            <Input id="pin-confirm" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6}
              value={confirmPin} onChange={(e) => setConfirmPin(e.target.value)} className="h-11" />
          </div>
          <p className="min-h-[1.25rem] text-sm text-destructive" role="alert">{error}</p>
          <Button type="submit" className="w-full h-11" disabled={saving}>
            {saving ? "Saving…" : "Change PIN"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

const Profile = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [session, setSession] = useState<UserLoginRes | null>(() => readStoredUser());
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [studentAttendance, setStudentAttendance] = useState<{
    percent: string;
    present: number;
    absent: number;
    insufficientData: boolean;
  } | null>(null);

  useEffect(() => {
    const u = readStoredUser();
    if (!u?.userId) {
      navigate("/signin");
      return;
    }
    setSession(u);
    setFullName(u.displayName || "");
    setPhone(u.phone || "");
    setPhotoUrl(u.photoUrl || "");
    setEmail(u.email || "");
    if (layoutRoleFromUser(u) === "student") {
      studentPortalService
        .getDashboard()
        .then((d) => {
          setStudentAttendance({
            percent: String(d.attendancepercent ?? "—"),
            present: Number(d.presentdays ?? 0),
            absent: Number(d.absentdays ?? 0),
            insufficientData: Boolean(d.attendanceinsufficientdata),
          });
        })
        .catch(() => setStudentAttendance(null));
    }
  }, [navigate]);

  const role = layoutRoleFromUser(session);
  const isStaffProfile = (role === "staff" || role === "admin" || role === "admin_staff") && Boolean(session?.staffId);
  const canEditEmail = role !== "staff";
  const generatedEmail = (session?.email || "").toLowerCase().endsWith("@campusza.local");
  const neverSetPassword = session?.passwordSetupRequired === true;
  const displayName = session?.displayName || (generatedEmail ? "Student" : session?.email?.split("@")[0] || "User");

  const handlePhotoFile = (file?: File) => {
    if (!file) return;
    if (file.size > 400 * 1024) {
      toast({
        title: "Photo too large",
        description: "Pick an image smaller than 400 KB.",
        variant: "destructive",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.userId) return;

    const emailChanged = canEditEmail && email.trim().toLowerCase() !== (session.email || "").toLowerCase();
    const wantsPassword = newPassword.length > 0 || confirmPassword.length > 0;
    const nameChanged = isStaffProfile && fullName.trim() !== (session.displayName || "").trim();
    const phoneChanged = isStaffProfile && phone.trim() !== (session.phone || "").trim();
    const photoChanged = isStaffProfile && photoUrl.trim() !== (session.photoUrl || "").trim();
    const profileChanged = nameChanged || phoneChanged || photoChanged;

    if ((emailChanged || wantsPassword) && !neverSetPassword && !currentPassword.trim()) {
      toast({
        title: "Current password required",
        description: "Enter your current password to change email or password.",
        variant: "destructive",
      });
      return;
    }

    if (!emailChanged && !wantsPassword && !profileChanged) {
      toast({
        title: "Nothing to update",
        description: "Change a detail, your email, or enter a new password.",
        variant: "destructive",
      });
      return;
    }

    if (wantsPassword) {
      if (newPassword.length < 6) {
        toast({
          title: "Password too short",
          description: "New password must be at least 6 characters.",
          variant: "destructive",
        });
        return;
      }
      if (newPassword !== confirmPassword) {
        toast({
          title: "Passwords do not match",
          description: "Confirm the new password.",
          variant: "destructive",
        });
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await userService.updateProfile({
        userId: session.userId,
        currentPassword,
        newEmail: emailChanged ? email.trim() : undefined,
        newPassword: wantsPassword ? newPassword : undefined,
        fullName: isStaffProfile ? fullName.trim() : undefined,
        phone: isStaffProfile ? phone.trim() : undefined,
        photoUrl: isStaffProfile ? photoUrl.trim() : undefined,
      });

      localStorage.setItem("campusza_user", JSON.stringify(updated));
      setSession(updated);
      setFullName(updated.displayName || "");
      setPhone(updated.phone || "");
      setPhotoUrl(updated.photoUrl || "");
      setEmail(updated.email || "");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      toast({
        title: "Profile updated",
        description: "Your account details have been saved.",
      });
    } catch (error: unknown) {
      let message = "Could not update profile.";
      const err = error as { response?: { data?: unknown } };
      const data = err?.response?.data;
      if (typeof data === "string") {
        try {
          const parsed = JSON.parse(data) as { message?: string };
          message = parsed?.message || message;
        } catch {
          message = data || message;
        }
      } else if (data && typeof data === "object" && "message" in data) {
        message = String((data as { message?: string }).message || message);
      }
      toast({
        title: "Update failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (!session) {
    return null;
  }

  return (
    <DashboardLayout role={role} userName={displayName}>
      <div className="max-w-lg space-y-6">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Profile</h1>
          <p className="text-muted-foreground mt-1">
            {role === "staff"
              ? "Update your name, phone, photo, or password"
              : isStaffProfile
                ? "Update your name, phone, photo, email, or password"
                : role === "student"
                  ? "Your details and sign-in PIN"
                  : "Update your email and password"}
          </p>
        </div>

        {role === "student" ? (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Parents and guardians use the same mobile and date of birth to open the parent view.
              </p>
              <Button variant="secondary" size="sm" asChild className="shrink-0">
                <Link to="/parent">Open parent view</Link>
              </Button>
              </CardContent>
            </Card>
          ) : null}

        {role === "student" || role === "parent" ? (
          <Card className="shadow-lg border-border/50">
            <CardContent className="py-4 flex items-center gap-3">
              <div className="h-14 w-14 overflow-hidden rounded-full bg-muted">
                {session.photoUrl ? <img src={session.photoUrl} alt="" className="h-full w-full object-cover" /> : null}
              </div>
              <div>
                <p className="font-medium">{session.displayName || displayName}</p>
                <p className="text-sm text-muted-foreground">
                  {[session.className, session.rollNumber ? `Roll no. ${session.rollNumber}` : ""].filter(Boolean).join(" · ") || "Class details load after you sign in again."}
                </p>
              </div>
              </CardContent>
            </Card>
          ) : null}

        {role === "student" ? (
          <Card className="shadow-lg border-border/50">
            <CardHeader className="pb-2">
              <CardTitle className="font-display text-lg">Attendance</CardTitle>
              <CardDescription>Current enrollment attendance</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-4">
              <div>
                <p className="text-3xl font-bold">{studentAttendance ? studentAttendance.percent : "—"}</p>
                {studentAttendance ? (
                  <p className="text-xs text-muted-foreground mt-1">
                    Present {studentAttendance.present} · Absent {studentAttendance.absent}
                  </p>
                ) : null}
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/student">Back to Home</Link>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {role === "student" ? <StudentChangePinCard session={session} /> : null}

        {/* Students sign in with a PIN, so the email/password form is not shown to them. */}
        {role === "student" ? null : (
        <Card className="shadow-lg border-border/50">
          <CardHeader>
            <CardTitle className="font-display">Account</CardTitle>
            <CardDescription>
              {session.organizationName ? (
                <>
                  {session.organizationName}
                  {session.organizationSlug ? ` · ${session.organizationSlug}` : ""}
                </>
              ) : (
                "Signed-in account"
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {isStaffProfile ? (
                <div className="space-y-4 pb-3 border-b border-border">
                  <div className="flex items-center gap-4">
                    <div className="h-14 w-14 overflow-hidden rounded-full bg-muted flex items-center justify-center text-sm font-semibold shrink-0">
                      {photoUrl ? (
                        <img src={photoUrl} alt={fullName || displayName} className="h-full w-full object-cover" />
                      ) : (
                        (fullName || displayName).slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="space-y-1.5 flex-1">
                      <Label htmlFor="profile-photo-file">Photo</Label>
                      <Input
                        id="profile-photo-file"
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePhotoFile(e.target.files?.[0])}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="profile-photo-url">Photo URL (optional)</Label>
                    <Input
                      id="profile-photo-url"
                      type="url"
                      placeholder="https://…"
                      value={photoUrl.startsWith("data:") ? "" : photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                      className="h-11"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="profile-name">Full name</Label>
                    <Input
                      id="profile-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="h-11"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="profile-phone">Phone</Label>
                    <Input
                      id="profile-phone"
                      type="tel"
                      placeholder="9876543210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="h-11"
                    />
                  </div>
                </div>
              ) : null}
              {generatedEmail ? null : (
              <div className="space-y-2">
                <Label htmlFor="profile-email">Email</Label>
                <Input
                  id="profile-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  disabled={!canEditEmail}
                  readOnly={!canEditEmail}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11"
                />
                {!canEditEmail ? (
                  <p className="text-xs text-muted-foreground">
                    Only your admin can change your sign-in email.
                  </p>
                ) : null}
              </div>
              )}

              {neverSetPassword ? null : (
              <div className="space-y-2">
                <Label htmlFor="profile-current-password">Current password</Label>
                <div className="relative">
                  <Input
                    id="profile-current-password"
                    type={showCurrent ? "text" : "password"}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="h-11 pr-11"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowCurrent((v) => !v)}
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">Required only when changing email or password.</p>
              </div>
              )}

              <div className="space-y-2 pt-2 border-t border-border">
                <Label htmlFor="profile-new-password">New password (optional)</Label>
                <div className="relative">
                  <Input
                    id="profile-new-password"
                    type={showNew ? "text" : "password"}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="h-11 pr-11"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowNew((v) => !v)}
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="profile-confirm-password">Confirm new password</Label>
                <Input
                  id="profile-confirm-password"
                  type={showNew ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-11"
                />
              </div>

              <Button type="submit" variant="hero" className="w-full h-11" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </form>
          </CardContent>
        </Card>
        )}
      </div>
    </DashboardLayout>
  );
};

export default Profile;
