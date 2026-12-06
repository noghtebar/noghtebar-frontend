"use client";

import { toPersianDigits } from "@/lib/digits";
import { ImagePlus } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { previewSource, UploadPreview } from "./upload-preview";

export function IdentityPhoto({
  label,
  url,
  status,
  locked = false,
  disabled = false,
  keepUploadInView = false,
  onUpload,
}: {
  label: string;
  url?: string;
  status?: string;
  locked?: boolean;
  disabled?: boolean;
  keepUploadInView?: boolean;
  onUpload: (file: File) => Promise<void>;
}) {
  const [pending, setPending] = useState<{ file: File; url: string } | null>(
    null,
  );
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const card = useRef<HTMLElement>(null);
  const uploadTop = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (pending || uploadTop.current === null || !card.current) return;
    const top = card.current.getBoundingClientRect().top;
    window.scrollBy({
      top: top - Math.max(0, uploadTop.current),
      behavior: "instant",
    });
    uploadTop.current = null;
  }, [pending]);

  useEffect(() => {
    const source = pending?.url;
    return () => {
      if (source) URL.revokeObjectURL(source);
    };
  }, [pending]);

  async function upload() {
    if (!pending) return;
    if (keepUploadInView && card.current) {
      uploadTop.current = card.current.getBoundingClientRect().top;
    }
    setBusy(true);
    setError("");
    try {
      await onUpload(pending.file);
      setPending(null);
      setShow(false);
    } catch (reason) {
      uploadTop.current = null;
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="credential identity-photo" ref={card}>
      <h3>{label}</h3>
      <p className="muted">{url ? status || "بارگذاری شد" : "بارگذاری نشده"}</p>
      {url && (
        <div className="identity-photo-actions">
          <button
            type="button"
            className="text-link"
            aria-expanded={show}
            onClick={() => setShow(!show)}
          >
            {show ? "بستن پیش‌نمایش" : "دیدن تصویر"}
          </button>
        </div>
      )}
      {show && url && (
        <img
          className="identity-photo-image"
          src={url + "?preview=1"}
          alt={label}
        />
      )}
      {!locked && pending && (
        <UploadPreview
          file={pending.file}
          url={pending.url}
          busy={busy || disabled}
          onConfirm={() => void upload()}
          onCancel={() => {
            setPending(null);
            setError("");
          }}
        />
      )}
      {!locked && !pending && (
        <label className="secondary-btn upload-btn">
          <ImagePlus size={16} aria-hidden="true" />
          {url ? "جایگزینی تصویر" : "انتخاب تصویر"}
          <input
            aria-label={label}
            className="sr-only"
            type="file"
            disabled={disabled}
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              setError("");
              if (!/\.(jpe?g|png|webp)$/i.test(file.name)) {
                setError("تصویر JPG، PNG یا WEBP انتخاب کنید.");
                return;
              }
              setPending({ file, url: previewSource(file) });
            }}
          />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}

export function IdentityDetails({
  fields,
}: {
  fields: { label: string; value?: ReactNode }[];
}) {
  return (
    <dl className="detail-grid">
      {fields.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {typeof value === "string" && value ? (
              <bdi>{toPersianDigits(value)}</bdi>
            ) : (
              value || "—"
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
