"use client";

type Option<V> = { value: V; label: string; note?: string; disabled?: boolean };

/** Tick any number of choices. */
export function CheckboxList<V extends string | number>({
  legend,
  options,
  chosen,
  onChange,
}: {
  legend: string;
  options: Option<V>[];
  chosen: V[];
  onChange: (chosen: V[]) => void;
}) {
  return (
    <div role="group" aria-label={legend}>
      <p className="text-sm font-medium">{legend}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <label key={option.value} className="flex items-center gap-2 text-sm has-disabled:opacity-50">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              disabled={option.disabled}
              checked={chosen.includes(option.value)}
              onChange={(e) => onChange(e.target.checked ? [...chosen, option.value] : chosen.filter((value) => value !== option.value))}
            />
            {option.label}
            {option.note && <span className="text-xs text-muted-foreground">({option.note})</span>}
          </label>
        ))}
      </div>
    </div>
  );
}
