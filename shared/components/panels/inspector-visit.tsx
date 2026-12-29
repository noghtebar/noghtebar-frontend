"use client";
import { LocalizedInput, LocalizedTextarea } from "@/components/input-normalizer";
import { api, type Shipment } from "@/lib/api";
import { toPersianDigits } from "@/lib/digits";
import { inspectionStatus } from "@/lib/inspection-status";
import { useState } from "react";
import { PhotoUploadPicker, SavedAttachment } from "../upload-preview";

const CHECKLIST = [
  { key: "vehicle_present", label: "خودرو در محل بارگیری حاضر است" },
  { key: "vehicle_match", label: "خودرو با مأموریت می‌خواند" },
  { key: "cargo_identity", label: "هویت محموله با درخواست یکی است" },
  { key: "cargo_info", label: "اطلاعات ثبت‌شده بار درست است" },
  { key: "seal", label: "پلمب سالم است" },
  { key: "lashing", label: "مهار بار درست است" },
];

const KINDS = [
  ["seal", "عکس پلمب"],
  ["lashing", "عکس مهار"],
  ["cargo", "عکس کالا"],
  ["weighbridge_empty", "باسکول خالی"],
  ["weighbridge_full", "باسکول پر"],
] as const;

type Item = { key: string; label: string; checked: boolean; note: string };

export function inspectionStage(shipment: Pick<Shipment, "status" | "hold_resume">) {
  const status = shipment.status === "on_hold" ? shipment.hold_resume : shipment.status;
  if (status === "near_destination" || status === "delivered") return "delivery";
  if (status === "arrived_pickup" || status === "loading" || status === "waybill") return "loading";
  return null;
}

export default function InspectorVisit({
  shipment,
  stage,
  onSaved,
}: {
  shipment: Shipment;
  stage: "loading" | "delivery";
  onSaved: () => Promise<void> | void;
}) {
  const existing = shipment.inspections?.find((item) => item.stage === stage);
  const [items, setItems] = useState<Item[]>(() =>
    CHECKLIST.map((row) => {
      const saved = existing?.checklist?.find((item) => item.key === row.key);
      return {
        key: row.key,
        label: row.label,
        checked: Boolean(saved?.checked),
        note: saved?.note || "",
      };
    }),
  );
  const [photos, setPhotos] = useState(existing?.photos || []);
  const [seal, setSeal] = useState(existing?.seal_number || "");
  const [note, setNote] = useState(existing?.notes || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [savedLabel, setSavedLabel] = useState("");
  const status = existing && inspectionStatus(existing);
  const locked = existing?.review_status === "submitted" || existing?.passed;
  const incomplete = items.filter((item) => !item.checked);

  async function upload(kind: string, file: File, id?: number) {
    const body = new FormData();
    body.set("file", file);
    body.set("kind", kind);
    if (id !== undefined) body.set("photo_id", String(id));
    setUploading(true);
    setPhotoError("");
    try {
      const saved = await api<NonNullable<Shipment["inspections"]>[number]>(
        "shipments/" + shipment.id + "/inspection-photos/",
        "POST",
        body,
      );
      setPhotos(saved.photos || []);
    } catch (reason) {
      setPhotoError((reason as Error).message);
      return false;
    } finally {
      setUploading(false);
    }
  }

  async function submit(finalize: boolean) {
    if (finalize && !photos.length) {
      setPhotoError("حداقل یک عکس بازرسی لازم است.");
      return;
    }
    setBusy(true);
    setError("");
    setSavedLabel("");
    try {
      await api("shipments/" + shipment.id + "/inspection-report/", "POST", {
        stage,
        checklist: items,
        seal_number: seal,
        notes: note,
        finalize,
      });
      setSavedLabel(finalize ? "گزارش برای تصمیم اپراتور ارسال شد." : "پیش‌نویس ذخیره شد.");
      await onSaved();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card detail-section">
      <h2>بازرسی {stage === "loading" ? "بارگیری" : "تحویل"} محمولهٔ {shipment.title} · <bdi>{toPersianDigits(shipment.code)}</bdi></h2>
      <p className="info-note" role="status">{savedLabel || status?.label || "پیش‌نویس"}</p>
      {status?.next && <p>{status.next}</p>}
      {incomplete.length > 0 && (
        <p>موارد تأییدنشده · {incomplete.map((item) => item.label).join("، ")}</p>
      )}
      {!locked && <p>پیش‌نویس برای ادامهٔ کار خودتان ذخیره می‌شود. ارسال نهایی، گزارش را به اپراتور می‌فرستد.</p>}
      {error && <p className="error" role="alert">{error} ورودی‌ها در این فرم حفظ شده‌اند.</p>}
      {!locked && <div className="wizard-actions">
        <button className="secondary-btn" type="button" disabled={busy || uploading} onClick={() => void submit(false)}>
          ذخیره پیش‌نویس
        </button>
        <button className="btn" type="button" disabled={busy || uploading || !photos.length} onClick={() => void submit(true)}>
          ارسال به مرکز عملیات
        </button>
      </div>}
      <fieldset disabled={Boolean(locked || busy)}>
      {items.map((item) => (
        <label className="check-line" key={item.key}>
          <input
            type="checkbox"
            checked={item.checked}
            onChange={(event) =>
              setItems((current) =>
                current.map((row) =>
                  row.key === item.key ? { ...row, checked: event.target.checked } : row,
                ),
              )
            }
          />
          {item.label}
        </label>
      ))}
      <label>
        شماره پلمب
        <LocalizedInput value={seal} onValueChange={(inputValue) => setSeal(inputValue)} />
      </label>
      </fieldset>
      <h3>تصاویر بازرسی</h3>
      <p role="status">برای ارسال گزارش حداقل یک عکس لازم است. {photos.length.toLocaleString("fa-IR")} تصویر ثبت شده است.{uploading && " در حال بارگذاری…"}</p>
      {photoError && <p className="error" role="alert">{photoError}</p>}
      <div className="wizard-actions">
        {!locked && KINDS.map(([kind, label]) => (
          <PhotoUploadPicker key={kind} accept="image/png,image/jpeg" disabled={busy || uploading}
            onUpload={(file) => upload(kind, file)}>
            {label}
          </PhotoUploadPicker>
        ))}
      </div>
      {photos.length > 0 && (
        <div className="attachment-grid">
          {photos.map((photo, index) => (
            <div key={photo.id}>
              <SavedAttachment url={photo.preview_url || photo.url} name={photo.name || "عکس بازرسی"} image />
              {!locked && <PhotoUploadPicker accept="image/png,image/jpeg" disabled={busy || uploading}
                inputLabel={`جایگزینی عکس بازرسی ${index + 1}`}
                onUpload={(file) => upload(photo.kind, file, photo.id)}>
                جایگزینی عکس
              </PhotoUploadPicker>}
            </div>
          ))}
        </div>
      )}
      <label>
        یادداشت
        <LocalizedTextarea value={note} disabled={Boolean(locked || busy)} onValueChange={(inputValue) => setNote(inputValue)} rows={3} />
      </label>
    </section>
  );
}
