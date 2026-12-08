"use client";
import { SavedAttachment } from "./upload-preview";
import { fullName, splitFullName } from "@/lib/personal-name";
import { LocalizedInput } from "@/components/input-normalizer";
import { ActionForm, type Field } from "./forms";
import { api, type Page, type User } from "@/lib/api";
import { useEffect, useState } from "react";
import { IdentityDetails, IdentityPhoto } from "./identity-photo";
import Link from "@/lib/navigation";
import { Loading } from "./ui";
import { IdCard, ShieldCheck } from "lucide-react";

type IdentityFile = { id: number; slot: string; url: string };
type Identity = {
  id: number;
  id_type: string;
  status: string;
  note: string;
  updated_at: string;
  user_name: string;
  files: IdentityFile[];
};
const labels: Record<string, string> = {
  missing: "ارسال نشده",
  pending: "در انتظار بررسی",
  approved: "تأیید شد",
  rejected: "نیازمند اصلاح",
};
const identityTypes = [
  { value: "birth_certificate", label: "شناسنامه" },
  { value: "national_card", label: "کارت ملی" },
];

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
        {
          status,
          note: note[id] || "",
          submission: rows.find((row) => row.id === id)?.updated_at,
        },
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
            <div className="attachment-grid">
              {row.files.map((file) => (
                <SavedAttachment key={file.id} url={file.url} name={file.slot === "selfie" ? "سلفی" : "مدرک"} image />
              ))}
            </div>
          </div>
          {row.status === "pending" && row.files.length === 2 && (
            <div className="shipment-actions">
              <LocalizedInput
                value={note[row.id] || ""}
                maxLength={500}
                placeholder="یادداشت بررسی"
                onValueChange={(inputValue) =>
                  setNote((current) => ({ ...current, [row.id]: inputValue }))
                }
              />
              <button
                className="btn"
                onClick={() => void review(row.id, "approved")}
              >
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
  const [identity, setIdentity] = useState<Identity | null | undefined>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const userKycStatus = user.kyc_status;

  useEffect(() => {
    const controller = new AbortController();
    void api<Page<Identity>>(
      "owner-identity/",
      "GET",
      undefined,
      controller.signal,
    )
      .then((page) => {
        if (!controller.signal.aborted) setIdentity(page.results[0] ?? null);
      })
      .catch((reason: Error) => {
        if (!controller.signal.aborted) setError(reason.message);
      });
    return () => controller.abort();
  }, [userKycStatus]);

  const approved =
    userKycStatus === "approved" || identity?.status === "approved";
  const pending =
    identity?.status === "pending" &&
    identity.files.length === 2 &&
    Boolean(
      user.first_name && user.last_name && user.national_id && user.postal_code,
    );
  const locked = approved || pending;
  const status = approved
    ? "approved"
    : pending
      ? "pending"
      : identity?.status === "rejected"
        ? "rejected"
        : "missing";
  const type = identityTypes.find(
    (option) => option.value === identity?.id_type,
  );

  const fields: Field[] = [
    {
      name: "full_name",
      label: "نام و نام خانوادگی",
      value: fullName(user),
      required: true,
      maxLength: 301,
    },
    {
      name: "national_id",
      label: "کد ملی",
      value: user.national_id,
      required: true,
      maxLength: 10,
    },
    {
      name: "postal_code",
      label: "کد پستی",
      value: user.postal_code,
      required: true,
      maxLength: 10,
    },
  ];
  const complete = Boolean(
    user.first_name && user.last_name && user.national_id && user.postal_code,
  );

  async function saveProfile({
    full_name,
    ...details
  }: Record<string, string>) {
    onChange(
      await api<User>("auth/me/", "PATCH", {
        ...details,
        ...splitFullName(full_name, user),
      }),
    );
    setMessage("اطلاعات هویتی ذخیره شد.");
  }

  async function refreshUser() {
    onChange(await api<User>("auth/me/"));
  }

  async function chooseType(idType: string) {
    if (idType === identity?.id_type || busy) return;
    setError("");
    setBusy(true);
    try {
      setIdentity(
        await api<Identity>("owner-identity/", "POST", { id_type: idType }),
      );
      await refreshUser();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(slot: string, file: File) {
    if (!identity) return;
    const body = new FormData();
    body.set("file", file);
    body.set("slot", slot);
    body.set("id_type", identity.id_type);
    // Serialize the two slots so an older response cannot overwrite the newer status.
    setBusy(true);
    try {
      setIdentity(
        await api<Identity>(
          "owner-identity/" + identity.id + "/files/",
          "POST",
          body,
        ),
      );
      await refreshUser();
    } finally {
      setBusy(false);
    }
  }

  async function resubmit() {
    if (!identity) return;
    setBusy(true);
    setError("");
    try {
      setIdentity(
        await api<Identity>(
          "owner-identity/" + identity.id + "/submit/",
          "POST",
          {},
        ),
      );
      await refreshUser();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="owner-documents">
      <div className="page-heading">
        <h1>پرونده و مدارک من</h1>
      </div>
      <div className="owner-documents-sections">
        <section
          className="card form-card"
          aria-labelledby="owner-profile-title"
        >
          <div className="owner-documents-heading">
            <span className="owner-documents-icon">
              <IdCard size={20} aria-hidden="true" />
            </span>
            <h2 id="owner-profile-title">اطلاعات هویتی</h2>
          </div>
          {identity === undefined && userKycStatus === "pending" ? (
            <Loading />
          ) : locked ? (
            <IdentityDetails
              fields={[
                ...fields.map((field) => ({
                  label: field.label,
                  value: String(field.value || ""),
                })),
                { label: "موبایل", value: user.phone },
              ]}
            />
          ) : (
            <ActionForm fields={fields} onSubmit={saveProfile} />
          )}
          {message && (
            <p className="muted" role="status">
              {message}
            </p>
          )}
        </section>
        <section
          className="card form-card"
          aria-labelledby="owner-verification-title"
        >
          <div className="owner-documents-heading">
            <span className="owner-documents-icon">
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <h2 id="owner-verification-title">احراز هویت صاحب بار</h2>
            <span className={"badge " + status} role="status">
              <i aria-hidden="true" />
              {labels[status]}
            </span>
          </div>
          {identity === undefined && !error && <Loading />}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {identity?.note && <p className="info-note">{identity.note}</p>}
          {identity !== undefined && !locked && (
            <>
              <p className={complete ? "muted" : "info-note"}>
                {complete
                  ? "یک مدرک و سلفی با همان مدرک را بارگذاری کنید."
                  : "ابتدا اطلاعات هویتی را ذخیره کنید."}
              </p>
              {complete && (
                <div
                  className="owner-documents-types"
                  role="group"
                  aria-label="نوع مدرک"
                >
                  {identityTypes.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className="secondary-btn"
                      aria-pressed={type?.value === option.value}
                      disabled={busy}
                      onClick={() => void chooseType(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {type && identity && (complete || locked) && (
            <div className="credential-grid identity-photos">
              {["document", "selfie"].map((slot) => (
                <IdentityPhoto
                  key={type.value + slot}
                  label={
                    slot === "document"
                      ? type.value === "birth_certificate"
                        ? "صفحهٔ اول شناسنامه"
                        : "روی کارت ملی"
                      : "سلفی با " + type.label
                  }
                  url={identity.files.find((file) => file.slot === slot)?.url}
                  status={status === "missing" ? undefined : labels[status]}
                  locked={Boolean(locked)}
                  disabled={busy}
                  keepUploadInView
                  onUpload={(file) => upload(slot, file)}
                />
              ))}
            </div>
          )}
          {identity?.status === "rejected" &&
            complete &&
            identity.files.length === 2 && (
              <button
                className="btn"
                disabled={busy}
                onClick={() => void resubmit()}
              >
                ارسال دوباره برای بررسی
              </button>
            )}
          {approved && (
            <p className="info-note">
              <Link className="text-link" href="/owner/shipments/new">
                ثبت بار جدید
              </Link>
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
