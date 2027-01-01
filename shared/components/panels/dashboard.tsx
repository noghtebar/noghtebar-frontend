"use client";
import { formatJalali } from "@/lib/jalali-date";
import { number, type Role, type Shipment, type User } from "@/lib/api";
import type { Dash } from "@/lib/workspace-types";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  MessageSquare,
  Package,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import Link from "@/lib/navigation";
import type { ReactNode } from "react";
import type { WorkspaceLink } from "../mobile-navigation";

const dashboardMiddleRoles: readonly Role[] = [
  "operator",
  "inspector",
  // "driver",
  // "owner",
];

function dateLabel(value: string) {
  return formatJalali(value);
}

function ActiveTripStatus({ active }: { active: boolean }) {
  const Icon = active ? Check : X;

  return (
    <Icon
      className="active-trip-status"
      data-active={active}
      size={30}
      strokeWidth={2.5}
      role="img"
      aria-label={active ? "حمل فعال" : "بدون حمل فعال"}
    />
  );
}

export default function Overview({
  dash,
  user,
  role,
  base,
  shipmentTable,
  mobileAction,
}: {
  dash: Dash;
  user: User | null;
  role: Role;
  base: string;
  shipmentTable: (rows: Shipment[]) => ReactNode;
  mobileAction?: WorkspaceLink;
}) {
  const hasActiveTrip = (dash.driver?.active ?? dash.active) > 0;
  const canDispatch =
    role !== "operator" || Boolean(user?.capabilities.includes("dispatch"));
  const nextSection = canDispatch
    ? "shipments"
    : user?.capabilities.includes("crm")
      ? "crm"
      : user?.capabilities.includes("monitoring")
        ? "control"
        : user?.capabilities.includes("verification")
          ? "team"
          : user?.capabilities.includes("finance")
            ? "invoices"
            : user?.capabilities.includes("content")
              ? "articles"
              : "settings";
  return (
    <>
      {role === "driver" && dash.driver && (
        <>
          {dash.driver.rejected_documents.slice(0, 3).map((item) => (
            <button
              key={item.kind}
              className="info-note"
              onClick={() => (window.location.href = base + "/onboarding")}
            >
              <strong>مدرک رد شد: {item.label}</strong>
              <span>{item.note}</span>
            </button>
          ))}
          <div className="stats-grid">
            {([
              ["پیشنهادها", <strong>{number(dash.driver.offered)}</strong>],
              ["مأموریت فعال", <ActiveTripStatus active={hasActiveTrip} />],
              ["تکمیل‌شده", <strong>{number(dash.driver.completed)}</strong>],
              ["امتیاز شما", <strong>{dash.driver.rating == null ? "—" : number(dash.driver.rating)}</strong>],
            ] as const).map(([label, value]) => (
              <article className="stat-card" key={label}>
                <span>{label}</span>
                {value}
              </article>
            ))}
          </div>
          <p className="muted">
            {dash.driver.offered
              ? number(dash.driver.offered) + " پیشنهاد منتظر شماست"
              : "پیشنهاد جدیدی وجود ندارد"}
            {" · "}
            {number(dash.driver.mission_count)} مأموریت از{" "}
            {dateLabel(dash.driver.joined)}
          </p>
        </>
      )}
      {mobileAction && (
        <Link className="app-dashboard-action" href={mobileAction.href}>
          <span className="app-action-icon">
            <mobileAction.icon size={24} strokeWidth={1.7} />
          </span>
          <span>
            <strong>{mobileAction.label}</strong>
          </span>
          <ArrowLeft size={20} />
        </Link>
      )}
      <div className="stats-grid">
        {[
          {
            t: "کل محموله‌ها",
            v: dash.total,
            i: Package,
            s: "از شروع همکاری",
          },
          {
            t: "حمل‌های فعال",
            v: dash.active,
            i: Truck,
            s: "در چرخه عملیات",
            active: true,
            showTripStatus: role === "driver",
          },
          {
            t: "تحویل‌های موفق",
            v: dash.delivered,
            i: CheckCircle2,
            s: "رسیده به مقصد",
          },
          ...(role === "operator"
            ? [
                {
                  t: "هشدار باز",
                  v: dash.open_alerts || 0,
                  i: MessageSquare,
                  s: "GPS، انحراف، تأخیر",
                  active: (dash.open_alerts || 0) > 0,
                },
              ]
            : []),
          {
            t: role === "inspector" ? "نیازمند پیگیری" : "مانده صورتحساب",
            v: role === "inspector" ? dash.open_tickets : dash.unpaid,
            i: role === "inspector" ? MessageSquare : Wallet,
            s: role === "inspector" ? "تیکت باز" : "تومان",
          },
        ].map((x) => (
          <article
            className={"stat-card " + (x.active ? "featured" : "")}
            key={x.t}
          >
            <div>
              <span>{x.t}</span>
              <x.i size={21} strokeWidth={1.5} />
            </div>
            {x.showTripStatus ? <ActiveTripStatus active={hasActiveTrip} /> : (
              <>
                <strong>{number(x.v)}</strong>
                <small>{x.s}</small>
              </>
            )}
          </article>
        ))}
      </div>
      {dashboardMiddleRoles.includes(role) && <div className="dashboard-middle">
        <section className="card route-card">
          <div className="card-head">
            <div>
              <h2>وضعیت محموله‌ها</h2>
            </div>
            <span className="live-label">
              <i /> ثبت مرحله‌ای
            </span>
          </div>
          <div className="route-visual">
            <svg
              viewBox="0 0 700 220"
              role="img"
              aria-label="نمای شماتیک مراحل حمل"
            >
              <defs>
                <pattern
                  id="grid"
                  width="24"
                  height="24"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 24 0 L 0 0 0 24"
                    fill="none"
                    stroke="#dbe5e0"
                    strokeWidth=".65"
                  />
                </pattern>
              </defs>
              <rect width="700" height="220" fill="url(#grid)" />
              <path
                d="M60 145C150 140 130 55 235 75S350 185 440 120 530 65 635 80"
                fill="none"
                stroke="#d6e3de"
                strokeWidth="22"
              />
              <path
                d="M60 145C150 140 130 55 235 75S350 185 440 120 530 65 635 80"
                fill="none"
                stroke="#087f8c"
                strokeWidth="2"
                strokeDasharray="6 6"
              />
              {[
                [60, 145],
                [235, 75],
                [440, 120],
                [635, 80],
              ].map(([cx, cy], i) => (
                <g key={i}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r="12"
                    fill="#f8faf7"
                    stroke="#087f8c"
                    strokeWidth="2"
                  />
                  <circle cx={cx} cy={cy} r="4" fill="#087f8c" />
                </g>
              ))}
            </svg>
            <div className="route-labels">
              <span>ثبت درخواست</span>
              <span>تخصیص و بارگیری</span>
              <span>در مسیر</span>
              <span>تحویل نهایی</span>
            </div>
          </div>
          <div className="route-summary">
            <span>
              <i className="teal-dot" />
              {number(dash.active)} محموله فعال
            </span>
            <span>
              <i className="gold-dot" />
              {number(dash.pending)} منتظر بررسی
            </span>
            <Link href={base + "/" + nextSection}>
              مشاهده مسیرها
              <ArrowLeft size={14} />
            </Link>
          </div>
        </section>
        <section className="card attention-card">
          <h2>دسترسی سریع</h2>
          <Link
            className="btn"
            href={
              base +
              (role === "owner"
                ? "/shipments/new"
                : role === "driver"
                  ? "/shipments"
                  : "/" + nextSection)
            }
          >
            {role === "owner"
              ? "ثبت درخواست حمل"
              : role === "driver"
                ? "مشاهده پیشنهادها"
                : canDispatch
                  ? "بررسی محموله‌ها"
                  : "ورود به بخش کاری"}
            <ArrowLeft size={17} />
          </Link>
          <MountainMark />
        </section>
      </div>}
      {canDispatch && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>آخرین محموله‌ها</h2>
            </div>
            <Link className="text-link" href={base + "/" + nextSection}>
              همه محموله‌ها
              <ArrowLeft size={15} />
            </Link>
          </div>
          {shipmentTable(dash.recent)}
        </section>
      )}
    </>
  );
}

function MountainMark() {
  return (
    <svg className="mountain-mark" viewBox="0 0 160 90" aria-hidden="true">
      <path
        d="M5 85 55 10l48 75H5Zm58 0 42-60 47 60H63Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
      />
    </svg>
  );
}
