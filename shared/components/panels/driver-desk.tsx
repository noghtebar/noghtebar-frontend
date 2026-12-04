"use client";
import SuggestedInput from "../suggested-input";
import {
  api, date, money, number, pickupWindows, statuses, urgencies, vehicles,
  type Page, type Shipment,
} from "@/lib/api";
import { toPersianDigits } from "@/lib/digits";
import { driverShipmentHref, type DriverShipmentTab } from "@/lib/driver-shipments";
import Link from "@/lib/navigation";
import {
  ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Clock3, History, LocateFixed,
  MapPin, Navigation, Package, Search, Truck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Empty, Loading } from "../ui";

type City = { province: string; name: string; lat: number | null; lng: number | null };
type Mode = "list" | "nearby" | "manual";
type Coordinates = { lat: string; lng: string };
type Results = Pick<Page<Shipment>, "count" | "next" | "previous" | "results">;

function nearbyProvince(cities: City[], location: Coordinates) {
  const latitude = Number(location.lat);
  const longitude = Number(location.lng);
  const longitudeScale = Math.cos(latitude * Math.PI / 180);
  let distance = Number.POSITIVE_INFINITY;
  let province = "";
  for (const city of cities) {
    if (city.lat == null || city.lng == null) continue;
    const offset = Math.hypot(city.lat - latitude, (city.lng - longitude) * longitudeScale);
    if (offset < distance) {
      distance = offset;
      province = city.province;
    }
  }
  return distance < 1 ? province : "";
}

function placeSuggestions(cities: City[], provinces: string[], query: string) {
  const text = query.trim().replaceAll("\u200c", "");
  const suggestions = [
    ...cities.filter(({ name }) => name.replaceAll("\u200c", "").includes(text))
      .map(({ name, province }) => ({ value: name, detail: province })),
    ...provinces.map((province) => ({ value: "استان " + province, detail: "همه شهرهای استان" }))
      .filter(({ value }) => value.includes(text)),
  ];
  if (!text) return suggestions.slice(0, 34);
  return suggestions.slice(0, 40);
}

const tabs = [
  { key: "offered", label: "پیشنهادها", icon: Package, empty: "پیشنهاد جدیدی نیست" },
  { key: "active", label: "فعال", icon: Truck, empty: "محموله فعالی ندارید" },
  { key: "history", label: "سوابق", icon: History, empty: "سابقه‌ای برای نمایش نیست" },
] as const;

export function OfferExpiry({ expiresAt }: { expiresAt: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const minutes = Math.ceil((Date.parse(expiresAt) - now) / 60_000);
  if (!Number.isFinite(minutes)) return null;
  const duration = minutes > 60
    ? number(Math.floor(minutes / 60)) + " ساعت" + (minutes % 60 ? " و " + number(minutes % 60) + " دقیقه" : "")
    : number(minutes) + " دقیقه";
  return (
    <span className={"badge " + (minutes > 0 ? "pending" : "cancelled")}>
      <Clock3 size={14} aria-hidden="true" />
      {minutes > 0 ? duration + " تا انقضا" : "پیشنهاد منقضی شده"}
    </span>
  );
}

function MissionCard({ row, tab }: { row: Shipment; tab: DriverShipmentTab }) {
  const pickupWindow = (row.pickup_window || "").split(",").filter(Boolean)
    .map((value) => pickupWindows[value] || toPersianDigits(value)).join("، ");
  return (
    <Link href={driverShipmentHref(tab, row.id)} className="card driver-mission-card">
      <div className="driver-mission-head">
        <div>
          <h2>{row.title}</h2>
          <small className="muted" dir="ltr">{toPersianDigits(row.code || "")}</small>
        </div>
        <div className="driver-mission-badges">
          <span className={"badge " + row.status}>{statuses[row.status] || row.status}</span>
          {row.sensitive && <span className="badge pending">بار حساس</span>}
          {row.urgency === "urgent" && <span className="badge cancelled">{urgencies.urgent}</span>}
          {tab === "offered" && row.offer_expires_at && <OfferExpiry expiresAt={row.offer_expires_at} />}
        </div>
      </div>
      <div className="driver-mission-route">
        <div>
          <span><MapPin size={16} /> مبدأ</span>
          <strong>{row.origin}</strong>
          {row.origin_zone && <small>{row.origin_zone}</small>}
        </div>
        <ArrowLeft size={18} className="muted" aria-hidden="true" />
        <div>
          <span><Navigation size={16} /> مقصد</span>
          <strong>{row.destination}</strong>
          {row.destination_zone && <small>{row.destination_zone}</small>}
        </div>
      </div>
      <div className="driver-mission-meta">
        {(row.cargo_type || row.weight) && <span><Package size={16} />{[row.cargo_type, row.weight && number(row.weight) + " تن"].filter(Boolean).join(" · ")}</span>}
        {row.vehicle_type && <span><Truck size={16} />{vehicles[row.vehicle_type] || row.vehicle_type}</span>}
        {row.pickup_date && <span><CalendarDays size={16} />{date(row.pickup_date)}{pickupWindow && " · " + pickupWindow}</span>}
        {row.distance_km != null && <span><LocateFixed size={16} />{number(row.distance_km)} کیلومتر تا مبدأ</span>}
      </div>
      <div className="driver-mission-foot">
        {row.price > 0 ? <strong>{money(row.price)}</strong> : <span />}
        <span className="text-link">جزئیات <ChevronLeft size={16} /></span>
      </div>
    </Link>
  );
}

export default function DriverDesk({
  tab,
  counts,
}: {
  tab: DriverShipmentTab;
  counts?: Partial<Record<DriverShipmentTab, number>> | null;
}) {
  const [totals, setTotals] = useState<Partial<Record<DriverShipmentTab, number>>>({});
  return (
    <section className="driver-desk">
      <div className="page-heading"><h1>محموله‌ها</h1></div>
      <nav className="driver-mission-tabs" aria-label="دسته‌های محموله">
        {tabs.map(({ key, label, icon: Icon }) => {
          const count = totals[key] ?? counts?.[key];
          return (
            <Link key={key} href={driverShipmentHref(key)} aria-current={tab === key ? "page" : undefined}>
              <Icon size={18} aria-hidden="true" />
              {label}
              {count !== undefined && <span>{number(count)}</span>}
            </Link>
          );
        })}
      </nav>
      <MissionResults
        key={tab}
        tab={tab}
        onCount={(count) => setTotals((current) => current[tab] === count ? current : { ...current, [tab]: count })}
      />
    </section>
  );
}

function MissionResults({ tab, onCount }: { tab: DriverShipmentTab; onCount: (count: number) => void }) {
  const [mode, setMode] = useState<Mode>("list");
  const [page, setPage] = useState(1);
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [cities, setCities] = useState<City[]>([]);
  const [province, setProvince] = useState("");
  const [band, setBand] = useState(50);
  const [coordinates, setCoordinates] = useState<Coordinates>();
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [retry, setRetry] = useState(0);
  const locationRequest = useRef(0);
  const manualForm = useRef<HTMLFormElement>(null);
  const query = new URLSearchParams({ origin: origin.trim(), destination: destination.trim() });
  const endpoint = mode === "list"
    ? "shipments/?tab=" + tab + "&page=" + page
    : mode === "manual" && (origin.trim() || destination.trim())
      ? "shipments/route-search/?" + query
      : mode === "nearby" && coordinates
        ? "shipments/nearby/?" + new URLSearchParams({ ...coordinates, band: String(band), destination: province.trim() })
        : "";
  const [response, setResponse] = useState<{ endpoint: string; retry: number; data?: Results; error?: string }>();
  const current = response?.endpoint === endpoint && response.retry === retry ? response : undefined;

  useEffect(() => {
    if (tab !== "offered") return;
    const controller = new AbortController();
    api<{ cities: City[] }>("places/", "GET", undefined, controller.signal)
      .then((result) => setCities(result.cities))
      .catch(() => undefined);
    return () => controller.abort();
  }, [tab]);

  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const result = await api<Results | Shipment[]>(endpoint, "GET", undefined, controller.signal);
        if (!controller.signal.aborted) {
          const data = Array.isArray(result)
            ? { results: result, count: result.length, next: null, previous: null }
            : result;
          setResponse({ endpoint, retry, data });
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setResponse({ endpoint, retry, error: (error as Error).message });
      }
    }, mode === "list" ? 0 : 300);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [endpoint, mode, retry]);

  const count = mode === "list" ? current?.data?.count : undefined;
  useEffect(() => {
    if (typeof count === "number") onCount(count);
  }, [count, onCount]);

  useEffect(() => () => { locationRequest.current++; }, []);

  function changeMode(next: "nearby" | "manual") {
    locationRequest.current++;
    setLocating(false);
    setMode(mode === next ? "list" : next);
  }

  function locate() {
    if (!navigator.geolocation) {
      setGeoError("مرورگر شما از موقعیت مکانی پشتیبانی نمی‌کند.");
      return;
    }
    const id = ++locationRequest.current;
    setGeoError("");
    setCoordinates(undefined);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== locationRequest.current) return;
        setCoordinates({ lat: String(coords.latitude), lng: String(coords.longitude) });
        setRetry((value) => value + 1);
        setLocating(false);
      },
      (error) => {
        if (id !== locationRequest.current) return;
        setLocating(false);
        setGeoError(error.code === 1
          ? "برای دیدن بارهای اطراف، دسترسی به موقعیت را در مرورگر فعال کنید."
          : error.code === 3
            ? "زمان دریافت موقعیت به پایان رسید. دوباره تلاش کنید."
            : "موقعیت فعلی دریافت نشد. دوباره تلاش کنید.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  const provinces = Array.from(new Set(cities.map((city) => city.province))).sort((a, b) => a.localeCompare(b, "fa"));
  const approximateProvince = coordinates && nearbyProvince(cities, coordinates);
  const emptyTitle = mode === "manual" ? "باری در این مسیر پیدا نشد"
    : mode === "nearby" ? "باری در این محدوده پیدا نشد"
    : tabs.find(({ key }) => key === tab)!.empty;

  return (
    <div className="driver-mission-results">
      {tab === "offered" && (
        <div className="driver-mission-filters">
          <button type="button" className={mode === "nearby" ? "btn" : "secondary-btn"}
            aria-pressed={mode === "nearby"} onClick={() => changeMode("nearby")}>
            <LocateFixed size={18} /> بارهای اطراف من
          </button>
          <button type="button" className={mode === "manual" ? "btn" : "secondary-btn"}
            aria-pressed={mode === "manual"} onClick={() => changeMode("manual")}>
            <Search size={18} /> جست‌وجوی دستی
          </button>
        </div>
      )}
      {mode === "manual" && (
        <form className="card driver-mission-search" ref={manualForm} onSubmit={(event) => {
          event.preventDefault();
          setRetry((value) => value + 1);
        }}>
          <div className="driver-mission-search-fields">
            <SuggestedInput label="مبدأ" options={placeSuggestions(cities, provinces, origin)} value={origin}
              onValueChange={setOrigin} placeholder="شهر یا استان مبدأ" />
            <SuggestedInput label="مقصد" options={placeSuggestions(cities, provinces, destination)} value={destination}
              onValueChange={setDestination} placeholder="شهر یا استان مقصد" />
          </div>
          <div className="driver-mission-filters">
            <button className="btn" type="submit" disabled={!endpoint}><Search size={16} /> نمایش بارهای مسیر</button>
            {(origin || destination) && <button className="text-link" type="button" onClick={() => {
              setOrigin("");
              setDestination("");
              manualForm.current?.querySelector("input")?.focus();
            }}>پاک کردن فیلترها</button>}
          </div>
        </form>
      )}
      {mode === "nearby" && (
        <div className="card driver-mission-search">
          <SuggestedInput label="استان مقصد (اختیاری)" options={provinces} value={province}
            onValueChange={setProvince} placeholder="همه استان‌ها" />
          <div className="driver-mission-filters" role="group" aria-label="فاصله از موقعیت من">
            {[50, 100, 200, 500].map((radius) => (
              <button key={radius} type="button" aria-pressed={band === radius}
                className={band === radius ? "btn" : "secondary-btn"} onClick={() => setBand(radius)}>
                {number(radius)} کیلومتر
              </button>
            ))}
          </div>
          <div className="driver-mission-filters">
            <button className="secondary-btn" type="button" disabled={locating} onClick={locate}>
              <LocateFixed size={17} /> {locating ? "دریافت موقعیت…" : coordinates ? "به‌روزرسانی موقعیت" : "فعال‌سازی موقعیت مکانی"}
            </button>
            {coordinates && <span className="muted" role="status">
              {approximateProvince && "حوالی استان " + approximateProvince + " · "}
              از موقعیت فعلی تا {number(band)} کیلومتر
            </span>}
            {geoError && <button className="text-link" type="button" onClick={() => changeMode("manual")}>جست‌وجوی دستی</button>}
          </div>
          {geoError && <p className="error" role="alert">{geoError}</p>}
        </div>
      )}
      {endpoint && !current && <Loading />}
      {current?.error && (
        <div className="card driver-mission-search">
          <p className="error" role="alert">{current.error}</p>
          <button className="secondary-btn" type="button" onClick={() => setRetry((value) => value + 1)}>تلاش دوباره</button>
        </div>
      )}
      {mode === "manual" && !endpoint && <Empty title="مبدأ یا مقصد را وارد کنید" />}
      {current?.data && (current.data.results.length ? (
        <div className="driver-mission-list">
          {current.data.results.map((row) => <MissionCard key={row.id} row={row} tab={tab} />)}
        </div>
      ) : <Empty title={emptyTitle} />)}
      {mode === "list" && current?.data && (current.data.previous || current.data.next) && (
        <div className="driver-mission-filters" role="group" aria-label="صفحه‌های محموله‌ها">
          <button className="secondary-btn" type="button" disabled={!current.data.previous} onClick={() => setPage(page - 1)}>
            <ChevronRight size={16} /> قبلی
          </button>
          <span className="muted">صفحه {number(page)}</span>
          <button className="secondary-btn" type="button" disabled={!current.data.next} onClick={() => setPage(page + 1)}>
            بعدی <ChevronLeft size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
