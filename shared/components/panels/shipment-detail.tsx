"use client";
import { jalaliDateTime } from "@/lib/jalali-date";
import { LocalizedTextarea, LocalizedInput } from "@/components/input-normalizer";
import { toPersianDigits } from "@/lib/digits";
import {
  api,
  date,
  handlingMethods,
  money,
  number,
  statuses,
  urgencies,
  shipmentEquipmentLabel,
  ownerShipmentActions,
  type Role,
  shipmentDimensionsLabel, shipmentWeightLabel, type Shipment,
  type User,
} from "@/lib/api";
import type { ModalState, Mutate } from "@/lib/workspace-types";
import {
  ArrowLeft,
  ArrowUpLeft,
  CalendarClock,
  Check,
  CircleDollarSign,
  ChevronLeft,
  MapPin,
  Paperclip,
  ShieldCheck,
  Truck,
  Package,
  UsersRound,
} from "lucide-react";
import Link from "@/lib/navigation";
import { useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { Badge, Empty } from "../ui";
import LiveLocation from "../live-location";
import DriverTrip from "./driver-trip";
import { OfferExpiry } from "./driver-desk";
import InspectorVisit, { inspectionStage } from "./inspector-visit";
import { inspectionStatus } from "@/lib/inspection-status";
import ShipmentChat from "./shipment-chat";
import ShipmentRoute from "./shipment-route";
import { isImageName, PhotoActions, PhotoUploadPicker, SavedAttachment } from "../upload-preview";
import { routeDuration } from "@/lib/route-duration";
import { useVehicleStandards, vehicleLimitLabel } from "@/lib/vehicle-standards";
import { formatPickupWindows } from "@/lib/pickup-window";
import ReviewField, { ReviewGroup } from "../review-field";

const shipmentFactColumns = [
  [
    { key: "cargo", title: "مشخصات کالا و خودرو", icon: Truck },
    { key: "route", title: "مسیر و نشانی‌ها", icon: MapPin },
  ],
  [
    { key: "schedule", title: "زمان و شرایط حمل", icon: CalendarClock },
    { key: "pricing", title: "کرایه، ارزش کالا و بیمه", icon: CircleDollarSign },
    { key: "people", title: "افراد مرتبط", icon: UsersRound },
  ],
] as const;

type ShipmentFactGroup = (typeof shipmentFactColumns)[number][number]["key"];

export default function ShipmentDetail({
  shipment,
  user,
  role,
  backHref,
  busy,
  setBusy,
  setToast,
  setModal,
  mutate,
  reload,
}: {
  shipment: Shipment;
  user: User | null;
  role: Role;
  backHref: string;
  busy: boolean;
  setBusy: Dispatch<SetStateAction<boolean>>;
  setToast: Dispatch<SetStateAction<string>>;
  setModal: Dispatch<SetStateAction<ModalState | undefined>>;
  mutate: Mutate;
  reload?: () => Promise<void>;
}) {
  function uploadDocument(file: File, endpoint: "documents" | "waybill-photo") {
    const data = new FormData();
    data.set("file", file);
    return mutate("shipments/" + shipment.id + "/" + endpoint + "/", data);
  }

  async function managePhoto(id: number, file?: File) {
    if (!file && !window.confirm("این تصویر از محموله حذف شود؟")) return;
    setBusy(true);
    try {
      const body = file ? new FormData() : undefined;
      if (file) body?.set("file", file);
      await api("documents/" + id + "/photo/", file ? "PATCH" : "DELETE", body);
      await reload?.();
      setToast(file ? "تصویر جایگزین شد." : "تصویر حذف شد.");
    } catch (reason) {
      setToast((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const driverView = role === "driver";
  const participantView = driverView || role === "owner";
  const stage = inspectionStage(shipment);
  const driverPreview = driverView && (!user || shipment.driver !== user.id);
  const driverHistory = driverView && ["delivered", "completed", "cancelled"].includes(shipment.status);
  const lastTripEvent = driverHistory
    ? shipment.events?.filter((item) => item.status === shipment.status).at(-1)
    : undefined;
  const loadingReady = shipment.inspections?.find(
    (i) => i.stage === "loading",
  )?.passed;
  const deliveryReady = shipment.inspections?.find(
    (i) => i.stage === "delivery",
  )?.passed;
  const [driverScore, setDriverScore] = useState(0);
  const [inspectorScore, setInspectorScore] = useState(0);
  const [comment, setComment] = useState("");
  const [offer, setOffer] = useState("");
  const [opsNote, setOpsNote] = useState("");
  const [penaltyReason, setPenaltyReason] = useState("");
  const [delayMinutes, setDelayMinutes] = useState("");
  const [replaceReason, setReplaceReason] = useState("");
  const [waybillCode, setWaybillCode] = useState("");
  const standards = useVehicleStandards();
  const standard = standards[shipment.tractor_type as keyof typeof standards];
  const variants = shipment.trailer_variants ?? [];
  const vehicleLimits = standard && vehicleLimitLabel(
    standard.capacityTons,
    variants.length === 1 ? standard.trailers[variants[0]] : undefined,
  );
  const facts = ([
    ["خودرو", shipmentEquipmentLabel(shipment), "cargo"],
    ["نوع کالا", shipment.cargo_type, "cargo"],
    ["بسته‌بندی", shipment.packaging, "cargo"],
    ["وزن بار", shipment.weight ? shipmentWeightLabel(shipment.weight) : "", "cargo"],
    ["محدودیت استاندارد خودرو", vehicleLimits || "", "cargo"],
    [
      "تعداد بسته",
      shipment.package_count ? number(shipment.package_count) : "",
      "cargo",
    ],
    ["ابعاد بار", shipmentDimensionsLabel(shipment), "cargo"],
    ["تاریخ بارگیری", date(shipment.pickup_date), "schedule"],
    [shipment.destination_locked ? "فاصلهٔ جاده‌ای بین شهرها" : "فاصلهٔ جاده‌ای مبدأ تا مقصد", driverView && shipment.route_km !== undefined
      ? shipment.route_km != null ? number(shipment.route_km) + " کیلومتر" : "در دسترس نیست"
      : "", "route"],
    ["زمان تقریبی رانندگی", driverView && shipment.eta_minutes != null ? routeDuration(shipment.eta_minutes) : "", "route"],
    ["تاریخ " + (shipment.status === "cancelled" ? "لغو" : shipment.status === "delivered" ? "تحویل" : "تکمیل"),
      lastTripEvent ? date(lastTripEvent.created_at) : "", "schedule"],
    ["آخرین به‌روزرسانی", driverHistory && !lastTripEvent && shipment.updated_at ? date(shipment.updated_at) : "", "schedule"],
    ["فوریت", urgencies[shipment.urgency] || "", "schedule"],
    ["بازه بارگیری", formatPickupWindows(shipment.pickup_window), "schedule"],
    [
      "بار حساس",
      shipment.requires_inspector ? "متصدی باید در بارگیری حاضر شود" : "",
      "schedule",
    ],
    ["توضیح کالا", shipment.cargo_note || "", "cargo"],
    ["دلیل لغو", shipment.cancel_reason || "", "schedule"],
    [
      "قیمت اپراتور",
      shipment.operator_price
        ? money(shipment.operator_price) +
          (shipment.price_status === "proposed"
            ? " · در انتظار تأیید شما"
            : shipment.price_status === "accepted"
              ? " · تأیید شد"
              : shipment.price_status === "rejected"
                ? " · رد شد"
                : "")
        : "",
      "pricing",
    ],
    ["روش بارگیری", handlingMethods[shipment.loading_method] || "", "schedule"],
    ["روش تخلیه", handlingMethods[shipment.unloading_method] || "", "schedule"],
    ["کرایه", shipment.price == null ? "تعیین نشده" : money(shipment.price), "pricing"],
    ["ارزش کالا", driverPreview && !shipment.cargo_value ? "" : money(shipment.cargo_value), "pricing"],
    ["بیمه بار", shipment.insurance_requested ? "درخواست شده" : "", "pricing"],
    ["صاحب بار", shipment.owner_name || (driverPreview ? "" : "پس از تخصیص"), "people"],
    ["راننده", shipment.driver_name || (driverPreview ? "" : "هنوز تخصیص نیافته"), "people"],
    ["متصدی", shipment.inspector_name || (driverPreview ? "" : "هنوز تخصیص نیافته"), "people"],
    ["نشانی مبدأ", shipment.origin_address || "نشانی دقیق پس از تخصیص در دسترس است.", "route"],
    ["نشانی مقصد", shipment.destination_locked
      ? driverPreview ? "نشانی دقیق پس از تخصیص و صدور بارنامه نمایش داده می‌شود."
        : "نشانی دقیق پس از صدور بارنامه نمایش داده می‌شود."
      : shipment.destination_address || "—", "route"],
  ] satisfies [string, string, ShipmentFactGroup][]).filter(([, value]) => value);
  const recipientFacts: [string, string][] = [
    ["نام و نام خانوادگی", shipment.recipient_name || ""],
    ["نوع گیرنده", shipment.recipient_name && shipment.recipient_is_self != null
      ? shipment.recipient_is_self ? "صاحب بار" : "شخص دیگر" : ""],
    ["موبایل گیرنده", shipment.recipient_phone || ""],
    ["کد ملی گیرنده", shipment.recipient_national_id || ""],
    ["کد پستی گیرنده", shipment.recipient_postal_code || ""],
  ];
  const canRate =
    role === "owner" &&
    ["delivered", "completed"].includes(shipment.status) &&
    !shipment.rating;
  function sendRating(event: FormEvent) {
    event.preventDefault();
    if (!driverScore) return;
    void mutate(
      "shipments/" + shipment.id + "/rate/",
      {
        driver_score: driverScore,
        inspector_score: inspectorScore || null,
        comment,
      },
      "امتیاز این مأموریت ثبت شد.",
    );
  }
  return (
    <>
      <div className="page-heading shipment-heading">
        <div>
          <Link className="text-link small desktop-back" href={backHref}>
            بازگشت به فهرست
            <ChevronLeft size={14} />
          </Link>
          <h1>{shipment.title}</h1>
          <p>
            <span dir="ltr">{toPersianDigits(shipment.code ?? "")}</span> · ثبت در{" "}
            {date(shipment.created_at)}
          </p>
          {role === "owner" && (
            <>
            {shipment.updated_at && <p>آخرین به‌روزرسانی محموله · {jalaliDateTime(shipment.updated_at)}</p>}
            <Link
              className="text-link small"
              href={backHref + "/new?repeat=" + shipment.id}
            >
              ثبت مجدد بار
            </Link>
            </>
          )}
        </div>
        <div className="driver-mission-badges">
          <Badge status={shipment.status} />
          {driverView && shipment.sensitive && <span className="badge pending">بار حساس</span>}
          {driverView && shipment.urgency === "urgent" && <span className="badge cancelled">{urgencies.urgent}</span>}
          {driverPreview && shipment.offer_expires_at && <OfferExpiry expiresAt={shipment.offer_expires_at} />}
        </div>
      </div>
      {recipientFacts.some(([, value]) => value) && (
        <section className="card shipment-recipient" aria-label="گیرنده بار">
          <h2><strong>گیرنده بار</strong></h2>
          <dl className="detail-grid">
            {recipientFacts.filter(([, value]) => value).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{toPersianDigits(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <div className={"detail-layout" + (driverPreview ? " driver-mission-preview" : "")}>
        <div>
          <section className="card shipment-detail">
            <ShipmentRoute
              shipment={shipment}
              showProgress={participantView}
              destinationLocked={driverView && Boolean(shipment.destination_locked)}
            />
            <section aria-labelledby="shipment-facts-heading" className={participantView ? "review-summary" : undefined}>
              <h2 id="shipment-facts-heading" className="driver-mission-facts-heading"><Package size={18} aria-hidden="true" /> اطلاعات بار</h2>
              {participantView ? (
                <div className="review-groups">
                  {shipmentFactColumns.map((column) => (
                    <div className="review-column" key={column[0].key}>
                      {column.map(({ key, title, icon }) => {
                        const rows = facts.filter(([, , group]) => group === key);
                        return rows.length > 0 && (
                          <ReviewGroup key={key} title={title} icon={icon}>
                            {rows.map(([label, value]) => <ReviewField key={label} label={label} value={value} />)}
                          </ReviewGroup>
                        );
                      })}
                    </div>
                  ))}
                </div>
              ) : (
                <dl className="detail-grid">
                  {facts.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{toPersianDigits(value)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
            {shipment.rating && (
              <p className="info-note">
                امتیاز راننده {number(shipment.rating.driver_score)} از ۵
                {shipment.rating.inspector_score
                  ? " · امتیاز متصدی " +
                    number(shipment.rating.inspector_score) +
                    " از ۵"
                  : ""}
                {shipment.rating.comment ? " · " + shipment.rating.comment : ""}
              </p>
            )}
            {canRate && (
              <form className="rating-form" onSubmit={sendRating}>
                <h2>امتیاز این مأموریت</h2>
                <label>
                  امتیاز راننده
                  <select
                    value={driverScore || ""}
                    onChange={(e) => setDriverScore(Number(e.target.value))}
                    required
                  >
                    <option value="" hidden disabled>انتخاب کنید</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {number(n)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  امتیاز متصدی (اختیاری)
                  <select
                    value={inspectorScore}
                    onChange={(e) => setInspectorScore(Number(e.target.value))}
                  >
                    <option value={0}>بدون امتیاز</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {number(n)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="full">
                  نظر شما
                  <LocalizedTextarea
                    value={comment}
                    maxLength={1000}
                    rows={3}
                    onValueChange={(inputValue) => setComment(inputValue)}
                  />
                </label>
                <button className="btn" disabled={busy || !driverScore}>
                  ثبت امتیاز
                </button>
              </form>
            )}
            {shipment.notes && <p className="info-note">{shipment.notes}</p>}
            {((shipment.status === "loading" && !loadingReady) ||
              (shipment.status === "delivered" && !deliveryReady)) && (
              <p className="info-note">
                ادامه این مرحله به تأیید بازرسی{" "}
                {shipment.status === "loading" ? "بارگیری" : "تحویل"} توسط متصدی
                نیاز دارد.
              </p>
            )}
            <div className="shipment-actions">
              {role === "operator" && shipment.status === "pending" && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    mutate("shipments/" + shipment.id + "/transition/", {
                      status: "approved",
                    })
                  }
                >
                  <Check size={17} />
                  تأیید درخواست
                </button>
              )}
              {role === "operator" && shipment.status === "approved" && (
                <button
                  className="btn"
                  onClick={() => setModal({ kind: "assign", data: shipment })}
                >
                  <Truck size={17} />
                  تخصیص راننده و متصدی
                </button>
              )}
              {role === "owner" && shipment.status === "pending" && (
                <Link className="secondary-btn" href={backHref + "/new?edit=" + shipment.id}>
                  {ownerShipmentActions.edit}
                </Link>
              )}
              {role === "operator" &&
                shipment.status === "pending" && (
                  <button
                    className="secondary-btn"
                    onClick={() => setModal({ kind: "edit", data: shipment })}
                  >
                    ویرایش درخواست
                  </button>
                )}
              {driverView && shipment.status === "approved" && shipment.price != null && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    void mutate("shipments/" + shipment.id + "/accept/", {}, "مأموریت پذیرفته شد.")
                  }
                >
                  قبول مأموریت
                </button>
              )}
              {driverPreview && user?.driver_market_enabled && shipment.status === "approved" &&
                shipment.price == null && !shipment.offers?.length && (
                  <button type="button" className="btn" onClick={() => setModal({ kind: "offer", data: shipment })}>
                    پیشنهاد کرایه
                  </button>
                )}
              {role === "operator" &&
                ["assigned", "loading", "in_transit"].includes(shipment.status) && (
                  <button
                    className="btn"
                    disabled={
                      busy || (shipment.status === "loading" && !loadingReady)
                    }
                    onClick={() =>
                      mutate("shipments/" + shipment.id + "/transition/", {
                        status: (
                          {
                            assigned: "loading",
                            loading: "in_transit",
                            in_transit: "delivered",
                          } as Record<string, string>
                        )[shipment.status],
                      })
                    }
                  >
                    {
                      (
                        {
                          assigned: "شروع بارگیری",
                          loading: "شروع حرکت",
                          in_transit: "ثبت رسیدن و تحویل",
                        } as Record<string, string>
                      )[shipment.status]
                    }
                    <ArrowLeft size={17} />
                  </button>
                )}
              {role === "operator" &&
                ["arrived_pickup", "loading", "waybill"].includes(shipment.status) && (
                  <>
                    {!shipment.waybill?.code_verified && <button
                      className="secondary-btn"
                      disabled={busy || !loadingReady}
                      onClick={async () => {
                        const saved = (await mutate(
                          "shipments/" + shipment.id + "/waybill-issue/",
                          {},
                          "کد بارنامه صادر شد.",
                        )) as { code?: string } | false;
                        if (saved && saved.code)
                          setToast("کد بارنامه: " + saved.code);
                      }}
                    >
                      {shipment.waybill?.sms_sent ? "صدور دوبارهٔ کد بارنامه" : "صدور کد بارنامه"}
                    </button>}
                    {!loadingReady && <p className="info-note">ابتدا گزارش بازرسی بارگیری را تأیید کنید.</p>}
                    {shipment.waybill?.sms_sent && !shipment.waybill.code_verified && <p className="info-note">در انتظار تأیید کد توسط راننده.</p>}
                    {shipment.waybill?.code_verified && <PhotoUploadPicker accept=".pdf,.png,.jpg,.jpeg" disabled={busy}
                      onUpload={(file) => uploadDocument(file, "waybill-photo")}>
                      عکس بارنامه
                    </PhotoUploadPicker>}
                    {shipment.waybill?.photo_url && (
                      <SavedAttachment url={shipment.waybill.photo_url} name="بارنامه" />
                    )}
                    {shipment.waybill?.code && !shipment.waybill.code_verified && (
                      <p className="info-note">
                        کد بارنامه: <b dir="ltr">{toPersianDigits(shipment.waybill.code ?? "")}</b>
                      </p>
                    )}
                  </>
                )}
              {role === "inspector" &&
                ["loading", "arrived_pickup", "delivered", "near_destination"].includes(
                  shipment.status,
                ) && (
                  <button
                    className="btn"
                    onClick={() =>
                      setModal({ kind: "inspect", data: shipment })
                    }
                  >
                    <ShieldCheck size={17} />
                    ثبت بازرسی{" "}
                    {stage === "loading" ? "بارگیری" : "تحویل"}
                  </button>
                )}
              {["owner", "operator"].includes(role) &&
                shipment.status === "delivered" && (
                  <button
                    className="btn"
                    disabled={busy || !deliveryReady}
                    onClick={() =>
                      mutate("shipments/" + shipment.id + "/transition/", {
                        status: "completed",
                      })
                    }
                  >
                    {role === "owner"
                      ? "بله، بار را تحویل گرفتم"
                      : "تأیید نهایی و صدور صورتحساب"}
                  </button>
                )}
              {role === "operator" &&
                ["pending", "approved", "assigned"].includes(shipment.status) && (
                  <button
                    className="secondary-btn"
                    disabled={busy}
                    onClick={() =>
                      mutate("shipments/" + shipment.id + "/hold/", {})
                    }
                  >
                    توقف موقت
                  </button>
                )}
              {role === "operator" && shipment.status === "on_hold" && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    mutate("shipments/" + shipment.id + "/resume/", {})
                  }
                >
                  ادامه بار
                </button>
              )}
              {["owner", "operator"].includes(role) &&
                [
                  "pending",
                  "approved",
                  ...(role === "operator" ? ["assigned"] : []),
                ].includes(shipment.status) && (
                  <button
                    className="danger-btn"
                    onClick={() => setModal({ kind: "cancel", data: shipment })}
                  >
                    {role === "owner" ? ownerShipmentActions.cancel : "لغو درخواست"}
                  </button>
                )}
            </div>
            {role === "owner" && shipment.price_status === "proposed" && (
              <div className="shipment-actions">
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    mutate(
                      "shipments/" + shipment.id + "/price-response/",
                      { accept: true },
                      "قیمت نهایی تأیید شد.",
                    )
                  }
                >
                  تأیید قیمت اپراتور
                </button>
                <button
                  className="danger-btn"
                  disabled={busy}
                  onClick={() =>
                    mutate(
                      "shipments/" + shipment.id + "/price-response/",
                      { accept: false },
                      "قیمت نهایی رد شد.",
                    )
                  }
                >
                  رد قیمت
                </button>
              </div>
            )}
            {role === "operator" &&
              ["pending", "approved", "assigned"].includes(shipment.status) && (
                <form
                  className="rating-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void mutate(
                      "shipments/" + shipment.id + "/operator-price/",
                      { amount: Number(offer) },
                      "قیمت نهایی برای صاحب بار فرستاده شد.",
                    );
                  }}
                >
                  <label>
                    قیمت نهایی (تومان)
                    <LocalizedInput
                      type="number"
                      groupAmount
                      min={1}
                      value={offer}
                      onValueChange={(inputValue) => setOffer(inputValue)}
                      required
                    />
                  </label>
                  <button className="btn" disabled={busy}>
                    پیشنهاد قیمت
                  </button>
                </form>
              )}
          </section>
          {(role === "operator" ||
            shipment.delivery_otp ||
            (shipment.penalty_amount || 0) > 0) && (
            <section className="card detail-section">
              <h2>بارنامه، تحویل و عملیات</h2>
              {shipment.delivery_otp && role !== "driver" && (
                <p>کد تحویل برای صاحب بار: <b>{toPersianDigits(shipment.delivery_otp)}</b></p>
              )}
              {shipment.penalty_amount != null && shipment.penalty_amount > 0 && (
                <p>جریمه تأخیر: {money(shipment.penalty_amount)}</p>
              )}
              {role === "operator" && ["assigned", "loading"].includes(shipment.status) && (
                <div className="shipment-actions">
                  <form
                    className="rating-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void mutate(
                        "shipments/" + shipment.id + "/replace/",
                        { reason: replaceReason },
                        "راننده کنار رفت و بار دوباره آماده تخصیص است.",
                      );
                    }}
                  >
                    <label>دلیل جایگزینی راننده<LocalizedInput value={replaceReason} onValueChange={(inputValue) => setReplaceReason(inputValue)} required /></label>
                    <button className="secondary-btn" disabled={busy}>جایگزینی راننده</button>
                  </form>
                </div>
              )}
              {role === "driver" && shipment.waybill_sent && !shipment.waybill_verified && (
                <form
                  className="rating-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void mutate(
                      "shipments/" + shipment.id + "/waybill/",
                      { action: "confirm", code: waybillCode },
                      "کد بارنامه تأیید شد.",
                    );
                  }}
                >
                  <label>کد بارنامه<LocalizedInput inputMode="numeric" value={waybillCode} onValueChange={(inputValue) => setWaybillCode(inputValue)} required /></label>
                  <button className="btn" disabled={busy}>تأیید کد</button>
                </form>
              )}
              {role === "operator" && ["in_transit", "delivered", "completed"].includes(shipment.status) && (
                <form
                  className="rating-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const force = (event.currentTarget.elements.namedItem("force") as HTMLInputElement).checked;
                    void mutate(
                      "shipments/" + shipment.id + "/penalty/",
                      { delay_minutes: Number(delayMinutes || 0), force_majeure: force, reason: penaltyReason },
                      "جریمه تأخیر ثبت شد.",
                    );
                  }}
                >
                  <label>دقیقه تأخیر<LocalizedInput inputMode="numeric" value={delayMinutes} onValueChange={(inputValue) => setDelayMinutes(inputValue)} /></label>
                  <label>فورس‌ماژور<input name="force" type="checkbox" /></label>
                  <label>دلیل فورس‌ماژور<LocalizedInput value={penaltyReason} onValueChange={(inputValue) => setPenaltyReason(inputValue)} /></label>
                  <button className="secondary-btn" disabled={busy}>ثبت جریمه</button>
                </form>
              )}
              {role === "operator" && (
                <form
                  className="rating-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void mutate("shipments/" + shipment.id + "/note/", { body: opsNote }, "یادداشت ثبت شد.");
                  }}
                >
                  <label>یادداشت یا شرح تماس<LocalizedInput value={opsNote} onValueChange={(inputValue) => setOpsNote(inputValue)} required /></label>
                  <button className="secondary-btn" disabled={busy}>ثبت یادداشت</button>
                </form>
              )}
              {role === "operator" && (
                <p><a href={"/api/shipments/" + shipment.id + "/dossier/"}>دانلود پرونده</a></p>
              )}
            </section>
          )}
          {driverView && !driverPreview && !driverHistory && (
            <DriverTrip
              shipment={shipment}
              busy={busy}
              mutate={mutate}
            />
          )}
          {Boolean(shipment.offers?.length) && (
            <section className="card detail-section">
              <h2>پیشنهادهای حمل</h2>
              {shipment.offers.map((o) => (
                <div className="list-row" key={o.id}>
                  <div>
                    <b>{o.driver_name}</b>
                    <p>{o.note || "آماده هماهنگی حمل"}</p>
                  </div>
                  <strong>{money(o.amount)}</strong>
                </div>
              ))}
            </section>
          )}
          {driverHistory && shipment.status !== "cancelled" && shipment.pod && (
            <section className="card detail-section">
              <h2>خلاصهٔ تحویل</h2>
              <dl className="detail-grid">
                <div><dt>تأیید تحویل</dt><dd>{shipment.pod.verified ? "کد تحویل تأیید شد" : shipment.pod.exception_reason ? "تحویل بدون کد ثبت شد" : "در انتظار تأیید"}</dd></div>
                {shipment.pod.photo_count > 0 && <div><dt>تصاویر تحویل</dt><dd>{number(shipment.pod.photo_count)}</dd></div>}
                {shipment.pod.exception_reason && <div><dt>دلیل تحویل جایگزین</dt><dd>{shipment.pod.exception_reason}</dd></div>}
              </dl>
            </section>
          )}
          {!driverPreview && (!driverView || driverHistory) && shipment.waybill?.photo_url && (
            <section className="card detail-section">
              <h2>بارنامه</h2>
              <SavedAttachment
                url={shipment.waybill.photo_url}
                downloadUrl={shipment.waybill.photo_url + "?download=1"}
                name={shipment.waybill.photo_name || "بارنامه"}
                image={!shipment.waybill.photo_name || isImageName(shipment.waybill.photo_name)}
              />
            </section>
          )}
          {!driverPreview && (!driverView || driverHistory) && Boolean(shipment.pod?.photos?.length) && (
            <section className="card detail-section">
              <h2>تصاویر تحویل</h2>
              <div className="attachment-grid">
                {shipment.pod?.photos?.map((photo) => <SavedAttachment key={photo.id} {...photo} />)}
              </div>
            </section>
          )}
          {!driverPreview && <section className="card detail-section">
            <div className="card-head">
              <h2>اسناد و پیوست‌ها</h2>
              {(role !== "driver" || shipment.driver === user?.id) && (
                <PhotoUploadPicker accept=".pdf,.png,.jpg,.jpeg" disabled={busy}
                  onUpload={(file) => uploadDocument(file, "documents")}>
                  <Paperclip size={16} /> {role === "owner" ? "افزودن سند یا تصویر" : "افزودن سند"}
                </PhotoUploadPicker>
              )}
            </div>
            {shipment.documents?.length ? (
              <div className="photo-gallery">
                {shipment.documents.map((doc) => {
                  const image = doc.is_image ?? isImageName(doc.name);
                  const canManage = image && role === "owner" && user?.id === shipment.owner &&
                    doc.uploaded_by === user.id;
                  return (
                    <div className="photo-gallery-item" key={doc.id}>
                      <SavedAttachment name={doc.name} url={doc.url} image={image} />
                      {canManage && (
                        <PhotoActions name={doc.name} disabled={busy}
                          onReplace={(file) => managePhoto(doc.id, file)}
                          onRemove={() => void managePhoto(doc.id)} />
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty
                title="هنوز سندی بارگذاری نشده"
              />
            )}
          </section>}
          {!driverPreview && <LiveLocation
            key={shipment.id}
            shipment={shipment}
            canShare={
              role === "driver" &&
              shipment.driver === user?.id &&
              ["waybill", "in_transit", "near_destination"].includes(shipment.status)
            }
          />}
          {role !== "inspector" && !driverPreview && (
            <ShipmentChat shipmentId={shipment.id} role={role} />
          )}
          {role === "inspector" && shipment.inspector === user?.id &&
            (stage ? (
              <InspectorVisit
                key={shipment.id + ":" + stage}
                shipment={shipment}
                stage={stage}
                onSaved={() => reload?.()}
              />
            ) : ["assigned", "en_route_pickup"].includes(shipment.status) ? (
              <p className="info-note">بازرسی بارگیری بعد از ثبت رسیدن راننده به محل بارگیری در دسترس است.</p>
            ) : null)}
          {role === "operator" &&
            shipment.inspections?.some((item) => item.review_status === "submitted") && (
              <section className="card detail-section">
                <h2>تصمیم بازرسی</h2>
                {shipment.inspections
                  .filter((item) => item.review_status === "submitted")
                  .map((item) => (
                    <form
                      key={item.id}
                      className="rating-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const data = new FormData(event.currentTarget);
                        void mutate(
                          "inspections/" + item.id + "/decision/",
                          {
                            decision: String(data.get("decision") || "approved"),
                            note: String(data.get("note") || ""),
                          },
                          "تصمیم بازرسی ثبت شد.",
                        );
                      }}
                    >
                      <p>
                        {item.stage === "loading" ? "بارگیری" : "تحویل"} · منتظر مرکز عملیات
                      </p>
                      <label>
                        تصمیم
                        <select name="decision" defaultValue="approved">
                          <option value="approved">تأیید</option>
                          <option value="corrected">تأیید با اصلاح</option>
                          <option value="stopped">توقف بار</option>
                        </select>
                      </label>
                      <label>
                        یادداشت الزامی (حداقل ۳ نویسه)
                        <LocalizedInput name="note" required minLength={3} placeholder="دلیل تصمیم" />
                      </label>
                      <button className="btn" disabled={busy}>
                        ثبت تصمیم
                      </button>
                    </form>
                  ))}
              </section>
            )}
          {!driverPreview && <section className="card detail-section">
            <h2>گزارش‌های بازرسی</h2>
            {shipment.inspections?.length ? (
              shipment.inspections.map((i) => (
                <div className="inspection-row" key={i.id}>
                  <ShieldCheck size={24} />
                  <div>
                    <b>
                      بازرسی {i.stage === "loading" ? "بارگیری" : "تحویل"} محمولهٔ {shipment.title} ·{" "}
                      <bdi>{toPersianDigits(shipment.code)}</bdi> ·{" "}
                      {inspectionStatus(i).label}
                    </b>
                    <p>
                      پلمب: {i.seal_number} · {date(i.created_at)}
                    </p>
                    <p>{i.notes}</p>
                    {inspectionStatus(i).next && <p>{inspectionStatus(i).next}</p>}
                    {Boolean(i.photos?.length) && (
                      <div className="attachment-grid">
                        {i.photos?.map((photo) => (
                          <SavedAttachment key={photo.id} url={photo.preview_url || photo.url} name={photo.name || "عکس بازرسی"} image />
                        ))}
                      </div>
                    )}
                    {driverView && i.decision && (
                      <p>
                        {({ pending: "در انتظار بررسی", approved: "تأیید شد", corrected: "تأیید با اصلاح", stopped: "توقف بار" } as Record<string, string>)[i.decision]}
                        {i.decision_note && " · " + i.decision_note}
                      </p>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <p className="muted">
                گزارشی ثبت نشده است. حرکت و تأیید نهایی به بازرسی موفق نیاز
                دارند.
              </p>
            )}
          </section>}
        </div>
        {!driverPreview && <aside className="card timeline-card">
          <h2>{participantView ? "گیرنده بار" : "سابقهٔ محموله"}</h2>
          {shipment.recipient_name && (
            <p>{participantView ? shipment.recipient_name : "گیرندهٔ بار " + shipment.recipient_name}</p>
          )}
          <ol className="timeline">
            {shipment.events?.map((e, i) => (
              <li
                key={e.id}
                className={i === shipment.events.length - 1 ? "latest" : ""}
              >
                <i />
                <b>{statuses[e.status]}</b>
                <p>{e.note}</p>
                <small>
                  {e.actor_name} · {date(e.created_at)}
                </small>
              </li>
            ))}
          </ol>
        </aside>}
      </div>
    </>
  );
}
