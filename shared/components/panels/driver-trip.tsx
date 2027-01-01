"use client";
import { inputRules } from "@/lib/input-validation";
import { inspectionStatus } from "@/lib/inspection-status";
import { LocalizedInput, LocalizedTextarea } from "@/components/input-normalizer";
import type { Shipment } from "@/lib/api";
import { toPersianDigits } from "@/lib/digits";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import type { Mutate } from "@/lib/workspace-types";
import { isImageName, SavedAttachment } from "../upload-preview";

const STEPS = [
  ["assigned", "در مسیر محل بارگیری"],
  ["arrived_pickup", "رسیدن به محل بارگیری"],
  ["loading", "بازرسی و بارگیری"],
  ["waybill", "صدور بارنامه"],
  ["in_transit", "در مسیر مقصد"],
  ["near_destination", "رسیدن به مقصد"],
  ["delivered", "تحویل بار"],
  ["completed", "تکمیل مأموریت"],
] as const;

export default function DriverTrip({
  shipment,
  busy,
  mutate,
}: {
  shipment: Shipment;
  busy: boolean;
  mutate: Mutate;
}) {
  const [code, setCode] = useState("");
  const [reason, setReason] = useState("");
  const pickupStatus = shipment.status === "en_route_pickup" ? "assigned" : shipment.status;
  const index = STEPS.findIndex((step) => step[0] === pickupStatus);
  const inspection = shipment.inspections?.find((item) => item.stage === "loading");
  const next: Record<string, [string, string]> = {
    assigned: ["arrived_pickup", "رسیدم به محل بارگیری"],
    en_route_pickup: ["arrived_pickup", "رسیدم به محل بارگیری"],
    in_transit: ["near_destination", "به مقصد رسیدم"],
  };
  const move = next[shipment.status];
  const waybill = shipment.waybill;

  return (
    <section className="card detail-section driver-trip">
      <h2>مراحل مأموریت</h2>
      {shipment.sensitive && (
        <p className="info-note">این بار حساس است، اولویت بالاتری دارد و حضور متصدی الزامی است.</p>
      )}
      {shipment.status === "on_hold" && (
        <p className="error">حمل بار متوقف شده است. تا اعلام اپراتور منتظر بمانید.</p>
      )}
      <ol className="trip-steps" aria-label="پیشرفت مأموریت">
        {STEPS.map(([key, label], step) => (
          <li key={key} className={step < index ? "done" : step === index ? "current" : ""}
            aria-current={step === index ? "step" : undefined}>
            <span>{key === "waybill" && waybill?.sms_sent ? "بارنامه صادر شد" : label}</span>
            {step === index && key !== "completed" && (
              <>{" "}<small className="trip-step-progress">در حال انجام</small></>
            )}
          </li>
        ))}
      </ol>
      {inspection && (
        <p className="info-note">
          بازرسی: {inspectionStatus(inspection).label}
          {inspectionStatus(inspection).next ? " · " + inspectionStatus(inspection).next : ""}
          {inspection.notes ? " — " + inspection.notes : ""}
        </p>
      )}
      {shipment.status === "arrived_pickup" && !inspection && (
        <p className="muted">در انتظار ثبت بازرسی توسط متصدی.</p>
      )}
      {shipment.status === "arrived_pickup" && inspection?.passed && (
        <p className="muted">اپراتور باید کد بارنامه را صادر کند.</p>
      )}
      {((["loading", "waybill"].includes(shipment.status) || waybill) &&
        ["loading", "waybill", "in_transit", "near_destination", "delivered", "completed"].includes(
          shipment.status,
        )) && (
        <div className="waybill-box">
          <h3>بارنامه</h3>
          {!waybill?.sms_sent && ["loading", "waybill"].includes(shipment.status) && (
            <p>منتظر بمانید تا اپراتور بارنامه را صادر کند و کد آن را بفرستد.</p>
          )}
          {waybill?.sms_sent && !waybill.code_verified && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void mutate("shipments/" + shipment.id + "/waybill-verify/", { code });
              }}
            >
              <label>
                کد پیامک‌شدهٔ بارنامه را وارد کنید
                <LocalizedInput
                  value={code}
                  rule="smsCode"
                  required
                  onValueChange={setCode}
                />
              </label>
              <button className="btn" disabled={busy || !inputRules.smsCode.accepts(code)}>
                تأیید کد
              </button>
            </form>
          )}
          {waybill?.code_verified && !waybill.photo_url && (
            <p>کد تأیید شد. منتظر بمانید تا اپراتور عکس بارنامه را بارگذاری کند.</p>
          )}
          {waybill?.photo_url && (
            <SavedAttachment url={waybill.photo_url} name={waybill.photo_name || "بارنامه"}
              image={!waybill.photo_name || isImageName(waybill.photo_name)}
              downloadUrl={waybill.photo_url + "?download=1"} />
          )}
          {shipment.destination_locked && (
            <p className="muted">نشانی دقیق پس از صدور بارنامه نمایش داده می‌شود.</p>
          )}
        </div>
      )}
      {move && (
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            void mutate("shipments/" + shipment.id + "/transition/", { status: move[0] })
          }
        >
          {move[1]}
        </button>
      )}
      {shipment.status === "waybill" && waybill?.photo_url && waybill.code_verified && (
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            void mutate("shipments/" + shipment.id + "/transition/", { status: "in_transit" })
          }
        >
          شروع حرکت
        </button>
      )}
      {shipment.status === "near_destination" && (
        <div className="pod-box">
          <h3>تحویل بار</h3>
          <p>کد تحویل را از گیرنده بگیرید و وارد کنید.</p>
          <button
            className="secondary-btn"
            type="button"
            disabled={busy}
            onClick={() => void mutate("shipments/" + shipment.id + "/delivery-code/", {}, "درخواست کد تحویل ثبت شد.")}
          >
            درخواست کد تحویل
          </button>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void mutate("shipments/" + shipment.id + "/pod/", { code, reason: "" });
            }}
          >
            <label>
              کد تحویل
              <LocalizedInput
                value={code}
                rule="smsCode"
                required
                onValueChange={setCode}
              />
            </label>
            <button className="btn" disabled={busy || !inputRules.smsCode.accepts(code)}>
              تأیید و ثبت تخلیه
            </button>
          </form>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void mutate("shipments/" + shipment.id + "/pod/", { code: "", reason });
            }}
          >
            <label>
              دلیل تحویل بدون کد
              <LocalizedTextarea
                value={reason}
                onValueChange={(inputValue) => setReason(inputValue)}
                placeholder="مثال: تحویل‌گیرنده کد را دریافت نکرد و اپراتور تأیید کرد"
              />
            </label>
            <button className="secondary-btn" disabled={busy || reason.trim().length < 5}>
              ثبت تحویل بدون کد
            </button>
          </form>
        </div>
      )}
      {["delivered", "completed", "cancelled"].includes(shipment.status) && (
        <p>
          <CheckCircle2 size={16} aria-hidden="true" />{" "}
          {shipment.status === "cancelled" ? "مأموریت لغو شد" : shipment.status === "completed" ? "مأموریت تکمیل شد" : "تحویل بار ثبت شد"}
          {shipment.pod?.photo_count
            ? " · " + toPersianDigits(shipment.pod.photo_count) + " عکس ثبت شد"
            : ""}
        </p>
      )}
    </section>
  );
}
