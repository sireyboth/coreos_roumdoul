"use client";

import { useRef, useState } from "react";
import { Camera, IdCard, Mail } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmployeeAvatar } from "@/components/dashboard/employees/employee-avatar";
import { PhotoCropDialog } from "@/components/dashboard/employees/photo-crop-dialog";
import { PhotoViewerDialog } from "@/components/dashboard/employees/photo-viewer-dialog";
import { MyPay } from "@/components/dashboard/payroll/my-pay";
import { KbachCorner, surfaceCard } from "@/components/dashboard/shared/kbach";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api, ApiError, photoSrc } from "@/lib/api";
import { Alert } from "@/components/ui/alert";
import { notifyError, notifySuccess } from "@/lib/notify";
import { useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Same look as the home page (components/dashboard/shared/kbach): a hero card with the
// person's photo, name and role over the kbach flower, then the two forms on
// solid surface cards.

/**
 * Your own photo, with a camera button to change it (crop first, then upload)
 * and a remove button. Only people linked to an employee record have a photo;
 * no HR permission is needed — the API only ever changes your own.
 */
function OwnPhoto({ name }: { name: string }) {
  const { me, refresh } = useMe();
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  // The picked file as an object URL while the crop dialog is open.
  const [pickedUrl, setPickedUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Full-size view of the photo (tap it to open).
  const [viewing, setViewing] = useState(false);

  const photoUrl = me?.employee?.photo_url ?? null;
  const fullSrc = photoSrc(photoUrl);
  const avatar = <EmployeeAvatar name={name || "?"} photoUrl={photoUrl} className="size-16 text-lg ring-2 ring-surface" />;
  if (!me?.employee) return avatar;

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset so choosing the same file again still fires.
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notifyError(new Error(t("employees.photo.notImage")));
      return;
    }
    setPickedUrl(URL.createObjectURL(file));
  }

  function closeCropDialog(open: boolean) {
    if (!open && pickedUrl) {
      URL.revokeObjectURL(pickedUrl);
      setPickedUrl(null);
    }
  }

  // Both refresh /me afterwards, which brings a fresh signed link (or none).
  async function save(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await action();
      notifySuccess(done);
      refresh();
    } catch (err) {
      notifyError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <div className={cn("relative", busy && "opacity-60")}>
        {fullSrc ? (
          <button
            type="button"
            onClick={() => setViewing(true)}
            aria-label={t("employees.photo.view")}
            title={t("employees.photo.view")}
            className="block cursor-zoom-in rounded-full transition-transform hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {avatar}
          </button>
        ) : (
          avatar
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          aria-label={photoUrl ? t("employees.photo.change") : t("employees.photo.upload")}
          title={photoUrl ? t("employees.photo.change") : t("employees.photo.upload")}
          className="absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-2 ring-surface transition-transform hover:scale-105"
        >
          <Camera className="size-3.5" />
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} className="sr-only" />
      </div>
      {photoUrl && (
        <button
          type="button"
          disabled={busy}
          onClick={() => save(() => api.profile.removePhoto(), t("employees.profilePage.photoRemoved"))}
          className="text-[11px] text-ink-muted underline-offset-2 hover:text-destructive hover:underline"
        >
          {t("common.action.remove")}
        </button>
      )}
      <PhotoCropDialog
        imageUrl={pickedUrl}
        open={pickedUrl !== null}
        onOpenChange={closeCropDialog}
        onCropped={(photo) => save(() => api.profile.uploadPhoto(photo), t("employees.profilePage.photoUpdated"))}
      />
      {fullSrc && (
        <PhotoViewerDialog
          open={viewing}
          onOpenChange={setViewing}
          name={name}
          src={fullSrc}
          busy={busy}
          onChange={() => input.current?.click()}
          onRemove={() => save(() => api.profile.removePhoto(), t("employees.profilePage.photoRemoved"))}
        />
      )}
    </div>
  );
}

/** Who's signed in: photo, name, role at the business, and how they sign in. */
function ProfileHero() {
  const { me } = useMe();
  const t = useT();
  // Tight line-height suits big Latin headings but clips Khmer's stacked marks.
  const tight = useLang() === "km" ? undefined : "leading-tight";
  if (!me) return null;

  const name = me.user.name;
  const roles = me.roles.join(", ") || t("access.profilePage.noRole");
  const chip = "inline-flex h-9 min-w-0 items-center gap-1.5 rounded-full border border-surface-border bg-surface/85 px-3 text-[13px] font-medium";

  return (
    <section className={cn(surfaceCard, "p-5")}>
      <KbachCorner />
      <p className="text-[13px] font-semibold text-ink-muted">{t("access.profilePage.title")}</p>
      <div className="mt-3 flex items-center gap-4">
        <OwnPhoto name={name} />
        <div className="min-w-0">
          <h1 className={cn("truncate text-2xl font-semibold tracking-tight", tight)}>{name}</h1>
          <p className="truncate text-sm text-ink-muted">
            {t("access.profilePage.roleAt", {
              roles,
              company: me.company?.name ?? "Business OS",
            })}
          </p>
        </div>
      </div>
      {(me.user.login_id || me.user.email) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {me.user.login_id && (
            <span className={chip} title={t("access.signInMethod.employeeId")}>
              <IdCard className="size-4 shrink-0" aria-label={t("access.signInMethod.employeeId")} />
              <span className="truncate tabular-nums">{me.user.login_id}</span>
            </span>
          )}
          {me.user.email && (
            <span className={chip} title={t("common.field.email")}>
              <Mail className="size-4 shrink-0" aria-label={t("common.field.email")} />
              <span className="truncate">{me.user.email}</span>
            </span>
          )}
        </div>
      )}
    </section>
  );
}

/** A form on a solid surface card, with its title and a one-line hint. */
function FormCard({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className={cn(surfaceCard, "p-5")}>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-0.5 mb-4 text-sm text-ink-muted">{hint}</p>
      {children}
    </section>
  );
}

export default function ProfilePage() {
  const { me, refresh } = useMe();
  const t = useT();

  const [name, setName] = useState(me?.user.name ?? "");
  const [email, setEmail] = useState(me?.user.email ?? "");
  // Only people linked to an employee record have a nickname.
  const [nickname, setNickname] = useState(me?.employee?.nickname ?? "");
  // The phone is on the employee record, not in /me. null = not touched: show the saved one.
  const own = useApi(me?.employee ? () => api.profile.employee() : null, [me?.employee?.id]);
  const [phoneTyped, setPhone] = useState<string | null>(null);
  const phone = phoneTyped ?? own.data?.phone ?? "";
  const signsInById = Boolean(me?.user.login_id);
  // Replacing the sign-in email asks for the password, like changing the password does.
  const [emailPassword, setEmailPassword] = useState("");
  const emailChanged = Boolean(me?.user.email) && (email.trim() === "" ? null : email) !== me?.user.email;
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  if (!me) return null;

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileSaved(false);
    setSavingProfile(true);

    try {
      await api.profile.update({
        name,
        email: email.trim() === "" ? null : email,
        ...(emailChanged ? { current_password: emailPassword } : {}),
        ...(me?.employee ? { nickname: nickname.trim() === "" ? null : nickname } : {}),
        // Only once the saved phone is known: a blank sent before it loads would clear it.
        ...(me?.employee && own.data ? { phone: phone.trim() === "" ? null : phone.trim() } : {}),
      });
      notifySuccess(t("access.profilePage.updated"));
      setEmailPassword("");
      setProfileSaved(true);
      refresh();
    } catch (err) {
      notifyError(err);
      setProfileError(err instanceof ApiError ? err.message : t("common.message.somethingWrong"));
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSaved(false);
    setSavingPassword(true);

    try {
      await api.profile.updatePassword({
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      notifySuccess(t("access.profilePage.passwordChanged"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
    } catch (err) {
      notifyError(err);
      setPasswordError(err instanceof ApiError ? err.message : t("common.message.somethingWrong"));
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="p-4 text-ink sm:p-6 lg:p-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
        <ProfileHero />

        {/* Your own pay: only people with an employee record have one, and only with payroll on. */}
        {me.employee && me.modules.payroll && (
          <FormCard title={t("payroll.myPay.title")} hint={t("payroll.myPay.hint")}>
            <MyPay />
          </FormCard>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <FormCard
            title={t("access.profilePage.accountTitle")}
            hint={signsInById ? t("access.profilePage.accountHintId") : t("access.profilePage.accountHint")}
          >
            <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="name">{t("common.field.name")}</Label>
                <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              {me.employee && (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="nickname">{t("access.profilePage.nickname")}</Label>
                  <Input id="nickname" maxLength={100} value={nickname} onChange={(e) => setNickname(e.target.value)} />
                  <p className="text-xs text-muted-foreground">{t("access.profilePage.nicknameHint")}</p>
                </div>
              )}
              {me.employee && (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="phone">{t("access.profilePage.phone")}</Label>
                  <Input
                    id="phone"
                    type="tel"
                    autoComplete="tel"
                    maxLength={30}
                    value={phone}
                    disabled={!own.data}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">{t("access.profilePage.phoneHint")}</p>
                </div>
              )}
              <div className="flex flex-col gap-2">
                <Label htmlFor="email">{signsInById ? t("access.profilePage.emailOptional") : t("common.field.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  // Someone who signs in with an employee ID has no email to lose.
                  required={!signsInById}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {signsInById && (
                  <p className="text-xs text-muted-foreground">
                    {/* The ID is shown in bold, wherever {id} falls in the sentence. */}
                    {t("access.profilePage.signsInWithId").split("{id}")[0]}
                    <strong>{me?.user.login_id}</strong>
                    {t("access.profilePage.signsInWithId").split("{id}")[1]}
                  </p>
                )}
              </div>
              {emailChanged && (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="email_password">{t("access.profilePage.currentPassword")}</Label>
                  <Input
                    id="email_password"
                    type="password"
                    required
                    value={emailPassword}
                    onChange={(e) => setEmailPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <p className="text-xs text-muted-foreground">{t("access.profilePage.emailPasswordHint")}</p>
                </div>
              )}
              {profileError && <Alert variant="destructive">{profileError}</Alert>}
              {profileSaved && <Badge variant="success">{t("common.message.saved")}</Badge>}
              <Button type="submit" disabled={savingProfile} className="self-start">
                {savingProfile ? t("common.message.saving") : t("common.action.saveChanges")}
              </Button>
            </form>
          </FormCard>

          <FormCard title={t("access.profilePage.passwordTitle")} hint={t("access.profilePage.passwordHint")}>
            <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="current_password">{t("access.profilePage.currentPassword")}</Label>
                <Input
                  id="current_password"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="new_password">{t("access.profilePage.newPassword")}</Label>
                <Input
                  id="new_password"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="confirm_password">{t("access.profilePage.confirmPassword")}</Label>
                <Input
                  id="confirm_password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              {passwordError && <Alert variant="destructive">{passwordError}</Alert>}
              {passwordSaved && <Badge variant="success">{t("access.profilePage.passwordUpdated")}</Badge>}
              <Button type="submit" disabled={savingPassword} className="self-start">
                {savingPassword ? t("access.profilePage.updating") : t("access.profilePage.updatePassword")}
              </Button>
            </form>
          </FormCard>
        </div>
      </div>
    </div>
  );
}
