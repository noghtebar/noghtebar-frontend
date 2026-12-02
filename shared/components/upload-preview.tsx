"use client";

export function previewSource(file: File) {
  const image =
    file.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(file.name);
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
      <p className="muted">عکس را بررسی کنید. با تأیید، برای احراز هویت ارسال می‌شود.</p>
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
