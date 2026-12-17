"use client";

import { selectableTrailers } from "@/lib/vehicle-config";

export function TrailerOptions({
  tractor, selected, onSelect, single = false, fits,
}: {
  tractor: string;
  selected: readonly string[];
  onSelect: (value: string) => void;
  single?: boolean;
  fits?: (value: string) => boolean;
}) {
  return selectableTrailers(tractor).map(({ value, label }) => {
    const pressed = selected.includes(value);
    return (
      <button key={value} type="button" className={single && pressed ? "btn" : "secondary-btn"}
        aria-pressed={pressed} data-mismatch={fits?.(value) === false || undefined}
        data-vehicle-field={single && pressed ? "trailer" : undefined}
        onClick={() => onSelect(value)}>
        {label}
      </button>
    );
  });
}
