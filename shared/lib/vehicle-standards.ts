"use client";

import { useEffect, useState } from "react";
import fallback from "../data/vehicle-dimensions.json";
import { api, number } from "./api";
import type { TRAILER_TYPES, VehicleRegistration } from "./vehicle-config";

export type VehicleDimensions = {
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
};
type VehicleStandard = { capacityTons: number; trailers: Record<string, VehicleDimensions> };
export type VehicleStandards = Record<keyof typeof TRAILER_TYPES, VehicleStandard>;

export function useVehicleCatalog() {
  const [catalog, setCatalog] = useState<{
    standards: VehicleStandards;
    registration?: VehicleRegistration;
  }>({ standards: fallback.tractors });
  useEffect(() => {
    const controller = new AbortController();
    void api<{ tractors: VehicleStandards; registration?: VehicleRegistration }>("vehicle-standards/", "GET", undefined, controller.signal)
      .then(({ tractors, registration }) => {
        if (!controller.signal.aborted && Object.keys(fallback.tractors).every(key => (
          tractors?.[key as keyof VehicleStandards]?.capacityTons > 0
        ))) setCatalog({ standards: tractors, registration });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  return catalog;
}

export function useVehicleStandards() {
  return useVehicleCatalog().standards;
}

export function capacityTenths(value: number | string) {
  return Math.floor(Number(value) * 10 + 1e-8) / 10;
}

export function vehicleLimitLabel(weight: number, capacity?: VehicleDimensions) {
  const limits = [
    ["طول", capacity?.lengthCm],
    ["عرض", capacity?.widthCm],
    ["ارتفاع", capacity?.heightCm],
  ].map(([label, cm]) => cm == null ? "" : label + " تا " + number(Number(cm) / 100) + " متر");
  return ["تا " + number(weight) + " تن", ...limits].filter(Boolean).join("، ");
}
