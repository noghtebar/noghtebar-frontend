"use client";

import { TrailerOptions } from "../trailer-options";
import { toAsciiDecimal, toPersianDigits } from "@/lib/digits";
import { number } from "@/lib/api";
import { capacityTenths, useVehicleCatalog, vehicleLimitLabel } from "@/lib/vehicle-standards";
import { inputRules, matchVehiclePlate } from "@/lib/input-validation";
import { LocalizedInput } from "@/components/input-normalizer";
import ReviewField from "../review-field";
import { useEffect, useRef, useState } from "react";
import IranPlate, { PlatePreview } from "./iran-plate";
import {
  TRACTOR_TYPES,
  describeVehicle,
  getVehicleFields,
} from "@/lib/vehicle-config";

type VehicleDraft = {
  tractor: string;
  trailer: string;
  plate: string;
  smart: string;
  capacityInput: string | null;
  specs: Record<string, string>;
};

function coarseKind(tractor: string, trailer: string) {
  if (trailer === "refrigerated") return "refrigerated";
  if (tractor === "trailer") return "trailer";
  return "truck";
}

function capacityOf(standard: number, specs: Record<string, string>) {
  const weight: Record<string, number> = { "2-3": 3, "3-5": 5 };
  return Math.min(standard, weight[specs.weight] ?? standard);
}

export default function VehicleWizard({
  initial,
  onSubmit,
  identityLicense,
  initialEditField,
}: {
  identityLicense?: string;
  initialEditField?: string;
  initial?: {
    capacity?: number | string;
    tractor_type?: string;
    trailer_type?: string;
    plate?: string;
    smart_card_number?: string;
    license_number?: string;
    available?: boolean;
    specs?: Record<string, string>;
  };
  onSubmit: (data: {
    kind: string;
    plate: string;
    capacity: number;
    license_number: string;
    available: boolean;
    tractor_type: string;
    trailer_type: string;
    smart_card_number: string;
    specs: Record<string, string>;
  }) => Promise<void>;
}) {
  const [step, setStep] = useState(initialEditField === "trailer" ? 1 : initialEditField && initialEditField !== "tractor" ? 2 : 0);
  const initialFocus = useRef(initialEditField);
  const { standards, registration } = useVehicleCatalog();
  const [tractor, setTractor] = useState(initial?.tractor_type || "");
  const [trailer, setTrailer] = useState(initial?.trailer_type || "");
  const [plate, setPlate] = useState(initial?.plate || "");
  const [smart, setSmart] = useState(initial?.smart_card_number || "");
  const [capacityInput, setCapacityInput] = useState<string | null>(null);
  const license = identityLicense || initial?.license_number || "";
  const [specs, setSpecs] = useState<Record<string, string>>(
    initial?.specs || {},
  );
  const [edit, setEdit] = useState<{
    field: string;
    original: VehicleDraft;
  } | null>(null);
  const wizard = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const vehicleFields = getVehicleFields(tractor, trailer, registration);
  // The driver form temporarily hides the ground-height control.
  const fields = vehicleFields.filter(({ key }) => key !== "groundHeight");
  const standard = standards[tractor as keyof typeof standards];
  const limit = capacityOf(standard?.capacityTons ?? 12, tractor === "khavar" ? specs : {});
  const savedCapacity = Number(initial?.capacity);
  const keepsCapacity = initial?.tractor_type === tractor &&
    (initial?.specs?.weight || "") === (specs.weight || "") &&
    Number.isFinite(savedCapacity) && savedCapacity > 0;
  const capacityText = capacityInput ?? String(keepsCapacity ? capacityTenths(savedCapacity) : limit);
  const capacityProblem = !/^\d+(?:\.\d)?$/.test(capacityText) || Number(capacityText) < 0.1
    ? "ظرفیت را به تن و با حداکثر یک رقم اعشار وارد کنید."
    : capacityInput !== null && Number(capacityText) > limit
      ? "ظرفیت این ترکیب حداکثر " + number(limit) + " تن است."
      : "";
  const description = describeVehicle(tractor, trailer, specs, registration);

  useEffect(() => {
    const container = wizard.current;
    if (!container) return;
    const fieldName = step === 3 ? returnFocus.current : edit?.field ?? initialFocus.current;
    const attribute = step === 3 ? "data-review-field" : "data-vehicle-field";
    const field = fieldName
      ? container.querySelector<HTMLElement>(
          "[" + attribute + '="' + CSS.escape(fieldName) + '"]',
        )
      : null;
    if (step === 3) returnFocus.current = null;
    if (!field) return;
    initialFocus.current = undefined;
    const target = field.matches("button, input, select")
      ? field
      : field.querySelector<HTMLElement>("input, select, button");
    target?.focus({ preventScroll: true });
    field.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [edit, step]);

  function startEdit(field: string) {
    setEdit({ field, original: { tractor, trailer, plate, smart, capacityInput, specs } });
    setError("");
    setStep(field === "tractor" ? 0 : field === "trailer" ? 1 : 2);
  }

  function returnToReview() {
    returnFocus.current = edit?.field ?? null;
    setEdit(null);
    setError("");
    setStep(3);
  }

  function cancelEdit() {
    if (!edit) return;
    const original = edit.original;
    setTractor(original.tractor);
    setTrailer(original.trailer);
    setPlate(original.plate);
    setSmart(original.smart);
    setCapacityInput(original.capacityInput);
    setSpecs(original.specs);
    returnToReview();
  }

  function chooseTractor(value: string) {
    if (value === tractor && edit) {
      returnToReview();
      return;
    }
    if (value !== tractor) {
      setTractor(value);
      setTrailer("");
      setSpecs({});
      setCapacityInput(null);
    }
    setStep(1);
  }

  function chooseTrailer(value: string) {
    if (value === trailer) {
      if (edit && fields.every((field) => specs[field.key])) returnToReview();
      else setStep(2);
      return;
    }
    const nextFields = getVehicleFields(tractor, value, registration);
    const nextSpecs = Object.fromEntries(
      nextFields
        .filter((field) =>
          field.options.some((option) => option.value === specs[field.key]),
        )
        .map((field) => [field.key, specs[field.key]]),
    );
    setTrailer(value);
    setSpecs(nextSpecs);
    if (edit && nextFields.every((field) => field.key === "groundHeight" || nextSpecs[field.key])) {
      returnToReview();
      return;
    }
    setStep(2);
  }

  function validationMessage() {
    if (!tractor || !trailer) return "اول نوع کشنده و گاری را انتخاب کنید.";
    if (!matchVehiclePlate(plate))
      return "پلاک خودرو را کامل وارد کنید.";
    if (!inputRules.smartCard.accepts(smart)) return inputRules.smartCard.message;
    if (fields.some((field) => !specs[field.key]))
      return "همه مشخصات نمایش‌داده‌شده را انتخاب کنید.";
    return capacityProblem;
  }

  async function save() {
    const problem = validationMessage();
    if (problem || !inputRules.licenseNumber.accepts(license)) {
      setError(problem || inputRules.licenseNumber.message);
      return;
    }
    const capacity = capacityInput === null && keepsCapacity ? savedCapacity : Number(capacityText);
    setBusy(true);
    setError("");
    try {
      await onSubmit({
        kind: coarseKind(tractor, trailer),
        plate,
        capacity,
        license_number: license,
        available: initial?.available ?? true,
        tractor_type: tractor,
        trailer_type: trailer,
        smart_card_number: smart,
        specs,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="vehicle-wizard" ref={wizard}>
      <div className="vehicle-wizard-progress">
        <div>
          <h3>
            {
              ["نوع کشنده", "نوع گاری", "پلاک و مشخصات", "بازبینی اطلاعات"][
                step
              ]
            }
          </h3>
          <span className="muted">مرحلهٔ {toPersianDigits(step + 1)} از ۴</span>
        </div>
        <progress
          aria-label="پیشرفت ثبت اطلاعات خودرو"
          max={4}
          value={step + 1}
        />
      </div>
      {step === 0 && (
        <div className="vehicle-options">
          {(registration?.tractors ?? TRACTOR_TYPES).map((item) => (
            <button
              type="button"
              key={item.value}
              className={tractor === item.value ? "btn" : "secondary-btn"}
              aria-pressed={tractor === item.value}
              data-vehicle-field={
                tractor === item.value ? "tractor" : undefined
              }
              onClick={() => chooseTractor(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      {step === 1 && (
        <div className="vehicle-options">
          <TrailerOptions tractor={tractor} selected={[trailer]} onSelect={chooseTrailer} registration={registration} single />
        </div>
      )}
      {step === 2 && (
        <div className="vehicle-fields">
          <div className="vehicle-identifiers">
            <fieldset
              className="vehicle-plate-field"
              data-vehicle-field="plate"
            >
              <legend>پلاک خودرو</legend>
              <IranPlate value={plate} onChange={setPlate} />
            </fieldset>
            <label className="vehicle-smart-field">
              شمارهٔ هوشمند (۷ رقم)
              <LocalizedInput
                value={smart}
                inputMode="numeric"
                dir="ltr"
                aria-describedby="vehicle-smart-help"
                aria-invalid={Boolean(smart && !inputRules.smartCard.accepts(smart))}
                data-vehicle-field="smart"
                onValueChange={setSmart}
              />
              <small id="vehicle-smart-help" className={smart && !inputRules.smartCard.accepts(smart) ? "error" : "muted"}>
                {smart && !inputRules.smartCard.accepts(smart)
                  ? inputRules.smartCard.message
                  : "شمارهٔ هفت‌رقمی کارت هوشمند خودرو را وارد کنید."}
              </small>
            </label>
          </div>
          <fieldset className="vehicle-specifications">
            <legend>ظرفیت بارگیری</legend>
            {standard && <p className="info-note">حد استاندارد این ترکیب {vehicleLimitLabel(standard.capacityTons, standard.trailers[trailer])}</p>}
            <div className="form-grid">
              <label>
                ظرفیت ثبت‌شده (تن)
                <LocalizedInput
                  inputMode="decimal"
                  dir="ltr"
                  data-vehicle-field="capacity"
                  value={capacityText}
                  aria-invalid={Boolean(capacityProblem)}
                  aria-describedby="vehicle-capacity-help"
                  onValueChange={(value) => setCapacityInput(toAsciiDecimal(value))}
                />
                <small id="vehicle-capacity-help" className={capacityProblem ? "error" : "muted"}>
                  {capacityProblem || "حداکثر یک رقم اعشار"}
                </small>
              </label>
            </div>
          </fieldset>
          {fields.length > 0 && (
            <fieldset className="vehicle-specifications">
              <legend>مشخصات اتاق و بارگیر</legend>
              <div className="form-grid">
                {fields.map((field) => (
                  <label key={field.key}>
                    {field.title}
                    <select
                      data-vehicle-field={field.key}
                      value={specs[field.key] || ""}
                      onChange={(event) => {
                        setSpecs({ ...specs, [field.key]: event.target.value });
                        if (field.key === "weight") setCapacityInput(null);
                      }}
                    >
                      <option value="" hidden disabled>یک گزینه را انتخاب کنید</option>
                      {specs[field.key] && !field.options.some(({ value }) => value === specs[field.key]) && (
                        <option value={specs[field.key]}>{toPersianDigits(specs[field.key])}</option>
                      )}
                      {field.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}
      {step === 3 && (
        <div className="vehicle-review-fields">
          {[
            {
              key: "tractor",
              label: "نوع کشنده",
              value: description.tractor,
            },
            {
              key: "trailer",
              label: "نوع گاری",
              value: description.trailer,
            },
            {
              key: "plate",
              label: "پلاک",
              value: <PlatePreview value={plate} />,
            },
            {
              key: "smart",
              label: "شماره هوشمند",
              value: <bdi dir="ltr">{toPersianDigits(smart)}</bdi>,
            },
            { key: "capacity", label: "ظرفیت ثبت‌شده", value: number(capacityText) + " تن" },
            { key: "license", label: "شماره گواهینامه", value: license || "—" },
            ...description.fields.map((field) => ({
              key: field.key,
              label: field.title,
              value: field.value,
            })),
          ].map(({ key, label, value }) => (
            <ReviewField key={key} field={key} label={label} value={value}
              disabled={busy} onEdit={["groundHeight", "license"].includes(key) ? undefined : () => startEdit(key)} />
          ))}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {(step > 0 || edit) && (
        <div className="wizard-actions">
          <button
            type="button"
            className="secondary-btn"
            disabled={busy}
            onClick={() => {
              if (edit) cancelEdit();
              else {
                setError("");
                setStep(step - 1);
              }
            }}
          >
            {edit ? "انصراف از ویرایش" : "مرحله قبل"}
          </button>
          {step === 2 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                const problem = validationMessage();
                if (problem) setError(problem);
                else returnToReview();
              }}
            >
              {edit ? "ذخیره و بازگشت به بازبینی" : "بازبینی"}
            </button>
          )}
          {step === 3 && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => void save()}
            >
              {busy ? "در حال ثبت..." : "تأیید و ذخیره خودرو"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
