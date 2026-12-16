"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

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

export function EditablePhotoPreviews({
  files, disabled, onReplace, onRemove,
}: {
  files: readonly File[];
  disabled?: boolean;
  onReplace: (index: number, file: File) => void;
  onRemove: (index: number) => void;
}) {
  if (!files.length) return null;
  return (
    <div className="photo-gallery full">
      {files.map((file, index) => (
        <div className="photo-gallery-item" key={file.name + ":" + file.lastModified + ":" + index}>
          <SelectedPhoto file={file} />
          <div className="photo-gallery-actions">
            <label className="secondary-btn upload-btn">
              جایگزینی
              <input
                aria-label={`جایگزینی تصویر ${index + 1}`}
                className="sr-only"
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                disabled={disabled}
                onChange={(event) => {
                  const replacement = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (replacement) onReplace(index, replacement);
                }}
              />
            </label>
            <button
              type="button"
              className="danger-btn"
              aria-label={`حذف تصویر ${index + 1}`}
              disabled={disabled}
              onClick={() => onRemove(index)}
            >
              حذف
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function PhotoUploadPicker({
  children, accept, capture, disabled, inputLabel, labelClassName = "secondary-btn upload-btn", onUpload,
}: {
  children: ReactNode;
  accept: string;
  capture?: "environment" | "user";
  disabled?: boolean;
  inputLabel?: string;
  labelClassName?: string;
  onUpload: (file: File) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const uploading = useRef(false);
  const [error, setError] = useState("");

  async function upload(file: File) {
    if (disabled || uploading.current) return;
    uploading.current = true;
    setBusy(true);
    setError("");
    try {
      await onUpload(file);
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
          capture={capture}
          aria-label={inputLabel}
          disabled={busy || disabled}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void upload(file);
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
