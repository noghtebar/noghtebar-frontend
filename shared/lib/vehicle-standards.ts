"use client";

import { useEffect, useState } from "react";
import fallback from "../data/vehicle-dimensions.json";
import { api, number } from "./api";
import type { TRAILER_TYPES } from "./vehicle-config";

export type VehicleDimensions = {
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
};
type VehicleStandard = { capacityTons: number; trailers: Record<string, VehicleDimensions> };
export type VehicleStandards = Record<keyof typeof TRAILER_TYPES, VehicleStandard>;

export function useVehicleStandards() {
  const [standards, setStandards] = useState<VehicleStandards>(fallback.tractors);
  useEffect(() => {
    const controller = new AbortController();
    void api<{ tractors: VehicleStandards }>("vehicle-standards/", "GET", undefined, controller.signal)
      .then(({ tractors }) => {
        if (!controller.signal.aborted && Object.keys(fallback.tractors).every(key => (
          tractors?.[key as keyof VehicleStandards]?.capacityTons > 0
        ))) setStandards(tractors);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  return standards;
}

export function vehicleLimitLabel(weight: number, capacity?: VehicleDimensions) {
  const limits = [
    ["طول", capacity?.lengthCm],
    ["عرض", capacity?.widthCm],
    ["ارتفاع", capacity?.heightCm],
  ].map(([label, cm]) => cm == null ? "" : label + " تا " + number(Number(cm) / 100) + " متر");
  return ["تا " + number(weight) + " تن", ...limits].filter(Boolean).join("، ");
}
