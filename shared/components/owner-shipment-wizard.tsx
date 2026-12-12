"use client";
import { LocalizedInput, LocalizedTextarea } from "@/components/input-normalizer";
import { toAsciiDecimal, toAsciiDigits, toPersianDigits } from "@/lib/digits";
import cargoTypes from "../data/cargo-types.json";
import dimensions from "../data/vehicle-dimensions.json";
import OwnerShipmentPlace, { findCity, pinWithinCity, tehranZones } from "./owner-shipment-place";
import ShipmentSearchSelect from "./shipment-search-select";
import PersianDate from "./persian-date";
import { SelectedUploadPreviews } from "./upload-preview";
import {
  api,
  ApiError,
  handlingMethods,
  pickupWindows,
  type Shipment,
  type User,
} from "@/lib/api";
import { TRACTOR_TYPES, TRAILER_TYPES } from "@/lib/vehicle-config";
import { useSearchParams } from "@/lib/navigation";
import { ArrowLeft, ArrowRight, Mic, Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";

const windows = Object.keys(pickupWindows);
const otherCargo = { id: "سایر", name: "سایر" };
const cargoOptions = [...new Set(cargoTypes)].filter((name) => name !== "سایر")
  .map((name) => ({ id: name, name })).concat(otherCargo);
const dimensionFields = { length_m: "طول", width_m: "عرض", height_m: "ارتفاع" } as const;
const tractorWeights = { khavar: 5, single_truck: 10, tandem_truck: 15, trailer: 27 };
type Tractor = keyof typeof TRAILER_TYPES;
type Capacity = { lengthCm: number | null; widthCm: number | null; heightCm: number | null };
const vehicleDimensions: Record<Tractor, { trailers: Record<string, Capacity> }> = dimensions.tractors;
const specialTrailers = new Set(["lowboy", "container", "blade_container", "bogie", "dump"]);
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
  weight: string;
  length_m: string;
  width_m: string;
  height_m: string;
  origin: string;
  origin_city_id: number | null;
  origin_province: string;
  origin_zone: string;
  origin_address: string;
  origin_lat: string;
  origin_lng: string;
  destination: string;
  destination_city_id: number | null;
  destination_province: string;
  destination_zone: string;
  destination_address: string;
  destination_lat: string;
  destination_lng: string;
  recipient_name: string;
  recipient_phone: string;
  recipient_national_id: string;
  recipient_postal_code: string;
  recipient_choice: "" | "yes" | "no";
  pickup_date: string;
  urgency: string;
  pickup_windows: string[];
  loading_method: string;
  unloading_method: string;
  tractor_type: Tractor | "";
  trailer_variants: string[];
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
  weight: "",
  length_m: "",
  width_m: "",
  height_m: "",
  origin: "",
  origin_city_id: null,
  origin_province: "",
  origin_zone: "",
  origin_address: "",
  origin_lat: "",
  origin_lng: "",
  destination: "",
  destination_city_id: null,
  destination_province: "",
  destination_zone: "",
  destination_address: "",
  destination_lat: "",
  destination_lng: "",
  recipient_name: "",
  recipient_phone: "",
  recipient_national_id: "",
  recipient_postal_code: "",
  recipient_choice: "",
  pickup_date: "",
  urgency: "",
  pickup_windows: [],
  loading_method: "",
  unloading_method: "",
  tractor_type: "",
  trailer_variants: [],
  price: "",
  cargo_value_rial: "",
  insurance_requested: false,
  requires_inspector: false,
  notes: "",
});
const weightEntry = /^\d{0,6}(?:\.\d?)?$/;
const maxWeightTenths = 400;

function restoreWeight(value?: string) {
  const weight = toAsciiDecimal(String(value ?? "").trim());
  if (weightEntry.test(weight)) return weight;
  if (!/^\d{1,6}\.\d{2,}$/.test(weight)) return "";
  const amount = Number(weight);
  const tenths = Math.max(amount > 0 ? 1 : 0, Math.round(amount * 10));
  return String(tenths / 10);
}

function validPostalCode(value: string) {
  return !value || (/^\d{10}$/.test(value) && !/[02]/.test(value.slice(0, 5))
    && value[4] !== "5" && !/^(\d)\1{3}/.test(value));
}

function fits(draft: Draft, capacity: Capacity) {
  return (capacity.lengthCm === null || Math.round(Number(draft.length_m) * 100) <= capacity.lengthCm)
    && (capacity.widthCm === null || Math.round(Number(draft.width_m) * 100) <= capacity.widthCm)
    && (capacity.heightCm === null || Math.round(Number(draft.height_m) * 100) <= capacity.heightCm);
}

function tractorFits(draft: Draft, tractor: Tractor) {
  const standard = Object.entries(vehicleDimensions[tractor].trailers)
    .filter(([kind]) => !specialTrailers.has(kind)).map(([, capacity]) => capacity);
  return Number(draft.weight) <= tractorWeights[tractor] && fits(draft, {
    lengthCm: Math.max(...standard.map((capacity) => capacity.lengthCm ?? 0)),
    widthCm: Math.max(...standard.map((capacity) => capacity.widthCm ?? 0)),
    heightCm: Math.max(...standard.map((capacity) => capacity.heightCm ?? 0)),
  });
}
function fromShipment(shipment: Shipment): Draft {
  const draft = emptyDraft();
  draft.title = shipment.title;
  const knownCargo = cargoOptions.some((item) => item.id === shipment.cargo_type);
  draft.cargo_type = knownCargo ? shipment.cargo_type : shipment.cargo_type ? "سایر" : "";
  draft.cargo_note = knownCargo ? shipment.cargo_note || "" : shipment.cargo_type || "";
  draft.weight = restoreWeight(shipment.weight);
  draft.length_m = shipment.length_m || "";
  draft.width_m = shipment.width_m || "";
  draft.height_m = shipment.height_m || "";
  draft.origin = shipment.origin;
  draft.origin_city_id = shipment.origin_city_id || null;
  draft.origin_province = shipment.origin_province || findCity(shipment.origin)?.province || "";
  draft.origin_zone = shipment.origin_zone || "";
  draft.origin_address = shipment.origin_address || "";
  draft.origin_lat = shipment.origin_lat || "";
  draft.origin_lng = shipment.origin_lng || "";
  draft.destination = shipment.destination;
  draft.destination_city_id = shipment.destination_city_id || null;
  draft.destination_province = shipment.destination_province || findCity(shipment.destination)?.province || "";
  draft.destination_zone = shipment.destination_zone || "";
  draft.destination_address = shipment.destination_address || "";
  draft.destination_lat = shipment.destination_lat || "";
  draft.destination_lng = shipment.destination_lng || "";
  draft.recipient_name = shipment.recipient_name;
  draft.recipient_phone = shipment.recipient_phone;
  draft.recipient_national_id = shipment.recipient_national_id || "";
  draft.recipient_postal_code = shipment.recipient_postal_code || "";
  draft.recipient_choice = "no";
  draft.pickup_date = shipment.pickup_date;
  draft.urgency = shipment.urgency || "";
  draft.pickup_windows = (shipment.pickup_window || "")
    .split(",")
    .filter((item) => windows.includes(item));
  draft.loading_method = shipment.loading_method || "";
  draft.unloading_method = shipment.unloading_method || "";
  if (shipment.tractor_type && Object.hasOwn(TRAILER_TYPES, shipment.tractor_type)) {
    draft.tractor_type = shipment.tractor_type as Tractor;
    draft.trailer_variants = shipment.trailer_variants || [];
  }
  draft.price = String(shipment.price || "");
  draft.cargo_value_rial = String((shipment.cargo_value || 0) * 10);
  draft.insurance_requested = Boolean(shipment.insurance_requested);
  draft.requires_inspector = Boolean(shipment.requires_inspector);
  draft.notes = shipment.notes || "";
  return draft;
}

export default function OwnerShipmentWizard({
  user,
  onDone,
  onBlocked,
}: {
  user: User;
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
  const trailerOptions = draft.tractor_type ? TRAILER_TYPES[draft.tractor_type] : [];
  const selectedCargo = cargoOptions.find((option) => option.id === draft.cargo_type) || null;
  const recipientPhone = toAsciiDigits(draft.recipient_phone);
  const recipientNationalId = toAsciiDigits(draft.recipient_national_id);
  const recipientPostalCode = toAsciiDigits(draft.recipient_postal_code);
  const badRecipientPhone = Boolean(recipientPhone && !/^09\d{9}$/.test(recipientPhone));
  const badRecipientNationalId = Boolean(recipientNationalId && !/^\d{10}$/.test(recipientNationalId));
  const badRecipientPostalCode = !validPostalCode(recipientPostalCode);
  const dimensionProblems = Object.entries(dimensionFields).map(([field, label]) => {
    const raw = draft[field as keyof typeof dimensionFields];
    return raw && (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw) || +raw < 0.01 || +raw > 20)
      ? label + " باید بین ۰٫۰۱ و ۲۰ متر باشد و حداکثر دو رقم اعشار داشته باشد."
      : "";
  });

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
            if (alive) {
              const restored = { ...emptyDraft(), ...parsed, weight: restoreWeight(parsed.weight) };
              restored.origin_province ||= findCity(restored.origin)?.province || "";
              restored.destination_province ||= findCity(restored.destination)?.province || "";
              if (!restored.recipient_choice && restored.recipient_name) restored.recipient_choice = "no";
              if (restored.cargo_type && !cargoOptions.some((item) => item.id === restored.cargo_type)) {
                restored.cargo_note = restored.cargo_type;
                restored.cargo_type = "سایر";
              }
              setDraft(restored);
            }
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
    if (tenths < 1 || (tenths > maxWeightTenths && direction > 0)) return;
    patch({ weight: (tenths / 10).toFixed(1) });
  }
  function chooseRecipient(choice: "yes" | "no") {
    if (choice === draft.recipient_choice) return;
    const self = choice === "yes";
    patch({
      recipient_choice: choice,
      recipient_name: self ? user.name || user.phone : "",
      recipient_phone: self ? user.phone : "",
      recipient_national_id: self ? user.national_id || "" : "",
      recipient_postal_code: self ? user.postal_code || "" : "",
    });
  }
  function placeFor(side: "origin" | "destination") {
    return {
      city: draft[side], cityId: draft[`${side}_city_id`], province: draft[`${side}_province`],
      zone: draft[`${side}_zone`],
      address: draft[`${side}_address`], lat: draft[`${side}_lat`], lng: draft[`${side}_lng`],
    };
  }
  function placeProblem(side: "origin" | "destination") {
    const label = side === "origin" ? "مبدأ" : "مقصد";
    const { city, cityId, province, zone, address, lat, lng } = placeFor(side);
    const selected = findCity(city, province, cityId);
    if (!selected)
      return {
        field: "city",
        message: "شهر " + label + " را از فهرست انتخاب کنید.",
      };
    if (city === "تهران" && !tehranZones.includes(zone))
      return { field: "zone", message: "محدوده تهران را انتخاب کنید." };
    if (side === "origin" && (!lat || !lng))
      return {
        field: "map",
        message: "نقطهٔ " + label + " را روی نقشه ثبت کنید.",
      };
    if (lat && lng && !pinWithinCity(Number(lat), Number(lng), selected))
      return { field: "map", message: `این نقطه داخل «${city}» نیست.` };
    if (side === "origin" && address.trim().length < 5)
      return {
        field: "address",
        message: "نشانی دقیق بارگیری را بنویسید یا از نقشه پر کنید.",
      };
  }
  function problem(index: number) {
    if (index === 0) {
      if (!draft.title.trim() || !selectedCargo)
        return "عنوان را بنویسید و نوع کالا را از فهرست انتخاب کنید.";
      if (draft.cargo_type === "سایر" && (draft.cargo_note.trim().length < 2 || draft.cargo_note.trim().length > 150))
        return "برای کالای سایر، توضیح ۲ تا ۱۵۰ نویسه‌ای وارد کنید.";
      if (!(weight > 0)) return "وزن را به تن وارد کنید.";
      if (weight > 40) return "وزن بار حداکثر ۴۰ تن است.";
      return dimensionProblems.find(Boolean) || "";
    }
    if (index === 1 || index === 2)
      return (
        placeProblem(index === 1 ? "origin" : "destination")?.message || ""
      );
    if (index === 3) {
      if (!draft.recipient_choice) return "مشخص کنید گیرندهٔ بار چه کسی است.";
      if (draft.recipient_name.trim().length < 2 || !recipientPhone || badRecipientPhone)
        return "نام و موبایل گیرنده را کامل کنید.";
      if (badRecipientNationalId)
        return "کد ملی گیرنده باید دقیقاً ۱۰ رقم باشد.";
      if (draft.recipient_choice === "no" && badRecipientPostalCode)
        return "کد پستی گیرنده معتبر نیست.";
    }
    if (index === 4 && !draft.pickup_date)
      return "تاریخ بارگیری را انتخاب کنید.";
    if (index === 5 && (!draft.tractor_type || !draft.trailer_variants.length))
      return "نوع کشنده و حداقل یک نوع گاری را انتخاب کنید.";
    if (index === 6) {
      const rial = Number(toAsciiDigits(draft.cargo_value_rial).replace(/\D/g, ""));
      const fare = Number(toAsciiDigits(draft.price).replace(/\D/g, ""));
      if (fare < 1000) return "کرایه پیشنهادی را به تومان وارد کنید.";
      if (rial < 100000000) return "ارزش کالا حداقل ۱۰۰٬۰۰۰٬۰۰۰ ریال است.";
    }
    return "";
  }
  function go(next: number) {
    for (let index = step; index < next; index += 1) {
      const message = problem(index);
      if (message) {
        setStep(index);
        setError(message);
        return;
      }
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
        cargo_note: draft.cargo_type === "سایر" ? draft.cargo_note.trim() : "",
        weight: String(weight),
        length_m: draft.length_m ? Number(draft.length_m) : null,
        width_m: draft.width_m ? Number(draft.width_m) : null,
        height_m: draft.height_m ? Number(draft.height_m) : null,
        origin: draft.origin.trim(),
        destination: draft.destination.trim(),
        origin_province: draft.origin_province,
        destination_province: draft.destination_province,
        origin_city_id: draft.origin_city_id || findCity(draft.origin, draft.origin_province)?.id,
        destination_city_id: draft.destination_city_id || findCity(draft.destination, draft.destination_province)?.id,
        origin_address: draft.origin_address.trim(),
        destination_address: draft.destination_address.trim(),
        origin_zone: draft.origin_zone,
        destination_zone: draft.destination_zone,
        origin_lat: draft.origin_lat,
        origin_lng: draft.origin_lng,
        destination_lat: draft.destination_lat,
        destination_lng: draft.destination_lng,
        recipient_name: draft.recipient_name.trim(),
        recipient_phone: recipientPhone,
        recipient_national_id: recipientNationalId,
        recipient_postal_code: recipientPostalCode,
        recipient_is_self: draft.recipient_choice === "yes",
        pickup_date: draft.pickup_date,
        urgency: draft.urgency,
        pickup_window: draft.pickup_windows.join(","),
        loading_method: draft.loading_method,
        unloading_method: draft.unloading_method,
        vehicle_type: draft.tractor_type === "trailer" ? "trailer" : "truck",
        tractor_type: draft.tractor_type,
        trailer_variants: draft.trailer_variants,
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
      if (reason instanceof ApiError && reason.code === "owner_documents_required") {
        onBlocked(reason.message);
      }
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
          <div className="full">
            <ShipmentSearchSelect options={cargoOptions} value={selectedCargo}
              onChange={(option) => patch({ cargo_type: option?.id || "" })}
              label="نوع کالا" placeholder="جستجو یا انتخاب نوع کالا"
              emptyMessage="نوع کالایی با این مشخصات یافت نشد" sticky={otherCargo} />
          </div>
          {draft.cargo_type === "سایر" && (
            <label className="full">
              توضیح نوع کالا *
              <LocalizedInput
                value={draft.cargo_note}
                maxLength={150}
                placeholder="نوع کالا را توضیح دهید"
                onValueChange={(inputValue) => patch({ cargo_note: inputValue })}
              />
            </label>
          )}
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
          <div className="shipment-weight-voice">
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
          </div>
          <fieldset className="shipment-dimensions full">
            <legend>ابعاد بار (اختیاری)</legend>
            {(Object.keys(dimensionFields) as (keyof typeof dimensionFields)[]).map((key, index) => (
              <label key={key}>
                {dimensionFields[key]} (متر)
                <LocalizedInput
                  inputMode="decimal"
                  value={draft[key]}
                  maxLength={12}
                  aria-invalid={Boolean(dimensionProblems[index])}
                  aria-describedby={dimensionProblems[index] ? "cargo-dimension-" + key : undefined}
                  onValueChange={(inputValue) => patch({ [key]: toAsciiDecimal(inputValue).trim() })}
                />
                {dimensionProblems[index] && (
                  <small id={"cargo-dimension-" + key} className="error">{dimensionProblems[index]}</small>
                )}
              </label>
            ))}
          </fieldset>
        </div>
      )}
      {([["origin", "مبدأ"], ["destination", "مقصد"]] as const).map(([side, label], index) => {
        if (step !== index + 1) return null;
        return (
          <OwnerShipmentPlace key={side}
            issue={error ? placeProblem(side) : undefined}
            label={label}
            place={placeFor(side)}
            addressRequired={side === "origin"}
            onChange={(changes) => {
              const place = { ...placeFor(side), ...changes };
              patch({
                [side]: place.city,
                [`${side}_city_id`]: place.cityId,
                [`${side}_province`]: place.province,
                [`${side}_zone`]: place.zone,
                [`${side}_address`]: place.address,
                [`${side}_lat`]: place.lat,
                [`${side}_lng`]: place.lng,
              });
            }}
          />
        );
      })}
      {step === 3 && (
        <div className="form-grid">
          <div className="full">
            <h2>گیرندهٔ بار</h2>
            <p className="muted">این بار برای خودتان است؟</p>
          </div>
          <div className="shipment-choices full">
            <button type="button" className="secondary-btn" aria-pressed={draft.recipient_choice === "yes"}
              onClick={() => chooseRecipient("yes")}>بله، بار برای خودم است</button>
            <button type="button" className="secondary-btn" aria-pressed={draft.recipient_choice === "no"}
              onClick={() => chooseRecipient("no")}>خیر، بار برای شخص دیگری است</button>
          </div>
          {draft.recipient_choice === "yes" && (
            <p className="info-note full">گیرنده همان حساب شماست ({draft.recipient_name}، <bdi>{draft.recipient_phone}</bdi>).</p>
          )}
          {draft.recipient_choice === "no" && (
            <div className="shipment-recipient-fields full">
              <label>
                نام و نام خانوادگی گیرنده *
                <LocalizedInput
                  value={draft.recipient_name}
                  maxLength={100}
                  placeholder="علی رضایی"
                  onValueChange={(inputValue) => patch({ recipient_name: inputValue })}
                />
              </label>
              <label>
                شماره تماس گیرنده *
                <LocalizedInput
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={11}
                  placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                  value={draft.recipient_phone}
                  aria-invalid={badRecipientPhone}
                  onValueChange={(inputValue) => patch({ recipient_phone: toAsciiDigits(inputValue).replace(/\D/g, "") })}
                />
                {badRecipientPhone && <small className="error">شماره موبایل معتبر نیست.</small>}
              </label>
              <label>
                کد ملی گیرنده (اختیاری)
                <LocalizedInput
                  dir="ltr"
                  maxLength={10}
                  inputMode="numeric"
                  value={draft.recipient_national_id}
                  aria-invalid={badRecipientNationalId}
                  onValueChange={(inputValue) => patch({ recipient_national_id: toAsciiDigits(inputValue).replace(/\D/g, "") })}
                />
                {badRecipientNationalId && <small className="error">کد ملی گیرنده باید دقیقاً ۱۰ رقم باشد.</small>}
              </label>
              <label>
                کد پستی گیرنده (اختیاری)
                <LocalizedInput
                  dir="ltr"
                  maxLength={10}
                  inputMode="numeric"
                  aria-invalid={badRecipientPostalCode}
                  value={draft.recipient_postal_code}
                  onValueChange={(inputValue) => patch({ recipient_postal_code: toAsciiDigits(inputValue).replace(/\D/g, "") })}
                />
                {badRecipientPostalCode && <small className="error">کد پستی گیرنده معتبر نیست.</small>}
              </label>
            </div>
          )}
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
          <fieldset className="shipment-choices full">
            <legend>نوع کشنده *</legend>
            {TRACTOR_TYPES.map(({ value, label }) => {
              const tractor = value as Tractor;
              const recommended = tractorFits(draft, tractor);
              return (
                <button key={tractor} type="button" className="secondary-btn"
                  aria-pressed={draft.tractor_type === tractor}
                  onClick={() => {
                    if (draft.tractor_type !== tractor) patch({ tractor_type: tractor, trailer_variants: [] });
                  }}>
                  {label}
                  <small>تا {toPersianDigits(String(tractorWeights[tractor]))} تن{recommended ? "" : " · خارج از ظرفیت معمول"}</small>
                </button>
              );
            })}
          </fieldset>
          {draft.tractor_type && (
            <fieldset className="shipment-choices full">
              <legend>نوع گاری *</legend>
              {trailerOptions.map(({ value, label }) => {
                const selected = draft.trailer_variants.includes(value);
                const capacity = vehicleDimensions[draft.tractor_type as Tractor].trailers[value];
                return (
                  <button key={value} type="button" className="secondary-btn" aria-pressed={selected}
                    onClick={() => setDraft((current) => ({
                      ...current,
                      trailer_variants: current.trailer_variants.includes(value)
                        ? current.trailer_variants.filter((item) => item !== value)
                        : [...current.trailer_variants, value],
                    }))}>
                    {label}
                    {capacity && !fits(draft, capacity) && <small>خارج از ابعاد معمول این گاری</small>}
                  </button>
                );
              })}
            </fieldset>
          )}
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
          <SelectedUploadPreviews files={photos} />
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
            ["خودرو", TRACTOR_TYPES.find((item) => item.value === draft.tractor_type)?.label || ""],
            ["گاری", trailerOptions.filter((option) => draft.trailer_variants.includes(option.value)).map((option) => option.label).join("، ")],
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
