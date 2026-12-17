"use client";
import ReviewField from "./review-field";

import { toPersianDigits } from "@/lib/digits";
import { ImagePlus } from "lucide-react";
import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { isImageName, PhotoUploadPicker, SavedAttachment } from "./upload-preview";

export function IdentityPhoto({
  label,
  url,
  status,
  note,
  locked = false,
  disabled = false,
  keepUploadInView = false,
  onUpload,
}: {
  label: string;
  url?: string;
  status?: string;
  note?: string;
  locked?: boolean;
  disabled?: boolean;
  keepUploadInView?: boolean;
  onUpload: (file: File) => Promise<void>;
}) {
  const [uploaded, setUploaded] = useState(0);
  const card = useRef<HTMLElement>(null);
  const uploadTop = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (uploadTop.current === null || !card.current) return;
    const top = card.current.getBoundingClientRect().top;
    window.scrollBy({
      top: top - Math.max(0, uploadTop.current),
      behavior: "instant",
    });
    uploadTop.current = null;
  }, [uploaded]);

  async function upload(file: File) {
    if (!isImageName(file.name)) {
      throw new Error("تصویر JPG، PNG یا WEBP انتخاب کنید.");
    }
    if (keepUploadInView && card.current) {
      uploadTop.current = card.current.getBoundingClientRect().top;
    }
    try {
      await onUpload(file);
      setUploaded((count) => count + 1);
    } catch (reason) {
      uploadTop.current = null;
      throw reason;
    }
  }

  return (
    <article className="credential identity-photo" ref={card}>
      <h3>{label}</h3>
      <p className="muted">{url ? status || "بارگذاری شد" : "بارگذاری نشده"}</p>
      {note && <p className="info-note">{note}</p>}
      {url && <SavedAttachment url={url} name={label} image />}
      {!locked && (
        <PhotoUploadPicker
          inputLabel={label}
          disabled={disabled}
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onUpload={upload}
        >
          <ImagePlus size={16} aria-hidden="true" />
          {url ? "جایگزینی تصویر" : "انتخاب تصویر"}
        </PhotoUploadPicker>
      )}
    </article>
  );
}

export function IdentityDetails({
  fields,
  tableLabel,
}: {
  fields: { label: string; value?: ReactNode; correctionHref?: string }[];
  tableLabel?: string;
}) {
  const display = (value: ReactNode) =>
    typeof value === "string" && value ? <bdi>{toPersianDigits(value)}</bdi> : value || "—";
  if (tableLabel) {
    return (
      <div className="table-wrap">
        <table className="identity-details-table" aria-label={tableLabel}>
          <tbody>
            {fields.map(({ label, value }) => (
              <tr key={label}><th scope="row">{label}</th><td>{display(value)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div className="detail-grid">
      {fields.map(({ label, value, correctionHref }) => (
        <div key={label}>
          <ReviewField label={label} href={correctionHref}
            value={typeof value === "string" && value ? <bdi>{toPersianDigits(value)}</bdi> : value || "—"} />
        </div>
      ))}
    </div>
  );
}
