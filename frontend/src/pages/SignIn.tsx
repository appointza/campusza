import { useState, useEffect } from "react";
import { useNavigate, Link, useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import logo from "@/assets/logo.jpg";
import { userService } from "@/services/user.service";
import { onboardingService } from "@/services/onboarding.service";
import { collegeService } from "@/services/college.service";
import { rememberInstitutionType } from "@/utils/org-terminology";
import { formatIndiaDobInput, parseIndiaDob } from "@/utils/date";
import { describeApiError } from "@/utils/api-error";
import { authenticationService } from "@/services/authentication.service";
import {
  clearMustChooseSecret,
  getSignInReturnPath,
  isAdminRole,
  persistAuthSession,
  readStoredAuthUser,
  resolvePostLoginPath,
  syncSuperAdminFlagFromApi,
  isSuperAdminFromStorage,
  clearAuthSession,
  normalizeSessionRole,
} from "@/utils/auth-session";

const TRIVIAL_PINS = new Set(["0000", "1111", "1234", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999", "1212"]);

/** Public sign-in copy — never tied to the last org in localStorage. */
const SIGNIN_COPY = {
  subtitle: "Sign in to your Campusza dashboard",
  emailPlaceholder: "you@example.com",
  inviteHint: "Teachers and faculty: use the invite email you received",
  familyTab: "Student & guardian",
} as const;

type StaffEmailStatus = "none" | "ready" | "setup_required";
type FamilyAuthMode = "pin" | "dob";

const SignIn = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loginMode, setLoginMode] = useState<"staff" | "family">("staff");
  const [familyPortalPick, setFamilyPortalPick] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mobile, setMobile] = useState("");
  const [studentDob, setStudentDob] = useState("");
  const [familyPinInput, setFamilyPinInput] = useState("");
  const [familyAuthMode, setFamilyAuthMode] = useState<FamilyAuthMode>("pin");
  const [familyAuthManuallySet, setFamilyAuthManuallySet] = useState(false);
  const [familyPinStep, setFamilyPinStep] = useState(false);
  const [familyPin, setFamilyPin] = useState("");
  const [familyPinConfirm, setFamilyPinConfirm] = useState("");
  const [familyUserId, setFamilyUserId] = useState("");
  const [emailStatus, setEmailStatus] = useState<StaffEmailStatus>("none");
  const [setupEmailEnabled, setSetupEmailEnabled] = useState(true);
  const [setupEmailSent, setSetupEmailSent] = useState(false);
  const [detectedInstitutionType, setDetectedInstitutionType] = useState<string>("");

  useEffect(() => {
    setSetupEmailSent(false);
    setSetupEmailEnabled(true);
    setDetectedInstitutionType("");
    if (loginMode !== "staff") {
      setEmailStatus("none");
      return;
    }
    const trimmed = email.trim();
    if (!trimmed.includes("@") || trimmed.length < 5) {
      setEmailStatus("none");
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await authenticationService.checkSignInEmail(trimmed);
        if (!cancelled) {
          setEmailStatus(res.status === "setup_required" || res.status === "ready" ? res.status : "none");
          setSetupEmailEnabled(res.emailEnabled !== false);
          setDetectedInstitutionType((res.institutionType ?? "").trim().toLowerCase());
        }
      } catch {
        if (!cancelled) setEmailStatus("none");
      }
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [email, loginMode]);

  useEffect(() => {
    if (loginMode !== "family") return;
    const digits = mobile.replace(/\D/g, "");
    if (digits.length < 8) {
      setFamilyAuthManuallySet(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await userService.checkMobile(digits);
        if (!cancelled && !familyAuthManuallySet) {
          if (res.status === "dob_required") setFamilyAuthMode("dob");
          else if (res.status === "pin_required") setFamilyAuthMode("pin");
        }
      } catch {
        /* ignore mobile lookup failures */
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mobile, loginMode, familyAuthManuallySet]);

  const detectedIsCollege = detectedInstitutionType === "college" || detectedInstitutionType === "university";
  const detectedIsSchool = detectedInstitutionType === "school";
  const staffInviteHint = detectedIsCollege
    ? "Faculty: use the invite email you received"
    : detectedIsSchool
      ? "Teachers: use the invite email you received"
      : SIGNIN_COPY.inviteHint;

  const needsPasswordSetup = emailStatus === "setup_required";

  const returnTo = getSignInReturnPath(
    (location.state as { from?: string } | null)?.from,
    searchParams.get("return")
  );

  const handleSendPasswordEmail = async () => {
    const trimmed = email.trim();
    if (!trimmed.includes("@")) {
      toast({ title: "Enter your email", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const res = await authenticationService.forgotPassword(trimmed);
      setSetupEmailSent(true);
      toast({
        title: "Email sent",
        description: res.message || "Check your inbox to set your password.",
      });
    } catch (error: unknown) {
      const message =
        (error as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        "Could not send email. Try again.";
      toast({ title: "Could not send email", description: message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleStaffSignIn = async () => {
    if (needsPasswordSetup) {
      await handleSendPasswordEmail();
      return;
    }

    if (!email || !password) {
      toast({
        title: "Missing credentials",
        description: "Email and password are required.",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const result = await userService.login({ email, password });
      const session = persistAuthSession(result as unknown as Record<string, unknown>);
      if (!session) {
        toast({
          title: "Sign in failed",
          description: "Could not read session from server response.",
          variant: "destructive",
        });
        return;
      }

      if (normalizeSessionRole(session.role) === "parent") {
        toast({ title: "Welcome!", description: "Signed in to Parent Portal." });
        navigate(resolvePostLoginPath(session.role, returnTo));
        return;
      }

      if (session.email) {
        await syncSuperAdminFlagFromApi(session.email);
      }

      const isAdmin = isAdminRole(session.role);
      const superAdmin = isSuperAdminFromStorage();

      toast({
        title: "Welcome back!",
        description: `Signed in as ${isAdmin ? "Administrator" : "Staff Member"}`,
      });

      if (!isAdmin) {
        navigate(resolvePostLoginPath(session.role, returnTo));
        return;
      }

      if (superAdmin) {
        toast({
          title: "Welcome back!",
          description: "Signed in as platform administrator",
        });
        navigate(resolvePostLoginPath(session.role, returnTo));
        return;
      }

      try {
        const info = await collegeService.institution();
        rememberInstitutionType(info.institutiontype || (info.iscollege ? "college" : "school"));
      } catch {
        /* org type is only used after login on other screens */
      }

      try {
        const setup = await onboardingService.getStatus();
        const isFirstSignIn = !setup.complete;
        
        // Show different welcome message for first sign-in
        if (isFirstSignIn) {
          toast({
            title: "Welcome!",
            description: "Let's set up your school together",
          });
        }
        
        if (setup.complete) {
          navigate(resolvePostLoginPath(session.role, returnTo));
        } else {
          navigate("/admin/onboarding");
        }
      } catch {
        navigate("/admin/onboarding");
      }
    } catch (error: unknown) {
      let message = "Sign in failed. Please try again.";
      const responseData = (error as { response?: { data?: unknown } })?.response?.data;
      if (typeof responseData === "string") {
        try {
          const parsed = JSON.parse(responseData) as { message?: string; key?: string };
          message = parsed?.message || parsed?.key || message;
        } catch {
          message = responseData || message;
        }
      } else if (responseData && typeof responseData === "object") {
        const data = responseData as { message?: string; key?: string };
        message = data?.message || data?.key || message;
      }

      if (
        message.toLowerCase().includes("complete account setup") ||
        message.toLowerCase().includes("link sent to your email")
      ) {
        setEmailStatus("setup_required");
        await handleSendPasswordEmail();
        return;
      }

      toast({
        title: "Sign in failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const goFamilyPortal = (portal: "student" | "parent") => {
    const role = portal === "parent" ? "parent" : "student";
    const home = portal === "parent" ? "/parent" : "/student";
    const stored = readStoredAuthUser() || {};
    const childName = String(stored.displayname || stored.displayName || "").trim();
    const next = {
      ...stored,
      role,
      displayname:
        portal === "parent"
          ? childName
            ? `Parent of ${childName.split(" ")[0]}`
            : "Parent"
          : childName || stored.displayname,
      displayName:
        portal === "parent"
          ? childName
            ? `Parent of ${childName.split(" ")[0]}`
            : "Parent"
          : childName || stored.displayName,
    };
    persistAuthSession(next);
    const target =
      returnTo && resolvePostLoginPath(role, returnTo).startsWith(`/${portal}`) ? resolvePostLoginPath(role, returnTo) : home;
    navigate(target);
    setFamilyPortalPick(false);
  };

  const handleFamilySignIn = async () => {
    if (!mobile.trim()) {
      toast({
        title: "Missing mobile number",
        description: "Enter the student's sign-in mobile number.",
        variant: "destructive",
      });
      return;
    }

    let secretToSend = "";
    if (familyAuthMode === "dob") {
      if (!studentDob.trim()) {
        toast({
          title: "Missing date of birth",
          description: "Enter the date of birth (dd/mm/yyyy) or switch to PIN.",
          variant: "destructive",
        });
        return;
      }
      const dobIso = parseIndiaDob(studentDob);
      if (!dobIso) {
        toast({
          title: "Check the date of birth",
          description: "Use dd/mm/yyyy, for example 12/04/2010.",
          variant: "destructive",
        });
        return;
      }
      secretToSend = dobIso;
    } else {
      const pinValue = familyPinInput.trim();
      if (!pinValue) {
        toast({
          title: "Missing PIN",
          description: "Enter your PIN, or switch to Date of birth if this is your first visit.",
          variant: "destructive",
        });
        return;
      }
      secretToSend = pinValue;
    }

    setLoading(true);
    try {
      const result = await userService.loginWithMobile({ mobile: mobile.trim(), password: secretToSend });
      const session = persistAuthSession(result as unknown as Record<string, unknown>);
      if (!session) {
        toast({
          title: "Sign in failed",
          description: "Could not read session from server response.",
          variant: "destructive",
        });
        return;
      }
      if (result.mustChooseSecret) {
        setFamilyUserId(session.userId || "");
        setFamilyPinStep(true);
        toast({ title: "Choose a PIN", description: "The date of birth works only this once." });
        return;
      }
      if (returnTo && (returnTo.startsWith("/student") || returnTo.startsWith("/parent"))) {
        toast({ title: "Welcome!", description: "Signed in successfully." });
        navigate(resolvePostLoginPath(session.role, returnTo));
        return;
      }
      setFamilyPortalPick(true);
      toast({
        title: "Welcome!",
        description: "Choose student view or parent (guardian) view.",
      });
    } catch (error: unknown) {
      const message = describeApiError(error, "We couldn't find a student with this mobile number.");
      toast({ title: "Sign in failed", description: message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveFamilyPin = async () => {
    const pin = familyPin.trim();
    if (pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
      toast({ title: "Choose a PIN", description: "Use 4 to 6 digits.", variant: "destructive" });
      return;
    }
    if (TRIVIAL_PINS.has(pin) || /^(\d)\1+$/.test(pin)) {
      toast({
        title: "PIN too easy",
        description: "Avoid codes like 1234, 0000, or 1111. Pick a PIN that is harder to guess.",
        variant: "destructive",
      });
      return;
    }
    if (pin !== familyPinConfirm.trim()) {
      toast({
        title: "PINs do not match",
        description: "Enter the same PIN in both boxes.",
        variant: "destructive",
      });
      return;
    }
    if (!familyUserId) {
      navigate("/signin");
      return;
    }
    setLoading(true);
    try {
      await userService.setFamilySecret(familyUserId, pin, "");
      clearMustChooseSecret();
      setFamilyPinStep(false);
      setFamilyPinConfirm("");
      setFamilyPortalPick(true);
      toast({ title: "PIN saved", description: "Use this PIN next time with the same mobile number." });
    } catch (error) {
      toast({
        title: "Could not save PIN",
        description: describeApiError(error, "Try a PIN of 4 to 6 digits."),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-secondary/10 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>

        <Card className="shadow-xl border-border/50">
          <CardHeader className="text-center pb-2">
            <div className="flex justify-center mb-4">
              <img src={logo} alt="Campusza Logo" className="h-16 w-16 rounded-2xl object-cover shadow-lg" />
            </div>
            <CardTitle className="text-2xl font-display font-bold">
              Welcome to <span className="text-primary">Campusza</span>
            </CardTitle>
            <CardDescription className="text-base">{SIGNIN_COPY.subtitle}</CardDescription>
          </CardHeader>

          <CardContent className="pt-6">
            <Tabs
              value={loginMode}
              onValueChange={(v) => {
                setLoginMode(v as "staff" | "family");
                setFamilyPortalPick(false);
              }}
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-2 mb-4">
                <TabsTrigger value="staff">Staff</TabsTrigger>
                <TabsTrigger value="family">{SIGNIN_COPY.familyTab}</TabsTrigger>
              </TabsList>

              <TabsContent value="staff" className="mt-0 space-y-4">
                <p className="min-h-[2.5rem] text-sm text-muted-foreground">
                  {staffInviteHint}
                </p>
                <div className="space-y-2">
                  <Label htmlFor="signin-email">Email</Label>
                  <Input
                    id="signin-email"
                    type="email"
                    placeholder={SIGNIN_COPY.emailPlaceholder}
                    className="h-12"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                  />
                </div>

                {needsPasswordSetup ? (
                  !setupEmailEnabled ? (
                    <p className="text-sm text-muted-foreground text-center py-2">
                      Email is turned off right now. Ask your {detectedIsCollege ? "college" : "school"} admin to open{" "}
                      <strong>Admin → {detectedIsCollege ? "Faculty" : "Staff"}</strong>, click <strong>Invite to app</strong>{" "}
                      on your profile, and share your setup link.
                    </p>
                  ) : setupEmailSent ? (
                    <p className="text-sm text-muted-foreground text-center py-2">
                      Check your email, set your password, then sign in below.
                    </p>
                  ) : null
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="signin-password">Password</Label>
                    <div className="relative">
                      <Input
                        id="signin-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        className="h-12 pr-12"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>
                )}

                {!(needsPasswordSetup && !setupEmailEnabled) ? (
                  <Button
                    variant="hero"
                    className="w-full h-12 mt-2"
                    onClick={handleStaffSignIn}
                    disabled={loading}
                  >
                    {loading
                      ? needsPasswordSetup
                        ? "Sending…"
                        : "Signing in…"
                      : needsPasswordSetup
                        ? setupEmailSent
                          ? "Resend email"
                          : "Set password"
                        : "Sign In"}
                  </Button>
                ) : null}

                {needsPasswordSetup && setupEmailSent ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full h-11"
                    onClick={async () => {
                      setSetupEmailSent(false);
                      const trimmed = email.trim();
                      if (!trimmed.includes("@")) return;
                      try {
                        const res = await authenticationService.checkSignInEmail(trimmed);
                        if (res.status === "ready") {
                          setEmailStatus("ready");
                        } else {
                          setEmailStatus("setup_required");
                          toast({
                            title: "Almost there",
                            description: "Open the link in your email to set your password first.",
                          });
                        }
                      } catch {
                        setEmailStatus("ready");
                      }
                    }}
                  >
                    I set my password — sign in
                  </Button>
                ) : null}
              </TabsContent>

              <TabsContent value="family" className="mt-0 space-y-4">
                {familyPortalPick ? (
                  <div className="space-y-3 py-2">
                    <p className="text-sm text-muted-foreground text-center">
                      One login per student. Guardians use the same mobile and date of birth.
                    </p>
                    <Button
                      variant="hero"
                      className="w-full h-auto min-h-12 flex-col items-stretch gap-0.5 py-3"
                      onClick={() => goFamilyPortal("student")}
                    >
                      <span className="font-semibold">Student app</span>
                      <span className="text-xs font-normal opacity-90">
                        Your timetable, marks and fees
                      </span>
                    </Button>
                    <Button
                      variant="secondary"
                      className="w-full h-auto min-h-12 flex-col items-stretch gap-0.5 py-3"
                      onClick={() => goFamilyPortal("parent")}
                    >
                      <span className="font-semibold">Guardian view</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        What a parent sees
                      </span>
                    </Button>
                  </div>
                ) : familyPinStep ? (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Date of birth verified. Choose a PIN to use with this mobile next time.
                    </p>
                    <div className="space-y-2">
                      <Label htmlFor="signin-family-pin">PIN (4 to 6 digits)</Label>
                      <Input
                        id="signin-family-pin"
                        type="password"
                        inputMode="numeric"
                        placeholder="••••"
                        className="h-12"
                        value={familyPin}
                        onChange={(e) => setFamilyPin(e.target.value)}
                        autoComplete="new-password"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signin-family-pin-confirm">Confirm PIN</Label>
                      <Input
                        id="signin-family-pin-confirm"
                        type="password"
                        inputMode="numeric"
                        placeholder="••••"
                        className="h-12"
                        value={familyPinConfirm}
                        onChange={(e) => setFamilyPinConfirm(e.target.value)}
                        autoComplete="new-password"
                      />
                    </div>
                    <Button
                      variant="hero"
                      className="w-full h-12 mt-2"
                      onClick={() => void handleSaveFamilyPin()}
                      disabled={loading}
                    >
                      {loading ? "Saving…" : "Save PIN"}
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Use the student&apos;s sign-in mobile. Enter your PIN, or your date of birth on your first visit.
                    </p>
                    <div className="space-y-2">
                      <Label htmlFor="signin-mobile">Student&apos;s sign-in mobile</Label>
                      <Input
                        id="signin-mobile"
                        type="tel"
                        placeholder="9876543210"
                        className="h-12"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                      />
                    </div>
                    {familyAuthMode === "dob" ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor="signin-student-dob">Date of birth (dd/mm/yyyy)</Label>
                          <button
                            type="button"
                            className="text-xs text-primary hover:underline"
                            onClick={() => {
                              setFamilyAuthMode("pin");
                              setFamilyAuthManuallySet(true);
                            }}
                          >
                            Already set a PIN?
                          </button>
                        </div>
                        <Input
                          id="signin-student-dob"
                          type="text"
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="dd/mm/yyyy"
                          className="h-12"
                          value={studentDob}
                          onChange={(e) => setStudentDob(formatIndiaDobInput(e.target.value))}
                          autoComplete="bday"
                        />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor="signin-student-pin">PIN</Label>
                          <button
                            type="button"
                            className="text-xs text-primary hover:underline"
                            onClick={() => {
                              setFamilyAuthMode("dob");
                              setFamilyAuthManuallySet(true);
                            }}
                          >
                            Forgot PIN? Use date of birth
                          </button>
                        </div>
                        <Input
                          id="signin-student-pin"
                          type="password"
                          inputMode="numeric"
                          placeholder="Enter your 4 to 6 digit PIN"
                          className="h-12"
                          value={familyPinInput}
                          onChange={(e) => setFamilyPinInput(e.target.value)}
                          autoComplete="current-password"
                        />
                      </div>
                    )}
                    <Button
                      variant="hero"
                      className="w-full h-12 mt-2"
                      onClick={handleFamilySignIn}
                      disabled={loading}
                    >
                      {loading ? "Signing in..." : "Sign in"}
                    </Button>
                  </>
                )}
              </TabsContent>
            </Tabs>

            <div className="mt-6 text-center space-y-3">
              {!needsPasswordSetup && loginMode === "staff" ? (
                <button
                  type="button"
                  className="text-sm text-primary hover:underline"
                  onClick={() => {
                    const trimmed = email.trim();
                    if (!trimmed.includes("@")) {
                      toast({ title: "Enter your email first", variant: "destructive" });
                      return;
                    }
                    void handleSendPasswordEmail();
                  }}
                >
                  Forgot your password?
                </button>
              ) : null}
              <div className="text-sm text-muted-foreground">
                New organization?{" "}
                <Link to="/register" className="text-primary hover:underline font-medium">
                  Register here
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default SignIn;
