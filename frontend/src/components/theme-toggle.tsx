"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { revealFrom } from "@/lib/reveal";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const t = useT();

  // Avoids a hydration mismatch: the server can't know the viewer's theme.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once after mount, by design
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <Button variant="outline" size="icon" disabled className="size-9" />;
  }

  // The new theme spreads out as a circle from the button (lib/reveal.ts).
  function toggleTheme(event: MouseEvent<HTMLButtonElement>) {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    revealFrom(event, () => {
      // next-themes sets the class a moment later; set it now so the new
      // picture is already in the new theme.
      document.documentElement.classList.toggle("dark", next === "dark");
      setTheme(next);
    });
  }

  return (
    <Button
      variant="outline"
      size="icon"
      className="size-9"
      onClick={toggleTheme}
      aria-label={t("app.shell.toggleTheme")}
    >
      <Sun className="size-4 scale-100 dark:scale-0" />
      <Moon className="absolute size-4 scale-0 dark:scale-100" />
    </Button>
  );
}
