"use client";

import { useEffect, useState, type ReactNode } from "react";

export const isImageName = (name: string) => /\.(jpe?g|png|webp)$/i.test(name);

export function previewSource(file: File) {
  const image =
    ["image/jpeg", "image/png", "image/webp"].includes(file.type) || isImageName(file.name);
  return image ? URL.createObjectURL(file) : "";
}

export function UploadPreview({
  file,
  url,
  busy,
  onConfirm,
  onCancel,
}: {
  file: File;
  url: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="upload-preview">
      {url ? (
        <img src={url} alt={"پیش‌نمایش " + file.name} />
      ) : (
        <p className="muted">فایل انتخاب‌شده: {file.name}</p>
      )}
      <div className="wizard-actions">
        <button type="button" className="btn" disabled={busy} onClick={onConfirm}>
          تأیید و ارسال
        </button>
        <button
          type="button"
          className="secondary-btn"
          disabled={busy}
          onClick={onCancel}
        >
          انصراف
        </button>
      </div>
    </div>
  );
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

export function SelectedUploadPreviews({ files }: { files: readonly File[] }) {
  if (!files.length) return null;
  return (
    <div className="attachment-grid full">
      {files.map((file, index) => (
        <SelectedPhoto key={file.name + ":" + file.lastModified + ":" + index} file={file} />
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
  labelClassName?: string;
  inputLabel?: string;
  onUpload: (file: File) => Promise<unknown>;
}) {
  const [pending, setPending] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const url = pending?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [pending]);

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      if (await onUpload(pending.file) !== false) setPending(null);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="photo-upload-picker">
      <label className={labelClassName}>
        {children}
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
            if (file) {
              setError("");
              setPending({ file, url: previewSource(file) });
            }
          }}
        />
      </label>
      {pending && (
        <UploadPreview
          {...pending}
          busy={busy || disabled}
          onConfirm={() => void confirm()}
          onCancel={() => { setPending(null); setError(""); }}
        />
      )}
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
      <figcaption>
        <a className="text-link" href={downloadUrl} download>دانلود {name}</a>
      </figcaption>
    </figure>
  );
}
