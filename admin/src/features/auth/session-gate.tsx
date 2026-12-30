"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { AdminContext } from "@/components/shared/admin-context";
import { Button } from "@/components/ui/button";
import { api, clearToken, getToken, SIGNED_OUT_EVENT, type Admin } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** The one login check for every signed-in page. Nothing is kept between visits except the token. */
export function SessionGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const t = useT();
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    let live = true;
    api.auth
      .me()
      .then((me) => live && setAdmin(me))
      .catch((err: Error) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [router, attempt]);

  useEffect(() => {
    const toLogin = () => router.replace("/login");
    window.addEventListener(SIGNED_OUT_EVENT, toLogin);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, toLogin);
  }, [router]);

  async function signOut() {
    // Signing out here even if the server can't be reached: the token expires by itself.
    await api.auth.logout().catch(() => {});
    clearToken();
    router.replace("/login");
  }

  if (!admin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-muted-foreground">{error ?? t("common.loading")}</p>
        {error && (
          <Button
            variant="outline"
            onClick={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            {t("common.retry")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar admin={admin} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header admin={admin} onSignOut={signOut} />
        <main className="flex-1 p-4 sm:p-6">
          <AdminContext.Provider value={admin}>{children}</AdminContext.Provider>
        </main>
      </div>
    </div>
  );
}
