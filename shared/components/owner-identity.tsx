"use client";
import { SavedAttachment } from "./upload-preview";
import { fullName, splitFullName } from "@/lib/personal-name";
import { LocalizedInput } from "@/components/input-normalizer";
import { ActionForm, type Field } from "./forms";
import { api, type Page, type User } from "@/lib/api";
import Link from "@/lib/navigation";
import { useEffect, useRef, useState } from "react";
import { IdentityDetails, IdentityPhoto } from "./identity-photo";
import { Loading } from "./ui";
import { IdCard, ShieldCheck } from "lucide-react";

type IdentityFile = { id: number; slot: string; url: string; review_status?: string; review_note?: string };
type Identity = {
  id: number;
  id_type: string;
  status: string;
  note: string;
  updated_at: string;
  user_name: string;
  editable?: boolean;
  replacement_ready?: boolean;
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

const getReviewRows = () => api<Page<Identity>>("owner-identity/");

export function OwnerKycReview() {
  const [rows, setRows] = useState<Identity[]>([]);
  const [opened, setOpened] = useState<number | null>(null);
  const [note, setNote] = useState<Record<number, string>>({});
  const [images, setImages] = useState<Record<number, { status: string; note: string }>>({});
  const [error, setError] = useState("");
  useEffect(() => {
    void getReviewRows()
      .then((page) => setRows(page.results))
      .catch((reason) => setError((reason as Error).message));
  }, []);
  async function open(id: number) {
    setError("");
    try {
      const current = await api<Identity>("owner-identity/" + id + "/");
      setRows((rows) => rows.map((row) => row.id === id ? current : row));
      setOpened(id);
    } catch (reason) {
      setError((reason as Error).message);
    }
  }
  async function review(id: number, status: "approved" | "rejected") {
    setError("");
    const row = rows.find((item) => item.id === id);
    if (!row) return;
    try {
      const saved = await api<Identity>(
        "owner-identity/" + id + "/review/",
        "POST",
        {
          status,
          note: note[id] || "",
          submission: row.updated_at,
          files: Object.fromEntries(row.files.map((file) => [
            file.slot, images[file.id] ?? {
              status: file.review_status === "approved" ? "approved" : "",
              note: "",
            },
          ])),
        },
      );
      setRows((current) => current.map((row) => (row.id === id ? saved : row)));
      const page = await getReviewRows();
      setRows(page.results);
    } catch (reason) {
      setError((reason as Error).message);
    }
  }
  return (
    <section className="card">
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
            {opened !== row.id && (
              <button className="secondary-btn" onClick={() => void open(row.id)}>مشاهدهٔ پرونده</button>
            )}
            {opened === row.id && <div className="attachment-grid">
              {row.files.map((file) => {
                const label = file.slot === "selfie" ? "سلفی" : "مدرک";
                const decision = images[file.id] ?? {
                  status: file.review_status === "approved" ? "approved" : "",
                  note: "",
                };
                return (
                  <div key={file.id}>
                    <SavedAttachment url={file.url} name={label} image />
                    {file.review_status && <p>{labels[file.review_status]}</p>}
                    {file.review_note && <p>{file.review_note}</p>}
                    {row.status === "pending" && <>
                      <label>نتیجهٔ بررسی {label}
                        <select value={decision.status} onChange={(event) =>
                          setImages({ ...images, [file.id]: { ...decision, status: event.target.value } })}>
                          <option value="">انتخاب کنید</option>
                          <option value="approved">تأیید تصویر</option>
                          <option value="rejected">رد تصویر</option>
                        </select>
                      </label>
                      {decision.status === "rejected" && <label>دلیل رد {label}
                        <LocalizedInput value={decision.note} maxLength={500} onValueChange={(value) =>
                          setImages({ ...images, [file.id]: { ...decision, note: value } })} />
                      </label>}
                    </>}
                  </div>
                );
              })}
            </div>}
          </div>
          {opened === row.id && row.status === "pending" && row.files.length === 2 && (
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
  const identityVersion = useRef(0);
  const userKycStatus = user.kyc_status;

  const waiting = identity?.status === "pending";
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      const version = identityVersion.current;
      try {
        const page = await api<Page<Identity>>("owner-identity/", "GET", undefined, controller.signal);
        if (!controller.signal.aborted && version === identityVersion.current) {
          setIdentity(page.results[0] ?? null);
        }
      } catch (reason) {
        if (!controller.signal.aborted && version === identityVersion.current) {
          setError((reason as Error).message);
        }
      }
    };
    void refresh();
    const timer = waiting ? setInterval(() => void refresh(), 15000) : undefined;
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [userKycStatus, waiting]);

  const approved =
    userKycStatus === "approved" || identity?.status === "approved";
  const pending =
    identity?.status === "pending" &&
    identity.files.length === 2 &&
    Boolean(
      user.first_name && user.last_name && user.national_id && user.postal_code,
    );
  const locked = approved || identity?.status === "rejected" || identity?.editable === false;
  const typeLocked = identity?.files.length === 2;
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
      rule: "nationalId",
    },
    {
      name: "postal_code",
      label: "کد پستی",
      value: user.postal_code,
      required: true,
      rule: "postalCode",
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
    if (idType === identity?.id_type || busy || typeLocked) return;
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
      const saved = await api<Identity>(
        "owner-identity/" + identity.id + "/files/",
        "POST",
        body,
      );
      identityVersion.current++;
      setIdentity(saved);
      await refreshUser();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="owner-documents">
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
          {locked && identity?.status !== "rejected" && <p className="info-note">برای اصلاح پرونده از <Link href="/owner/tickets">مرکز پشتیبانی</Link> پیام بفرستید.</p>}
          {identity !== undefined && !locked && (
            <>
              {!complete && <p className="info-note">ابتدا اطلاعات هویتی را ذخیره کنید.</p>}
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
                      disabled={busy || (typeLocked && type?.value !== option.value)}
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
              {["document", "selfie"].map((slot) => {
                const file = identity.files.find((image) => image.slot === slot);
                return (
                <IdentityPhoto
                  key={type.value + slot}
                  label={
                    slot === "document"
                      ? type.value === "birth_certificate"
                        ? "صفحهٔ اول شناسنامه"
                        : "روی کارت ملی"
                      : "سلفی با " + type.label
                  }
                  url={file?.url}
                  status={file?.review_status === "pending" && status === "rejected"
                    ? "جایگزین شد · آمادهٔ ارسال"
                    : status === "missing" ? undefined : labels[file?.review_status || status]}
                  note={file?.review_note}
                  locked={Boolean(locked && (identity.status !== "rejected" || file?.review_status === "approved"))}
                  disabled={busy}
                  keepUploadInView
                  onUpload={(file) => upload(slot, file)}
                />
                );
              })}
            </div>
          )}
          {identity?.status === "rejected" && !identity.replacement_ready &&
            <p className="info-note">تصاویر دارای وضعیت «نیازمند اصلاح» را جایگزین کنید.</p>}
          {identity?.replacement_ready && (
            <button type="button" className="btn" disabled={busy} onClick={async () => {
              setBusy(true);
              setError("");
              try {
                setIdentity(await api<Identity>("owner-identity/" + identity.id + "/submit/", "POST", {}));
                await refreshUser();
              } catch (reason) {
                setError((reason as Error).message);
              } finally {
                setBusy(false);
              }
            }}>ارسال دوباره برای بررسی</button>
          )}
        </section>
      </div>
    </div>
  );
}
