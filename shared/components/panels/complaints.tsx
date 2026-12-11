"use client";
import { SavedAttachment, SelectedUploadPreviews } from "../upload-preview";
import { usePortalRefresh } from "@/lib/realtime";
import { LocalizedTextarea } from "@/components/input-normalizer";
import { toPersianDigits } from "@/lib/digits";
import {
  api,
  complaintStatuses,
  complaintTypes,
  date,
  type Page,
  type Role,
  type Shipment,
} from "@/lib/api";
import { ClipboardList, FilePlus, Images, Send } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Badge, Empty } from "../ui";

type Complaint = {
  id: number;
  type: string;
  shipment: number | null;
  shipment_code: string;
  description: string;
  status: string;
  created_at: string;
  user_name: string;
  messages: { id: number; author_name: string; role: string; body: string }[];
  photos: { id: number; url: string }[];
};

export default function Complaints({ role }: { role: Role }) {
  const [items, setItems] = useState<Page<Complaint> | null>(null);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [selectedPhotos, setSelectedPhotos] = useState<File[]>([]);
  const photoCount = selectedPhotos.length;
  const isOwner = role === "owner";
  const photoLimit = 10;

  async function load(keep?: number) {
    const page = await api<Page<Complaint>>("complaints/");
    setItems(page);
    setSelected((current) => {
      const id = keep || current?.id;
      return page.results.find((item) => item.id === id) || current;
    });

  }

  useEffect(() => {
    if (role === "owner") {
      void api<Page<Shipment>>("shipments/?page=1")
        .then((cargo) => setShipments(cargo.results))
        .catch((e: Error) => setError(e.message));
    }
  }, [role]);
  usePortalRefresh(true, (event) => event.type === "complaint.changed", async () => {
    await load();
    if (selected) {
      const detail = await api<Complaint>("complaints/" + selected.id + "/");
      setSelected((current) => current?.id === detail.id ? detail : current);
    }
  }, String(selected?.id || ""));


  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const shipment = String(data.get("shipment") || "");
    const files = data
      .getAll("photos")
      .filter((file): file is File => file instanceof File && file.size > 0)
      .slice(0, photoLimit);
    setBusy(true);
    setError("");
    try {
      const created = await api<Complaint>("complaints/", "POST", {
        type: String(data.get("type") || ""),
        shipment: shipment ? Number(shipment) : null,
        description: String(data.get("description") || ""),
      });
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        await api("complaints/" + created.id + "/photos/", "POST", body);
      }
      form.reset();
      setSelectedPhotos([]);
      await load(created.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!selected || !reply.trim()) return;
    setBusy(true);
    setError("");
    try {
      await api("complaints/" + selected.id + "/reply/", "POST", {
        body: reply.trim(),
      });
      setReply("");
      await load(selected.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function review(status: string) {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await api("complaints/" + selected.id + "/review/", "POST", { status });
      await load(selected.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const history = items?.results.length ? (
    items.results.map((item) => (
      <button
        key={item.id}
        type="button"
        className={
          "ticket-item " + (selected?.id === item.id ? "selected" : "")
        }
        aria-pressed={isOwner ? selected?.id === item.id : undefined}
        onClick={() => setSelected(item)}
      >
        <div>
          <b>{complaintTypes[item.type] || item.type}</b>
          <Badge status={item.status} />
        </div>
        <p>
          {!isOwner && item.user_name + " · "}
          {date(item.created_at)}
          {item.shipment_code
            ? " · " +
              (isOwner
                ? toPersianDigits(item.shipment_code)
                : item.shipment_code)
            : ""}
        </p>
      </button>
    ))
  ) : isOwner ? (
    <p className="owner-complaints-empty" role="status">
      {items
        ? "شکایتی ثبت نشده است"
        : error
          ? "سابقه در دسترس نیست"
          : "در حال بارگذاری…"}
    </p>
  ) : (
    <Empty title="شکایتی ثبت نشده است" />
  );

  const detail = selected ? (
    <>
      <div className="card-head">
        <div>
          <h2>{complaintTypes[selected.type] || selected.type}</h2>
          <p>
            {complaintStatuses[selected.status] || selected.status}
            {selected.shipment_code
              ? " · " +
                (isOwner
                  ? toPersianDigits(selected.shipment_code)
                  : selected.shipment_code)
              : ""}
          </p>
        </div>
      </div>
      <p className={isOwner ? "owner-complaints-description" : undefined}>
        {selected.description}
      </p>
      {selected.photos.length > 0 && (
        <div className="attachment-grid">
          {selected.photos.map((photo, index) => (
            <SavedAttachment key={photo.id} url={photo.url} name={"تصویر " + toPersianDigits(index + 1)} image />
          ))}
        </div>
      )}
      {selected.messages.map((message) => (
        <div className="list-row" key={message.id}>
          <div>
            <b>{message.author_name || "پیام"}</b>
            <p>{message.body}</p>
          </div>
        </div>
      ))}
      {!["resolved", "rejected"].includes(selected.status) &&
        ["owner", "operator"].includes(role) && (
          <form onSubmit={sendReply}>
            <label className="full">
              پیام
              <LocalizedTextarea
                value={reply}
                rows={3}
                onValueChange={(inputValue) => setReply(inputValue)}
              />
            </label>
            <button className="btn" disabled={busy || !reply.trim()}>
              ارسال پیام
            </button>
          </form>
        )}
      {role === "operator" && (
        <div className="shipment-actions">
          {Object.entries(complaintStatuses).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="secondary-btn"
              disabled={busy || selected.status === value}
              onClick={() => void review(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  ) : (
    <Empty title="یک شکایت را انتخاب کنید" />
  );

  const alert = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );

  if (isOwner) {
    return (
      <div className="owner-complaints">
        <div className="page-heading">
          <h1>ثبت شکایت</h1>
        </div>
        {alert}
        <div className="owner-complaints-layout">
          <section
            className="card owner-complaints-card"
            aria-labelledby="new-complaint-title"
          >
            <div className="owner-complaints-heading">
              <FilePlus size={20} aria-hidden="true" />
              <h2 id="new-complaint-title">شکایت جدید</h2>
            </div>
            <form className="form-grid owner-complaints-form" onSubmit={create}>
              <label>
                موضوع
                <select name="type" required defaultValue="">
                  <option value="">انتخاب کنید</option>
                  {Object.entries(complaintTypes).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>
                  محموله مرتبط <small>(اختیاری)</small>
                </span>
                <select name="shipment" defaultValue="">
                  <option value="">بدون محموله</option>
                  {shipments.map((item) => (
                    <option key={item.id} value={item.id}>
                      {toPersianDigits(item.code ?? "")} · {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="full">
                شرح شکایت
                <LocalizedTextarea
                  name="description"
                  required
                  minLength={10}
                  rows={4}
                />
              </label>
              <label className="full">
                <span>
                  تصاویر <small>(اختیاری)</small>
                </span>
                <span className="owner-complaints-picker">
                  <Images size={20} aria-hidden="true" />
                  <span>
                    <strong>انتخاب تصاویر</strong>
                    <small>
                      {photoCount
                        ? `${toPersianDigits(photoCount)} تصویر انتخاب شده`
                        : `JPG یا PNG · حداکثر ${toPersianDigits(photoLimit)} تصویر`}
                    </small>
                  </span>
                  <input
                    aria-label="انتخاب تصاویر"
                    name="photos"
                    type="file"
                    accept="image/jpeg,image/png"
                    multiple
                    onChange={(event) =>
                      setSelectedPhotos(Array.from(event.target.files ?? []).slice(0, photoLimit))
                    }
                  />
                </span>
              </label>
              <SelectedUploadPreviews files={selectedPhotos} />
              <div className="full owner-complaints-submit">
                <button className="btn" disabled={busy}>
                  <Send size={16} aria-hidden="true" />
                  {busy ? "در حال ثبت…" : "ثبت شکایت"}
                </button>
              </div>
            </form>
          </section>
          <div className="owner-complaints-history">
            <section
              className="card owner-complaints-card"
              aria-labelledby="complaint-history-title"
            >
              <div className="owner-complaints-heading">
                <ClipboardList size={20} aria-hidden="true" />
                <h2 id="complaint-history-title">سابقه شکایت‌ها</h2>
              </div>
              {history}
            </section>
            {selected && (
              <section
                className="card conversation owner-complaints-card"
                aria-label="جزئیات شکایت"
              >
                {detail}
              </section>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>ثبت شکایت</h1>
          <p>گزارش مشکل راننده، متصدی، کالا یا تأخیر، همراه با تصویر.</p>
        </div>
      </div>
      {alert}
      <div className="tickets-layout">
        <section className="card ticket-list">{history}</section>
        <section className="card conversation">{detail}</section>
      </div>
    </>
  );
}
