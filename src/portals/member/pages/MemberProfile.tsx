import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Camera, User, Users, CreditCard, Save, Info, Loader2, Landmark, KeyRound, Image as ImageIcon, Pencil, Mail, Phone, MapPin, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import ChangePasswordDialog from "@/shared/components/ChangePasswordDialog";
import DatePicker from "@/shared/ui/date-picker";
import PhotoCropDialog from "@/shared/components/PhotoCropDialog";
import { useMemberAuth } from "@/portals/member/context/MemberAuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { Switch } from "@/shared/ui/switch";
import { Button } from "@/shared/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/shared/ui/dialog";
import { useAuth } from "@/shared/AuthContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import { toast } from "sonner";
import {
  getMember, updateMember, getDeductionInstructions,
  type MemberRow, type DeductionInstruction,
} from "@/shared/services/members";
import { uploadMemberPhoto } from "@/shared/services/memberProfile";
import { submitSavingsRecoveryRequest } from "@/shared/services/requests";
import { listBanks, type Bank } from "@/shared/services/banks";
import { DEFAULT_SALARY_TRANCHES, getAppSettings, salaryTranchesFromSettings, type SalaryTranche } from "@/shared/services/appSettings";
import { accountNameMatchesProfile } from "@/shared/utils/validateAccountName";

const RELATIONSHIPS = ["Spouse", "Parent", "Sibling", "Child", "Uncle", "Aunt", "Cousin", "Friend", "Other"];

function InfoRow({
  icon: Icon,
  label,
  value,
  mono = false,
}: {
  icon: LucideIcon;
  label: string;
  value?: string | null;
  mono?: boolean;
}) {
  const display = value?.trim();
  return (
    <div className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p
          className={`break-words text-sm ${
            display ? "text-foreground" : "text-muted-foreground"
          } ${mono ? "font-mono text-xs" : ""}`}
        >
          {display || "Not provided"}
        </p>
      </div>
    </div>
  );
}

type ProfileSection = "personal" | "nok" | "bank";

const MemberProfile = () => {
  const navigate = useNavigate();
  const { member: authMember, user, refreshMember } = useAuth();
  const { logout } = useMemberAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [row, setRow] = useState<MemberRow | null>(null);
  const [deductions, setDeductions] = useState<DeductionInstruction[]>([]);
  const [loading, setLoading] = useState(true);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<ProfileSection | null>(null);
  const [editingMandate, setEditingMandate] = useState(false);

  // Personal + Next of Kin state
  const [surname, setSurname] = useState("");
  const [otherNames, setOtherNames] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<"" | "Male" | "Female">("");
  const [location, setLocation] = useState("");
  const [nokName, setNokName] = useState("");
  const [nokRelationship, setNokRelationship] = useState("");
  const [nokPhone, setNokPhone] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [bankAccountName, setBankAccountName] = useState("");
  const [banks, setBanks] = useState<Bank[]>([]);
  const [salaryTranches, setSalaryTranches] = useState<SalaryTranche[]>(DEFAULT_SALARY_TRANCHES);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  // Set when the stored photo fails to load, so the avatar shows the placeholder
  // rather than a broken-image glyph.
  const [photoBroken, setPhotoBroken] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropFileName, setCropFileName] = useState("profile-photo.jpg");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Savings mandate state
  const [t1Enabled, setT1Enabled] = useState(false);
  const [t1Amount, setT1Amount] = useState("");
  const [t2Enabled, setT2Enabled] = useState(false);
  const [t2Amount, setT2Amount] = useState("");
  const [t3Amount, setT3Amount] = useState("");
  const [t4Amount, setT4Amount] = useState("");
  const [ts1Amount, setTs1Amount] = useState("");
  const [ts2Amount, setTs2Amount] = useState("");
  const [tsWithdrawDate, setTsWithdrawDate] = useState("");
  const [mandateConfirmOpen, setMandateConfirmOpen] = useState(false);
  const [savingMandate, setSavingMandate] = useState(false);

  useEffect(() => {
    if (!authMember?.id) return;
    setLoading(true);
    (async () => {
      try {
        const m = await getMember(authMember.id);
        if (m) {
          setRow(m);
          setSurname(m.surname);
          setOtherNames(m.other_names);
          setEmail(m.email ?? "");
          setPhone(m.phone ?? "");
          setGender((m.gender as any) ?? "");
          setLocation(m.location ?? "");
          setNokName(m.next_of_kin_name ?? "");
          setNokRelationship(m.next_of_kin_relationship ?? "");
          setNokPhone(m.next_of_kin_phone ?? "");
          setBankName(m.bank_name ?? "");
          setBankAccountNo(m.bank_account_no ?? "");
          setBankAccountName(
            m.bank_account_name ?? `${m.surname ?? ""} ${m.other_names ?? ""}`.trim()
          );
          listBanks(true).then(setBanks).catch(() => setBanks([]));
          const d = await getDeductionInstructions(m.id);
          setDeductions(d);
          const t1 = d.find((x) => x.tranche === "Tranche1");
          const t2 = d.find((x) => x.tranche === "Tranche2");
          setT1Enabled(!!t1?.enabled);
          setT1Amount(t1?.amount ? String(t1.amount) : "");
          setT2Enabled(!!t2?.enabled);
          setT2Amount(t2?.amount ? String(t2.amount) : "");
          const t3 = d.find((x) => x.tranche === "Tranche3");
          const t4 = d.find((x) => x.tranche === "Tranche4");
          setT3Amount(t3?.amount ? String(t3.amount) : "");
          setT4Amount(t4?.amount ? String(t4.amount) : "");
          setTs1Amount(m.target_savings_tranche1 ? String(m.target_savings_tranche1) : "");
          setTs2Amount(m.target_savings_tranche2 ? String(m.target_savings_tranche2) : "");
          setTsWithdrawDate(m.target_savings_date ?? "");
        }
      } catch (e) {
        toast.error("Failed to load profile", { description: (e as Error).message });
      } finally {
        setLoading(false);
      }
    })();
  }, [authMember?.id]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCropFileName(file.name);
    const reader = new FileReader();
    reader.onloadend = () => {
      setCropSrc(reader.result as string);
      setCropOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };


  async function handleCroppedPhoto(file: File, previewUrl: string) {
    setCropOpen(false);
    setPhotoPreview(previewUrl);
    if (!row || !user) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadMemberPhoto(row.id, user.id, file);
      const updated = await updateMember(row.id, { photo_url: url });
      setRow(updated);
      setPhotoFile(null);
      setPhotoPreview(null);
      setPhotoBroken(false);
      await refreshMember();
      toast.success("Profile photo updated");
    } catch (error: any) {
      setPhotoPreview(null);
      toast.error("Photo update failed", { description: error.message });
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function saveSection(section: ProfileSection) {
    if (!row || !user) return;

    if (section === "bank" && (bankName || bankAccountNo || bankAccountName)) {
      const fullName = `${row.surname ?? ""} ${row.other_names ?? ""}`.trim();
      const check = accountNameMatchesProfile(bankAccountName, fullName);
      if (!check.ok) {
        toast.error("Account name must match your profile name", {
          description: check.missing.length
            ? `Missing: ${check.missing.join(", ")}`
            : "Enter your registered name as it appears on the account.",
        });
        return;
      }
    }

    setSavingProfile(true);
    try {
      let newPhotoUrl = row.photo_url;
      if (section === "personal" && photoFile) {
        newPhotoUrl = await uploadMemberPhoto(row.id, user.id, photoFile);
      }

      const payload =
        section === "personal"
          ? {
              surname: surname.trim(),
              other_names: otherNames.trim(),
              email: email.trim() || null,
              phone: phone || null,
              gender: (gender || null) as any,
              location: location.trim() || null,
              photo_url: newPhotoUrl,
            }
          : section === "nok"
            ? {
                next_of_kin_name: nokName.trim() || null,
                next_of_kin_relationship: nokRelationship || null,
                next_of_kin_phone: nokPhone || null,
              }
            : {
                bank_name: bankName || null,
                bank_account_no: bankAccountNo || null,
                bank_account_name: bankAccountName.trim() || null,
              };

      const updated = await updateMember(row.id, payload);
      setRow(updated);

      if (section === "personal") {
        // Drop the local preview so the avatar uses the canonical stored URL, and
        // refresh the auth context so the header avatar/name update immediately.
        setPhotoFile(null);
        setPhotoPreview(null);
        setPhotoBroken(false);
        await refreshMember();
      }

      setEditingSection(null);
      toast.success(
        section === "personal"
          ? "Personal details updated"
          : section === "nok"
            ? "Next of kin updated"
            : "Bank details updated",
      );
    } catch (e) {
      toast.error("Update failed", { description: (e as Error).message });
    } finally {
      setSavingProfile(false);
    }
  }

  function resetSection(section: ProfileSection) {
    if (!row) return;
    if (section === "personal") {
      setSurname(row.surname ?? "");
      setOtherNames(row.other_names ?? "");
      setEmail(row.email ?? "");
      setPhone(row.phone ?? "");
      setGender((row.gender as any) ?? "");
      setLocation(row.location ?? "");
      setPhotoFile(null);
      setPhotoPreview(null);
      setPhotoBroken(false);
    } else if (section === "nok") {
      setNokName(row.next_of_kin_name ?? "");
      setNokRelationship(row.next_of_kin_relationship ?? "");
      setNokPhone(row.next_of_kin_phone ?? "");
    } else {
      setBankName(row.bank_name ?? "");
      setBankAccountNo(row.bank_account_no ?? "");
      setBankAccountName(
        row.bank_account_name ??
          `${row.surname ?? ""} ${row.other_names ?? ""}`.trim(),
      );
    }
  }

  function startSectionEdit(section: ProfileSection) {
    resetSection(section);
    setEditingSection(section);
  }

  function cancelSectionEdit() {
    if (editingSection) resetSection(editingSection);
    setEditingSection(null);
  }

  const cur1 = deductions.find((d) => d.tranche === "Tranche1");
  const cur2 = deductions.find((d) => d.tranche === "Tranche2");
  const cur3 = deductions.find((d) => d.tranche === "Tranche3");
  const cur4 = deductions.find((d) => d.tranche === "Tranche4");
  const newT1 = t1Enabled ? Number(t1Amount) || 0 : 0;
  const newT2 = t2Enabled ? Number(t2Amount) || 0 : 0;
  const newT3 = Number(t3Amount) || 0;
  const newT4 = Number(t4Amount) || 0;
  const totalDeduction = newT1 + newT2 + newT3 + newT4 + (Number(ts1Amount) || 0) + (Number(ts2Amount) || 0);
  const mandateChanged =
    (cur1?.enabled ? Number(cur1.amount) || 0 : 0) !== newT1 ||
    (cur2?.enabled ? Number(cur2.amount) || 0 : 0) !== newT2 ||
    (Number(cur3?.amount) || 0) !== newT3 ||
    (Number(cur4?.amount) || 0) !== newT4 ||
    Number(ts1Amount) > 0 || Number(ts2Amount) > 0;

  const minWithdrawDate = new Date();
  minWithdrawDate.setMonth(minWithdrawDate.getMonth() + 3);
  const minDateStr = minWithdrawDate.toISOString().split("T")[0];

  function resetMandateFields() {
    setT1Enabled(!!cur1?.enabled);
    setT1Amount(cur1?.amount ? String(cur1.amount) : "");
    setT2Enabled(!!cur2?.enabled);
    setT2Amount(cur2?.amount ? String(cur2.amount) : "");
    setT3Amount(cur3?.amount ? String(cur3.amount) : "");
    setT4Amount(cur4?.amount ? String(cur4.amount) : "");
    setTs1Amount(row?.target_savings_tranche1 ? String(row.target_savings_tranche1) : "");
    setTs2Amount(row?.target_savings_tranche2 ? String(row.target_savings_tranche2) : "");
    setTsWithdrawDate(row?.target_savings_date ?? "");
  }

  function startMandateEdit() {
    resetMandateFields();
    setEditingMandate(true);
  }

  function cancelMandateEdit() {
    resetMandateFields();
    setEditingMandate(false);
  }

  async function submitMandate() {
    if (!row) return;
    setSavingMandate(true);
    try {
      await submitSavingsRecoveryRequest(row.id, user?.id ?? null, {
        staffId: row.staff_id,
        fullName: `${row.surname} ${row.other_names}`.trim(),
        phone: row.phone ?? "",
        targetTranche: "first",
        currentSettings: {
          monthlySavings: {
            tranche1: cur1?.enabled ? Number(cur1.amount) || 0 : 0,
            tranche2: cur2?.enabled ? Number(cur2.amount) || 0 : 0,
          },
          targetSavings: { enabled: false },
          loanObligations: [],
          creditObligations: [],
        },
        proposedSettings: {
          monthlySavings: { tranche1: newT1, tranche2: newT2 },
          monthlyTranches: salaryTranches.map((tranche, index) => ({
            label: tranche.label,
            day: tranche.day,
            amount: [newT1, newT2, newT3, newT4][index] ?? 0,
          })),
          targetSavings: {
            enabled: Number(ts1Amount) > 0 || Number(ts2Amount) > 0,
            amount: (Number(ts1Amount) || 0) + (Number(ts2Amount) || 0),
            tranche1: Number(ts1Amount) || 0,
            tranche2: Number(ts2Amount) || 0,
            targetDate: tsWithdrawDate || undefined,
          },
          loanObligations: [],
          creditObligations: [],
        },
      });
      toast.success("Mandate change submitted", {
        description: "A Savings Recovery request has been sent for admin approval.",
      });
      setMandateConfirmOpen(false);
      setEditingMandate(false);
    } catch (e) {
      toast.error("Submission failed", { description: (e as Error).message });
    } finally {
      setSavingMandate(false);
    }
  }

  if (loading || !row) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        <Loader2 className="inline animate-spin mr-2 h-4 w-4" />Loading profile...
      </div>
    );
  }

  const avatar = (photoPreview || row.photo_url) && !photoBroken ? (
    <img
      src={photoPreview || row.photo_url!}
      alt=""
      onError={() => setPhotoBroken(true)}
      className="h-full w-full object-cover"
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
      <User className="h-8 w-8" />
    </div>
  );

  const currentMonthly =
    (cur1?.enabled ? Number(cur1.amount) || 0 : 0)
    + (cur2?.enabled ? Number(cur2.amount) || 0 : 0)
    + (Number(cur3?.amount) || 0)
    + (Number(cur4?.amount) || 0);
  const activeTranches = [cur1, cur2, cur3, cur4].filter((d) => d?.enabled || Number(d?.amount) > 0).length;

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-2xl app-stagger">
      <button
        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        onClick={() => navigate(-1)}
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>
      <div>
        <h1 className="text-xl font-bold text-foreground">Profile</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Your membership details
        </p>
      </div>

      <Card className="app-rise overflow-hidden border-primary/20">
        <div className="h-20 bg-gradient-to-r from-primary/15 via-primary/10 to-transparent" />
        <CardContent className="-mt-10 p-5">
          <div className="flex items-end gap-4">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="app-press group relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-muted ring-4 ring-background"
                  title="Change profile photo"
                  aria-label="Change profile photo"
                  disabled={uploadingPhoto}
                >
                  {avatar}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                    {uploadingPhoto ? <Loader2 className="h-5 w-5 animate-spin text-primary-foreground" /> : <Camera className="h-5 w-5 text-primary-foreground" />}
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48 bg-popover z-50">
                <DropdownMenuItem onSelect={() => setTimeout(() => cameraRef.current?.click(), 0)}>
                  <Camera className="h-4 w-4 mr-2" /> Take a photo
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTimeout(() => fileRef.current?.click(), 0)}>
                  <ImageIcon className="h-4 w-4 mr-2" /> Choose from gallery
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="min-w-0 flex-1 pb-1">
              <h2 className="truncate text-lg font-bold text-foreground">
                {row.surname} {row.other_names}
              </h2>
              <p className="text-xs text-muted-foreground">
                Staff ID <span className="font-mono">{row.staff_id}</span>
              </p>
              <Badge variant="secondary" className="mt-1 capitalize">
                {row.status}
              </Badge>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Tap the picture to change your profile photo.
          </p>
        </CardContent>
      </Card>

      <Card className="app-rise">
        <CardContent className="flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Password</p>
              <p className="text-[11px] text-muted-foreground">
                Used to sign in to the member portal
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 rounded-full"
            onClick={() => setChangePasswordOpen(true)}
          >
            Change
          </Button>
        </CardContent>
      </Card>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoChange}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={handlePhotoChange}
      />

      <ChangePasswordDialog
        open={changePasswordOpen}
        onOpenChange={setChangePasswordOpen}
        onLogout={() => logout()}
      />


      <PhotoCropDialog
        open={cropOpen}
        onOpenChange={setCropOpen}
        imageSrc={cropSrc}
        fileName={cropFileName}
        onCropped={(file, previewUrl) => {
          void handleCroppedPhoto(file, previewUrl);
        }}
      />

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <User className="h-4 w-4 text-primary" /> Personal Details
            </CardTitle>
            {editingSection === null && !editingMandate && (
              <Button
                variant="ghost"
                size="sm"
                className="app-press rounded-full"
                onClick={() => startSectionEdit("personal")}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent
          className="divide-y"
        >

            <>
              <InfoRow icon={Mail} label="Email" value={email} />
              <InfoRow icon={Phone} label="Phone" value={phone} />
              <InfoRow icon={User} label="Gender" value={gender} />
              <InfoRow icon={MapPin} label="Location" value={location} />
            </>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" /> Next of Kin
            </CardTitle>
            {editingSection === null && !editingMandate && (
              <Button
                variant="ghost"
                size="sm"
                className="app-press rounded-full"
                onClick={() => startSectionEdit("nok")}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent
          className="divide-y"
        >

            <>
              <InfoRow icon={User} label="Name" value={nokName} />
              <InfoRow icon={Users} label="Relationship" value={nokRelationship} />
              <InfoRow icon={Phone} label="Phone" value={nokPhone} />
            </>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Landmark className="h-4 w-4 text-primary" /> Bank Details
            </CardTitle>
            {editingSection === null && !editingMandate && (
              <Button
                variant="ghost"
                size="sm"
                className="app-press rounded-full"
                onClick={() => startSectionEdit("bank")}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent
          className="divide-y"
        >

            <>
              <InfoRow icon={Landmark} label="Bank" value={bankName} />
              <InfoRow
                icon={CreditCard}
                label="Account number"
                value={bankAccountNo}
                mono
              />
              <InfoRow icon={User} label="Account name" value={bankAccountName} />
            </>
        </CardContent>
      </Card>


      {/* Savings Mandate - separate section, separate CTA */}
      <Card className="mt-6 border-primary/30">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" /> Savings Mandate
            </CardTitle>
            {!editingMandate && editingSection === null && (
              <Button
                variant="ghost"
                size="sm"
                className="app-press rounded-full"
                onClick={startMandateEdit}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" /> Change
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">

            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border bg-muted/20 p-3">
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Monthly deduction
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    NGN {formatAmount(currentMonthly)}
                  </p>
                </div>
                <div className="rounded-xl border bg-muted/20 p-3">
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Active tranches
                  </p>
                  <p className="mt-1 text-lg font-bold">
                    {activeTranches}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      of {salaryTranches.length}
                    </span>
                  </p>
                </div>
              </div>

              <div className="divide-y overflow-hidden rounded-xl border">
                {salaryTranches.map((tranche, index) => ({
                  label: tranche.label,
                  hint: `${tranche.day} of the month`,
                  current: [cur1, cur2, cur3, cur4][index],
                })).map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3 p-3"
                  >
                    <div>
                      <p className="text-sm font-medium">{item.label}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.hint}
                      </p>
                    </div>
                    <p
                      className={`text-sm font-semibold ${
                        item.current?.enabled ? "" : "text-muted-foreground"
                      }`}
                    >
                      {item.current?.enabled
                        ? `NGN ${formatAmount(item.current.amount)}`
                        : "Off"}
                    </p>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3 p-3">
                  <div>
                    <p className="text-sm font-medium">Target savings</p>
                    <p className="text-[11px] text-muted-foreground">
                      Locked until the agreed date
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">Request-based</p>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Changes are submitted as a{" "}
                <strong className="text-foreground">
                  Savings Recovery request
                </strong>{" "}
                for admin approval.
              </p>
            </>
        </CardContent>
      </Card>

      <Dialog open={editingSection === "personal"} onOpenChange={(open) => { if (!open) cancelSectionEdit(); }}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit Personal Details</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs">Surname</Label><Input value={surname} onChange={(e) => setSurname(e.target.value)} /></div>
              <div className="space-y-1"><Label className="text-xs">Other Names</Label><Input value={otherNames} onChange={(e) => setOtherNames(e.target.value)} /></div>
            </div>
            <div className="space-y-1"><Label className="text-xs">Correspondence Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@work.example" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs">Phone</Label><Input inputMode="numeric" maxLength={11} value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ""))} /></div>
              <div className="space-y-1"><Label className="text-xs">Gender</Label><Select value={gender} onValueChange={(v) => setGender(v as any)}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent><SelectItem value="Male">Male</SelectItem><SelectItem value="Female">Female</SelectItem></SelectContent></Select></div>
            </div>
            <div className="space-y-1"><Label className="text-xs">Location / City</Label><Input value={location} onChange={(e) => setLocation(e.target.value)} /></div>
          </div>
          <DialogFooter className="gap-2"><Button variant="outline" onClick={cancelSectionEdit} disabled={savingProfile}>Cancel</Button><Button onClick={() => saveSection("personal")} disabled={savingProfile}><Save className="mr-2 h-4 w-4" />{savingProfile ? "Saving..." : "Save"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editingSection === "nok"} onOpenChange={(open) => { if (!open) cancelSectionEdit(); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Edit Next of Kin</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1"><Label className="text-xs">Name</Label><Input value={nokName} onChange={(e) => setNokName(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs">Relationship</Label><Select value={nokRelationship} onValueChange={setNokRelationship}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent>{RELATIONSHIPS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></div>
              <div className="space-y-1"><Label className="text-xs">Phone</Label><Input inputMode="numeric" maxLength={11} value={nokPhone} onChange={(e) => setNokPhone(e.target.value.replace(/[^0-9]/g, ""))} /></div>
            </div>
          </div>
          <DialogFooter className="gap-2"><Button variant="outline" onClick={cancelSectionEdit} disabled={savingProfile}>Cancel</Button><Button onClick={() => saveSection("nok")} disabled={savingProfile}><Save className="mr-2 h-4 w-4" />{savingProfile ? "Saving..." : "Save"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editingSection === "bank"} onOpenChange={(open) => { if (!open) cancelSectionEdit(); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Edit Bank Details</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1"><Label className="text-xs">Bank</Label><Select value={bankName} onValueChange={setBankName}><SelectTrigger><SelectValue placeholder="Select bank" /></SelectTrigger><SelectContent>{banks.map((b) => <SelectItem key={b.id} value={b.name}>{b.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1"><Label className="text-xs">Account Number</Label><Input inputMode="numeric" value={bankAccountNo} onChange={(e) => setBankAccountNo(e.target.value.replace(/[^0-9]/g, ""))} /></div>
            <div className="space-y-1"><Label className="text-xs">Account Name</Label><Input value={bankAccountName} onChange={(e) => setBankAccountName(e.target.value)} /></div>
            <p className="text-[11px] text-muted-foreground">Used for withdrawals and payouts. Must match your bank records exactly.</p>
          </div>
          <DialogFooter className="gap-2"><Button variant="outline" onClick={cancelSectionEdit} disabled={savingProfile}>Cancel</Button><Button onClick={() => saveSection("bank")} disabled={savingProfile}><Save className="mr-2 h-4 w-4" />{savingProfile ? "Saving..." : "Save"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editingMandate} onOpenChange={(open) => { if (!open) cancelMandateEdit(); }}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Change Savings Mandate</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <p className="rounded-lg border bg-primary/5 p-3 text-xs text-muted-foreground">Changes are submitted as a <strong className="text-foreground">Savings Recovery request</strong> for admin approval.</p>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide">Monthly Savings</p>
              {[{ label: salaryTranches[0]?.label ?? "First", hint: `Deduction on ${salaryTranches[0]?.day ?? 5}`, enabled: t1Enabled, setE: setT1Enabled, amt: t1Amount, setA: setT1Amount }, { label: salaryTranches[1]?.label ?? "Second", hint: `Deduction on ${salaryTranches[1]?.day ?? 23}`, enabled: t2Enabled, setE: setT2Enabled, amt: t2Amount, setA: setT2Amount }].map((t) => (
                <div key={t.label} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between"><div><p className="text-sm font-medium">{t.label}</p><p className="text-[11px] text-muted-foreground">{t.hint}</p></div><Switch checked={t.enabled} onCheckedChange={t.setE} /></div>
                  <div className="relative mt-2"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm">NGN</span><Input inputMode="numeric" placeholder="0" disabled={!t.enabled} value={t.amt} onChange={(e) => t.setA(e.target.value.replace(/[^0-9]/g, ""))} className="pl-12 text-right font-semibold" /></div>
                </div>
              ))}
            </div>
            {salaryTranches.slice(2).map((tranche, index) => (
              <div key={tranche.label} className="space-y-1">
                <Label className="text-xs">{tranche.label} — {tranche.day}</Label>
                <div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">NGN</span><Input inputMode="numeric" value={index === 0 ? t3Amount : t4Amount} onChange={(e) => (index === 0 ? setT3Amount : setT4Amount)(e.target.value.replace(/[^0-9]/g, ""))} className="pl-12 text-right font-semibold" /></div>
              </div>
            ))}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide">Target Savings</p>
              <div className="grid grid-cols-2 gap-3">
                {[{ label: salaryTranches[0]?.label ?? "First", amt: ts1Amount, setA: setTs1Amount }, { label: salaryTranches[1]?.label ?? "Second", amt: ts2Amount, setA: setTs2Amount }].map((t) => (
                  <div key={t.label} className="space-y-1"><Label className="text-[11px] text-muted-foreground">{t.label}</Label><div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">NGN</span><Input inputMode="numeric" placeholder="0" value={t.amt} onChange={(e) => t.setA(e.target.value.replace(/[^0-9]/g, ""))} className="pl-12 text-right font-semibold" /></div></div>
                ))}
              </div>
              <div className="space-y-1"><Label className="text-[11px] text-muted-foreground">Withdrawal Date</Label><DatePicker value={tsWithdrawDate} min={minDateStr} onChange={setTsWithdrawDate} placeholder="Select withdrawal date" /></div>
            </div>
            <div className="flex items-center justify-between rounded-lg border bg-primary/5 p-3"><span className="text-xs text-muted-foreground">Total monthly deduction</span><span className="font-bold">NGN {formatAmount(totalDeduction)}</span></div>
          </div>
          <DialogFooter className="gap-2"><Button variant="outline" onClick={cancelMandateEdit}>Cancel</Button><Button onClick={() => setMandateConfirmOpen(true)} disabled={!mandateChanged}><Save className="mr-2 h-4 w-4" />Request Change</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="h-4" />

      <Dialog open={mandateConfirmOpen} onOpenChange={setMandateConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Submit Mandate Change</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Your proposed savings mandate will be submitted as a{" "}
            <strong className="text-foreground">Savings Recovery request</strong> for admin approval. Changes won't take effect until approved.
          </p>
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => setMandateConfirmOpen(false)}>Cancel</Button>
            <Button onClick={() => void submitMandate()} disabled={savingMandate}>
              {savingMandate ? "Submitting..." : "Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MemberProfile;
