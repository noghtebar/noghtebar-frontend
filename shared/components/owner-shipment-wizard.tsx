"use client";
import { LocalizedInput, LocalizedTextarea } from "@/components/input-normalizer";
import { toAsciiDecimal, toAsciiDigits, toPersianDigits } from "@/lib/digits";
import { inputRules } from "@/lib/input-validation";
import cargoTypes from "../data/cargo-types.json";
import { useVehicleCatalog, vehicleLimitLabel, type VehicleDimensions, type VehicleStandards } from "@/lib/vehicle-standards";
import OwnerShipmentPlace, { findCity, pinWithinCity, tehranZones, type PreviousShipmentCity, type SavedShipmentAddress } from "./owner-shipment-place";
import ShipmentSearchSelect from "./shipment-search-select";
import PickupCalendar from "./pickup-calendar";
import {
  DraftPhotoGallery, isImageName, PhotoActions, PhotoUploadPicker, SavedAttachment, type DraftPhoto,
} from "./upload-preview";
import {
  api,
  ApiError,
  number,
  pickupWindows,
  type Page,
  shipmentDimensionsLabel,
  shipmentEquipmentLabel,
  type Shipment,
  type User,
} from "@/lib/api";
import { formatJalali, tehranDate } from "@/lib/jalali-date";
import { formatPickupWindows, pickupWindowExpired } from "@/lib/pickup-window";
import { persianAmount } from "@/lib/persian-amount";
import { TrailerOptions } from "./trailer-options";
import { TRACTOR_TYPES, TRAILER_TYPES, selectableTrailers } from "@/lib/vehicle-config";
import { useSearchParams } from "@/lib/navigation";
import { ArrowLeft, ArrowRight, CalendarClock, FileText, MapPin, Minus, Package, Plus } from "lucide-react";
import { ShipmentVehicle } from "./shipment-vehicle";
import { useEffect, useRef, useState } from "react";
import ReviewField, { ReviewGroup } from "./review-field";
const windows = Object.keys(pickupWindows);
const draftPhotos = new Map<string, DraftPhoto[]>();

function combinedPickupWindows(selected: string[]) {
  const ranges: Array<[number, number]> = [];
  for (const window of windows.filter((value) => selected.includes(value))) {
    const [start, end] = window.split("-").map(Number);
    const previous = ranges.at(-1);
    if (previous?.[1] === start) previous[1] = end;
    else ranges.push([start, end]);
  }
  return ranges.map(([start, end]) => "از ساعت " + number(start) + " تا " + number(end)).join("، ");
}
const otherCargo = { id: "سایر", name: "سایر" };
const cargoOptions = [...new Set(cargoTypes)].filter((name) => name !== "سایر")
  .map((name) => ({ id: name, name })).concat(otherCargo);
const dimensionFields = [
  { key: "length_m", label: "طول", trafficLimit: 13.6 },
  { key: "width_m", label: "عرض", trafficLimit: 2.6 },
  { key: "height_m", label: "ارتفاع", trafficLimit: 3 },
] as const;
// Fallbacks from the Old Project vehicle catalog when registration has no dimension.
const tractorFallback = {
  khavar: { lengthCm: 650, widthCm: 220, heightCm: 300 },
  single_truck: { lengthCm: 620, widthCm: 250, heightCm: 300 },
  tandem_truck: { lengthCm: 750, widthCm: 250, heightCm: 300 },
  trailer: { lengthCm: 1360, widthCm: 260, heightCm: 300 },
};
type Tractor = keyof typeof TRAILER_TYPES;
type Capacity = VehicleDimensions;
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
  tractor_type: Tractor | "";
  trailer_variants: string[];
  cargo_value_rial: string;
  insurance_requested: boolean;
  requires_inspector: boolean;
  notes: string;
};
const blankRecipient = {
  recipient_name: "",
  recipient_phone: "",
  recipient_national_id: "",
  recipient_postal_code: "",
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
  ...blankRecipient,
  recipient_choice: "yes",
  pickup_date: "",
  urgency: "",
  pickup_windows: [],
  loading_method: "",
  tractor_type: "",
  trailer_variants: [],
  cargo_value_rial: "",
  insurance_requested: false,
  requires_inspector: false,
  notes: "",
});
const weightEntry = /^\d{0,6}(?:\.\d?)?$/;
const maxWeightTenths = 400;
const trafficWeightLimit = 27;

function restoreWeight(value?: string) {
  const weight = toAsciiDecimal(String(value ?? "").trim());
  if (weightEntry.test(weight)) return weight;
  if (!/^\d{1,6}\.\d{2,}$/.test(weight)) return "";
  const amount = Number(weight);
  const tenths = Math.max(amount > 0 ? 1 : 0, Math.round(amount * 10));
  return String(tenths / 10);
}

function fits(draft: Draft, capacity: Capacity) {
  return (capacity.lengthCm === null || Math.round(Number(draft.length_m) * 100) <= capacity.lengthCm)
    && (capacity.widthCm === null || Math.round(Number(draft.width_m) * 100) <= capacity.widthCm)
    && (capacity.heightCm === null || Math.round(Number(draft.height_m) * 100) <= capacity.heightCm);
}

function tractorCapacity(standards: VehicleStandards, tractor: Tractor): Capacity {
  const trailers = Object.entries(standards[tractor].trailers);
  const standard = trailers
    .filter(([kind]) => !specialTrailers.has(kind)).map(([, capacity]) => capacity);
  const capacities = standard.length ? standard : trailers.map(([, capacity]) => capacity);
  const max = (key: keyof Capacity) =>
    capacities.reduce<number | null>((limit, capacity) => {
      const value = capacity[key];
      return value === null ? limit : Math.max(limit ?? value, value);
    }, null) ?? tractorFallback[tractor][key];
  return { lengthCm: max("lengthCm"), widthCm: max("widthCm"), heightCm: max("heightCm") };
}

type RecipientAccount = Pick<User, "name" | "phone" | "national_id">;

function previousRecipient(shipment: Shipment, owner: RecipientAccount): Draft["recipient_choice"] {
  if (typeof shipment.recipient_is_self === "boolean") {
    return shipment.recipient_is_self ? "yes" : "no";
  }
  const phone = toAsciiDigits(shipment.recipient_phone || "");
  const accountPhone = toAsciiDigits(owner.phone || "");
  const id = toAsciiDigits(shipment.recipient_national_id || "");
  const accountId = toAsciiDigits(owner.national_id || "");
  const knownPhones = inputRules.mobile.accepts(phone) && inputRules.mobile.accepts(accountPhone);
  const knownIds = inputRules.nationalId.accepts(id) && inputRules.nationalId.accepts(accountId);
  if (knownIds && knownPhones && (id === accountId) !== (phone === accountPhone)) return "";
  if (knownIds) return id === accountId ? "yes" : "no";
  if (!knownPhones) return "";
  if (phone !== accountPhone) return "no";
  const name = shipment.recipient_name?.trim().replace(/\s+/g, " ");
  const accountName = owner.name?.trim().replace(/\s+/g, " ");
  return name && name === accountName ? "yes" : "";
}

function fromShipment(shipment: Shipment, owner: RecipientAccount): Draft {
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
  draft.recipient_choice = previousRecipient(shipment, owner);
  if (draft.recipient_choice !== "yes") {
    draft.recipient_name = shipment.recipient_name || "";
    draft.recipient_phone = shipment.recipient_phone || "";
    draft.recipient_national_id = shipment.recipient_national_id || "";
    draft.recipient_postal_code = shipment.recipient_postal_code || "";
  }
  if (shipment.pickup_date >= tehranDate(new Date()).format("YYYY-MM-DD")) {
    draft.pickup_date = shipment.pickup_date;
  }
  draft.urgency = shipment.urgency || "";
  draft.pickup_windows = (shipment.pickup_window || "")
    .split(",")
    .filter((item) => windows.includes(item));
  draft.loading_method = shipment.loading_method || "";
  if (shipment.tractor_type && Object.hasOwn(TRAILER_TYPES, shipment.tractor_type)) {
    draft.tractor_type = shipment.tractor_type as Tractor;
    draft.trailer_variants = shipment.trailer_variants || [];
  }
  draft.cargo_value_rial = String((shipment.cargo_value || 0) * 10);
  draft.insurance_requested = Boolean(shipment.insurance_requested);
  draft.requires_inspector = Boolean(shipment.requires_inspector);
  draft.notes = shipment.notes || "";
  return draft;
}

export default function OwnerShipmentWizard({
  owner: { id, name, phone, national_id },
  onDone,
  onBlocked,
}: {
  owner: RecipientAccount & Pick<User, "id">;
  onDone: (shipment: Shipment) => void;
  onBlocked: (message: string) => void;
}) {
  const params = useSearchParams();
  const repeat = params.get("repeat");
  const edit = params.get("edit");
  const sourceId = edit || repeat;
  const draftKey = "owner-shipment-draft:" + id + ":" + (edit ? "edit:" + edit : repeat ? "repeat:" + repeat : "new");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [editingFromReview, setEditingFromReview] = useState(false);
  const activeStepButton = useRef<HTMLButtonElement>(null);
  const scheduleFields = useRef<HTMLFieldSetElement>(null);
  const focusWindows = useRef(false);
  const focusStep = useRef(false);
  const [clock, setClock] = useState(() => new Date());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<DraftPhoto[]>(() => draftPhotos.get(draftKey) ?? []);
  const [savedPhotos, setSavedPhotos] = useState<Shipment["documents"]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [created, setCreated] = useState<Shipment | null>(null);
  const { standards, registration } = useVehicleCatalog();
  const [book, setBook] = useState<SavedShipmentAddress[]>([]);
  const [recentPlaces, setRecentPlaces] = useState<Partial<Record<"origin" | "destination", PreviousShipmentCity[]>>>({});
  useEffect(() => {
    const controller = new AbortController();
    async function readAddresses() {
      const items: SavedShipmentAddress[] = [];
      for (let page = 1; ; page++) {
        const result = await api<Page<SavedShipmentAddress>>("addresses/?page=" + page, "GET", undefined, controller.signal);
        items.push(...result.results);
        if (!result.next) break;
      }
      if (!controller.signal.aborted) setBook(items);
    }
    void readAddresses().catch(() => undefined);
    void api<Record<"origin" | "destination", PreviousShipmentCity[]>>("shipments/recent-places/", "GET", undefined, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setRecentPlaces(result); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [id]);
  const weight = Number(draft.weight) || 0;
  const hasOversizeWeight = weight > trafficWeightLimit;
  const tractorOptions = registration?.tractors ?? TRACTOR_TYPES;
  const vehiclesByCapacity = tractorOptions
    .map(({ value, label }) => ({ value, label, capacity: standards[value as Tractor]?.capacityTons ?? 0 }))
    .sort((a, b) => a.capacity - b.capacity);
  const suggestedTractor = weight > 0
    ? vehiclesByCapacity.find(({ capacity }) => weight <= capacity) ?? vehiclesByCapacity.at(-1)
    : undefined;
  const cargoValueInTomans = draft.cargo_value_rial
    ? persianAmount(Math.floor(Number(toAsciiDigits(draft.cargo_value_rial).replace(/[,٬\s]/g, "")) / 10))
    : "";
  const selectedCargo = cargoOptions.find((option) => option.id === draft.cargo_type) || null;
  const recipientPhone = toAsciiDigits(draft.recipient_phone);
  const recipientNationalId = toAsciiDigits(draft.recipient_national_id);
  const recipientPostalCode = toAsciiDigits(draft.recipient_postal_code);
  const badRecipientPhone = Boolean(recipientPhone && !inputRules.mobile.accepts(recipientPhone));
  const badRecipientNationalId = Boolean(recipientNationalId && !inputRules.nationalId.accepts(recipientNationalId));
  const badRecipientPostalCode = Boolean(recipientPostalCode && !inputRules.postalCode.accepts(recipientPostalCode));
  const dimensions = dimensionFields.map(({ key, label, trafficLimit }) => {
    const raw = draft[key];
    const meters = Number(raw);
    const problem = raw && (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw) || meters < 0.01)
      ? label + " باید حداقل ۰٫۰۱ متر باشد و حداکثر دو رقم اعشار داشته باشد."
      : "";
    return { key, label, problem, overTrafficLimit: Number.isFinite(meters) && meters > trafficLimit };
  });
  const hasOversizeDimensions = dimensions.some(({ overTrafficLimit }) => overTrafficLimit);

  useEffect(() => {
    let alive = true;
    async function restore() {
      try {
        const saved = sessionStorage.getItem(draftKey);
        const shipment = sourceId && /^[1-9]\d{0,9}$/.test(sourceId) && (edit || !saved)
          ? await api<Shipment>("shipments/" + sourceId + "/")
          : null;
        if (!alive) return;
        if (edit) setSavedPhotos((shipment?.documents ?? []).filter((doc) => doc.is_image ?? isImageName(doc.name)));
        if (saved) {
          const { draft: values, step: previousStep } = JSON.parse(saved) as { draft: Draft; step: number };
          setDraft({ ...emptyDraft(), ...values, weight: restoreWeight(values.weight),
            trailer_variants: (values.trailer_variants ?? []).filter((value) =>
              edit || selectableTrailers(values.tractor_type).some((option) => option.value === value)),
          });
          if (Number.isInteger(previousStep) && previousStep >= 0 && previousStep < steps.length) {
            setStep(previousStep);
          }
        } else if (shipment) {
          const restored = fromShipment(shipment, { name, phone, national_id });
          if (!edit) restored.trailer_variants = restored.trailer_variants.filter((value) =>
            selectableTrailers(restored.tractor_type).some((option) => option.value === value));
          setDraft(restored);
        }
      } catch {
        if (alive && sourceId) setError("درخواست حمل پیدا نشد.");
      }
      if (alive) setReady(true);
    }
    void restore();
    return () => {
      alive = false;
    };
  }, [draftKey, edit, sourceId, name, phone, national_id]);
  useEffect(() => {
    if (!ready || created) return;
    sessionStorage.setItem(draftKey, JSON.stringify({ draft, step }));
  }, [draft, draftKey, ready, step, created]);

  useEffect(() => {
    if (!focusStep.current) return;
    focusStep.current = false;
    const target = focusWindows.current ? scheduleFields.current?.querySelector<HTMLButtonElement>("button:not(:disabled)") : null;
    focusWindows.current = false;
    (target ?? activeStepButton.current)?.focus();
  }, [step]);

  useEffect(() => {
    if (step !== 4) return;
    const update = () => setClock(new Date());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    if (step !== 4) return;
    setDraft(current => {
      const remaining = current.pickup_windows.filter(window => !pickupWindowExpired(current.pickup_date, window, clock));
      return remaining.length === current.pickup_windows.length ? current : { ...current, pickup_windows: remaining };
    });
  }, [clock, step]);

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
    patch(choice === "yes" ? { recipient_choice: choice, ...blankRecipient } : { recipient_choice: choice });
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
      return dimensions.find(({ problem }) => problem)?.problem || "";
    }
    if (index === 1 || index === 2)
      return (
        placeProblem(index === 1 ? "origin" : "destination")?.message || ""
      );
    if (index === 3 && draft.recipient_choice === "yes") return "";
    if (index === 3) {
      if (!draft.recipient_choice) return "مشخص کنید گیرندهٔ بار چه کسی است.";
      if (draft.recipient_name.trim().length < 2 || !recipientPhone || badRecipientPhone)
        return "نام و موبایل گیرنده را کامل کنید.";
      if (draft.recipient_choice === "no" && badRecipientNationalId)
        return inputRules.nationalId.message;
      if (draft.recipient_choice === "no" && badRecipientPostalCode)
        return inputRules.postalCode.message;
    }
    if (index === 4) {
      if (!draft.pickup_date) return "تاریخ بارگیری را انتخاب کنید.";
      if (draft.pickup_date < tehranDate(new Date()).format("YYYY-MM-DD")) return "تاریخ بارگیری گذشته است.";
      if (draft.pickup_windows.some(window => pickupWindowExpired(draft.pickup_date, window, new Date())))
        return "یکی از بازه‌های بارگیری پایان یافته است. بازهٔ دیگری انتخاب کنید.";
    }
    if (index === 5 && (!draft.tractor_type || !draft.trailer_variants.length))
      return "نوع کشنده و حداقل یک نوع گاری را انتخاب کنید.";
    if (index === 6) {
      const rial = Number(toAsciiDigits(draft.cargo_value_rial).replace(/[,٬\s]/g, ""));
      if (!Number.isSafeInteger(rial) || rial < 100000000) return "ارزش کالا حداقل ۱۰۰٬۰۰۰٬۰۰۰ ریال است.";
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
    if (next === steps.length - 1) setEditingFromReview(false);
  }
  function updatePhotos(next: DraftPhoto[]) {
    if (next.length) draftPhotos.set(draftKey, next);
    else draftPhotos.delete(draftKey);
    setPhotos(next);
  }

  async function savePhoto(file: File, photoId?: number) {
    const body = new FormData();
    body.set("file", file);
    setUploadingPhotos(true);
    try {
      const saved = await api<Shipment["documents"][number]>(
        photoId === undefined ? "shipments/" + edit + "/documents/" : "documents/" + photoId + "/photo/",
        photoId === undefined ? "POST" : "PATCH",
        body,
      );
      setSavedPhotos((current) => photoId === undefined
        ? [...current, saved]
        : current.map((photo) => photo.id === photoId ? saved : photo));
    } finally {
      setUploadingPhotos(false);
    }
  }

  async function removePhoto(photoId: number) {
    if (!window.confirm("این تصویر از محموله حذف شود؟")) return;
    setUploadingPhotos(true);
    setError("");
    try {
      await api("documents/" + photoId + "/photo/", "DELETE");
      setSavedPhotos((current) => current.filter((photo) => photo.id !== photoId));
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setUploadingPhotos(false);
    }
  }


  function editReviewStep(index: number, label: string) {
    focusWindows.current = label === "بازه بارگیری";
    focusStep.current = true;
    setEditingFromReview(true);
    go(index);
  }

  async function submit() {
    if (uploadingPhotos) return;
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
      const rial = Number(toAsciiDigits(draft.cargo_value_rial).replace(/[,٬\s]/g, ""));
      const shipment = await api<Shipment>(edit ? "shipments/" + edit + "/" : "shipments/", edit ? "PATCH" : "POST", {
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
        ...(draft.recipient_choice === "yes"
          ? { recipient_is_self: true }
          : {
              recipient_is_self: false,
              recipient_name: draft.recipient_name.trim(),
              recipient_phone: recipientPhone,
              recipient_national_id: recipientNationalId,
              recipient_postal_code: recipientPostalCode,
            }),
        pickup_date: draft.pickup_date,
        urgency: draft.urgency,
        pickup_window: draft.pickup_windows.join(","),

        vehicle_type: draft.tractor_type === "trailer" ? "trailer" : "truck",
        tractor_type: draft.tractor_type,
        trailer_variants: draft.trailer_variants,
        cargo_value: Math.floor(rial / 10),

        requires_inspector: draft.requires_inspector,
        notes: draft.notes.trim(),
        photo_tokens: photos.map(({ id }) => id),
      });
      sessionStorage.removeItem(draftKey);
      draftPhotos.delete(draftKey);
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
        <span className="eyebrow">{edit ? "تغییرات ذخیره شد" : "درخواست ثبت شد"}</span>
        <h1>{created.title}</h1>
        {error && <p className="error" role="alert">بارگذاری تصویر انجام نشد. {error}</p>}
        <p>
          کد پیگیری <bdi>{toPersianDigits(created.code ?? "")}</bdi>
        </p>
        <button className="btn" disabled={busy || uploadingPhotos} onClick={() => onDone(created)}>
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
            <button
              type="button"
              ref={index === step ? activeStepButton : undefined}
              aria-current={index === step ? "step" : undefined}
              disabled={busy}
              onClick={() => go(index)}
            >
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
                data-traffic-warning={hasOversizeWeight || undefined}
                aria-describedby={hasOversizeWeight ? "cargo-weight-traffic-warning" : undefined}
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
            <p id="cargo-weight-traffic-warning" role="status" className={hasOversizeWeight ? "shipment-traffic-warning" : "sr-only"}>
              {hasOversizeWeight ? "بار شما با این وزن بار ترافیکی محسوب می‌شود." : ""}
            </p>
          </div>
          <div role="status" aria-label="پیشنهاد خودرو بر اساس وزن"
            className={weight > 0 ? "shipment-vehicle-suggestion" : "sr-only"}>
            {suggestedTractor && <ShipmentVehicle model={suggestedTractor.value} label={suggestedTractor.label} />}
          </div>
          <fieldset className="shipment-dimensions full">
            <legend>ابعاد بار (اختیاری)</legend>
            {dimensions.map(({ key, label, problem, overTrafficLimit }) => (
              <label key={key}>
                {label} (متر)
                <LocalizedInput
                  inputMode="decimal"
                  value={draft[key]}
                  maxLength={12}
                  aria-invalid={Boolean(problem)}
                  aria-describedby={overTrafficLimit ? "cargo-traffic-warning" : undefined}
                  data-traffic-warning={overTrafficLimit || undefined}
                  onValueChange={(inputValue) => patch({ [key]: toAsciiDecimal(inputValue).trim() })}
                />
              </label>
            ))}
            <p id="cargo-traffic-warning" role="status" className={hasOversizeDimensions ? "shipment-traffic-warning" : "sr-only"}>
              {hasOversizeDimensions ? "بار شما با این ابعاد بار ترافیکی محسوب می‌شود." : ""}
            </p>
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
            addresses={book}
            recentCities={recentPlaces[side]}
            onSavedAddress={side === "destination" ? (address) => setDraft((current) => ({
              ...current, ...blankRecipient, recipient_choice: "no",
              recipient_name: address.recipient_name, recipient_phone: address.phone,
            })) : undefined}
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
          {draft.recipient_choice === "no" && (
            <div className="shipment-recipient-fields full">
              <label>
                نام و نام خانوادگی گیرنده *
                <LocalizedInput
                  name="recipient_name"
                  value={draft.recipient_name}
                  maxLength={100}
                  placeholder="علی رضایی"
                  onValueChange={(inputValue) => patch({ recipient_name: inputValue })}
                />
              </label>
              <label>
                شماره تماس گیرنده *
                <LocalizedInput
                  rule="mobile"
                  inputMode="numeric"
                  placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                  value={draft.recipient_phone}
                  aria-invalid={badRecipientPhone}
                  onValueChange={(recipient_phone) => patch({ recipient_phone })}
                />
                {badRecipientPhone && <small className="error">{inputRules.mobile.message}</small>}
              </label>
              <label>
                کد ملی گیرنده (اختیاری)
                <LocalizedInput
                  rule="nationalId"
                  value={draft.recipient_national_id}
                  aria-invalid={badRecipientNationalId}
                  onValueChange={(recipient_national_id) => patch({ recipient_national_id })}
                />
                {badRecipientNationalId && <small className="error">{inputRules.nationalId.message}</small>}
              </label>
              <label>
                کد پستی گیرنده (اختیاری)
                <LocalizedInput
                  rule="postalCode"
                  aria-invalid={badRecipientPostalCode}
                  value={draft.recipient_postal_code}
                  onValueChange={(recipient_postal_code) => patch({ recipient_postal_code })}
                />
                {badRecipientPostalCode && <small className="error">{inputRules.postalCode.message}</small>}
              </label>
            </div>
          )}
        </div>
      )}
      {step === 4 && (
        <div className="shipment-schedule">
          <p className="muted">تاریخ و بازه‌های زمانی را بر اساس زمان آماده‌بودن بار انتخاب کنید.</p>
          <PickupCalendar
            value={draft.pickup_date}
            onChange={(value) => patch({
              pickup_date: value,
              pickup_windows: draft.pickup_windows.filter(window => !pickupWindowExpired(value, window, new Date())),
            })}
          />
          <fieldset className="shipment-schedule-options" ref={scheduleFields}>
            <legend>بازه‌های بارگیری</legend>
            <div>
              {windows.map((item) => (
                <button key={item} type="button" className="secondary-btn"
                  aria-pressed={draft.pickup_windows.includes(item)}
                  disabled={pickupWindowExpired(draft.pickup_date, item, clock)}
                  onClick={() => patch({
                    pickup_windows: windows.filter((value) =>
                      value === item ? !draft.pickup_windows.includes(value) : draft.pickup_windows.includes(value),
                    ),
                  })}>
                  {pickupWindows[item]}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="shipment-schedule-options">
            <legend>فوریت</legend>
            <div>
              {([["urgent", "فوری"], ["scheduled", "با فرصت"]] as const).map(([value, label]) => (
                <button key={value} type="button" className="secondary-btn"
                  aria-pressed={draft.urgency === value}
                  onClick={() => patch({ urgency: draft.urgency === value ? "" : value })}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      )}
      {step === 5 && (
        <div className="form-grid">
          <fieldset className="shipment-choices full">
            <legend>نوع کشنده *</legend>
            {tractorOptions.map(({ value, label }) => {
              const tractor = value as Tractor;
              const capacity = tractorCapacity(standards, tractor);
              const recommended = weight <= standards[tractor].capacityTons && fits(draft, capacity);
              return (
                <button key={tractor} type="button" className="secondary-btn"
                  data-mismatch={!recommended || undefined}
                  aria-pressed={draft.tractor_type === tractor}
                  onClick={() => {
                    if (draft.tractor_type !== tractor) patch({ tractor_type: tractor, trailer_variants: [] });
                  }}>
                  {label}
                  <small>{vehicleLimitLabel(standards[tractor].capacityTons, capacity)}</small>
                  {!recommended && <small>خارج از ظرفیت معمول</small>}
                </button>
              );
            })}
          </fieldset>
          {draft.tractor_type && (
            <fieldset className="shipment-choices full">
              <legend>نوع گاری *</legend>
              <TrailerOptions tractor={draft.tractor_type} selected={draft.trailer_variants} registration={registration}
                onSelect={(value) => setDraft((current) => ({
                  ...current,
                  trailer_variants: current.trailer_variants.includes(value)
                    ? current.trailer_variants.filter((item) => item !== value)
                    : [...current.trailer_variants, value],
                }))}
                fits={(value) => {
                  const tractor = draft.tractor_type as Tractor;
                  const capacity = standards[tractor].trailers[value] ?? tractorCapacity(standards, tractor);
                  return weight <= standards[tractor].capacityTons && fits(draft, capacity);
                }}
              />
            </fieldset>
          )}
        </div>
      )}
      {step === 6 && (
        <div className="form-grid">
          <p className="muted full">ارزش کالا را به ریال وارد کنید.</p>
          <div className="shipment-cargo-value full">
            <label>
              ارزش کالا (ریال) *
              <LocalizedInput
                id="shipment-cargo-value"
                type="number"
                groupAmount
                value={draft.cargo_value_rial}
                onValueChange={(inputValue) => patch({ cargo_value_rial: inputValue })}
              />
            </label>
            <output htmlFor="shipment-cargo-value" className="shipment-cargo-value-note" aria-live="polite">
              {cargoValueInTomans && (
                <>معادل ارزش کالا <strong>{cargoValueInTomans} تومان</strong></>
              )}
            </output>
          </div>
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
          {edit ? (
            <div className="full">
              <PhotoUploadPicker disabled={busy || uploadingPhotos} onUpload={savePhoto}>
                افزودن تصویر کالا
              </PhotoUploadPicker>
              <div className="photo-gallery">
                {savedPhotos.map((photo) => (
                  <div className="photo-gallery-item" key={photo.id}>
                    <SavedAttachment {...photo} image />
                    {photo.uploaded_by === id && (
                      <PhotoActions name={photo.name} disabled={busy || uploadingPhotos}
                        onReplace={(file) => savePhoto(file, photo.id)}
                        onRemove={() => void removePhoto(photo.id)} />
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <DraftPhotoGallery purpose="shipment" photos={photos} disabled={busy}
              label="افزودن تصاویر کالا" onChange={updatePhotos} onBusy={setUploadingPhotos} />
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
      {step === steps.length - 1 && (
        <section className="review-summary" aria-labelledby="shipment-review-heading">
          <h2 id="shipment-review-heading">بازبینی درخواست حمل</h2>
          <div className="review-groups">
            {([
              {
                title: "مشخصات کالا", icon: Package, fields: [
                  ["عنوان", draft.title, 0],
                  ["نوع کالا", draft.cargo_type === "سایر" && draft.cargo_note.trim()
                    ? "سایر (" + draft.cargo_note.trim() + ")"
                    : draft.cargo_type, 0],
                  ["وزن", number(weight) + " تن", 0],
                  ["ابعاد", shipmentDimensionsLabel(draft), 0],
                ],
              },
              {
                title: "مسیر و گیرنده", icon: MapPin, fields: [
                  ["مبدأ", [draft.origin, draft.origin_zone, draft.origin_address].filter(Boolean).join(" · "), 1],
                  ["مقصد", [draft.destination, draft.destination_zone, draft.destination_address].filter(Boolean).join(" · "), 2],
                  ["گیرنده بار", draft.recipient_choice === "yes" ? name || "صاحب بار" : draft.recipient_name, 3],
                ],
              },
              {
                title: "زمان بارگیری و خودرو", icon: CalendarClock, fields: [
                  ["تاریخ بارگیری", formatJalali(draft.pickup_date), 4],
                  ["بازه بارگیری", formatPickupWindows(draft.pickup_windows), 4],
                  ["خودرو", shipmentEquipmentLabel({
                    tractor_type: draft.tractor_type,
                    vehicle_type: "",
                    trailer_variants: draft.trailer_variants,
                    trailer_type: "",
                  }), 5],
                ],
              },
              {
                title: "ارزش و پیوست‌ها", icon: FileText, fields: [
                  ["ارزش کالا", number(draft.cargo_value_rial.replace(/[,٬\s]/g, "")) + " ریال", 6],
                  ["تصویر کالا", photos.length + savedPhotos.length ? number(photos.length + savedPhotos.length) + " فایل" : "", 7],
                  ["توضیحات حمل", draft.notes, 7],
                ],
              },
            ] as const).map(({ title, icon, fields }) => (
              <ReviewGroup key={title} title={title} icon={icon}>
                {fields.map(([label, value, targetStep]) => (
                  <ReviewField key={label} label={label} value={value || "—"} disabled={busy}
                    onEdit={() => editReviewStep(targetStep, label)} />
                ))}
              </ReviewGroup>
            ))}
          </div>
        </section>
      )}
      {error && step !== 1 && step !== 2 && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions shipment-step-actions">
        {step > 0 && (
          <button type="button" className="secondary-btn shipment-step-previous" disabled={busy} onClick={() => go(step - 1)}>
            <ArrowRight size={16} aria-hidden="true" />
            مرحله قبل
          </button>
        )}
        {step < steps.length - 1 ? (
          <button type="button" className="btn" onClick={() => {
            if (editingFromReview) focusStep.current = true;
            go(editingFromReview ? steps.length - 1 : step + 1);
          }}>
            {editingFromReview ? "بازگشت به بازبینی" : "مرحله بعد"}
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="btn" disabled={busy || uploadingPhotos} onClick={() => void submit()}>
            {busy ? "در حال ثبت…" : edit ? "ذخیرهٔ تغییرات" : "ثبت درخواست حمل"}
          </button>
        )}
      </div>
    </div>
  );
}
