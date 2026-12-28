"use client";

import { selectableTrailers, TRAILER_TYPES, type Choice, type VehicleRegistration } from "@/lib/vehicle-config";

export function TrailerOptions({
  tractor, selected, onSelect, single = false, fits, registration,
}: {
  tractor: string;
  selected: readonly string[];
  onSelect: (value: string) => void;
  single?: boolean;
  fits?: (value: string) => boolean;
  registration?: VehicleRegistration;
}) {
  const choices = selectableTrailers(tractor, registration);
  const registered = single && selected[0];
  if (registered && !choices.some(({ value }) => value === registered)) {
    const saved = (registration?.trailers ?? (TRAILER_TYPES as Record<string, Choice[]>))[tractor]
      ?.find(({ value }) => value === registered);
    if (saved) choices.push(saved);
  }
  return choices.map(({ value, label }) => {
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
