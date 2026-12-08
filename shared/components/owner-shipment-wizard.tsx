"use client";
import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import SuggestedInput from "./suggested-input";
import { LocalizedInput, LocalizedTextarea } from "@/components/input-normalizer";
import { toAsciiDecimal, toAsciiDigits, toPersianDigits } from "@/lib/digits";
import cargoTypes from "../data/cargo-types.json";
import cities from "../data/iran-cities.json";
import LocationPicker from "./location-picker";
import PersianDate from "./persian-date";
import {
  api,
  ApiError,
  handlingMethods,
  pickupWindows,
  trailerTypes,
  vehicles,
  type Shipment,
} from "@/lib/api";
import { nationalIdOk } from "@/lib/national-id";
import { useSearchParams } from "@/lib/navigation";
import { ArrowLeft, ArrowRight, Mic, Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const windows = Object.keys(pickupWindows);
const tehranZones = [
  "مرکز، شمال و بافت متراکم",
  "غرب و شمال غرب",
  "غرب مرکزی و جنوب غرب صنعتی",
  "شرق و شمال شرق",
  "جنوب و جنوب شرق",
];
const steps = [
  "کالا",
  "مبدأ",
  "مقصد",
  "گیرنده",
  "زمان",
  "خودرو",
  "ارزش",
  "تصویر",
  "بازبینی",
];
type Draft = {
  title: string;
  cargo_type: string;
  cargo_note: string;
  packaging: string;
  package_count: string;
  weight: string;
  length_m: string;
  width_m: string;
  height_m: string;
  origin: string;
  origin_zone: string;
  origin_address: string;
  origin_lat: string;
  origin_lng: string;
  destination: string;
  destination_zone: string;
  destination_address: string;
  destination_lat: string;
  destination_lng: string;
  recipient_name: string;
  recipient_phone: string;
  recipient_national_id: string;
  recipient_postal_code: string;
  pickup_date: string;
  urgency: string;
  pickup_windows: string[];
  loading_method: string;
  unloading_method: string;
  vehicle_type: string;
  trailer_type: string;
  price: string;
  cargo_value_rial: string;
  insurance_requested: boolean;
  requires_inspector: boolean;
  notes: string;
};
const emptyDraft = (): Draft => ({
  title: "",
  cargo_type: "",
  cargo_note: "",
  packaging: "",
  package_count: "",
  weight: "",
  length_m: "",
  width_m: "",
  height_m: "",
  origin: "",
  origin_zone: "",
  origin_address: "",
  origin_lat: "",
  origin_lng: "",
  destination: "",
  destination_zone: "",
  destination_address: "",
  destination_lat: "",
  destination_lng: "",
  recipient_name: "",
  recipient_phone: "",
  recipient_national_id: "",
  recipient_postal_code: "",
  pickup_date: "",
  urgency: "",
  pickup_windows: [],
  loading_method: "",
  unloading_method: "",
  vehicle_type: "",
  trailer_type: "",
  price: "",
  cargo_value_rial: "",
  insurance_requested: false,
  requires_inspector: false,
  notes: "",
});
const cityRows = cities as { name: string; province: string }[];
const weightEntry = /^\d{0,6}(?:\.\d?)?$/;
const maxWeightTenths = 9_999_999;

function restoreWeight(value?: string) {
  const weight = toAsciiDecimal(String(value ?? "").trim());
  if (weightEntry.test(weight)) return weight;
  if (!/^\d{1,6}\.\d{2,}$/.test(weight)) return "";
  const amount = Number(weight);
  const tenths = Math.min(maxWeightTenths, Math.max(amount > 0 ? 1 : 0, Math.round(amount * 10)));
  return String(tenths / 10);
}

function suggestVehicle(weight: number, trailer: string) {
  if (trailer.includes("یخچال")) return "refrigerated";
  if (weight <= 2) return "pickup";
  if (weight <= 15) return "truck";
  return "trailer";
}
function fromShipment(shipment: Shipment): Draft {
  const draft = emptyDraft();
  draft.title = shipment.title;
  draft.cargo_type = shipment.cargo_type || "";
  draft.cargo_note = shipment.cargo_note || "";
  draft.packaging = shipment.packaging || "";
  draft.package_count = shipment.package_count ? String(shipment.package_count) : "";
  draft.weight = restoreWeight(shipment.weight);
  draft.length_m = shipment.length_m || "";
  draft.width_m = shipment.width_m || "";
  draft.height_m = shipment.height_m || "";
  draft.origin = shipment.origin;
  draft.origin_zone = shipment.origin_zone || "";
  draft.origin_address = shipment.origin_address || "";
  draft.origin_lat = shipment.origin_lat || "";
  draft.origin_lng = shipment.origin_lng || "";
  draft.destination = shipment.destination;
  draft.destination_zone = shipment.destination_zone || "";
  draft.destination_address = shipment.destination_address || "";
  draft.destination_lat = shipment.destination_lat || "";
  draft.destination_lng = shipment.destination_lng || "";
  draft.recipient_name = shipment.recipient_name;
  draft.recipient_phone = shipment.recipient_phone;
  draft.recipient_national_id = shipment.recipient_national_id || "";
  draft.recipient_postal_code = shipment.recipient_postal_code || "";
  draft.pickup_date = shipment.pickup_date;
  draft.urgency = shipment.urgency || "";
  draft.pickup_windows = (shipment.pickup_window || "")
    .split(",")
    .filter((item) => windows.includes(item));
  draft.loading_method = shipment.loading_method || "";
  draft.unloading_method = shipment.unloading_method || "";
  draft.vehicle_type = shipment.vehicle_type;
  draft.trailer_type = shipment.trailer_type || "";
  draft.price = String(shipment.price || "");
  draft.cargo_value_rial = String((shipment.cargo_value || 0) * 10);
  draft.insurance_requested = Boolean(shipment.insurance_requested);
  draft.requires_inspector = Boolean(shipment.requires_inspector);
  draft.notes = shipment.notes || "";
  return draft;
}

export default function OwnerShipmentWizard({
  onDone,
  onBlocked,
}: {
  onDone: (shipment: Shipment) => void;
  onBlocked: (message: string) => void;
}) {
  const params = useSearchParams();
  const repeat = params.get("repeat");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [created, setCreated] = useState<Shipment | null>(null);
  const weight = Number(draft.weight) || 0;
  const suggested = suggestVehicle(weight, draft.trailer_type);
  const cargoMatches = useMemo(
    () =>
      draft.cargo_type.trim().length < 1
        ? []
        : (cargoTypes as string[])
            .filter(
              (name) =>
                name !== "سایر" && name.includes(draft.cargo_type.trim()),
            )
            .slice(0, 8),
    [draft.cargo_type],
  );

  useEffect(() => {
    let alive = true;
    async function restore() {
      if (repeat && /^[1-9]\d{0,9}$/.test(repeat)) {
        try {
          const shipment = await api<Shipment>("shipments/" + repeat + "/");
          if (alive) setDraft(fromShipment(shipment));
        } catch {
          if (alive) setError("بار قبلی برای تکرار پیدا نشد.");
        }
      } else {
        const saved = localStorage.getItem("owner-shipment-draft");
        if (saved) {
          try {
            const parsed = JSON.parse(saved) as Partial<Draft>;
            if (alive) setDraft({ ...emptyDraft(), ...parsed, weight: restoreWeight(parsed.weight) });
          } catch {
            localStorage.removeItem("owner-shipment-draft");
          }
        }
      }
      if (alive) setReady(true);
    }
    void restore();
    return () => {
      alive = false;
    };
  }, [repeat]);
  useEffect(() => {
    if (!ready || repeat) return;
    localStorage.setItem("owner-shipment-draft", JSON.stringify(draft));
  }, [draft, ready, repeat]);

  function patch(partial: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }
  function changeWeight(value: string) {
    const weight = toAsciiDecimal(value.trim());
    if (weightEntry.test(weight)) patch({ weight });
  }
  function stepWeight(direction: -1 | 1) {
    const tenths = Math.round(weight * 10) + direction;
    if (tenths < 1 || tenths > maxWeightTenths) return;
    patch({ weight: (tenths / 10).toFixed(1) });
  }
  function placeProblem(side: "origin" | "destination") {
    const label = side === "origin" ? "مبدأ" : "مقصد";
    if (!draft[side].trim())
      return {
        field: "city",
        message: "شهر " + label + " را از فهرست انتخاب کنید.",
      };
    if (!draft[`${side}_lat`] || !draft[`${side}_lng`])
      return {
        field: "map",
        message: "نقطهٔ " + label + " را روی نقشه ثبت کنید.",
      };
    if (draft[side] === "تهران" && !draft[`${side}_zone`])
      return { field: "zone", message: "محدوده تهران را انتخاب کنید." };
    if (side === "origin" && !draft.origin_address.trim())
      return {
        field: "address",
        message: "نشانی دقیق بارگیری را بنویسید یا از نقشه پر کنید.",
      };
  }
  function problem(index: number) {
    if (index === 0) {
      if (!draft.title.trim() || !draft.cargo_type.trim())
        return "عنوان و نوع کالا را بنویسید.";
      if (draft.cargo_type.trim() === "سایر" && !draft.cargo_note.trim())
        return "برای کالای سایر، توضیح نوع کالا لازم است.";
      if (!(weight > 0)) return "وزن را به تن وارد کنید.";
    }
    if (index === 1 || index === 2)
      return (
        placeProblem(index === 1 ? "origin" : "destination")?.message || ""
      );
    if (index === 3) {
      if (!draft.recipient_name.trim() || !/^09\d{9}$/.test(toAsciiDigits(draft.recipient_phone)))
        return "نام و موبایل گیرنده را کامل کنید.";
      if (
        draft.recipient_national_id &&
        !nationalIdOk(draft.recipient_national_id)
      )
        return "کد ملی گیرنده معتبر نیست.";
      if (
        draft.recipient_postal_code &&
        !/^\d{10}$/.test(toAsciiDigits(draft.recipient_postal_code))
      )
        return "کد پستی گیرنده باید ۱۰ رقم باشد.";
    }
    if (index === 4 && !draft.pickup_date)
      return "تاریخ بارگیری را انتخاب کنید.";
    if (index === 5 && !draft.vehicle_type) return "نوع خودرو را انتخاب کنید.";
    if (index === 6) {
      const rial = Number(toAsciiDigits(draft.cargo_value_rial).replace(/\D/g, ""));
      const fare = Number(toAsciiDigits(draft.price).replace(/\D/g, ""));
      if (fare < 1000) return "کرایه پیشنهادی را به تومان وارد کنید.";
      if (rial < 100000000) return "ارزش کالا حداقل ۱۰۰٬۰۰۰٬۰۰۰ ریال است.";
    }
    return "";
  }
  function go(next: number) {
    const message = problem(step);
    if (next > step && message) {
      setError(message);
      return;
    }
    setError("");
    setStep(next);
  }
  async function submit() {
    for (let index = 0; index < steps.length - 1; index += 1) {
      const message = problem(index);
      if (message) {
        setStep(index);
        setError(message);
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      const rial = Number(toAsciiDigits(draft.cargo_value_rial).replace(/\D/g, ""));
      const shipment = await api<Shipment>("shipments/", "POST", {
        title: draft.title.trim(),
        cargo_type: draft.cargo_type.trim(),
        cargo_note: draft.cargo_note.trim(),
        packaging: draft.packaging.trim(),
        package_count: draft.package_count ? Number(toAsciiDigits(draft.package_count)) : null,
        weight: String(weight),
        length_m: draft.length_m || null,
        width_m: draft.width_m || null,
        height_m: draft.height_m || null,
        origin: draft.origin.trim(),
        destination: draft.destination.trim(),
        origin_address: draft.origin_address.trim(),
        destination_address: draft.destination_address.trim(),
        origin_zone: draft.origin_zone,
        destination_zone: draft.destination_zone,
        origin_lat: draft.origin_lat,
        origin_lng: draft.origin_lng,
        destination_lat: draft.destination_lat,
        destination_lng: draft.destination_lng,
        recipient_name: draft.recipient_name.trim(),
        recipient_phone: toAsciiDigits(draft.recipient_phone),
        recipient_national_id: toAsciiDigits(draft.recipient_national_id),
        recipient_postal_code: toAsciiDigits(draft.recipient_postal_code),
        pickup_date: draft.pickup_date,
        urgency: draft.urgency,
        pickup_window: draft.pickup_windows.join(","),
        loading_method: draft.loading_method,
        unloading_method: draft.unloading_method,
        vehicle_type: draft.vehicle_type,
        trailer_type: draft.trailer_type,
        price: Number(toAsciiDigits(draft.price).replace(/\D/g, "")),
        cargo_value: Math.floor(rial / 10),
        insurance_requested: draft.insurance_requested,
        requires_inspector: draft.requires_inspector,
        notes: draft.notes.trim(),
      });
      for (const photo of photos) {
        const data = new FormData();
        data.set("file", photo);
        await api("shipments/" + shipment.id + "/documents/", "POST", data);
      }
      localStorage.removeItem("owner-shipment-draft");
      setCreated(shipment);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <p className="muted">در حال آماده‌سازی فرم…</p>;
  if (created) {
    return (
      <section className="card form-card wizard-done">
        <span className="eyebrow">درخواست ثبت شد</span>
        <h1>{created.title}</h1>
        <p>
          کد پیگیری <bdi>{toPersianDigits(created.code ?? "")}</bdi>
        </p>
        <button className="btn" onClick={() => onDone(created)}>
          مشاهده بار
          <ArrowLeft size={17} />
        </button>
      </section>
    );
  }

  return (
    <div className="wizard">
      <ol className="wizard-steps">
        {steps.map((label, index) => (
          <li key={label} className={index === step ? "active" : ""}>
            <button type="button" onClick={() => go(index)}>
              {label}
            </button>
          </li>
        ))}
      </ol>
      {step === 0 && (
        <div className="form-grid">
          <label className="full">
            عنوان محموله *
            <LocalizedInput
              value={draft.title}
              maxLength={140}
              onValueChange={(inputValue) => patch({ title: inputValue })}
            />
          </label>
          <SuggestedInput
            className="full"
            label="نوع کالا"
            required
            value={draft.cargo_type}
            maxLength={80}
            options={[...cargoMatches, "سایر"]}
            onValueChange={(inputValue) => patch({ cargo_type: inputValue })}
          />
          {draft.cargo_type.trim() === "سایر" && (
            <label className="full">
              توضیح نوع کالا *
              <LocalizedInput
                value={draft.cargo_note}
                maxLength={200}
                onValueChange={(inputValue) => patch({ cargo_note: inputValue })}
              />
            </label>
          )}
          <label>
            بسته‌بندی
            <LocalizedInput
              value={draft.packaging}
              maxLength={80}
              onValueChange={(inputValue) => patch({ packaging: inputValue })}
            />
          </label>
          <label>
            تعداد بسته
            <LocalizedInput
              inputMode="numeric"
              value={draft.package_count}
              onValueChange={(inputValue) => patch({ package_count: inputValue })}
            />
          </label>
          <div className="shipment-weight">
            <label htmlFor="shipment-weight">وزن (تن) *</label>
            <div className="shipment-weight-controls">
              <button type="button" className="icon-btn" aria-label="کاهش وزن به اندازه یک‌دهم تن"
                disabled={weight <= 0.1} onClick={() => stepWeight(-1)}>
                <Minus size={18} aria-hidden="true" />
              </button>
              <LocalizedInput
                id="shipment-weight"
                inputMode="decimal"
                value={draft.weight}
                onValueChange={changeWeight}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                  event.preventDefault();
                  stepWeight(event.key === "ArrowUp" ? 1 : -1);
                }}
              />
              <button type="button" className="icon-btn" aria-label="افزایش وزن به اندازه یک‌دهم تن"
                disabled={weight >= maxWeightTenths / 10} onClick={() => stepWeight(1)}>
                <Plus size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
          <p className="muted">
            {weight
              ? Math.round(weight * 1000).toLocaleString("fa-IR") + " کیلوگرم"
              : "وزن هم به تن ذخیره می‌شود و هم به کیلوگرم نمایش داده می‌شود."}
            <button
              type="button"
              className="text-link"
              onClick={() => {
                const host = window as Window & {
                  webkitSpeechRecognition?: new () => {
                    lang: string;
                    start: () => void;
                    onresult: ((event: {
                      results: { 0: { 0: { transcript: string } } };
                    }) => void) | null;
                  };
                };
                const Recognition = host.webkitSpeechRecognition;
                if (!Recognition) {
                  setError("مرورگر شما گفتار را به متن تبدیل نمی‌کند.");
                  return;
                }
                const recognition = new Recognition();
                recognition.lang = "fa-IR";
                recognition.onresult = (event) => {
                  const heard = event.results[0][0].transcript;
                  const found = toAsciiDecimal(heard).match(/\d+(?:\.\d+)?/);
                  if (found) patch({ weight: restoreWeight(found[0]) });
                  else setError("وزنی در جمله شنیده نشد: " + heard);
                };
                recognition.start();
              }}
            >
              <Mic size={14} /> گفتن وزن
            </button>
          </p>
          {(["length_m", "width_m", "height_m"] as const).map((key) => (
            <label key={key}>
              {key === "length_m" ? "طول" : key === "width_m" ? "عرض" : "ارتفاع"}{" "}
              (متر)
              <LocalizedInput
                inputMode="decimal"
                value={draft[key]}
                onValueChange={(inputValue) => patch({ [key]: inputValue })}
              />
            </label>
          ))}
        </div>
      )}
      {step === 1 && (
        <PlaceFields
          issue={error ? placeProblem("origin") : undefined}
          label="مبدأ"
          city={draft.origin}
          zone={draft.origin_zone}
          address={draft.origin_address}
          lat={draft.origin_lat}
          lng={draft.origin_lng}
          addressRequired
          onChange={(place) =>
            patch({
              origin: place.city,
              origin_zone: place.zone,
              origin_address: place.address,
              origin_lat: place.lat,
              origin_lng: place.lng,
            })
          }
        />
      )}
      {step === 2 && (
        <PlaceFields
          issue={error ? placeProblem("destination") : undefined}
          label="مقصد"
          city={draft.destination}
          zone={draft.destination_zone}
          address={draft.destination_address}
          lat={draft.destination_lat}
          lng={draft.destination_lng}
          onChange={(place) =>
            patch({
              destination: place.city,
              destination_zone: place.zone,
              destination_address: place.address,
              destination_lat: place.lat,
              destination_lng: place.lng,
            })
          }
        />
      )}
      {step === 3 && (
        <div className="form-grid">
          <label>
            نام گیرنده *
            <LocalizedInput
              value={draft.recipient_name}
              maxLength={100}
              onValueChange={(inputValue) => patch({ recipient_name: inputValue })}
            />
          </label>
          <label>
            موبایل گیرنده *
            <LocalizedInput
              dir="ltr"
              value={draft.recipient_phone}
              onValueChange={(inputValue) => patch({ recipient_phone: inputValue })}
            />
          </label>
          <label>
            کد ملی گیرنده
            <LocalizedInput
              dir="ltr"
              maxLength={10}
              value={draft.recipient_national_id}
              onValueChange={(inputValue) => patch({ recipient_national_id: inputValue })}
            />
          </label>
          <label>
            کد پستی گیرنده
            <LocalizedInput
              dir="ltr"
              maxLength={10}
              value={draft.recipient_postal_code}
              onValueChange={(inputValue) => patch({ recipient_postal_code: inputValue })}
            />
          </label>
        </div>
      )}
      {step === 4 && (
        <div className="form-grid">
          <PersianDate
            key="pickup-date"
            name="pickup_date"
            label="تاریخ بارگیری"
            value={draft.pickup_date}
            required
            onChange={(value) => patch({ pickup_date: value })}
          />
          <label>
            فوریت
            <select
              value={draft.urgency}
              onChange={(event) => patch({ urgency: event.target.value })}
            >
              <option value="">انتخاب کنید</option>
              <option value="urgent">فوری</option>
              <option value="scheduled">با فرصت</option>
            </select>
          </label>
          <fieldset className="full">
            <legend>بازه‌های بارگیری</legend>
            {windows.map((item) => (
              <label key={item} className="check-line">
                <input
                  type="checkbox"
                  checked={draft.pickup_windows.includes(item)}
                  onChange={(event) =>
                    patch({
                      pickup_windows: event.target.checked
                        ? [...draft.pickup_windows, item]
                        : draft.pickup_windows.filter((value) => value !== item),
                    })
                  }
                />
                {pickupWindows[item]}
              </label>
            ))}
          </fieldset>
          <label>
            روش بارگیری
            <select
              value={draft.loading_method}
              onChange={(event) => patch({ loading_method: event.target.value })}
            >
              <option value="">انتخاب کنید</option>
              {Object.entries(handlingMethods).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            روش تخلیه
            <select
              value={draft.unloading_method}
              onChange={(event) =>
                patch({ unloading_method: event.target.value })
              }
            >
              <option value="">انتخاب کنید</option>
              {Object.entries(handlingMethods).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {step === 5 && (
        <div className="form-grid">
          <p className="info-note full">
            دسته‌های قدیمی خاور، تک و جفت در این سامانه کامیون هستند و بار سنگین
            تریلی است. پیشنهاد بر اساس وزن: {vehicles[suggested]}. اگر بار سرد
            است، نوع گاری یخچال‌دار را انتخاب کنید.
          </p>
          <label>
            نوع خودرو *
            <select
              value={draft.vehicle_type}
              onChange={(event) => patch({ vehicle_type: event.target.value })}
            >
              <option value="">انتخاب کنید</option>
              {Object.entries(vehicles).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => patch({ vehicle_type: suggested })}
          >
            استفاده از پیشنهاد
          </button>
          <label className="full">
            نوع گاری
            <select
              value={draft.trailer_type}
              onChange={(event) => patch({ trailer_type: event.target.value })}
            >
              <option value="">انتخاب کنید</option>
              {Object.keys(trailerTypes).map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {step === 6 && (
        <div className="form-grid">
          <label>
            کرایه پیشنهادی (تومان) *
            <LocalizedInput
              inputMode="numeric"
              value={draft.price}
              onValueChange={(inputValue) => patch({ price: inputValue })}
            />
          </label>
          <label>
            ارزش کالا (ریال) *
            <LocalizedInput
              inputMode="numeric"
              value={draft.cargo_value_rial}
              onValueChange={(inputValue) => patch({ cargo_value_rial: inputValue })}
            />
          </label>
          <p className="muted full">
            ارزش در سامانه به تومان ذخیره می‌شود. حداقل ۱۰۰ میلیون ریال است.
          </p>
          <label className="check-line">
            <input
              type="checkbox"
              checked={draft.insurance_requested}
              onChange={(event) =>
                patch({ insurance_requested: event.target.checked })
              }
            />
            بیمه بار می‌خواهم
          </label>
          <label className="check-line full">
            <input
              type="checkbox"
              checked={draft.requires_inspector}
              onChange={(event) =>
                patch({ requires_inspector: event.target.checked })
              }
            />
            این بار حساس است و متصدی باید در محل بارگیری حاضر شود
          </label>
        </div>
      )}
      {step === 7 && (
        <div className="form-grid">
          <label className="full">
            تصویر کالا (JPG یا PNG، حداکثر ۱۰ فایل)
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.pdf"
              multiple
              onChange={(event) =>
                setPhotos(Array.from(event.target.files || []).slice(0, 10))
              }
            />
          </label>
          {photos.length > 0 && (
            <ul className="full">
              {photos.map((file) => (
                <li key={file.name + file.size}>{file.name}</li>
              ))}
            </ul>
          )}
          <label className="full">
            توضیحات حمل
            <LocalizedTextarea
              rows={4}
              maxLength={2000}
              value={draft.notes}
              onValueChange={(inputValue) => patch({ notes: inputValue })}
            />
          </label>
        </div>
      )}
      {step === 8 && (
        <dl className="detail-grid">
          {[
            ["عنوان", draft.title],
            ["کالا", draft.cargo_type],
            ["مبدأ", draft.origin + (draft.origin_zone ? " · " + draft.origin_zone : "")],
            [
              "مقصد",
              draft.destination +
                (draft.destination_zone ? " · " + draft.destination_zone : ""),
            ],
            ["وزن", weight + " تن"],
            ["خودرو", vehicles[draft.vehicle_type] || ""],
            ["گاری", draft.trailer_type],
            ["بازه", draft.pickup_windows.map((item) => pickupWindows[item]).join("، ")],
          ]
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
      )}
      {error && step !== 1 && step !== 2 && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        {step > 0 && (
          <button type="button" className="secondary-btn" onClick={() => go(step - 1)}>
            <ArrowRight size={16} />
            مرحله قبل
          </button>
        )}
        {step < steps.length - 1 ? (
          <button type="button" className="btn" onClick={() => go(step + 1)}>
            مرحله بعد
            <ArrowLeft size={16} />
          </button>
        ) : (
          <button type="button" className="btn" disabled={busy} onClick={() => void submit()}>
            {busy ? "در حال ثبت…" : "ثبت درخواست حمل"}
          </button>
        )}
      </div>
    </div>
  );
}

function PlaceFields({
  issue,
  label,
  city,
  zone,
  address,
  lat,
  lng,
  addressRequired,
  onChange,
}: {
  issue?: { field: string; message: string };
  label: string;
  city: string;
  zone: string;
  address: string;
  lat: string;
  lng: string;
  addressRequired?: boolean;
  onChange: (place: {
    city: string;
    zone: string;
    address: string;
    lat: string;
    lng: string;
  }) => void;
}) {
  const [query, setQuery] = useState(city);
  const [province, setProvince] = useState("");
  const selected =
    cityRows.find(
      (item) => item.name === city && (!province || item.province === province),
    ) ?? (city ? { name: city, province: "" } : null);
  return (
    <div className="form-grid">
      <Autocomplete
        className="full"
        options={cityRows}
        value={selected}
        inputValue={query}
        getOptionKey={(item) => item.province + "-" + item.name}
        getOptionLabel={(item) => item.name}
        isOptionEqualToValue={(a, b) =>
          a.name === b.name && a.province === b.province
        }
        noOptionsText="شهری پیدا نشد."
        clearText="پاک کردن"
        openText="نمایش شهرها"
        closeText="بستن"
        filterOptions={(rows, { inputValue }) => {
          const text = inputValue.trim().replace(/ي/g, "ی").replace(/ك/g, "ک");
          if (!text) return rows.slice(0, 30);
          return [
            ...rows.filter((row) => row.name === text),
            ...rows.filter(
              (row) => row.name !== text && row.name.includes(text),
            ),
            ...rows.filter(
              (row) => !row.name.includes(text) && row.province.includes(text),
            ),
          ].slice(0, 30);
        }}
        renderOption={(props, item) => {
          const { key, ...rest } = props;
          return (
            <li key={key} {...rest}>
              {item.name} · {item.province}
            </li>
          );
        }}
        onInputChange={(_, value, reason) => {
          if (reason === "input" || reason === "clear") {
            setQuery(value);
            if (city)
              onChange({ city: "", zone: "", address, lat: "", lng: "" });
          }
        }}
        onChange={(_, item) => {
          const name = item?.name || "";
          setProvince(item?.province || "");
          setQuery(name);
          if (name !== city || item?.province !== selected?.province)
            onChange({ city: name, zone: "", address, lat: "", lng: "" });
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            required
            label={"شهر " + label}
            error={issue?.field === "city"}
            helperText={issue?.field === "city" && issue.message}
          />
        )}
      />
      {city.trim() === "تهران" && (
        <label className="full">
          محدوده تهران *
          <select
            value={zone}
            onChange={(event) =>
              onChange({ city, zone: event.target.value, address, lat, lng })
            }
          >
            <option value="">انتخاب کنید</option>
            {tehranZones.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          {issue?.field === "zone" && (
            <span className="error" role="alert">
              {issue.message}
            </span>
          )}
        </label>
      )}
      <label className="full">
        نشانی دقیق {label}
        {addressRequired ? " *" : " (اختیاری)"}
        <LocalizedTextarea
          rows={3}
          value={address}
          onValueChange={(inputValue) => onChange({ city, zone, address: inputValue, lat, lng })}
        />
      </label>
      {issue?.field === "address" && (
        <span className="full error" role="alert">
          {issue.message}
        </span>
      )}
      <div className="full">
        {issue?.field === "map" && (
          <p className="error" role="alert">
            {issue.message}
          </p>
        )}
        <LocationPicker
          key={label + city}
          lat={lat}
          lng={lng}
          focus={[city, selected?.province].filter(Boolean).join("، ")}
          placeholder={"جستجوی نشانی " + label}
          onPick={(nextLat, nextLng, found) =>
            onChange({
              city,
              zone,
              address: found || address,
              lat: nextLat.toFixed(6),
              lng: nextLng.toFixed(6),
            })
          }
        />
      </div>
    </div>
  );
}
