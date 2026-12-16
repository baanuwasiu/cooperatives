import { useState, useRef, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Camera,
  AlertCircle,
  Info,
  CreditCard,
  Building2,
  ShieldCheck,
  HomeIcon,
  Eye,
  EyeOff,
  Pencil,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import DatePicker from "@/shared/ui/date-picker";
import { Card, CardContent } from "@/shared/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Checkbox } from "@/shared/ui/checkbox";
import { toast } from "sonner";
import {
  staffIdAvailability,
  submitRegistrationRequest,
  type RegistrationPayload,
} from "@/shared/services/requests";
import { getAppSettings, type AppSettings } from "@/shared/services/appSettings";
import { supabase } from "@/shared/integrations/supabase/client";
import { uploadImage } from "@/shared/services/uploads";
import PhotoCropDialog from "@/shared/components/PhotoCropDialog";
import logo from "@/shared/assets/images/cmsmcs_logo.png";

/* ---------- Conversational Steps ---------- */
const STEPS = [
  "staff-id",       // 0
  "personal",       // 1
  "contributions",  // 2
  "next-of-kin",    // 3
  "photo-password", // 4
  "review",         // 5
] as const;
type StepId = typeof STEPS[number];

const phoneOnly = (v: string) => v.replace(/\D/g, "").slice(0, 11);

const MemberRegister = () => {
  const [step, setStep] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [idChecking, setIdChecking] = useState(false);
  const [idError, setIdError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  // Cropping, matching the profile screen: the original is shown in a dialog and
  // only the crop is uploaded, so every stored photo has the same framing.
  const [cropOpen, setCropOpen] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropFileName, setCropFileName] = useState("registration-photo.jpg");

  /** "new" = fresh applicant, "claim" = pre-registered (pending) member completing onboarding */
  const [mode, setMode] = useState<"new" | "claim">("new");
  /** identity sub-phase inside step 0 */
  const [idPhase, setIdPhase] = useState<"id" | "phone" | "active">("id");
  const [claimPhone, setClaimPhone] = useState("");
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);

  const [settings, setSettings] = useState<AppSettings | null>(null);

  useEffect(() => {
    getAppSettings().then(setSettings).catch(() => {});
  }, []);

  const [form, setForm] = useState({
    staffId: "",
    fullName: "",
    email: "",
    phone: "",
    gender: "",
    location: "",
    photo: null as File | null,
    password: "",
    confirmPassword: "",
    tranche1Enabled: true,
    tranche1Amount: "",
    tranche2Enabled: false,
    tranche2Amount: "",
    targetSavingsEnabled: false,
    targetTranche1Amount: "",
    targetTranche2Amount: "",
    targetSavingsDate: "",
    nokName: "",
    nokRelationship: "",
    nokPhone: "",
    nokEmail: "",
    membershipFeePaid: false,
    paymentReference: "",
    showAccountDetails: false,
    privacyAccepted: false,
  });

  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));

  const minTargetDate = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return d.toISOString().split("T")[0];
  }, []);

  const loginEmail = form.staffId ? `${form.staffId}@cooperative.local` : "";
  const feeAmount = settings?.registration_fee ?? 5000;

  /* ---------- Validation per step ---------- */
  const canProceed = (id: StepId): boolean => {
    switch (id) {
      case "staff-id":
        if (idPhase === "phone") return form.staffId.length === 4 && claimPhone.length === 11;
        if (idPhase === "active") return false;
        return form.staffId.length === 4;
      case "personal":       return !!(form.fullName && form.email && form.phone.length === 11 && form.gender && form.location);
      case "contributions":  return (form.tranche1Enabled && Number(form.tranche1Amount) > 0) || (form.tranche2Enabled && Number(form.tranche2Amount) > 0);
      case "next-of-kin":    return !!(form.nokName && form.nokRelationship && form.nokPhone.length === 11);
      case "photo-password": {
        const pw = form.password;
        const strong = pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
        return !!form.photo && strong && form.password === form.confirmPassword;
      }
      case "review":
        if (mode === "claim") return form.privacyAccepted;
        return form.membershipFeePaid && form.paymentReference.trim().length > 0 && form.privacyAccepted;
    }
  };

  const currentStepId = STEPS[step];

  /* ---------- Staff ID / identity check ---------- */
  const checkStaffId = async () => {
    if (form.staffId.length !== 4) return setIdError("Staff ID must be exactly 4 digits");
    setIdChecking(true); setIdError("");
    try {
      // 1) Does this Staff ID already exist in our records?
      const { data, error } = await supabase.functions.invoke("claim-seeded-member", {
        body: { action: "lookup", staffId: form.staffId },
      });
      if (error) throw new Error((data as any)?.error || error.message);
      const state = (data as any)?.state as "new" | "pending" | "migrated" | "active" | "suspended" | undefined;

      if (state === "active") {
        setMode("new");
        setIdPhase("active");
        setIdError("");
        return;
      }
      if (state === "suspended") {
        setIdError("This account is not active. Please contact the cooperative office.");
        return;
      }
      if (state === "pending" || state === "migrated") {
        // Pre-registered or migrated member — verify the old-system phone and
        // complete onboarding instead of starting a new application.
        setMode("claim");
        setIdPhase("phone");
        return;
      }

      // Brand-new applicant — guard against duplicate pending applications.
      const reason = await staffIdAvailability(form.staffId);
      if (reason) return setIdError(reason);
      setMode("new");
      setStep(1);
    } catch (e: any) {
      setIdError(e?.message ?? "Could not verify Staff ID");
    } finally { setIdChecking(false); }
  };

  /* ---------- Phone verification for pre-registered members ---------- */
  const verifyClaimPhone = async () => {
    setIdChecking(true); setIdError("");
    try {
      const { data, error } = await supabase.functions.invoke("claim-seeded-member", {
        body: { action: "verify", staffId: form.staffId, telephone: claimPhone },
      });
      if (error && !(data as any)?.error) throw new Error(error.message);
      if ((data as any)?.error) {
        if (typeof (data as any).attemptsLeft === "number") setAttemptsLeft((data as any).attemptsLeft);
        setIdError((data as any).error);
        return;
      }
      toast.success("Identity verified — please complete your profile");
      set("phone", claimPhone);
      setIdPhase("id");
      setStep(1);
    } catch (e: any) {
      setIdError(e?.message ?? "Verification failed");
    } finally { setIdChecking(false); }
  };


  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast.error("Image must be less than 2MB");
    if (!file.type.startsWith("image/")) return toast.error("Please select an image file");

    // Open the cropper; the photo is only attached once the applicant has framed it.
    setCropFileName(file.name || "registration-photo.jpg");
    const reader = new FileReader();
    reader.onloadend = () => {
      setCropSrc(reader.result as string);
      setCropOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const totalMonthly = () => {
    let t = 0;
    if (form.tranche1Enabled && form.tranche1Amount) t += Number(form.tranche1Amount);
    if (form.tranche2Enabled && form.tranche2Amount) t += Number(form.tranche2Amount);
    if (form.targetSavingsEnabled) {
      if (form.targetTranche1Amount) t += Number(form.targetTranche1Amount);
      if (form.targetTranche2Amount) t += Number(form.targetTranche2Amount);
    }
    return t;
  };

  const handleNext = () => {
    if (currentStepId === "staff-id") {
      return idPhase === "phone" ? verifyClaimPhone() : checkStaffId();
    }
    if (step < STEPS.length - 1) setStep(step + 1);
  };

  const uploadPhoto = async (file: File, _staffId: string) => {
    // Registration happens before the applicant has a login, so this upload is anonymous.
    // The backend stores it under MEDIA_ROOT and returns a stable URL, which is what the
    // request payload and the admin review screen both read.
    const uploaded = await uploadImage("member-photos", file, { anonymous: true });
    return uploaded.url;
  };

  const handleSubmit = async () => {
    if (!canProceed("review")) return toast.error("Complete required fields to submit");
    setSubmitting(true);
    try {
      let imageUrl: string | undefined;
      if (form.photo) {
        try { imageUrl = await uploadPhoto(form.photo, form.staffId); }
        catch (e: any) { toast.error(`Photo upload failed: ${e?.message ?? ""}`); setSubmitting(false); return; }
      }
      const parts = form.fullName.trim().split(/\s+/);
      const surname = parts[parts.length - 1] || form.fullName;
      const otherNames = parts.slice(0, -1).join(" ");

      if (mode === "claim") {
        const { data, error } = await supabase.functions.invoke("claim-seeded-member", {
          body: {
            action: "claim",
            staffId: form.staffId,
            telephone: claimPhone,
            newPassword: form.password,
            surname,
            otherNames,
            email: form.email,
            gender: form.gender,
            location: form.location,
            contactPhone: form.phone,
            photoUrl: imageUrl,
            nextOfKin: { name: form.nokName, relationship: form.nokRelationship, phone: form.nokPhone },
            savingsTranche: {
              tranche1: { enabled: form.tranche1Enabled, amount: Number(form.tranche1Amount) || 0 },
              tranche2: { enabled: form.tranche2Enabled, amount: Number(form.tranche2Amount) || 0 },
            },
          },
        });
        if (error && !(data as any)?.error) throw new Error(error.message);
        if ((data as any)?.error) throw new Error((data as any).error);
        toast.success("Onboarding complete — you can now sign in");
        setSubmitted(true);
        return;
      }

      const payload: RegistrationPayload = {
        staffId: form.staffId,
        fullName: form.fullName,
        surname, otherNames,
        email: form.email,
        loginEmail,
        password: form.password,
        phone: form.phone,
        gender: form.gender as "Male" | "Female" | "",
        location: form.location,
        imageUrl,
        savingsTranche: {
          tranche1: { enabled: form.tranche1Enabled, amount: Number(form.tranche1Amount) || 0 },
          tranche2: { enabled: form.tranche2Enabled, amount: Number(form.tranche2Amount) || 0 },
          targetSavings: {
            enabled: form.targetSavingsEnabled,
            targetDate: form.targetSavingsDate || undefined,
            tranche1Amount: Number(form.targetTranche1Amount) || 0,
            tranche2Amount: Number(form.targetTranche2Amount) || 0,
          },
        },
        nextOfKin: { name: form.nokName, phone: form.nokPhone, email: form.nokEmail, relationship: form.nokRelationship },
        membershipFeePaid: form.membershipFeePaid,
        paymentReference: form.paymentReference,
      };
      await submitRegistrationRequest(payload);
      toast.success("Application submitted successfully!");
      setSubmitted(true);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to submit application");
    } finally { setSubmitting(false); }
  };

  /* ---------- Confirmed answer chips ---------- */
  type Chip = { key: string; label: string; value: string; jumpTo: number };
  const chips: Chip[] = [];
  if (step > 0) chips.push({ key: "sid", label: "Staff ID", value: form.staffId, jumpTo: 0 });
  if (step > 1) chips.push({ key: "name", label: "Name", value: form.fullName, jumpTo: 1 });
  if (step > 2) chips.push({ key: "monthly", label: "Monthly Savings", value: `₦${totalMonthly().toLocaleString()}`, jumpTo: 2 });
  if (step > 3) chips.push({ key: "nok", label: "Next of Kin", value: form.nokName, jumpTo: 3 });
  if (step > 4) chips.push({ key: "sec", label: "Login", value: form.staffId, jumpTo: 4 });

  /* ---------- Conversational prompt lead ---------- */
  const firstName = form.fullName.trim().split(/\s+/)[0] || "";
  const promptLead: Record<StepId, { title: string; sub: string }> = {
    "staff-id":
      idPhase === "phone"
        ? { title: "You're already on our records.", sub: "Confirm the telephone number registered for you to continue." }
        : idPhase === "active"
          ? { title: "This account is already active.", sub: "Please sign in with your Staff ID and password." }
          : { title: "Welcome! What's your Staff ID?", sub: "This is how we identify you inside the cooperative." },
    "personal":       { title: "Nice to meet you. Tell us about yourself.",     sub: "We use this to reach you and prepare your records." },
    "contributions":  { title: firstName ? `Great, ${firstName}. Set your monthly deductions.` : "Set your monthly deductions.", sub: "You can adjust these later." },
    "next-of-kin":    { title: "Who should we contact if we can't reach you?",  sub: "This person is only contacted in emergencies." },
    "photo-password": { title: "Almost done — a photo and a password.",         sub: "Your login will be your Staff ID + a password only you know." },
    "review":
      mode === "claim"
        ? { title: "Please review and confirm.", sub: "No membership fee is required — you are an existing member." }
        : { title: "Please review and confirm payment.", sub: "The ₦" + feeAmount.toLocaleString() + " membership fee is a one-time payment." },
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5 bg-gradient-to-b from-primary/8 to-background">
        <div className="max-w-sm w-full text-center space-y-5">
          <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
            <Check className="h-8 w-8 text-primary" />
          </div>
          <h2 className="text-xl font-bold text-foreground">
            {mode === "claim" ? "Profile Completed!" : "Application Submitted!"}
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {mode === "claim" ? (
              <>Your membership record has been updated. Sign in with Staff ID <span className="font-semibold">{form.staffId}</span> and your new password.</>
            ) : (
              <>Your membership application has been received and will be reviewed by an administrator.
              You'll be notified when it's approved — then you can sign in with Staff ID <span className="font-semibold">{form.staffId}</span> and your chosen password.</>
            )}
          </p>

          <Button asChild className="w-full h-12 rounded-xl font-semibold">
            <Link to="/members">Back to Login</Link>
          </Button>
        </div>
      </div>
    );
  }

  const pwStrength = (() => {
    const pw = form.password; let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (pw.length >= 12) score++;
    return score;
  })();

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/8 to-background flex flex-col">
      {/* Top bar */}
      <div className="p-4 flex items-center justify-between">
        <Button variant="ghost" size="sm" className="text-muted-foreground" asChild={step === 0} onClick={() => step > 0 && setStep(step - 1)}>
          {step === 0 ? (
            <Link to="/"><HomeIcon className="h-4 w-4 mr-1" />Home</Link>
          ) : (<span>Back</span>)}
        </Button>
        <div className="flex items-center gap-2">
          <img src={logo} alt="" className="w-6 h-6" />
          <span className="text-xs font-bold text-foreground tracking-tight">Cooperative Limited</span>
        </div>
      </div>

      <div className="flex-1 px-5 pb-8">
        <div className="w-full max-w-md mx-auto space-y-5">
          {/* Progress dots */}
          <div className="flex items-center justify-center gap-1.5">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  i === step ? "w-8 bg-primary" : i < step ? "w-4 bg-primary/60" : "w-4 bg-muted"
                }`}
              />
            ))}
          </div>

          {/* Confirmed answer chips */}
          {chips.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {chips.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setStep(c.jumpTo)}
                  className="group inline-flex items-center gap-1.5 rounded-full bg-muted/60 hover:bg-muted px-2.5 py-1 text-[11px] transition-colors"
                >
                  <span className="text-muted-foreground">{c.label}:</span>
                  <span className="font-medium text-foreground truncate max-w-[120px]">{c.value}</span>
                  <Pencil className="h-2.5 w-2.5 text-muted-foreground opacity-0 group-hover:opacity-100" />
                </button>
              ))}
            </div>
          )}

          {/* Prompt lead */}
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground leading-tight">{promptLead[currentStepId].title}</h1>
            <p className="text-xs text-muted-foreground">{promptLead[currentStepId].sub}</p>
          </div>

          {/* Step body */}
          <div className="space-y-4 animate-in fade-in slide-in-from-right-2 duration-300" key={step}>
            {currentStepId === "staff-id" && (
              <Card className="border-0 shadow-md rounded-2xl">
                <CardContent className="p-6 space-y-4">
                  <Input
                    placeholder="0001"
                    value={form.staffId}
                    onChange={(e) => {
                      set("staffId", e.target.value.replace(/\D/g, "").slice(0, 4));
                      setIdError(""); setIdPhase("id"); setMode("new"); setClaimPhone("");
                    }}
                    className="h-16 text-center text-3xl tracking-[0.4em] font-mono rounded-xl bg-muted/30 border-muted-foreground/15"
                    maxLength={4}
                    inputMode="numeric"
                    autoFocus
                  />

                  {idPhase === "phone" && (
                    <div className="space-y-2">
                      <div className="flex items-start gap-2 text-[11px] text-muted-foreground bg-primary/5 rounded-xl p-3">
                        <ShieldCheck className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                        This Staff ID was pre-registered or migrated from the previous system. Verify your registered telephone to finish onboarding — you do not need to apply afresh.
                      </div>
                      <Field label="Registered Telephone *">
                        <Input
                          value={claimPhone}
                          onChange={(e) => { setClaimPhone(phoneOnly(e.target.value)); setIdError(""); }}
                          placeholder="08012345678"
                          className={inputCls}
                          inputMode="numeric"
                          maxLength={11}
                        />
                      </Field>
                      {attemptsLeft !== null && attemptsLeft > 0 && (
                        <p className="text-[11px] text-destructive">{attemptsLeft} attempt(s) left</p>
                      )}
                    </div>
                  )}

                  {idPhase === "active" && (
                    <div className="space-y-3">
                      <div className="flex items-start gap-2 text-sm text-foreground bg-primary/5 rounded-xl p-3">
                        <Info className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
                        Staff ID {form.staffId} is already an onboarded member. Please sign in instead of registering.
                      </div>
                      <Button asChild className="w-full h-12 rounded-xl font-semibold">
                        <Link to="/members">Go to Login</Link>
                      </Button>
                    </div>
                  )}

                  {idError && (
                    <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/8 rounded-xl p-3">
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />{idError}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}


            {currentStepId === "personal" && (
              <Card className="border-0 shadow-md rounded-2xl">
                <CardContent className="p-6 space-y-4">
                  <Field label="Full Name *"><Input value={form.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder="Your full name" className={inputCls} /></Field>
                  <Field label="Correspondence Email *"><Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="email@example.com" className={inputCls} /></Field>
                  <Field label="Phone *">
                    <Input value={form.phone} onChange={(e) => set("phone", phoneOnly(e.target.value))} placeholder="08012345678" className={inputCls} inputMode="numeric" maxLength={11} />
                    {form.phone.length > 0 && form.phone.length < 11 && <p className="text-[10px] text-muted-foreground mt-1">{form.phone.length}/11 digits</p>}
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Gender *">
                      <Select value={form.gender} onValueChange={(v) => set("gender", v)}>
                        <SelectTrigger className={inputCls}><SelectValue placeholder="Select" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Male">Male</SelectItem>
                          <SelectItem value="Female">Female</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Location *"><Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="City" className={inputCls} /></Field>
                  </div>
                </CardContent>
              </Card>
            )}

            {currentStepId === "contributions" && (
              <div className="space-y-3">
                <ContribCard
                  title="Monthly Savings — Tranche 1" sub="Deducted on the 5th"
                  enabled={form.tranche1Enabled} onToggle={(v) => set("tranche1Enabled", v)}
                  amount={form.tranche1Amount} onAmount={(v) => set("tranche1Amount", v)}
                />
                <ContribCard
                  title="Monthly Savings — Tranche 2" sub="Deducted on the 23rd"
                  enabled={form.tranche2Enabled} onToggle={(v) => set("tranche2Enabled", v)}
                  amount={form.tranche2Amount} onAmount={(v) => set("tranche2Amount", v)}
                />
                <Card className="border-0 shadow-sm rounded-2xl">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-foreground">Target Savings</p>
                        <p className="text-[11px] text-muted-foreground">Locked until withdrawal date</p>
                      </div>
                      <Checkbox checked={form.targetSavingsEnabled} onCheckedChange={(c) => set("targetSavingsEnabled", !!c)} />
                    </div>
                    {form.targetSavingsEnabled && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <MiniField label="Tranche 1 (5th)"><Input type="number" placeholder="₦" value={form.targetTranche1Amount} onChange={(e) => set("targetTranche1Amount", e.target.value)} className={inputCls} /></MiniField>
                          <MiniField label="Tranche 2 (23rd)"><Input type="number" placeholder="₦" value={form.targetTranche2Amount} onChange={(e) => set("targetTranche2Amount", e.target.value)} className={inputCls} /></MiniField>
                        </div>
                        <MiniField label="Withdrawal Date">
                          <DatePicker value={form.targetSavingsDate} min={minTargetDate} onChange={(value) => set("targetSavingsDate", value)} className={inputCls} />
                          <p className="text-[10px] text-muted-foreground mt-1">Minimum 3 months from today</p>
                        </MiniField>
                        <div className="flex items-start gap-2 text-[11px] text-destructive bg-destructive/5 rounded-xl p-3">
                          <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                          Target Savings are locked and cannot be withdrawn at will.
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
                <div className="bg-primary/5 rounded-2xl p-4 border border-primary/15">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-foreground">Total Monthly Deduction</span>
                    <span className="text-lg font-bold text-primary">₦{totalMonthly().toLocaleString()}</span>
                  </div>
                </div>
              </div>
            )}

            {currentStepId === "next-of-kin" && (
              <Card className="border-0 shadow-md rounded-2xl">
                <CardContent className="p-6 space-y-4">
                  <Field label="Name *"><Input value={form.nokName} onChange={(e) => set("nokName", e.target.value)} placeholder="Full name" className={inputCls} /></Field>
                  <Field label="Relationship *">
                    <Select value={form.nokRelationship} onValueChange={(v) => set("nokRelationship", v)}>
                      <SelectTrigger className={inputCls}><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>
                        {["Spouse", "Parent", "Sibling", "Child", "Other"].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Phone *"><Input value={form.nokPhone} onChange={(e) => set("nokPhone", phoneOnly(e.target.value))} placeholder="08012345678" className={inputCls} inputMode="numeric" maxLength={11} /></Field>
                  <Field label="Email"><Input type="email" value={form.nokEmail} onChange={(e) => set("nokEmail", e.target.value)} placeholder="email@example.com" className={inputCls} /></Field>
                </CardContent>
              </Card>
            )}

            {currentStepId === "photo-password" && (
              <Card className="border-0 shadow-md rounded-2xl">
                <CardContent className="p-6 space-y-5">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-2xl bg-muted border-2 border-dashed border-primary/25 flex items-center justify-center overflow-hidden hover:border-primary/50 active:scale-95 transition-all shrink-0"
                      style={{ width: 88, height: 88 }}
                    >
                      {photoPreview ? (
                        <img src={photoPreview} alt="Photo" className="w-full h-full object-cover" />
                      ) : (
                        <Camera className="h-7 w-7 text-muted-foreground/60" />
                      )}
                    </button>
                    <div>
                      <p className="text-sm font-medium text-foreground">Your Photo *</p>
                      <p className="text-[11px] text-muted-foreground">Tap to capture or upload — you can adjust the framing next (max 2MB)</p>
                    </div>
                    <input ref={fileInputRef} type="file" accept="image/*" capture="user" className="hidden" onChange={handlePhotoSelect} />
                  </div>

                  <div className="border-t pt-4 space-y-3">
                    <Field label="Password *">
                      <div className="relative">
                        <Input
                          type={showPw ? "text" : "password"}
                          value={form.password}
                          onChange={(e) => set("password", e.target.value)}
                          placeholder="At least 8 characters"
                          className={inputCls + " pr-10"}
                          autoComplete="new-password"
                        />
                        <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {form.password.length > 0 && (
                        <div className="flex gap-1 mt-2">
                          {[0,1,2,3].map((i) => (
                            <div key={i} className={`h-1 flex-1 rounded-full transition-colors ${
                              i < pwStrength ? (pwStrength >= 3 ? "bg-primary" : pwStrength === 2 ? "bg-yellow-500" : "bg-destructive") : "bg-muted"
                            }`} />
                          ))}
                        </div>
                      )}
                      <p className="text-[10px] text-muted-foreground mt-1">Min 8 chars, letter + digit</p>
                    </Field>
                    <Field label="Confirm Password *">
                      <Input type="password" value={form.confirmPassword} onChange={(e) => set("confirmPassword", e.target.value)} placeholder="Retype password" className={inputCls} autoComplete="new-password" />
                      {form.confirmPassword && form.password !== form.confirmPassword && (
                        <p className="text-[11px] text-destructive mt-1">Passwords don't match</p>
                      )}
                    </Field>
                  </div>
                </CardContent>
              </Card>
            )}

            {currentStepId === "review" && (
              <div className="space-y-4">
                <Card className="border-0 shadow-sm rounded-2xl">
                  <CardContent className="p-5">
                    <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">Application Summary</h3>
                    {[
                      ["Staff ID", form.staffId],
                      ["Name", form.fullName],
                      ["Email", form.email],
                      ["Phone", form.phone],
                      ["Gender", form.gender],
                      ["Location", form.location],
                      ["Total Monthly", `₦${totalMonthly().toLocaleString()}`],
                      ["Next of Kin", `${form.nokName} (${form.nokRelationship})`],
                    ].map(([l, v]) => (
                      <div key={l} className="flex justify-between py-2 border-b border-muted/60 last:border-0">
                        <span className="text-xs text-muted-foreground">{l}</span>
                        <span className="text-sm font-medium text-foreground text-right">{v}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                {mode === "new" && (
                <Card className="border-0 shadow-sm rounded-2xl">

                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-primary" />
                      <span className="text-sm font-bold text-foreground">Membership Fee — ₦{feeAmount.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Checkbox checked={form.membershipFeePaid} onCheckedChange={(c) => set("membershipFeePaid", !!c)} />
                      <label className="text-sm text-foreground">I have paid the membership fee</label>
                    </div>
                    {form.membershipFeePaid ? (
                      <MiniField label="Payment Reference *">
                        <Input value={form.paymentReference} onChange={(e) => set("paymentReference", e.target.value)} placeholder="Receipt / reference number" className={inputCls} />
                      </MiniField>
                    ) : (
                      <div className="space-y-2">
                        <button type="button" className="text-sm text-primary font-medium hover:underline flex items-center gap-1.5"
                          onClick={() => set("showAccountDetails", !form.showAccountDetails)}>
                          <Building2 className="h-3.5 w-3.5" />
                          {form.showAccountDetails ? "Hide" : "Show"} payment details
                        </button>
                        {form.showAccountDetails && (
                          <div className="bg-muted/40 rounded-xl p-4 text-sm space-y-2 border border-muted">
                            {settings?.receiving_bank || settings?.receiving_account_number ? (
                              <>
                                {[
                                  ["Bank", settings.receiving_bank || "—"],
                                  ["Account No.", settings.receiving_account_number || "—"],
                                  ["Account Name", settings.receiving_account_name || "—"],
                                ].map(([l, v]) => (
                                  <div key={l} className="flex justify-between">
                                    <span className="text-muted-foreground text-xs">{l}</span>
                                    <span className="font-medium text-sm">{v}</span>
                                  </div>
                                ))}
                                <div className="flex justify-between pt-1 border-t">
                                  <span className="text-muted-foreground text-xs">Amount</span>
                                  <span className="font-bold text-primary">₦{feeAmount.toLocaleString()}</span>
                                </div>
                              </>
                            ) : (
                              <p className="text-xs text-destructive">The cooperative hasn't published its receiving account yet. Please contact an administrator.</p>
                            )}
                          </div>
                        )}
                        <p className="text-[11px] text-destructive">* Payment is required to submit your application</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
                )}



                <div className="flex items-start gap-3 bg-muted/30 rounded-2xl p-4">
                  <Checkbox checked={form.privacyAccepted} onCheckedChange={(c) => set("privacyAccepted", !!c)} className="mt-0.5" />
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                      <span className="text-xs font-semibold text-foreground">Privacy & Data Protection</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      I agree that the information provided will be processed in accordance with the cooperative's privacy policy and applicable government data protection regulations.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Navigation */}
          <div className="pt-2">
            {currentStepId !== "review" ? (
              idPhase === "active" ? null : (
              <Button
                className="w-full text-base rounded-xl font-semibold shadow-md shadow-primary/15 active:scale-[0.98] transition-transform"
                onClick={handleNext}
                disabled={!canProceed(currentStepId) || idChecking}
                style={{ height: 52 }}
              >
                {idChecking ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    Verifying…
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    {idPhase === "phone" ? "Verify Telephone" : "Continue"} <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </Button>
              )
            ) : (
              <Button
                className="w-full text-base rounded-xl font-semibold shadow-md shadow-primary/15 active:scale-[0.98] transition-transform"
                onClick={handleSubmit}
                disabled={!canProceed("review") || submitting}
                style={{ height: 52 }}
              >
                {submitting ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    Submitting…
                  </span>
                ) : (
                  <span className="flex items-center gap-2"><Check className="h-4 w-4 mr-1" /> {mode === "claim" ? "Complete Onboarding" : "Submit Application"}</span>
                )}
              </Button>
            )}
          </div>

          <div className="text-center mt-4">
            <p className="text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link to="/members" className="text-primary font-semibold hover:underline">Sign in</Link>
            </p>
          </div>
        </div>
      </div>

      {/* Cropping, same as the profile screen — only the framed crop is uploaded. */}
      <PhotoCropDialog
        open={cropOpen}
        onOpenChange={setCropOpen}
        imageSrc={cropSrc}
        fileName={cropFileName}
        onCropped={(file, previewUrl) => {
          set("photo", file);
          setPhotoPreview(previewUrl);
        }}
      />
    </div>
  );
};

/* ---------- Tiny helpers ---------- */
const inputCls = "h-12 rounded-xl bg-muted/30 border-muted-foreground/15";

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{label}</label>
    {children}
  </div>
);

const MiniField: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="space-y-1">
    <label className="text-[10px] font-medium text-muted-foreground uppercase">{label}</label>
    {children}
  </div>
);

const ContribCard: React.FC<{
  title: string; sub: string;
  enabled: boolean; onToggle: (v: boolean) => void;
  amount: string; onAmount: (v: string) => void;
}> = ({ title, sub, enabled, onToggle, amount, onAmount }) => (
  <Card className="border-0 shadow-sm rounded-2xl">
    <CardContent className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="text-[11px] text-muted-foreground">{sub}</p>
        </div>
        <Checkbox checked={enabled} onCheckedChange={(c) => onToggle(!!c)} />
      </div>
      {enabled && (
        <Input type="number" placeholder="Amount (₦)" value={amount} onChange={(e) => onAmount(e.target.value)} className="h-11 rounded-xl bg-muted/30 border-muted-foreground/15" />
      )}
    </CardContent>
  </Card>
);

export default MemberRegister;
