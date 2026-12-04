"use client";
import { fullName, splitFullName } from "@/lib/personal-name";
import { api, type User } from "@/lib/api";
import Link from "@/lib/navigation";
import { describeVehicle } from "@/lib/vehicle-config";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActionForm, type Field } from "../forms";
import { IdentityDetails, IdentityPhoto } from "../identity-photo";
import { PanelError, usePanelRefresh } from "../panel-feedback";
import { Loading } from "../ui";
import VehicleWizard from "./vehicle-wizard";
import { PlatePreview } from "./iran-plate";

type Credential = {
  id: number;
  kind: string;
  label: string;
  status: string;
  url: string;
  note: string;
};
type Vehicle = NonNullable<User["vehicle"]>;
type RecordData = {
  user: User;
  profile: {
    national_id: string;
    license_number: string;
    status: string;
    review_note: string;
  };
  submission?: string;
  documents: Credential[];
  vehicle: Vehicle | null;
};
const labels: Record<string, string> = {
  draft: "در حال تکمیل",
  submitted: "در انتظار بررسی",
  approved: "تأیید شد",
  rejected: "نیازمند اصلاح",
  pending: "در انتظار بررسی",
};
const photoTypes = [
  { kind: "license", label: "عکس گواهینامه" },
  { kind: "license_selfie", label: "سلفی با گواهینامه" },
];
const steps = ["اطلاعات هویتی", "اطلاعات خودرو", "مدارک و ارسال"];

export default function Onboarding({
  driverId,
  onUserChange,
}: {
  driverId?: string;
  onUserChange?: (user: User) => void;
}) {
  const review = Boolean(driverId);
  const [data, setData] = useState<RecordData | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [decisions, setDecisions] = useState<
    Record<number, { status: string; note: string }>
  >({});
  const path = review ? "drivers/" + driverId + "/profile/" : "onboarding/";
  const loadVersion = useRef(0);
  const load = useCallback(
    async (silent = false) => {
      const version = ++loadVersion.current;
      try {
        const result = await api<RecordData>(path);
        if (version !== loadVersion.current) return;
        setData(result);
        onUserChange?.(result.user);
        setLoadError("");
      } catch (reason) {
        if (!silent && version === loadVersion.current)
          setLoadError((reason as Error).message);
      }
    },
    [path, onUserChange],
  );

  usePanelRefresh(() => load());
  useEffect(() => {
    void load();
    return () => {
      loadVersion.current++;
    };
  }, [load]);

  const status = data?.profile.status;
  useEffect(() => {
    if (review || status !== "submitted") return;
    const timer = window.setInterval(() => void load(true), 15000);
    return () => window.clearInterval(timer);
  }, [load, review, status]);

  if (loadError)
    return <PanelError error={loadError} retry={() => void load()} />;
  if (!data) return <Loading />;
  const p = data.profile;
  const locked = p.status === "approved" || p.status === "submitted";
  const editing = !review && !locked;
  const identityFields: Field[] = [
    {
      name: "full_name",
      label: "نام و نام خانوادگی",
      value: fullName(data.user),
      required: true,
      maxLength: 301,
    },
    {
      name: "national_id",
      label: "کد ملی",
      value: p.national_id,
      required: true,
      maxLength: 10,
    },
    {
      name: "license_number",
      label: "شماره گواهینامه",
      value: p.license_number || data.vehicle?.license_number,
      required: true,
      maxLength: 10,
    },
  ];
  const hasIdentity = Boolean(
    data.user.first_name &&
      data.user.last_name &&
      p.national_id &&
      p.license_number,
  );
  const saved = data.vehicle;
  const hasVehicle = Boolean(
    saved?.tractor_type &&
      saved.trailer_type &&
      saved.smart_card_number &&
      saved.license_number === p.license_number,
  );
  const maxStep = hasIdentity ? (hasVehicle ? 2 : 1) : 0;
  const current = step ?? maxStep;
  const configured = saved?.tractor_type
    ? describeVehicle(saved.tractor_type, saved.trailer_type || "", saved.specs)
    : null;
  const ready = photoTypes.every(({ kind }) =>
    data.documents.some(
      (doc) => doc.kind === kind && doc.status !== "rejected",
    ),
  );
  const listedPhotos =
    (review || locked) && !p.license_number && data.documents.length
      ? data.documents
      : photoTypes;

  async function upload(kind: string, file: File) {
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.set("kind", kind);
      body.set("file", file);
      await api("onboarding/documents/", "POST", body);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const result = await api<RecordData>("onboarding/submit/", "POST", {});
      setData(result);
      onUserChange?.(result.user);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <h1>
          {review ? "بررسی پروندهٔ " + data.user.name : "پرونده و مدارک من"}
        </h1>
        <span className={"badge " + p.status} role="status">
          {labels[p.status]}
        </span>
      </div>
      {p.review_note && <p className="info-note">{p.review_note}</p>}
      {editing && (
        <div className="onboarding-steps">
          {steps.map((label, index) => (
            <button
              key={label}
              type="button"
              className={current === index ? "active" : ""}
              aria-current={current === index ? "step" : undefined}
              disabled={index > maxStep || busy}
              onClick={() => setStep(index)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {editing && current === 0 && (
        <section className="card form-card">
          <h2>اطلاعات هویتی راننده</h2>
          <ActionForm
            fields={identityFields}
            submit="ذخیره و ادامه"
            onSubmit={async ({ full_name, ...fields }) => {
              const result = await api<RecordData>("onboarding/", "PATCH", {
                ...fields,
                ...splitFullName(full_name, data.user),
              });
              setData(result);
              onUserChange?.(result.user);
              setStep(1);
            }}
          />
        </section>
      )}
      {editing && current === 1 && (
        <section className="card form-card">
          <h2>اطلاعات خودرو</h2>
          <VehicleWizard
            initial={saved || undefined}
            identityLicense={p.license_number}
            onSubmit={async (payload) => {
              await api("vehicle/", "PUT", payload);
              await load();
              setStep(2);
            }}
          />
        </section>
      )}
      {(locked || review) && (
        <div className="settings-grid identity-layout">
          <section className="card form-card">
            <h2>اطلاعات هویتی راننده</h2>
            <IdentityDetails
              fields={[
                ...identityFields.map((field) => ({
                  label: field.label,
                  value: String(field.value || ""),
                })),
                { label: "موبایل", value: data.user.phone },
              ]}
            />
          </section>
          <section className="card form-card vehicle-review">
            <h2>اطلاعات خودرو</h2>
            <IdentityDetails
              fields={[
                {
                  label: "نوع کشنده",
                  value: configured?.tractor || saved?.kind,
                },
                { label: "نوع گاری", value: configured?.trailer },
                {
                  label: "پلاک",
                  value: saved?.plate ? (
                    <PlatePreview value={saved.plate} />
                  ) : undefined,
                },
                { label: "شماره هوشمند", value: saved?.smart_card_number },
                ...(configured?.fields.map((field) => ({
                  label: field.title,
                  value: field.value,
                })) || []),
              ]}
            />
          </section>
        </div>
      )}
      {(!editing || current === 2) && (
        <section className="card form-card identity-documents">
          <h2>مدارک راننده</h2>
          <div className="credential-grid identity-photos">
            {listedPhotos.map(({ kind, label }) => {
              const doc = data.documents.find((item) => item.kind === kind);
              const credential =
                doc &&
                (decisions[doc.id] || { status: doc.status, note: doc.note });
              return (
                <div key={kind}>
                  {p.license_number || !doc ? (
                    <IdentityPhoto
                      label={label}
                      url={doc?.url}
                      status={doc && labels[doc.status]}
                      locked={!editing}
                      disabled={busy}
                      onUpload={(file) => upload(kind, file)}
                    />
                  ) : (
                    <article className="credential">
                      <h3>{label}</h3>
                      <p className="muted">{labels[doc.status]}</p>
                      <a className="text-link" href={doc.url}>
                        دریافت مدرک
                      </a>
                    </article>
                  )}
                  {doc?.note && <p className="muted">{doc.note}</p>}
                  {review && p.status === "submitted" && doc && credential && (
                    <div className="credential">
                      <label>
                        نتیجهٔ بررسی {label}
                        <select
                          value={credential.status}
                          onChange={(event) =>
                            setDecisions({
                              ...decisions,
                              [doc.id]: {
                                ...credential,
                                status: event.target.value,
                              },
                            })
                          }
                        >
                          <option value="pending">بررسی نشده</option>
                          <option value="approved">تأیید</option>
                          <option value="rejected">رد</option>
                        </select>
                      </label>
                      <label>
                        یادداشت {label}
                        <input
                          value={credential.note}
                          onChange={(event) =>
                            setDecisions({
                              ...decisions,
                              [doc.id]: {
                                ...credential,
                                note: event.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {editing && (
            <button
              className="btn"
              disabled={busy || !hasIdentity || !hasVehicle || !ready}
              onClick={() => void submit()}
            >
              ارسال پرونده برای بررسی
            </button>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {!review &&
            p.status === "approved" &&
            data.user.driver_market_enabled && (
              <Link href="/driver/shipments" className="btn">
                مشاهده محموله‌ها
              </Link>
            )}
          {review && p.status === "submitted" && (
            <ActionForm
              fields={[
                {
                  name: "status",
                  label: "نتیجهٔ نهایی پرونده",
                  required: true,
                  options: [
                    { value: "approved", label: "تأیید پرونده" },
                    { value: "rejected", label: "برگشت برای اصلاح" },
                  ],
                },
                {
                  name: "note",
                  label: "توضیح نتیجه",
                  type: "textarea",
                  full: true,
                },
              ]}
              submit="ثبت نتیجه بررسی"
              onSubmit={async (fields) => {
                await api("drivers/" + driverId + "/review/", "POST", {
                  ...fields,
                  submission: data.submission,
                  documents: Object.entries(decisions)
                    .filter(([, item]) => item.status !== "pending")
                    .map(([id, item]) => ({ id: Number(id), ...item })),
                });
                setDecisions({});
                await load();
              }}
            />
          )}
        </section>
      )}
    </>
  );
}
