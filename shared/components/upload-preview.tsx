"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";

export const isImageName = (name: string) => /\.(jpe?g|png|webp)$/i.test(name);

function previewSource(file: File) {
  const image =
    ["image/jpeg", "image/png", "image/webp"].includes(file.type) || isImageName(file.name);
  return image ? URL.createObjectURL(file) : "";
}

function SelectedPhoto({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const source = previewSource(file);
    setUrl(source);
    return () => { if (source) URL.revokeObjectURL(source); };
  }, [file]);
  return (
    <figure className="attachment-preview">
      {url && <img src={url} alt={"پیش‌نمایش " + file.name} />}
      <figcaption>{file.name}</figcaption>
    </figure>
  );
}

export const photoAccept = ".jpg,.jpeg,.png,image/jpeg,image/png";
export type DraftPhoto = { id: string; file: File };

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
    if (files.some((file) => !/\.(jpe?g|png)$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024)) {
      throw new Error("تصویر JPG یا PNG با حجم حداکثر ۱۰ مگابایت انتخاب کنید.");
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
        const saved = await api<{ id: string }>(existing ? path + existing.id + "/" : path, "POST", body)
          .catch((reason) => {
            if (existing && reason instanceof ApiError && reason.status === 404) {
              return api<{ id: string }>(path, "POST", body);
            }
            throw reason;
          });
        const photo = { id: saved.id, file };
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
      <PhotoUploadPicker accept={photoAccept} inputLabel={label} disabled={disabled || busy || photos.length >= 10}
        onUploadMany={change}>
        {label}
      </PhotoUploadPicker>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="photo-gallery">
      {photos.map((photo, index) => (
        <div className="photo-gallery-item" key={photo.id}>
          <SelectedPhoto file={photo.file} />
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
      <PhotoUploadPicker accept={photoAccept} inputLabel={"جایگزینی " + name} disabled={disabled} onUpload={onReplace}>
        جایگزینی
      </PhotoUploadPicker>
      <button type="button" className="danger-btn" aria-label={"حذف " + name} disabled={disabled} onClick={onRemove}>
        حذف
      </button>
    </div>
  );
}

export function PhotoUploadPicker({
  children, accept, capture, disabled, inputLabel, labelClassName = "secondary-btn upload-btn", onUpload, onUploadMany,
}: {
  children: ReactNode;
  accept: string;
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
          accept={accept}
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
