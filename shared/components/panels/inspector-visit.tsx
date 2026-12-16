"use client";
import { LocalizedInput, LocalizedTextarea } from "@/components/input-normalizer";
import { api, type Shipment } from "@/lib/api";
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
  const status = shipment.status === "on_hold" && shipment.hold_resume
    ? shipment.hold_resume
    : shipment.status;
  if (["near_destination", "delivered"].includes(status)) return "delivery";
  if (["arrived_pickup", "loading", "waybill", "on_hold"].includes(status)) return "loading";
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
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(kind: string, file: File, id?: number) {
    const body = new FormData();
    body.set("file", file);
    body.set("kind", kind);
    if (id !== undefined) body.set("photo_id", String(id));
    setBusy(true);
    setError("");
    try {
      const saved = await api<NonNullable<Shipment["inspections"]>[number]>(
        "shipments/" + shipment.id + "/inspection-photos/",
        "POST",
        body,
      );
      setPhotos(saved.photos || []);
    } catch (reason) {
      setError((reason as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(finalize: boolean) {
    setBusy(true);
    setError("");
    try {
      await api("shipments/" + shipment.id + "/inspection-report/", "POST", {
        stage,
        checklist: items,
        seal_number: seal,
        notes: note,
        finalize,
      });
      await onSaved();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card detail-section">
      <h2>بازرسی {stage === "loading" ? "بارگیری" : "تحویل"} محمولهٔ {shipment.title} · <bdi>{shipment.code}</bdi></h2>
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
      <div className="wizard-actions">
        {KINDS.map(([kind, label]) => (
          <PhotoUploadPicker key={kind} accept="image/png,image/jpeg" disabled={busy}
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
              <PhotoUploadPicker accept="image/png,image/jpeg" disabled={busy}
                inputLabel={`جایگزینی عکس بازرسی ${index + 1}`}
                onUpload={(file) => upload(photo.kind, file, photo.id)}>
                جایگزینی عکس
              </PhotoUploadPicker>
            </div>
          ))}
        </div>
      )}
      <label>
        یادداشت
        <LocalizedTextarea value={note} onValueChange={(inputValue) => setNote(inputValue)} rows={3} />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="wizard-actions">
        <button className="secondary-btn" type="button" disabled={busy} onClick={() => void submit(false)}>
          ذخیره پیش‌نویس
        </button>
        <button className="btn" type="button" disabled={busy} onClick={() => void submit(true)}>
          ارسال به مرکز عملیات
        </button>
      </div>
    </section>
  );
}
