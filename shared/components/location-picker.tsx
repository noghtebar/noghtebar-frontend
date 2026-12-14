"use client";
import { LocalizedInput } from "@/components/input-normalizer";
import "leaflet/dist/leaflet.css";
import { LocateFixed, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Pin = { lat: number; lng: number };
async function searchAddress(query: string) {
  const url =
    "https://nominatim.openstreetmap.org/search?format=json&countrycodes=ir&limit=5&accept-language=fa&q=" +
    encodeURIComponent(query);
  const response = await fetch(url);
  if (!response.ok) return [];
  return (await response.json()) as {
    display_name: string;
    lat: string;
    lon: string;
  }[];
}
async function reverseGeocode(lat: number, lng: number) {
  const url =
    "https://nominatim.openstreetmap.org/reverse?format=json&accept-language=fa&lat=" +
    lat +
    "&lon=" +
    lng;
  const response = await fetch(url);
  if (!response.ok) return null;
  const data = (await response.json()) as { display_name?: string };
  return data.display_name || null;
}

export default function LocationPicker({
  lat,
  lng,
  focus,
  center,
  placeholder,
  onPick,
  showCenterButton = true,
}: {
  lat?: string;
  lng?: string;
  focus?: string;
  center?: Pin;
  placeholder: string;
  onPick: (
    lat: number,
    lng: number,
    address: string | null,
    source: "gps" | "map",
  ) => void | false;
  showCenterButton?: boolean;
}) {
  const [addressUnavailable, setAddressUnavailable] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const positionRef = useRef({ lat, lng, center });
  positionRef.current = { lat, lng, center };
  const mapRef = useRef<{
    map: import("leaflet").Map;
    marker: import("leaflet").CircleMarker | null;
    L: typeof import("leaflet");
  } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<
    { display_name: string; lat: string; lon: string }[]
  >([]);

  const selectionVersion = useRef(0);
  async function choose(
    nextLat: number,
    nextLng: number,
    source: "gps" | "map" = "map",
  ) {
    if (!mapRef.current) return;
    setLocationError("");
    if (onPickRef.current(nextLat, nextLng, null, source) === false) return;
    const version = ++selectionVersion.current;
    setAddressUnavailable(false);

    const current = mapRef.current;
    if (!current) return;
    if (!current.marker) {
      current.marker = current.L.circleMarker([nextLat, nextLng], {
        radius: 9,
        color: "#087f8c",
      }).addTo(current.map);
    } else current.marker.setLatLng([nextLat, nextLng]);
    current.map.setView([nextLat, nextLng], 15, { animate: false });
    const address = await reverseGeocode(nextLat, nextLng).catch(() => null);
    if (!address && selectionVersion.current === version)
      setAddressUnavailable(true);
    if (address && selectionVersion.current === version)
      onPickRef.current(nextLat, nextLng, address, source);
  }

  function chooseCenter() {
    const center = mapRef.current?.map.getCenter();
    if (center) void choose(center.lat, center.lng);
  }

  useEffect(() => {
    let alive = true;
    void import("leaflet").then((L) => {
      if (!alive || !holder.current || mapRef.current) return;
      const { lat, lng, center } = positionRef.current;
      const start: [number, number] =
        lat && lng ? [Number(lat), Number(lng)] : center ? [center.lat, center.lng] : [35.6997, 51.338];
      const map = L.map(holder.current, { zoomAnimation: false }).setView(
        start, lat ? 15 : center ? 12 : 11,
      );
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);
      const marker =
        lat && lng
          ? L.circleMarker(start, { radius: 9, color: "#087f8c" }).addTo(map)
          : null;
      map.on("click", (event) => {
        void choose(event.latlng.lat, event.latlng.lng);
      });
      mapRef.current = { map, marker, L };
      setMapReady(true);
    });
    return () => {
      alive = false;
      selectionVersion.current++;
      mapRef.current?.map.remove();
      mapRef.current = null;
    };
  }, []);

  const centerLat = center?.lat;
  const centerLng = center?.lng;
  useEffect(() => {
    const current = mapRef.current;
    if (!current || (lat && lng)) return;
    selectionVersion.current++;
    setAddressUnavailable(false);
    current.marker?.remove();
    current.marker = null;
    if (centerLat != null && centerLng != null)
      current.map.setView([centerLat, centerLng], 12, { animate: false });
  }, [centerLat, centerLng, lat, lng]);

  useEffect(() => {
    if (!focus || (lat && lng)) return;
    const version = selectionVersion.current;
    const timer = setTimeout(() => {
      void searchAddress(focus + "، ایران")
        .then((items) => {
          const first = items[0];
          if (!first || !mapRef.current || version !== selectionVersion.current)
            return;
          mapRef.current.map.flyTo([Number(first.lat), Number(first.lon)], 12);
        })
        .catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [focus]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.trim().length < 3) {
        setResults([]);
        return;
      }
      void searchAddress(query)
        .then(setResults)
        .catch(() => setResults([]));
    }, 450);
    return () => clearTimeout(timer);
  }, [query]);

  function locate() {
    if (!window.isSecureContext) {
      setLocationError("دریافت موقعیت فقط از طریق اتصال امن (HTTPS) ممکن است.");
      return;
    }
    if (!navigator.geolocation) {
      setLocationError("مرورگر شما از دریافت موقعیت مکانی پشتیبانی نمی‌کند.");
      return;
    }
    setLocationError("");
    setLocating(true);
    const version = selectionVersion.current;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!mapRef.current) return;
        setLocating(false);
        if (version === selectionVersion.current)
          void choose(coords.latitude, coords.longitude, "gps");
      },
      (error) => {
        if (!mapRef.current) return;
        setLocating(false);
        if (version !== selectionVersion.current) return;
        setLocationError(error.code === 1
          ? "دسترسی به موقعیت مکانی را در تنظیمات مرورگر برای این سایت فعال کنید و دوباره تلاش کنید."
          : error.code === 3
            ? "زمان دریافت موقعیت به پایان رسید. دوباره تلاش کنید."
            : "موقعیت فعلی دریافت نشد. موقعیت مکانی دستگاه را بررسی کنید و دوباره تلاش کنید.");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  }

  return (
    <div className="map-picker">
      <div className="map-search">
        <Search size={15} />
        <LocalizedInput
          value={query}
          placeholder={placeholder}
          onValueChange={(inputValue) => setQuery(inputValue)}
        />
        <button
          type="button"
          className="secondary-btn"
          disabled={!mapReady || locating}
          onClick={locate}
        >
          <LocateFixed size={15} />
          {locating ? "در حال دریافت موقعیت…" : "موقعیت فعلی"}
        </button>
      </div>
      {locationError && <p className="error" role="alert">{locationError}</p>}
      {results.length > 0 && (
        <ul className="map-results">
          {results.map((item) => (
            <li key={item.lat + item.lon}>
              <button
                type="button"
                onClick={() => {
                  setQuery(item.display_name);
                  setResults([]);
                  void choose(Number(item.lat), Number(item.lon));
                }}
              >
                {item.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        ref={holder}
        className="map-canvas"
        aria-label={showCenterButton
          ? "نقشه؛ با کلیدهای جهت‌دار حرکت کنید"
          : "نقشه؛ با کلیدهای جهت‌دار حرکت کنید و با Enter نقطه را ثبت کنید"}
        onKeyDown={(event) => {
          if (!showCenterButton && event.target === event.currentTarget && event.key === "Enter") {
            event.preventDefault();
            chooseCenter();
          }
        }}
      />
      {showCenterButton && (
        <button type="button" className="secondary-btn" onClick={chooseCenter}>
          ثبت مرکز نقشه
        </button>
      )}
      {lat && lng && (
        <small role="status">
          نقطه ثبت شد{" "}
          <bdi>
            {lat}, {lng}
          </bdi>
        </small>
      )}
      {addressUnavailable && lat && lng && (
        <p className="muted" role="status">
          نشانی این نقطه پیدا نشد. در صورت نیاز آن را دستی وارد کنید.
        </p>
      )}
    </div>
  );
}
