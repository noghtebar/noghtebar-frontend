"use client";

import { useRef, useState } from "react";
import { LocalizedTextarea } from "@/components/input-normalizer";
import cities from "../data/iran-cities.json";
import LocationPicker from "./location-picker";
import ShipmentSearchSelect from "./shipment-search-select";

type City = {
  id: number;
  name: string;
  province: string;
  lat: number | null;
  lng: number | null;
};
type Place = {
  city: string;
  cityId: number | null;
  province: string;
  zone: string;
  address: string;
  lat: string;
  lng: string;
};
const cityRows: City[] = cities;
export const tehranZones = [
  "مرکز، شمال و بافت متراکم",
  "غرب و شمال غرب",
  "غرب مرکزی و جنوب غرب صنعتی",
  "شرق و شمال شرق",
  "جنوب و جنوب شرق",
];
const zones = tehranZones.map((name) => ({ id: name, name }));

export function findCity(
  name: string,
  province?: string,
  cityId?: number | null,
) {
  if (cityId) return cityRows.find((city) => city.id === cityId);
  return cityRows.find(
    (city) => city.name === name && (!province || city.province === province),
  );
}

function distance(lat: number, lng: number, city: City) {
  if (city.lat === null || city.lng === null) return Infinity;
  const radians = (value: number) => (value * Math.PI) / 180;
  const a =
    Math.sin(radians(city.lat - lat) / 2) ** 2 +
    Math.cos(radians(lat)) *
      Math.cos(radians(city.lat)) *
      Math.sin(radians(city.lng - lng) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function pinWithinCity(lat: number, lng: number, city: City) {
  return (
    city.lat === null || city.lng === null || distance(lat, lng, city) <= 60
  );
}

function nearestCity(lat: number, lng: number) {
  return cityRows
    .map((city) => ({ city, km: distance(lat, lng, city) }))
    .filter(({ km }) => km <= 60)
    .sort((a, b) =>
      Math.abs(a.km - b.km) > 0.5
        ? a.km - b.km
        : Number(b.city.name === b.city.province) -
          Number(a.city.name === a.city.province),
    )[0]?.city;
}

export default function OwnerShipmentPlace({
  place,
  label,
  addressRequired,
  issue,
  onChange,
}: {
  place: Place;
  label: string;
  addressRequired?: boolean;
  issue?: { field: string; message: string };
  onChange: (place: Partial<Place>) => void;
}) {
  const [pinError, setPinError] = useState("");
  const { city, cityId, province, zone, address, lat, lng } = place;
  const addressEdited = useRef(Boolean(address));
  const selected = findCity(city, province, cityId);
  const isTehran = selected?.name === "تهران";

  function chooseCity(next: City | null) {
    setPinError("");
    if (next?.id === selected?.id) return;
    const keepPin =
      next && lat && lng && pinWithinCity(Number(lat), Number(lng), next);
    if (!keepPin && lat && lng && next)
      setPinError("نقطهٔ قبلی خارج از شهر انتخاب‌شده بود و پاک شد.");
    const clearAddress = !keepPin && Boolean(lat && lng);
    if (clearAddress) addressEdited.current = false;
    onChange({
      city: next?.name || "",
      cityId: next?.id || null,
      province: next?.province || "",
      zone: "",
      ...(keepPin ? {} : { lat: "", lng: "" }),
      ...(clearAddress ? { address: "" } : {}),
    });
  }

  return (
    <div className="owner-place">
      <div className="owner-place-fields">
        <ShipmentSearchSelect
          options={cityRows}
          value={selected || null}
          onChange={chooseCity}
          label={"شهر " + label}
          placeholder={"جستجوی نام شهر " + label}
          emptyMessage="شهری با این مشخصات یافت نشد"
          error={issue?.field === "city" ? issue.message : undefined}
        />
        {isTehran && (
          <ShipmentSearchSelect
            options={zones}
            value={zones.find((item) => item.id === zone) || null}
            onChange={(item) => onChange({ zone: item?.name || "" })}
            label={"محدودهٔ " + label + " تهران"}
            placeholder="جستجو یا انتخاب محدوده"
            emptyMessage="محدوده‌ای با این مشخصات یافت نشد"
            error={issue?.field === "zone" ? issue.message : undefined}
          />
        )}
      </div>
      <p className="muted">نقطهٔ دقیق را روی نقشه مشخص کنید تا محل حمل با شهر انتخابی هماهنگ باشد.</p>
      <LocationPicker
        showCenterButton={false}
        lat={lat}
        lng={lng}
        center={
          selected?.lat != null && selected.lng != null
            ? { lat: selected.lat, lng: selected.lng }
            : undefined
        }
        placeholder={"جست‌وجوی آدرس " + label}
        onPick={(nextLat, nextLng, found, source) => {
          const pickedCity = source === "gps" && selected &&
              !pinWithinCity(nextLat, nextLng, selected)
            ? nearestCity(nextLat, nextLng)
            : selected || nearestCity(nextLat, nextLng);
          if (!pickedCity) {
            setPinError(
              "شهری در محدودهٔ این نقطه پیدا نشد. شهر را از فهرست انتخاب کنید.",
            );
            return false;
          }
          if (!pinWithinCity(nextLat, nextLng, pickedCity)) {
            setPinError(`این نقطه داخل «${pickedCity.name}» نیست.`);
            return false;
          }
          setPinError("");
          const nextPoint = {
            lat: nextLat.toFixed(6),
            lng: nextLng.toFixed(6),
          };
          const moved = nextPoint.lat !== lat || nextPoint.lng !== lng;
          let newAddress: string | undefined;
          if (found) {
            if (!addressEdited.current) newAddress = found;
          } else if (moved) {
            addressEdited.current = false;
            newAddress = "";
          }
          onChange({
            city: pickedCity.name,
            cityId: pickedCity.id,
            province: pickedCity.province,
            ...(pickedCity.id !== selected?.id ? { zone: "" } : {}),
            ...nextPoint,
            ...(newAddress !== undefined ? { address: newAddress } : {}),
          });
        }}
      />
      {(pinError || issue?.field === "map") && (
        <p className="error" role="alert">
          {pinError || issue?.message}
        </p>
      )}
      <label>
        نشانی دقیق {label}
        {addressRequired ? " *" : " (اختیاری)"}
        <LocalizedTextarea
          rows={2}
          maxLength={500}
          placeholder="پلاک، واحد و جزئیات نشانی"
          value={address}
          onValueChange={(inputValue) => {
            addressEdited.current = true;
            onChange({ address: inputValue });
          }}
        />
      </label>
      {issue?.field === "address" && (
        <p className="error" role="alert">
          {issue.message}
        </p>
      )}
    </div>
  );
}
