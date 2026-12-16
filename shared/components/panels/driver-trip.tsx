"use client";
import { inputRules } from "@/lib/input-validation";
import { inspectionStatus } from "@/lib/inspection-status";
import { LocalizedInput, LocalizedTextarea } from "@/components/input-normalizer";
import { api, type Shipment } from "@/lib/api";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import type { Mutate } from "@/lib/workspace-types";
import { isImageName, PhotoUploadPicker, SavedAttachment } from "../upload-preview";

const STEPS = [
  ["assigned", "قبول‌شده"],
  ["en_route_pickup", "در حرکت به بارگیری"],
  ["arrived_pickup", "رسیده به بارگیری"],
  ["loading", "تأیید متصدی"],
  ["waybill", "بارنامه"],
  ["in_transit", "در مسیر"],
  ["near_destination", "نزدیک مقصد"],
  ["delivered", "تحویل بار"],
  ["completed", "تکمیل‌شده"],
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
  const [photos, setPhotos] = useState(shipment.pod?.photo_count || 0);
  const [deliveryPhotos, setDeliveryPhotos] = useState(shipment.pod?.photos || []);
  const index = STEPS.findIndex((step) => step[0] === shipment.status);
  const inspection = shipment.inspections?.find((item) => item.stage === "loading");
  const next: Record<string, [string, string]> = {
    assigned: ["en_route_pickup", "شروع حرکت به بارگیری"],
    en_route_pickup: ["arrived_pickup", "رسیدم به محل بارگیری"],
    in_transit: ["near_destination", "به مقصد رسیدم"],
  };
  const move = next[shipment.status];
  const waybill = shipment.waybill;

  async function uploadPhoto(file: File, id?: number) {
    const body = new FormData();
    body.set("file", file);
    if (id !== undefined) body.set("photo_id", String(id));
    const saved = await api<{ count: number; id: number; name: string; url: string }>(
      "shipments/" + shipment.id + "/delivery-photos/",
      "POST",
      body,
    );
    setPhotos(saved.count);
    setDeliveryPhotos((items) => id === undefined ? [...items, saved] :
      items.map((photo) => photo.id === id ? saved : photo));
  }

  return (
    <section className="card detail-section driver-trip">
      <h2>مراحل مأموریت</h2>
      {shipment.sensitive && (
        <p className="info-note">این بار حساس است. اولویت بالاتر و متصدی اجباری.</p>
      )}
      {shipment.status === "on_hold" && (
        <p className="error">متوقف به‌خاطر بازرسی. تا اعلام اپراتور منتظر بمانید.</p>
      )}
      <ol className="trip-steps">
        {STEPS.map(([key, label], step) => (
          <li key={key} className={step < index ? "done" : step === index ? "current" : ""}>
            {key === "waybill" && waybill?.sms_sent ? "بارنامه صادر شد" : label}
            {step === index && key !== "completed" ? <small>در حال انجام...</small> : null}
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
            <p>در انتظار صدور بارنامه و ارسال کد توسط اپراتور...</p>
          )}
          {waybill?.sms_sent && !waybill.code_verified && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void mutate("shipments/" + shipment.id + "/waybill-verify/", { code });
              }}
            >
              <label>
                کد پیامک‌شده را وارد کنید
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
            <p>کد تأیید شد. در انتظار بارگذاری عکس بارنامه توسط اپراتور...</p>
          )}
          {waybill?.photo_url && (
            <SavedAttachment url={waybill.photo_url} name={waybill.photo_name || "بارنامه"}
              image={!waybill.photo_name || isImageName(waybill.photo_name)}
              downloadUrl={waybill.photo_url + "?download=1"} />
          )}
          {shipment.destination_locked && (
            <p className="muted">آدرس دقیق پس از صدور بارنامه نمایش داده می‌شود.</p>
          )}
        </div>
      )}
      {move && (
        <button
          className="btn"
          disabled={busy || (move[0] === "in_transit" && (!waybill?.photo_url || !waybill.code_verified))}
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
          <p>حداقل ۳ عکس از پلمب و بار، سپس کد تحویل گیرنده.</p>
          <PhotoUploadPicker accept="image/jpeg,image/png" capture="environment" disabled={busy || photos >= 5} onUpload={uploadPhoto}>
            افزودن عکس ({photos} از ۳)
          </PhotoUploadPicker>
          {deliveryPhotos.length > 0 && (
            <div className="attachment-grid">
              {deliveryPhotos.map((photo, index) => (
                <div key={photo.id}>
                  <SavedAttachment {...photo} />
                  <PhotoUploadPicker accept="image/jpeg,image/png" capture="environment" disabled={busy}
                    inputLabel={`جایگزینی عکس تحویل ${index + 1}`} onUpload={(file) => uploadPhoto(file, photo.id)}>
                    جایگزینی عکس
                  </PhotoUploadPicker>
                </div>
              ))}
            </div>
          )}
          <button
            className="secondary-btn"
            type="button"
            disabled={busy}
            onClick={() => void mutate("shipments/" + shipment.id + "/delivery-code/", {})}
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
            <button className="btn" disabled={busy || photos < 3 || !inputRules.smsCode.accepts(code)}>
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
            <button className="secondary-btn" disabled={busy || photos < 3 || reason.trim().length < 5}>
              ثبت تحویل بدون کد
            </button>
          </form>
        </div>
      )}
      {["delivered", "completed", "cancelled"].includes(shipment.status) && (
        <p>
          <CheckCircle2 size={16} />{" "}
          {shipment.status === "cancelled" ? "مأموریت لغو شد" : "مأموریت به پایان این مرحله رسید"}
          {shipment.pod?.photo_count
            ? " · " + shipment.pod.photo_count + " عکس ثبت شد"
            : ""}
        </p>
      )}
    </section>
  );
}
