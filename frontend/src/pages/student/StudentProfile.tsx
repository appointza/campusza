import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { studentPortalService } from "@/services/student-portal.service";
import { userService } from "@/services/user.service";
import { Eye, EyeOff } from "lucide-react";
import { validatePin } from "@/utils/pin-validation";
import type { UserRole } from "@/config/navigation";

interface StudentProfileData {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  photoUrl: string;
  className: string;
  grade: string;
  section: string;
  rollNumber?: number;
  dateOfBirth?: string;
  mobile?: string;
  guardians: Array<{
    name: string;
    relation: string;
    mobile: string;
  }>;
  usesPin: boolean;
}

function readStoredUser() {
  const raw = localStorage.getItem("campusza_user");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      userId: String(parsed.userId || parsed.userid || ""),
      displayName: String(parsed.displayName || parsed.displayname || ""),
      className: String(parsed.className || parsed.classname || ""),
      rollNumber: String(parsed.rollNumber || parsed.rollnumber || ""),
      photoUrl: String(parsed.photoUrl || parsed.photourl || ""),
      role: String(parsed.role || "student"),
    };
  } catch {
    return null;
  }
}

export default function StudentProfile() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [session] = useState(() => readStoredUser());
  const [profile, setProfile] = useState<StudentProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingPin, setSavingPin] = useState(false);

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const [attendancePercent, setAttendancePercent] = useState("—");
  const [attendancePresent, setAttendancePresent] = useState(0);
  const [attendanceAbsent, setAttendanceAbsent] = useState(0);

  useEffect(() => {
    if (!session?.userId) {
      navigate("/signin");
      return;
    }

    Promise.all([
      studentPortalService.getProfile(),
      studentPortalService.getDashboard(),
    ])
      .then(([profileData, dashboardData]) => {
        setProfile(profileData);
        setAttendancePercent(String(dashboardData.attendancepercent ?? "—"));
        setAttendancePresent(Number(dashboardData.presentdays ?? 0));
        setAttendanceAbsent(Number(dashboardData.absentdays ?? 0));
      })
      .catch(() => {
        toast({
          title: "Could not load profile",
          description: "Try refreshing the page.",
          variant: "destructive",
        });
      })
      .finally(() => setLoading(false));
  }, [navigate, session, toast]);

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!session?.userId) {
      navigate("/signin");
      return;
    }

    if (!currentPin.trim()) {
      toast({
        title: "Current PIN required",
        description: "Enter your current PIN to change it.",
        variant: "destructive",
      });
      return;
    }

    const validation = validatePin(newPin);
    if (!validation.valid) {
      toast({
        title: "Invalid PIN",
        description: validation.message,
        variant: "destructive",
      });
      return;
    }

    if (newPin !== confirmPin) {
      toast({
        title: "PINs do not match",
        description: "Make sure the new PIN and confirmation match.",
        variant: "destructive",
      });
      return;
    }

    setSavingPin(true);
    try {
      await userService.changePin({
        email: session.email,
        organizationId: session.organizationId,
        currentPin,
        newPin,
      });

      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");

      toast({
        title: "PIN changed",
        description: "Your PIN has been updated successfully.",
      });
    } catch (error: unknown) {
      let message = "Could not change PIN.";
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
        title: "PIN change failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSavingPin(false);
    }
  };

  const displayName = session?.displayName || profile?.studentName || "Student";
  const role: UserRole = "student";

  return (
    <DashboardLayout role={role} userName={displayName}>
      <div className="max-w-lg space-y-6">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Profile</h1>
          <p className="text-muted-foreground mt-1">Your student information and account settings</p>
        </div>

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

        {loading ? (
          <Card>
            <CardContent className="py-6 space-y-3">
              <div className="h-8 animate-pulse rounded bg-muted" />
              <div className="h-8 animate-pulse rounded bg-muted" />
              <div className="h-8 animate-pulse rounded bg-muted" />
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="shadow-lg border-border/50">
              <CardHeader className="pb-2">
                <CardTitle className="font-display text-lg">Student Information</CardTitle>
                <CardDescription>Your enrollment and class details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 overflow-hidden rounded-full bg-muted flex items-center justify-center text-sm font-semibold shrink-0">
                    {profile?.photoUrl ? (
                      <img
                        src={profile.photoUrl}
                        alt={profile.studentName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      (profile?.studentName || "ST").slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-lg">{profile?.studentName}</p>
                    {profile?.className && (
                      <p className="text-sm text-muted-foreground">
                        {profile.className}
                        {profile.rollNumber ? ` · Roll no. ${profile.rollNumber}` : ""}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 pt-2">
                  <div className="grid grid-cols-[120px_1fr] gap-2 text-sm">
                    <span className="text-muted-foreground">Admission no.</span>
                    <span className="font-medium">{profile?.admissionNumber || "—"}</span>
                  </div>
                  <div className="grid grid-cols-[120px_1fr] gap-2 text-sm">
                    <span className="text-muted-foreground">Date of birth</span>
                    <span className="font-medium">{profile?.dateOfBirth || "—"}</span>
                  </div>
                  <div className="grid grid-cols-[120px_1fr] gap-2 text-sm">
                    <span className="text-muted-foreground">Sign-in mobile</span>
                    <span className="font-medium">{profile?.mobile || "—"}</span>
                  </div>
                  <div className="grid grid-cols-[120px_1fr] gap-2 text-sm">
                    <span className="text-muted-foreground">Class</span>
                    <span className="font-medium">
                      {[profile?.grade, profile?.section].filter(Boolean).join("-") || profile?.className || "—"}
                    </span>
                  </div>
                  {profile?.rollNumber ? (
                    <div className="grid grid-cols-[120px_1fr] gap-2 text-sm">
                      <span className="text-muted-foreground">Roll number</span>
                      <span className="font-medium">{profile.rollNumber}</span>
                    </div>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            {profile?.guardians && profile.guardians.length > 0 ? (
              <Card className="shadow-lg border-border/50">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-lg">Parents & Guardians</CardTitle>
                  <CardDescription>Family contact information</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {profile.guardians.map((guardian, index) => (
                    <div key={index} className="rounded-lg border p-3 space-y-1">
                      <div className="flex items-center justify-between">
                        <p className="font-medium">{guardian.name}</p>
                        <span className="text-xs bg-muted px-2 py-0.5 rounded capitalize">
                          {guardian.relation}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">{guardian.mobile}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}

            <Card className="shadow-lg border-border/50">
              <CardHeader className="pb-2">
                <CardTitle className="font-display text-lg">Attendance</CardTitle>
                <CardDescription>Current enrollment attendance</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-3xl font-bold">{attendancePercent}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Present {attendancePresent} · Absent {attendanceAbsent}
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/student">Back to Home</Link>
                </Button>
              </CardContent>
            </Card>

            {profile?.usesPin && (
              <Card className="shadow-lg border-border/50">
                <CardHeader>
                  <CardTitle className="font-display">Change PIN</CardTitle>
                  <CardDescription>Update your sign-in PIN</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleChangePin} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="current-pin">Current PIN</Label>
                      <div className="relative">
                        <Input
                          id="current-pin"
                          type={showCurrent ? "text" : "password"}
                          inputMode="numeric"
                          placeholder="••••"
                          value={currentPin}
                          onChange={(e) => setCurrentPin(e.target.value)}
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
                    </div>

                    <div className="space-y-2 pt-2 border-t border-border">
                      <Label htmlFor="new-pin">New PIN (4 to 6 digits)</Label>
                      <div className="relative">
                        <Input
                          id="new-pin"
                          type={showNew ? "text" : "password"}
                          inputMode="numeric"
                          placeholder="••••"
                          value={newPin}
                          onChange={(e) => setNewPin(e.target.value)}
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
                      <Label htmlFor="confirm-pin">Confirm new PIN</Label>
                      <Input
                        id="confirm-pin"
                        type={showNew ? "text" : "password"}
                        inputMode="numeric"
                        placeholder="••••"
                        value={confirmPin}
                        onChange={(e) => setConfirmPin(e.target.value)}
                        className="h-11"
                      />
                    </div>

                    <Button type="submit" variant="hero" className="w-full h-11" disabled={savingPin}>
                      {savingPin ? "Changing PIN…" : "Change PIN"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
