"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { toPersianDigits } from "@/lib/digits";
import cities from "../data/iran-cities.json";
import LocationPicker, { searchAddress } from "./location-picker";
import ShipmentSearchSelect from "./shipment-search-select";

type City = {
  id: number;
  name: string;
  province: string;
  lat: number | null;
  lng: number | null;
};
export type SavedShipmentAddress = { id: number; label: string; city: string; address: string; recipient_name: string; phone: string };
export type PreviousShipmentCity = { name: string; province?: string };
type PlaceOption = Omit<City, "id"> & {
  id: number | string;
  savedAddress?: SavedShipmentAddress;
  addressResult?: true;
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
const cityKey = (name: string) => name.replace(/[\s\u200c]+/g, "").replaceAll("ي", "ی").replaceAll("ك", "ک");

export function findCity(
  name: string,
  province?: string,
  cityId?: number | null,
) {
  if (cityId) return cityRows.find((city) => city.id === cityId);
  return cityRows.find(
    (city) => cityKey(city.name) === cityKey(name) && (!province || city.province === province),
  );
}

function distance(lat: number, lng: number, city: Pick<City, "lat" | "lng">) {
  if (city.lat === null || city.lng === null) return Infinity;
  const radians = (value: number) => (value * Math.PI) / 180;
  const a =
    Math.sin(radians(city.lat - lat) / 2) ** 2 +
    Math.cos(radians(lat)) *
      Math.cos(radians(city.lat)) *
      Math.sin(radians(city.lng - lng) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function pinWithinCity(lat: number, lng: number, city: Pick<City, "lat" | "lng">) {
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
  addresses = [],
  recentCities = [],
  onSavedAddress,
}: {
  place: Place;
  label: string;
  addressRequired?: boolean;
  issue?: { field: string; message: string };
  onChange: (place: Partial<Place>) => void;
  addresses?: SavedShipmentAddress[];
  recentCities?: PreviousShipmentCity[];
  onSavedAddress?: (address: SavedShipmentAddress) => void;
}) {
  const [pinError, setPinError] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const [results, setResults] = useState<PlaceOption[]>([]);
  const [searchMessage, setSearchMessage] = useState("");
  const [searching, setSearching] = useState(false);
  const searchRequest = useRef<AbortController | null>(null);
  const addressField = useRef<HTMLDivElement>(null);
  useEffect(() => () => searchRequest.current?.abort(), []);
  const { city, cityId, province, zone, address, lat, lng } = place;
  const addressEdited = useRef(Boolean(address));
  const selected = findCity(city, province, cityId);
  const isTehran = selected?.name === "تهران";
  // Historical records may omit the province for a city used more recently.
  const recentIds = new Set<number>();
  const recent = recentCities.flatMap(({ name, province }) => {
    const match = findCity(name, province);
    if (!match || recentIds.has(match.id)) return [];
    recentIds.add(match.id);
    return [match];
  });
  const addressOptions: PlaceOption[] = addresses.map((item) => {
    const matches = cityRows.filter((city) => cityKey(city.name) === cityKey(item.city));
    const city = matches.length === 1 ? matches[0] : null;
    return {
      id: -item.id, name: item.label, province: city?.province || "",
      lat: city?.lat ?? null, lng: city?.lng ?? null, savedAddress: item,
    };
  });

  function resetSearch() {
    searchRequest.current?.abort();
    setResults([]);
    setSearching(false);
    setSearchMessage("");
  }

  async function findAddress() {
    if (!selected || address.trim().length < 3) return;
    resetSearch();
    const request = new AbortController();
    searchRequest.current = request;
    setSearching(true);
    try {
      const rows = await searchAddress(
        [address.trim(), selected.name, selected.province].join("، "),
        request.signal,
      );
      if (request.signal.aborted) return;
      const matches = rows.flatMap((item): PlaceOption[] => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!item.lat || !item.lon || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
            !Number.isFinite(lng) || Math.abs(lng) > 180 || !pinWithinCity(lat, lng, selected)) return [];
        return [{
          id: "address:" + item.lat + "," + item.lon,
          name: item.display_name, province: "", lat, lng, addressResult: true,
        }];
      });
      setResults(matches);
      if (!matches.length) setSearchMessage("نشانی پیدا نشد. جزئیات را دستی بنویسید و نقطه را روی نقشه بزنید.");
    } catch {
      if (!request.signal.aborted)
        setSearchMessage("جست‌وجو در دسترس نیست. نشانی را دستی بنویسید و نقطه را روی نقشه بزنید.");
    } finally {
      if (!request.signal.aborted) setSearching(false);
    }
  }

  function chooseCity(next: PlaceOption | null) {
    setPinError("");
    resetSearch();
    setCityQuery("");
    if (next?.addressResult && next.lat !== null && next.lng !== null) {
      addressEdited.current = true;
      onChange({ address: next.name.slice(0, 500), lat: next.lat.toFixed(6), lng: next.lng.toFixed(6) });
      return;
    }
    if (next?.savedAddress) {
      const { savedAddress } = next;
      const city = next.province ? findCity(savedAddress.city, next.province) : undefined;
      addressEdited.current = true;
      onChange({ city: city?.name || "", cityId: city?.id ?? null, province: city?.province || "",
        zone: "", address: savedAddress.address, lat: "", lng: "" });
      if (!city) setPinError("شهر این نشانی را از فهرست مشخص کنید.");
      onSavedAddress?.(savedAddress);
      return;
    }
    if (next?.id === selected?.id) return;
    const keepPin =
      next && lat && lng && pinWithinCity(Number(lat), Number(lng), next);
    if (!keepPin && lat && lng && next)
      setPinError("نقطهٔ قبلی خارج از شهر انتخاب‌شده بود و پاک شد.");
    const clearAddress = !keepPin && Boolean(selected);
    if (clearAddress) addressEdited.current = false;
    onChange({
      city: next?.name || "",
      cityId: typeof next?.id === "number" ? next.id : null,
      province: next?.province || "",
      zone: "",
      ...(keepPin ? {} : { lat: "", lng: "" }),
      ...(clearAddress ? { address: "" } : {}),
    });
  }

  return (
    <div className="owner-place">
      <LocationPicker
        renderControls={(currentLocation) => (
          <>
            <div className="owner-place-fields">
              <div className="owner-address-row">
                <div ref={addressField} className="owner-address-field">
                  <ShipmentSearchSelect
                    options={selected ? results : [...addressOptions, ...recent, ...cityRows.filter(({ id }) => !recentIds.has(id))]}
                    inlineMenu
                    openOnFocus
                    inputValue={cityQuery}
                    onType={setCityQuery}
                    value={null}
                    onChange={chooseCity}
                    label={"شهر و نشانی " + label}
                    placeholder={selected ? "خیابان، پلاک و جزئیات نشانی" : "جست‌وجوی شهر یا نشانی ذخیره‌شده"}
                    emptyMessage="شهری با این مشخصات یافت نشد"
                    required={!selected || Boolean(addressRequired)}
                    error={issue?.field === "city" || issue?.field === "address" ? issue.message : undefined}
                    filterOptions={selected ? (rows) => rows : undefined}
                    addressInput={selected ? {
                      value: toPersianDigits(address),
                      onType: (input) => {
                        resetSearch();
                        addressEdited.current = true;
                        onChange({ address: input.slice(0, 500) });
                      },
                      open: results.length > 0,
                      onClose: () => setResults([]),
                      search: () => void findAddress(),
                      cityAction: (
                        <button type="button" className="owner-address-city"
                          aria-label={"تغییر شهر " + label + "، " + selected.name}
                          onClick={() => {
                            chooseCity(null);
                            requestAnimationFrame(() => addressField.current?.querySelector("input")?.focus());
                          }}>
                          <span>{selected.name}</span><X size={14} aria-hidden="true" />
                        </button>
                      ),
                      searchAction: (
                        <button type="button" className="owner-address-search"
                          aria-label={"جست‌وجوی آدرس " + label}
                          disabled={searching || address.trim().length < 3}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => void findAddress()}>
                          <Search size={17} aria-hidden="true" />
                        </button>
                      ),
                    } : undefined}
                  />
                  {(searching || searchMessage) && (
                    <small className="muted" role="status">{searching ? "در حال جست‌وجوی نشانی…" : searchMessage}</small>
                  )}
                </div>
                {currentLocation}
              </div>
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
          </>
        )}
        showCenterButton={false}
        lat={lat}
        lng={lng}
        center={
          selected?.lat != null && selected.lng != null
            ? { lat: selected.lat, lng: selected.lng }
            : undefined
        }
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
          resetSearch();
          const nextPoint = {
            lat: nextLat.toFixed(6),
            lng: nextLng.toFixed(6),
          };
          const moved = nextPoint.lat !== lat || nextPoint.lng !== lng;
          let newAddress: string | undefined;
          if (found) {
            if (!addressEdited.current) newAddress = found;
          } else if (moved && !addressEdited.current) {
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

    </div>
  );
}
