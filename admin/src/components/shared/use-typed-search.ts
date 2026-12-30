import { useEffect, useState } from "react";

/** A search box value, plus the value to search with once typing pauses. */
export function useTypedSearch(onSearch?: () => void) {
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      if (typed.trim() === search) return;
      setSearch(typed.trim());
      onSearch?.();
    }, 300);
    return () => clearTimeout(timer);
  }, [typed, search, onSearch]);

  return { typed, setTyped, search };
}
