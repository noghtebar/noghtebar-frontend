"use client";
import { LocalizedInput } from "@/components/input-normalizer";
import { ActionForm } from "./forms";
import { api, type Page, type User } from "@/lib/api";
import { useEffect, useState, type FormEvent } from "react";
import { UploadPreview, previewSource } from "./upload-preview";

type IdentityFile = { id: number; slot: string; url: string };
type Identity = {
  id: number;
  id_type: string;
  status: string;
  note: string;
  user_name: string;
  files: IdentityFile[];
};
const labels: Record<string, string> = {
  missing: "ناقص",
  pending: "در انتظار بررسی",
  approved: "تأیید شد",
  rejected: "رد شد",
};

export function OwnerKycForm({
  user,
  onChange,
}: {
  user: User;
  onChange: (user: User) => void;
}) {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [idType, setIdType] = useState("national_card");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{
    slot: "document" | "selfie";
    file: File;
    url: string;
  } | null>(null);
  useEffect(() => {
    let alive = true;
    void api<Page<Identity>>("owner-identity/")
      .then((page) => {
        const current = page.results[0];
        if (!alive || !current) return;
        setIdentity(current);
        setIdType(current.id_type || "national_card");
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  async function saveType(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const saved = await api<Identity>("owner-identity/", "POST", {
        id_type: idType,
      });
      setIdentity(saved);
      onChange(await api<User>("auth/me/"));
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function stage(slot: "document" | "selfie", file: File) {
    if (pending?.url) URL.revokeObjectURL(pending.url);
    setPending({ slot, file, url: previewSource(file) });
  }
  function clearPending() {
    if (pending?.url) URL.revokeObjectURL(pending.url);
    setPending(null);
  }
  async function upload() {
    if (!identity || !pending) return;
    setBusy(true);
    setError("");
    try {
      const data = new FormData();
      data.set("slot", pending.slot);
      data.set("file", pending.file);
      setIdentity(
        await api<Identity>(
          "owner-identity/" + identity.id + "/files/",
          "POST",
          data,
        ),
      );
      clearPending();
      onChange(await api<User>("auth/me/"));
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card form-card">
      <h2>احراز هویت صاحب بار</h2>
      <p className="muted">
        وضعیت: {labels[user.kyc_status || identity?.status || "missing"]}
        {identity?.note ? " · " + identity.note : ""}
      </p>
      {user.kyc_status === "approved" ? (
        <p>هویت شما تأیید شده است.</p>
      ) : (
        <form onSubmit={saveType} className="form-grid">
          <label className="full">
            نوع مدرک
            <select value={idType} onChange={(event) => setIdType(event.target.value)}>
              <option value="national_card">کارت ملی</option>
              <option value="birth_certificate">شناسنامه</option>
            </select>
          </label>
          <button className="btn" disabled={busy}>
            ذخیره نوع مدرک
          </button>
          {identity && pending && (
            <div className="full">
              <UploadPreview
                file={pending.file}
                url={pending.url}
                busy={busy}
                onConfirm={() => void upload()}
                onCancel={clearPending}
              />
            </div>
          )}
          {identity && !pending && (
            <>
              <label>
                تصویر مدرک
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) stage("document", file);
                    event.target.value = "";
                  }}
                />
              </label>
              <label>
                سلفی با مدرک
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) stage("selfie", file);
                    event.target.value = "";
                  }}
                />
              </label>
            </>
          )}
          {error && <p className="error">{error}</p>}
        </form>
      )}
    </section>
  );
}

export function OwnerKycReview() {
  const [rows, setRows] = useState<Identity[]>([]);
  const [note, setNote] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  useEffect(() => {
    void api<Page<Identity>>("owner-identity/")
      .then((page) => setRows(page.results))
      .catch((reason) => setError((reason as Error).message));
  }, []);
  async function review(id: number, status: "approved" | "rejected") {
    setError("");
    try {
      const saved = await api<Identity>(
        "owner-identity/" + id + "/review/",
        "POST",
        { status, note: note[id] || "" },
      );
      setRows((current) => current.map((row) => (row.id === id ? saved : row)));
    } catch (reason) {
      setError((reason as Error).message);
    }
  }
  return (
    <section className="card">
      <div className="page-heading">
        <div>
          <h1>احراز هویت صاحب‌بارها</h1>
          <p>مدرک و سلفی را ببینید و نتیجه را ثبت کنید.</p>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      {rows.length === 0 && <p className="muted">درخواستی ثبت نشده است.</p>}
      {rows.map((row) => (
        <article className="list-row" key={row.id}>
          <div>
            <b>{row.user_name}</b>
            <p>
              {row.id_type === "birth_certificate" ? "شناسنامه" : "کارت ملی"} ·{" "}
              {labels[row.status] || row.status}
            </p>
            <p>
              {row.files.map((file) => (
                <a key={file.id} href={file.url}>
                  {file.slot === "selfie" ? "سلفی" : "مدرک"}{" "}
                </a>
              ))}
            </p>
          </div>
          {row.status === "pending" && (
            <div className="shipment-actions">
              <LocalizedInput
                value={note[row.id] || ""}
                maxLength={500}
                placeholder="یادداشت بررسی"
                onValueChange={(inputValue) => setNote((current) => ({ ...current, [row.id]: inputValue }))}
              />
              <button className="btn" onClick={() => void review(row.id, "approved")}>
                تأیید
              </button>
              <button
                className="danger-btn"
                onClick={() => void review(row.id, "rejected")}
              >
                رد
              </button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

export function OwnerDocuments({
  user,
  onChange,
}: {
  user: User;
  onChange: (user: User) => void;
}) {
  return (
    <>
      <div className="page-heading">
        <h1>پرونده و مدارک من</h1>
      </div>
      <div className="settings-grid">
        <section className="card form-card">
          <h2>اطلاعات هویتی</h2>
          <ActionForm
            fields={[
              {
                name: "national_id",
                label: "کد ملی",
                maxLength: 10,
                required: true,
                value: user.national_id,
              },
              {
                name: "postal_code",
                label: "کد پستی",
                maxLength: 10,
                required: true,
                value: user.postal_code,
              },
            ]}
            onSubmit={async (data) => {
              onChange(await api<User>("auth/me/", "PATCH", data));
            }}
          />
        </section>
        <OwnerKycForm user={user} onChange={onChange} />
      </div>
    </>
  );
}
