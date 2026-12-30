"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LanguageSwitch } from "@/components/layout/language-switch";
import { PlatformLabel } from "@/components/layout/platform-label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, setToken } from "@/lib/api";
import { useT } from "@/lib/i18n";

export function LoginForm() {
  const router = useRouter();
  const t = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSending(true);
    try {
      const { token } = await api.auth.login(email, password);
      setToken(token);
      router.replace("/");
    } catch (err) {
      setError((err as Error).message);
      setSending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-sidebar p-4">
      <div className="w-full max-w-sm rounded-xl bg-card p-7 shadow-xl">
        <div className="flex items-center justify-between">
          <PlatformLabel className="bg-accent text-primary" />
          <LanguageSwitch />
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">{t("auth.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("auth.subtitle")}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">{t("auth.email")}</Label>
            <Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t("auth.password")}</Label>
            <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={sending}>
            {sending ? t("auth.submitting") : t("auth.submit")}
          </Button>
        </form>
      </div>
    </main>
  );
}
