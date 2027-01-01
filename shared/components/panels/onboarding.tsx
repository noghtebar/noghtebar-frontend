"use client";
import { inputRules } from "@/lib/input-validation";
import { Chip, Step, StepButton, StepLabel, Stepper } from "@mui/material";
import { PanelError, usePanelRefresh } from "../panel-feedback";
import { fullName, withNameParts } from "@/lib/personal-name";
import { profileEvent, usePortalRefresh } from "@/lib/realtime";
import { useCallback, useEffect, useRef, useState } from "react";
import { IdCard, ShieldCheck, SlidersHorizontal, Truck } from "lucide-react";
import { api, number, vehicles, type User } from "@/lib/api";
import Link from "@/lib/navigation";
import { formatJalali } from "@/lib/jalali-date";
import { ActionForm, personalNameField, type Field } from "../forms";
import VehicleWizard from "./vehicle-wizard";
import ReviewField, { ReviewGroup } from "../review-field";
import { describeVehicle, tractorLabel, trailerLabel } from "@/lib/vehicle-config";
import { capacityTenths, useVehicleCatalog, vehicleLimitLabel } from "@/lib/vehicle-standards";
import { Loading } from "../ui";
import { PhotoUploadPicker, SavedAttachment } from "../upload-preview";
import { IdentityDetails } from "../identity-photo";
type Credential = {
  id: number;
  kind: string;
  label: string;
  status: string;
  name: string;
  url: string;
  note: string;
};
type Profile = {
  national_id: string;
  birth_date: string;
  license_number?: string;
  license_expiry: string;
  insurance_expiry: string;
  emergency_name: string;
  emergency_phone: string;
  address: string;
  status: string;
  review_note: string;
};
type Vehicle = {
  kind: string;
  plate: string;
  capacity: number;
  license_number: string;
  available: boolean;
  tractor_type?: string;
  trailer_type?: string;
  smart_card_number?: string;
  specs?: Record<string, string>;
};
type RecordData = {
  user: User;
  profile: Profile;
  documents: Credential[];
  vehicle: Vehicle | null;
  required_documents: string[];
  identity_options?: string[][];
  editable?: boolean;
  documents_expired?: boolean;
};
const labels: Record<string, string> = {
  draft: "تکمیل اطلاعات",
  submitted: "در انتظار بررسی اپراتور",
  approved: "پرونده تأیید شده",
  rejected: "نیازمند اصلاح",
  pending: "در انتظار بررسی",
};
const kinds: Record<string, string> = {
  national_card: "روی کارت ملی",
  national_card_selfie: "سلفی با کارت ملی",
  shenasnameh: "روی شناسنامه",
  shenasnameh_selfie: "سلفی با شناسنامه",
  license: "گواهینامه رانندگی",
  license_selfie: "سلفی با گواهینامه",
  vehicle_card: "کارت خودرو",
  insurance: "بیمه‌نامه معتبر",
  smart_card: "کارت هوشمند",
  health: "کارت سلامت",
  identity: "یکی از مدارک هویتی همراه سلفی",
};
const identityKinds = [
  "national_card",
  "national_card_selfie",
  "shenasnameh",
  "shenasnameh_selfie",
];
const steps = ["هویت و تماس", "خودرو", "مدارک", "بازبینی و ارسال"];
export default function Onboarding({
  driverId,
  onUserChange,
}: {
  driverId?: string;
  onUserChange?: (user: User) => void;
}) {
  const review = Boolean(driverId),
    [data, setData] = useState<RecordData | null>(null),
    [selectedStep, setStep] = useState<number | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [decisions, setDecisions] = useState<
      Record<number, { status: string; note: string }>
    >({});
  const { standards, registration } = useVehicleCatalog();
  const path = review ? "drivers/" + driverId + "/profile/" : "onboarding/";
  const loadVersion = useRef(0);
  const identityForm = useRef<HTMLElement>(null);
  const [reviewEdit, setReviewEdit] = useState<{ section: number; field: string } | null>(null);
  useEffect(() => {
    if (reviewEdit?.section !== 0) return;
    identityForm.current?.querySelector<HTMLElement>(
      '[name="' + CSS.escape(reviewEdit.field) + '"]',
    )?.focus();
  }, [reviewEdit]);
  function editField(section: number, field: string) {
    setReviewEdit({ section, field });
    setStep(section);
  }
  const load = useCallback(
    async (silent = false) => {
      const version = ++loadVersion.current;
      try {
        const record = await api<RecordData>(path);
        if (version !== loadVersion.current) return;
        setData(record);
        onUserChange?.(record.user);
        setError("");
      } catch (e) {
        if (!silent && version === loadVersion.current)
          setError((e as Error).message);
      }
    },
    [path, onUserChange],
  );
  usePanelRefresh(() => load());
  useEffect(() => {
    void load();
    return () => {
      loadVersion.current++;
    };
  }, [load]);
  usePortalRefresh(true, profileEvent, () => load(true), path);
  async function upload(kind: string, file: File) {
    setBusy(true);
    setMessage("");
    try {
      const body = new FormData();
      body.set("kind", kind);
      body.set("file", file);
      const saved = await api<Credential>("onboarding/documents/", "POST", body);
      setStep(2);
      setData((current) => current && ({
        ...current,
        documents: [...current.documents.filter((doc) => doc.kind !== kind), saved],
      }));
      await load(true);
    } finally {
      setBusy(false);
    }
  }
  if (error) return <PanelError error={error} retry={() => void load()} />;
  if (!data) return <Loading />;
  const p = data.profile;
  const vehicleStandard = data.vehicle?.tractor_type
    ? standards[data.vehicle.tractor_type as keyof typeof standards]
    : undefined;
  const missingVehicleTypes = Boolean(data.vehicle &&
    (!data.vehicle.tractor_type || !data.vehicle.trailer_type));
  const licenseFlow = Boolean(p.license_number || !data.vehicle || missingVehicleTypes);
  const needsLicense = licenseFlow && !inputRules.licenseNumber.accepts(p.license_number || "");
  const nationalId: Field = {
    name: "national_id",
    label: "کد ملی",
    value: p.national_id,
    required: true,
    rule: "nationalId",
  };
  const licenseExpiry: Field = {
    name: "license_expiry",
    label: "اعتبار گواهینامه",
    type: "date",
    value: p.license_expiry,
    required: true,
  };
  const fields: Field[] = licenseFlow ? [
    personalNameField(data.user),
    nationalId,
    {
      name: "license_number",
      label: "شماره گواهینامه",
      value: p.license_number || "",
      required: true,
      rule: "licenseNumber",
    },
    ...(p.license_expiry ? [licenseExpiry] : []),
  ] : [
    personalNameField(data.user),
    nationalId,
    {
      name: "birth_date",
      label: "تاریخ تولد",
      type: "date",
      value: p.birth_date,
      required: true,
    },
    licenseExpiry,
    {
      name: "insurance_expiry",
      label: "اعتبار بیمه‌نامه",
      type: "date",
      value: p.insurance_expiry,
      required: true,
    },
    {
      name: "emergency_name",
      label: "نام مخاطب اضطراری",
      value: p.emergency_name,
      required: true,
    },
    {
      name: "emergency_phone",
      label: "موبایل مخاطب اضطراری",
      type: "tel",
      value: p.emergency_phone,
      required: true,
    },
    {
      name: "address",
      label: "نشانی محل سکونت",
      type: "textarea",
      value: p.address,
      full: true,
      required: true,
    },
  ];
  const identityDone = !needsLicense &&
    (!licenseFlow || Boolean(data.user.first_name && data.user.last_name)) &&
    fields.every((field) => field.name === "full_name" || !field.required || field.value);
  const vehicleDone = Boolean(data.vehicle && !missingVehicleTypes && (
    !licenseFlow || (data.vehicle.smart_card_number &&
      data.vehicle.license_number === p.license_number)
  ));
  const uploadedKinds = new Set(data.documents.map((doc) => doc.kind));
  const identityOptions = data.identity_options ?? [];
  const completePairs = identityOptions.filter((pair) => pair.every((kind) => uploadedKinds.has(kind)));
  const unavailableKinds = new Set(
    completePairs.length ? identityOptions.filter((pair) => !completePairs.includes(pair)).flat() : [],
  );
  const visibleKinds = Object.entries(kinds).filter(([kind]) => {
    if (licenseFlow) return data.required_documents.includes(kind);
    if (kind === "identity" || kind === "license_selfie") return false;
    return review || !unavailableKinds.has(kind) || uploadedKinds.has(kind);
  });
  const hasDoc = (kind: string) =>
    data.documents.some((doc) => doc.kind === kind && doc.status !== "rejected");
  const identityReady =
    (hasDoc("national_card") && hasDoc("national_card_selfie")) ||
    (hasDoc("shenasnameh") && hasDoc("shenasnameh_selfie"));
  const missing = [
    ...data.required_documents.filter((kind) => !hasDoc(kind)),
    ...(licenseFlow || identityReady ? [] : ["identity"]),
  ];
  const savedStep = !identityDone ? 0 : !vehicleDone ? 1 : 2;
  const reviewState = p.status !== "draft";
  const approved = p.status === "approved";
  const editable = !review && !approved && (data.editable ?? !reviewState);
  const resubmitting = !review && p.status === "rejected";
  const hasRejectedDocument = !review && data.documents.some((doc) => doc.status === "rejected");
  const canSubmit = editable || resubmitting;
  const defaultStep = reviewState && (!editable || !missingVehicleTypes) ? 3 : savedStep;
  const step = editable && needsLicense
    ? 0
    : !editable && selectedStep !== null && selectedStep < 2
      ? 3
      : selectedStep ?? defaultStep;
  const vehicle = data.vehicle;
  const vehicleDetails = vehicle?.tractor_type
    ? describeVehicle(vehicle.tractor_type, vehicle.trailer_type || "", vehicle.specs || {}, registration)
    : null;
  const identityFields = fields.filter(({ name }) => ["national_id", "birth_date", "emergency_name", "emergency_phone", "address"].includes(name));
  const licenseFields = fields.filter(({ name }) => ["license_number", "license_expiry", "insurance_expiry"].includes(name));
  const correctionHref = editable ? undefined : "/driver/tickets";
  function profileReviewField(field: Field) {
    const value = field.type === "date" && field.value ? formatJalali(String(field.value)) : field.value;
    return (
      <ReviewField key={field.name} label={field.label} value={value || "تکمیل نشده"}
        onEdit={editable ? () => editField(0, field.name) : undefined} href={correctionHref} />
    );
  }
  function vehicleReviewField(label: string, value: string, field: string) {
    return (
      <ReviewField key={field} label={label} value={value || "ثبت نشده"}
        onEdit={editable ? () => editField(1, field) : undefined} href={correctionHref} />
    );
  }
  const summaryFields = [
    ...fields.map((field) => ({
      label: field.label,
      value: field.type === "date" && field.value ? formatJalali(String(field.value)) : String(field.value || "تکمیل نشده"),
    })),
    ...(vehicle ? [
      { label: "نوع خودرو", value: vehicles[vehicle.kind] },
      { label: "نوع کشنده", value: vehicleDetails?.tractor },
      { label: "نوع گاری", value: vehicleDetails?.trailer },
      { label: "پلاک", value: vehicle.plate },
      { label: "ظرفیت", value: number(capacityTenths(vehicle.capacity)) + " تن" },
      { label: "شماره هوشمند", value: vehicle.smart_card_number },
      ...(vehicleDetails?.fields.map(({ title, value }) => ({ label: title, value })) ?? []),
    ] : [{ label: "خودرو", value: "ثبت نشده" }]),
  ];
  return (
    <>
      {review && (
        <div className="page-heading">
          <h1>بررسی مدارک {fullName(data.user)}</h1>
          <span className="badge">{labels[p.status]}</span>
        </div>
      )}
      {p.review_note && (
        <p className="info-note">آخرین نظر اپراتور، {p.review_note}</p>
      )}
      {!review && !approved && (
        <>
          <div className="onboarding-progress">
            <div>
              <b>
                {editable
                  ? "مرحلهٔ " + number(step + 1) + " از ۴"
                  : labels[p.status]}
              </b>
              {!data.user.driver_market_enabled && !data.documents_expired && (
                <span role="status">
                  بخش پیشنهادها پس از تأیید پرونده و در صورت معتبر بودن مدارک در دسترس قرار می‌گیرد.
                </span>
              )}
            </div>
            <progress
              aria-label="پیشرفت پرونده"
              max={4}
              value={reviewState ? 4 : savedStep}
            />
            {missingVehicleTypes && (
              <p className="info-note">نوع کشنده یا گاری در پرونده ثبت نشده است.</p>
            )}
            {resubmitting ? (
              <p className="info-note">مدارک ردشده را در مرحلهٔ «مدارک» جایگزین و پرونده را دوباره ارسال کنید.</p>
            ) : hasRejectedDocument ? (
              <p className="info-note">مدرک ردشده را در مرحلهٔ «مدارک» جایگزین کنید.</p>
            ) : !editable && (
              <p className="info-note">
                {data.documents_expired ? "اعتبار مدارک تمام شده است. برای تمدید از " : "برای اصلاح پرونده از "}
                <Link href="/driver/tickets">مرکز پشتیبانی</Link> پیام بفرستید.
              </p>
            )}
          </div>
          <Stepper
            activeStep={step}
            nonLinear
            alternativeLabel
            connector={null}
            aria-label="مراحل تکمیل پرونده"
            sx={{
              paddingBlock: 2,
              "& .MuiStep-root": { minWidth: 0, px: 0.5 },
              "& .MuiStepLabel-label": {
                fontFamily: "inherit",
                fontSize: "0.8rem",
              },
            }}
          >
            {steps.map((title, i) => (
              <Step
                key={title}
                completed={reviewState || i < savedStep}
                disabled={editable ? i > 0 && (needsLicense || (!reviewState && i > savedStep)) : i < 2}
              >
                <StepButton
                  onClick={() => setStep(i)}
                  aria-current={step === i ? "step" : undefined}
                >
                  <StepLabel>{title}</StepLabel>
                </StepButton>
              </Step>
            ))}
          </Stepper>
        </>
      )}
      {!review && approved && (
        <>
          {data.documents_expired ? (
            <p className="info-note" role="status">
              اعتبار مدارک تمام شده است. برای تمدید از{" "}
              <Link href="/driver/tickets">مرکز پشتیبانی</Link> پیام بفرستید.
            </p>
          ) : !data.user.driver_market_enabled && (
            <p className="info-note" role="status">
              برای دسترسی به بخش پیشنهادها، وضعیت احراز و اعتبار مدارک را بررسی کنید.
            </p>
          )}
          {missingVehicleTypes && (
            <p className="info-note">نوع کشنده یا گاری در پرونده ثبت نشده است.</p>
          )}
          {hasRejectedDocument && (
            <p className="info-note">مدرک ردشده را در بخش «مدارک راننده و خودرو» جایگزین کنید.</p>
          )}
        </>
      )}
      {editable && step === 0 && (
        <section className="card form-card" ref={identityForm}>
          <h2>اطلاعات هویتی و اعتبار مدارک</h2>
          {!review && (
            <div className="profile-summary">
              {data.user.avatar_url ? (
                <img className="avatar large" src={data.user.avatar_url} alt="" />
              ) : (
                <span className="avatar large">{fullName(data.user)[0] || "ر"}</span>
              )}
              <div>
                <PhotoUploadPicker onUpload={async (file) => {
                  const body = new FormData();
                  body.set("file", file);
                  await api("onboarding/avatar/", "POST", body);
                  await load();
                }}>
                  انتخاب عکس پروفایل
                </PhotoUploadPicker>
                {data.user.avatar_url && (
                  <button
                    type="button"
                    className="text-link"
                    onClick={async () => {
                      await api("onboarding/avatar/", "DELETE");
                      await load();
                    }}
                  >
                    حذف عکس
                  </button>
                )}
              </div>
            </div>
          )}
          <ActionForm
            fields={fields}
            submit={reviewEdit ? "ذخیره و بازگشت به بازبینی" : "ذخیره و ادامه"}
            onSubmit={async (d) => {
              const saved = await api<RecordData>("onboarding/", "PATCH", withNameParts(d, data.user));
              await load();
              setStep(vehicleDone && saved.profile.license_number === p.license_number ? (reviewEdit ? 3 : 2) : 1);
              setReviewEdit(null);
            }}
          />
        </section>
      )}
      {editable && step === 1 && (
        <section className="card form-card">
          <h2>خودرو، پلاک و شماره هوشمند</h2>
          <VehicleWizard
            initial={data.vehicle || undefined}
            identityLicense={p.license_number}
            initialEditField={reviewEdit?.section === 1 ? reviewEdit.field : undefined}
            onSubmit={async (payload) => {
              await api("vehicle/", "PUT", payload);
              await load();
              setStep(reviewEdit ? 3 : 2);
              setReviewEdit(null);
            }}
          />
        </section>
      )}
      {(review || step === 2) && (
        <section className="card form-card">
          <h2>مدارک راننده و خودرو</h2>
          {!review && approved && (
            <button type="button" className="secondary-btn" onClick={() => setStep(3)}>
              بازگشت به بازبینی پرونده
            </button>
          )}
          <div className="credential-grid">
            {visibleKinds.map(([kind, label]) => {
              const doc = data.documents.find((d) => d.kind === kind);
              return (
                <article className="credential" key={kind}>
                  <div>
                    <h3>{label}</h3>
                    <small>
                      {identityKinds.includes(kind)
                        ? "هویت: یکی از دو مجموعه"
                        : data.required_documents.includes(kind)
                          ? "الزامی"
                          : "اختیاری"}
                    </small>
                  </div>
                  <Chip
                    size="small"
                    label={
                      doc
                        ? doc.status === "approved"
                          ? "تأیید شده"
                          : labels[doc.status] || doc.status
                        : "ارسال نشده"
                    }
                    color={
                      doc?.status === "approved"
                        ? "success"
                        : doc?.status === "rejected"
                          ? "error"
                          : doc
                            ? "warning"
                            : "default"
                    }
                    sx={{ alignSelf: "start", fontFamily: "inherit" }}
                  />
                  {doc ? (
                    <>
                      <SavedAttachment url={doc.url} name={doc.name} />
                      {doc.note && <p className="error">{doc.note}</p>}
                    </>
                  ) : (
                    <p className="muted">هنوز بارگذاری نشده</p>
                  )}
                  {review && doc && p.status === "submitted" ? (
                    <>
                      <label>
                        نتیجه بررسی
                        <select
                          value={decisions[doc.id]?.status || doc.status}
                          onChange={(e) =>
                            setDecisions({
                              ...decisions,
                              [doc.id]: {
                                status: e.target.value,
                                note: decisions[doc.id]?.note || "",
                              },
                            })
                          }
                        >
                          <option value="pending">بررسی نشده</option>
                          <option value="approved">تأیید</option>
                          <option value="rejected">رد</option>
                        </select>
                      </label>
                      <label>
                        دلیل رد / یادداشت
                        <input
                          value={decisions[doc.id]?.note || ""}
                          onChange={(e) =>
                            setDecisions({
                              ...decisions,
                              [doc.id]: {
                                status: decisions[doc.id]?.status || doc.status,
                                note: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    </>
                  ) : (
                    !review && (doc?.status === "rejected" ||
                      (editable && doc?.status !== "approved" && !unavailableKinds.has(kind))) && (
                      <PhotoUploadPicker
                        inputLabel={label}
                        allowPdf={!licenseFlow}
                        disabled={busy}
                        onUpload={(file) => upload(kind, file)}
                      >
                        {doc ? "جایگزینی مدرک" : "انتخاب و بارگذاری"}
                      </PhotoUploadPicker>
                    )
                  )}
                </article>
              );
            })}
          </div>
          {canSubmit && (
            <>
              {missing.length > 0 && (
                <p className="info-note">
                  برای ادامه،{" "}
                  {missing.map((kind) => kinds[kind] || kind).join("، ")} را
                  بارگذاری یا جایگزین کنید.
                </p>
              )}
              <button
                className="btn"
                disabled={busy || missing.length > 0}
                onClick={() => setStep(3)}
              >
                بازبینی و ارسال پرونده
              </button>
            </>
          )}
        </section>
      )}
      {(review || step === 3) && (
        <section className="card form-card onboarding-summary">
          <h2>بازبینی پرونده</h2>
          {!review && approved && (
            <button type="button" className="secondary-btn" onClick={() => setStep(2)}>
              مشاهده مدارک
            </button>
          )}
          {review ? (
            <IdentityDetails fields={summaryFields} tableLabel="اطلاعات راننده و خودرو" />
          ) : (
            <div className="review-summary">
              <div className="review-groups">
                <div className="review-column">
                  <ReviewGroup title="هویت و تماس" icon={IdCard}>
                    <ReviewField label="نام و نام خانوادگی" value={fullName(data.user) || "تکمیل نشده"}
                      onEdit={editable ? () => editField(0, "full_name") : undefined}
                      href={correctionHref} />
                    {identityFields.map(profileReviewField)}
                  </ReviewGroup>
                  <ReviewGroup title="گواهینامه و اعتبار مدارک" icon={ShieldCheck}>
                    {licenseFields.map(profileReviewField)}
                  </ReviewGroup>
                </div>
                <div className="review-column">
                  <ReviewGroup title="خودرو و پلاک" icon={Truck}>
                    {vehicleReviewField("نوع کشنده", vehicle?.tractor_type ? tractorLabel(vehicle.tractor_type) : "", "tractor")}
                    {vehicleReviewField("نوع گاری", vehicle?.trailer_type ? trailerLabel(vehicle.tractor_type || "", vehicle.trailer_type) : "", "trailer")}
                    {vehicleReviewField("پلاک", vehicle?.plate || "", "plate")}
                    {vehicleReviewField("شماره هوشمند", vehicle?.smart_card_number || "", "smart")}
                    {vehicle && <ReviewField
                      label="ظرفیت ثبت‌شده"
                      value={number(capacityTenths(vehicle.capacity)) + " تن"}
                      onEdit={editable ? () => editField(1, "capacity") : undefined}
                    />}
                    {vehicleStandard && (
                      <ReviewField label="ظرفیت استاندارد خودرو"
                        value={vehicleLimitLabel(vehicleStandard.capacityTons, vehicleStandard.trailers[vehicle?.trailer_type || ""])} />
                    )}
                  </ReviewGroup>
                  {vehicleDetails && vehicleDetails.fields.length > 0 && (
                    <ReviewGroup title="مشخصات فنی خودرو" icon={SlidersHorizontal}>
                      {vehicleDetails.fields.map(({ title, value, key }) => key === "groundHeight"
                        ? <ReviewField key={key} label={title} value={value} />
                        : vehicleReviewField(title, value, key))}
                    </ReviewGroup>
                  )}
                </div>
              </div>
            </div>
          )}
          {review ? (
            p.status === "submitted" && (
              <ActionForm
                fields={[
                  {
                    name: "status",
                    label: "نتیجه نهایی پرونده",
                    required: true,
                    full: true,
                    options: [
                      { value: "approved", label: "تأیید همکاری" },
                      { value: "rejected", label: "برگشت برای اصلاح" },
                    ],
                  },
                  {
                    name: "note",
                    label: "توضیح نتیجه بررسی",
                    type: "textarea",
                    full: true,
                  },
                ]}
                submit="ثبت نتیجه بررسی"
                onSubmit={async (d) => {
                  await api("drivers/" + driverId + "/review/", "POST", {
                    ...d,
                    documents: data.documents
                      .map((doc) => ({
                        id: doc.id,
                        status: decisions[doc.id]?.status || doc.status,
                        note: decisions[doc.id]?.note || "",
                      }))
                      .filter((doc) => doc.status !== "pending"),
                  });
                  await load();
                  setMessage("نتیجه بررسی ثبت شد.");
                }}
              />
            )
          ) : (
            <>
              {canSubmit && missing.length > 0 && (
                <p className="info-note">
                  مدارک موردنیاز برای ارسال پرونده،{" "}
                  {missing.map((kind) => kinds[kind] || kind).join("، ")}
                </p>
              )}
              {canSubmit && (
                <button
                  className="btn"
                  disabled={
                    busy ||
                    !identityDone ||
                    !data.vehicle ||
                    missing.length > 0 ||
                    (reviewState && !resubmitting)
                  }
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api("onboarding/submit/", "POST", {});
                      await load();
                      setStep(3);
                      setMessage("پرونده برای بررسی ارسال شد.");
                    } catch (e) {
                      setMessage((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  ارسال پرونده برای بررسی
                </button>
              )}
            </>
          )}
        </section>
      )}
      {message && (
        <p className="info-note" role="status">
          {message}
        </p>
      )}
    </>
  );
}
