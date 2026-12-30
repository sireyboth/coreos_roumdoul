import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";

type Result<T> = { load: () => Promise<T>; data?: T; error?: ApiError };

/** Runs `load` (wrap it in useCallback) and never shows an older request's answer. */
export function useLoad<T>(load: () => Promise<T>) {
  const [result, setResult] = useState<Result<T> | null>(null);

  useEffect(() => {
    let live = true;
    load()
      .then((data) => live && setResult({ load, data }))
      .catch((error: ApiError) => live && setResult({ load, error }));
    return () => {
      live = false;
    };
  }, [load]);

  /** For what a save returned: it replaces what was loaded. */
  const setData = useCallback((data: T) => setResult({ load, data }), [load]);

  const current = result?.load === load ? result : null;
  return { data: current?.data, error: current?.error, setData };
}
