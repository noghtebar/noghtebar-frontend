"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";

export const isImageName = (name: string) => /\.(jpe?g|a?png|gif|avifs?|webp)$/i.test(name);
const photoAccept = "image/*,.heic,.heif,.avif,.tif,.tiff,.svg,.ico,.jp2,.psd,.tga,.qoi,.pcx,.pnm,.ppm,.pgm,.pbm";
const maxImageBytes = 20 * 1024 * 1024;
const maxPdfBytes = 10 * 1024 * 1024;
export type DraftPhoto = { id: string; file: File; previewUrl?: string };
type DraftPhotoUpload = { id: string; preview_url?: string };

function SelectedPhoto({ file, previewUrl }: DraftPhoto) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (previewUrl || !(file.type.startsWith("image/") || isImageName(file.name))) return;
    const source = URL.createObjectURL(file);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [file, previewUrl]);
  const source = previewUrl || url;
  return (
    <figure className="attachment-preview">
      {source && <img src={source} alt={"پیش‌نمایش " + file.name} />}
      <figcaption>{file.name}</figcaption>
    </figure>
  );
}

export function DraftPhotoGallery({
  purpose, photos, disabled, label, onChange, onBusy,
}: {
  purpose: "shipment" | "complaint";
  photos: readonly DraftPhoto[];
  disabled?: boolean;
  label: string;
  onChange: (photos: DraftPhoto[]) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = "draft-photos/" + purpose + "/";

  async function change(files: File[], existing?: DraftPhoto) {
    if (!existing && photos.length + files.length > 10) {
      throw new Error("حداکثر ۱۰ تصویر می‌توانید انتخاب کنید.");
    }
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      let next = [...photos];
      if (!files.length && existing) {
        await api(path + existing.id + "/", "DELETE");
        onChange(next.filter(({ id }) => id !== existing.id));
      }
      for (const file of files) {
        const body = new FormData();
        body.set("file", file);
        const saved = await api<DraftPhotoUpload>(existing ? path + existing.id + "/" : path, "POST", body)
          .catch((reason) => {
            if (existing && reason instanceof ApiError && reason.status === 404) {
              return api<DraftPhotoUpload>(path, "POST", body);
            }
            throw reason;
          });
        const photo = { id: saved.id, file, previewUrl: saved.preview_url };
        next = existing ? next.map((item) => item.id === existing.id ? photo : item) : [...next, photo];
        onChange(next);
      }
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <div className="full">
      <PhotoUploadPicker inputLabel={label} disabled={disabled || busy || photos.length >= 10}
        onUploadMany={change}>
        {label}
      </PhotoUploadPicker>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="photo-gallery">
      {photos.map((photo, index) => (
        <div className="photo-gallery-item" key={photo.id}>
          <SelectedPhoto {...photo} />
          <PhotoActions name={`تصویر ${index + 1}`} disabled={disabled || busy}
            onReplace={(file) => change([file], photo)}
            onRemove={() => void change([], photo).catch((reason: Error) => setError(reason.message))} />
        </div>
      ))}
      </div>
    </div>
  );
}

export function PhotoActions({ name, disabled, onReplace, onRemove }: {
  name: string;
  disabled?: boolean;
  onReplace: (file: File) => Promise<unknown>;
  onRemove: () => void;
}) {
  return (
    <div className="photo-gallery-actions">
      <PhotoUploadPicker inputLabel={"جایگزینی " + name} disabled={disabled} onUpload={onReplace}>
        جایگزینی
      </PhotoUploadPicker>
      <button type="button" className="danger-btn" aria-label={"حذف " + name} disabled={disabled} onClick={onRemove}>
        حذف
      </button>
    </div>
  );
}

export function PhotoUploadPicker({
  children, allowPdf = false, capture, disabled, inputLabel, labelClassName = "secondary-btn upload-btn", onUpload, onUploadMany,
}: {
  children: ReactNode;
  allowPdf?: boolean;
  capture?: "environment" | "user";
  disabled?: boolean;
  labelClassName?: string;
  inputLabel?: string;
} & (
  | { onUpload: (file: File) => Promise<unknown>; onUploadMany?: never }
  | { onUpload?: never; onUploadMany: (files: File[]) => Promise<unknown> }
)) {
  const [busy, setBusy] = useState(false);
  const uploading = useRef(false);
  const [error, setError] = useState("");

  async function upload(files: File[]) {
    if (disabled || uploading.current) return;
    uploading.current = true;
    setBusy(true);
    setError("");
    try {
      for (const file of files) {
        const pdf = allowPdf && /\.pdf$/i.test(file.name);
        if (file.size > (pdf ? maxPdfBytes : maxImageBytes)) {
          throw new Error(pdf ? "حجم فایل PDF حداکثر ۱۰ مگابایت است." : "حجم هر تصویر حداکثر ۲۰ مگابایت است.");
        }
        if (!file.size) throw new Error("فایل انتخاب‌شده خالی است.");
      }
      if (onUploadMany) await onUploadMany(files);
      else await onUpload(files[0]);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      uploading.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="photo-upload-picker">
      <label className={labelClassName}>
        {busy ? <span role="status">در حال بارگذاری…</span> : children}
        <input
          type="file"
          className="sr-only"
          accept={allowPdf ? photoAccept + ",.pdf,application/pdf" : photoAccept}
          multiple={Boolean(onUploadMany)}
          capture={capture}
          aria-label={inputLabel}
          disabled={busy || disabled}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (files.length) void upload(files);
          }}
        />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export function SavedAttachment({
  url, name, image = isImageName(name), downloadUrl = url,
}: {
  url: string;
  name: string;
  image?: boolean;
  downloadUrl?: string;
}) {
  const source = url + (url.includes("?") ? "&" : "?") + "preview=1";
  const [failedSource, setFailedSource] = useState("");
  return (
    <figure className="attachment-preview">
      {image && (failedSource === source ? (
        <p className="muted">پیش‌نمایش تصویر در دسترس نیست.</p>
      ) : (
        <img src={source} alt={name} loading="lazy" onError={() => setFailedSource(source)} />
      ))}
      {!image && <figcaption>
        <a className="text-link" href={downloadUrl} download>دانلود {name}</a>
      </figcaption>}
    </figure>
  );
}
