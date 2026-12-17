"use client";
import { inputRules } from "@/lib/input-validation";
import { Chip, Step, StepButton, StepLabel, Stepper } from "@mui/material";
import { PanelError, usePanelRefresh } from "../panel-feedback";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, vehicles, number, type User } from "@/lib/api";
import Link from "@/lib/navigation";
import { formatJalali } from "@/lib/jalali-date";
import { ActionForm, type Field } from "../forms";
import VehicleWizard from "./vehicle-wizard";
import { describeVehicle } from "@/lib/vehicle-config";
import { Loading } from "../ui";
import { PhotoUploadPicker, SavedAttachment } from "../upload-preview";
type Credential = {
  id: number;
  kind: string;
  label: string;
  status: string;
  name: string;
  url: string;
  note: string;
};
type Profile = {
  national_id: string;
  birth_date: string;
  license_number?: string;
  license_expiry: string;
  insurance_expiry: string;
  emergency_name: string;
  emergency_phone: string;
  address: string;
  status: string;
  review_note: string;
};
type Vehicle = {
  kind: string;
  plate: string;
  capacity: number;
  license_number: string;
  available: boolean;
  tractor_type?: string;
  trailer_type?: string;
  smart_card_number?: string;
  specs?: Record<string, string>;
};
type RecordData = {
  user: User;
  profile: Profile;
  documents: Credential[];
  vehicle: Vehicle | null;
  required_documents: string[];
  identity_options?: string[][];
  editable?: boolean;
  documents_expired?: boolean;
};
const labels: Record<string, string> = {
  draft: "تکمیل اطلاعات",
  submitted: "در انتظار بررسی اپراتور",
  approved: "پرونده تأیید شده",
  rejected: "نیازمند اصلاح",
  pending: "در انتظار بررسی",
};
const kinds: Record<string, string> = {
  national_card: "روی کارت ملی",
  national_card_selfie: "سلفی با کارت ملی",
  shenasnameh: "روی شناسنامه",
  shenasnameh_selfie: "سلفی با شناسنامه",
  license: "گواهینامه رانندگی",
  license_selfie: "سلفی با گواهینامه",
  vehicle_card: "کارت خودرو",
  insurance: "بیمه‌نامه معتبر",
  smart_card: "کارت هوشمند",
  health: "کارت سلامت",
  identity: "یکی از مدارک هویتی همراه سلفی",
};
const identityKinds = [
  "national_card",
  "national_card_selfie",
  "shenasnameh",
  "shenasnameh_selfie",
];
const steps = ["هویت و تماس", "خودرو", "مدارک", "بازبینی و ارسال"];
export default function Onboarding({
  driverId,
  onUserChange,
}: {
  driverId?: string;
  onUserChange?: (user: User) => void;
}) {
  const review = Boolean(driverId),
    [data, setData] = useState<RecordData | null>(null),
    [selectedStep, setStep] = useState<number | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [decisions, setDecisions] = useState<
      Record<number, { status: string; note: string }>
    >({});
  const path = review ? "drivers/" + driverId + "/profile/" : "onboarding/";
  const loadVersion = useRef(0);
  const load = useCallback(
    async (silent = false) => {
      const version = ++loadVersion.current;
      try {
        const record = await api<RecordData>(path);
        if (version !== loadVersion.current) return;
        setData(record);
        onUserChange?.(record.user);
        setError("");
      } catch (e) {
        if (!silent && version === loadVersion.current)
          setError((e as Error).message);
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
    const timer = setInterval(() => void load(true), 15000);
    return () => clearInterval(timer);
  }, [review, status, load]);
  async function upload(kind: string, file: File) {
    setBusy(true);
    setMessage("");
    try {
      const body = new FormData();
      body.set("kind", kind);
      body.set("file", file);
      const saved = await api<Credential>("onboarding/documents/", "POST", body);
      setStep(2);
      setData((current) => current && ({
        ...current,
        documents: [...current.documents.filter((doc) => doc.kind !== kind), saved],
      }));
      await load(true);
    } finally {
      setBusy(false);
    }
  }
  if (error) return <PanelError error={error} retry={() => void load()} />;
  if (!data) return <Loading />;
  const p = data.profile;
  const missingVehicleTypes = Boolean(data.vehicle &&
    (!data.vehicle.tractor_type || !data.vehicle.trailer_type));
  const licenseFlow = Boolean(p.license_number || !data.vehicle || missingVehicleTypes);
  const needsLicense = licenseFlow && !inputRules.licenseNumber.accepts(p.license_number || "");
  const nationalId: Field = {
    name: "national_id",
    label: "کد ملی",
    value: p.national_id,
    required: true,
    rule: "nationalId",
  };
  const licenseExpiry: Field = {
    name: "license_expiry",
    label: "اعتبار گواهینامه",
    type: "date",
    value: p.license_expiry,
    required: true,
  };
  const fields: Field[] = licenseFlow ? [
    { name: "first_name", label: "نام", value: data.user.first_name || "", required: true },
    { name: "last_name", label: "نام خانوادگی", value: data.user.last_name || "", required: true },
    nationalId,
    {
      name: "license_number",
      label: "شماره گواهینامه",
      value: p.license_number || "",
      required: true,
      rule: "licenseNumber",
    },
    ...(p.license_expiry ? [licenseExpiry] : []),
  ] : [
    nationalId,
    {
      name: "birth_date",
      label: "تاریخ تولد",
      type: "date",
      value: p.birth_date,
      required: true,
    },
    licenseExpiry,
    {
      name: "insurance_expiry",
      label: "اعتبار بیمه‌نامه",
      type: "date",
      value: p.insurance_expiry,
      required: true,
    },
    {
      name: "emergency_name",
      label: "نام مخاطب اضطراری",
      value: p.emergency_name,
      required: true,
    },
    {
      name: "emergency_phone",
      label: "موبایل مخاطب اضطراری",
      type: "tel",
      value: p.emergency_phone,
      required: true,
    },
    {
      name: "address",
      label: "نشانی محل سکونت",
      type: "textarea",
      value: p.address,
      full: true,
      required: true,
    },
  ];
  const identityDone = !needsLicense && fields.every((field) => !field.required || field.value);
  const vehicleDone = Boolean(data.vehicle && !missingVehicleTypes && (
    !licenseFlow || (data.vehicle.smart_card_number &&
      data.vehicle.license_number === p.license_number)
  ));
  const uploadedKinds = new Set(data.documents.map((doc) => doc.kind));
  const identityOptions = data.identity_options ?? [];
  const completePairs = identityOptions.filter((pair) => pair.every((kind) => uploadedKinds.has(kind)));
  const unavailableKinds = new Set(
    completePairs.length ? identityOptions.filter((pair) => !completePairs.includes(pair)).flat() : [],
  );
  const visibleKinds = Object.entries(kinds).filter(([kind]) => {
    if (licenseFlow) return data.required_documents.includes(kind);
    if (kind === "identity" || kind === "license_selfie") return false;
    return review || !unavailableKinds.has(kind) || uploadedKinds.has(kind);
  });
  const hasDoc = (kind: string) =>
    data.documents.some((doc) => doc.kind === kind && doc.status !== "rejected");
  const identityReady =
    (hasDoc("national_card") && hasDoc("national_card_selfie")) ||
    (hasDoc("shenasnameh") && hasDoc("shenasnameh_selfie"));
  const missing = [
    ...data.required_documents.filter((kind) => !hasDoc(kind)),
    ...(licenseFlow || identityReady ? [] : ["identity"]),
  ];
  const savedStep = !identityDone ? 0 : !vehicleDone ? 1 : 2;
  const reviewState = p.status !== "draft";
  const editable = !review && (data.editable ?? !reviewState);
            {missingVehicleTypes && (
              <p className="info-note">نوع کشنده یا گاری در پرونده ثبت نشده است.</p>
            )}
