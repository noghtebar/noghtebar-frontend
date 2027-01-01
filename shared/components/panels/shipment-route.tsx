import { LockKeyhole, MapPin } from "lucide-react";
import type { CSSProperties } from "react";
import type { Shipment } from "@/lib/api";

type RouteMilestone = {
  position: string;
  label: string;
  motion?: "driving" | "idle" | "arrival";
};

const routeMilestones: Record<string, RouteMilestone> = {
  assigned: { position: "0%", label: "در مسیر محل بارگیری", motion: "driving" },
  en_route_pickup: { position: "0%", label: "در مسیر محل بارگیری", motion: "driving" },
  arrived_pickup: { position: "0%", label: "رسیده به محل بارگیری", motion: "idle" },
  loading: { position: "0%", label: "در حال بارگیری", motion: "idle" },
  waybill: { position: "0%", label: "مرحلهٔ بارنامه", motion: "idle" },
  in_transit: { position: "50%", label: "در مسیر مقصد", motion: "driving" },
  near_destination: { position: "88%", label: "نزدیک مقصد", motion: "driving" },
  delivered: { position: "100%", label: "تحویل بار ثبت شد", motion: "arrival" },
  completed: { position: "100%", label: "مأموریت تکمیل شد", motion: "arrival" },
};

function RouteTruck() {
  return (
    <svg viewBox="0 0 80 48" width="80" height="48" fill="currentColor" aria-hidden="true">
      <ellipse cx="40" cy="42" rx="32" ry="2.4" opacity=".16" />
      <g className="route-wake" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M2 16h9M6 24h5M0 31h9" />
      </g>
      <rect x="10" y="30" width="61" height="6" rx="2" fill="#173c40" />
      <g className="route-suspension">
        <rect x="9" y="7" width="39" height="24" rx="3" />
        <path d="M15 12v14m6-14v14m6-14v14m6-14v14m6-14v14" stroke="white" strokeWidth="2" opacity=".24" />
        <path d="M9 26h39v4H9z" opacity=".14" fill="black" />
        <g className="route-cab">
          <path d="M50 33V12q0-3 3-3h8q4 0 6 4l5 10v10Z" />
          <path d="M55 14h9l4 8H55Z" fill="#dbf6f1" />
          <path d="M55 25h4" stroke="#dbf6f1" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="68" y="26" width="4" height="4" rx="1" fill="#ffd16b" />
          <path className="route-headlight" d="M72 26l8-3v10l-8-3Z" fill="#ffbc39" />
          <rect x="67" y="32" width="7" height="3" rx="1" fill="#173c40" />
        </g>
      </g>
      {[18, 32, 61].map(x => (
        <g key={x} className="route-wheel">
          <circle cx={x} cy="35" r="6.5" fill="#173c40" stroke="var(--route-surface)" />
          <circle cx={x} cy="35" r="3.2" fill="#d9eeeb" />
          <path d={`M${x - 2} 35h4`} stroke="#30575c" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

export default function ShipmentRoute({
  shipment,
  showProgress,
  destinationLocked,
}: {
  shipment: Shipment;
  showProgress: boolean;
  destinationLocked: boolean;
}) {
  const { status, hold_resume: holdResume, events } = shipment;
  const stopped = status === "on_hold" || status === "cancelled";
  const previousStatus = stopped
    ? events?.filter(event => routeMilestones[event.status]).at(-1)?.status
    : undefined;
  const routeStatus = stopped ? (status === "on_hold" && holdResume) || previousStatus : status;
  const milestone = showProgress && routeStatus ? routeMilestones[routeStatus] : undefined;
  const position = milestone?.position ?? (showProgress ? "0%" : "50%");
  const label = showProgress
    ? status === "on_hold" ? "حمل بار متوقف است" : status === "cancelled" ? "حمل بار لغو شد" : milestone?.label
    : undefined;
  const motion = showProgress && !stopped ? milestone?.motion : undefined;

  return (
    <div className="big-route" role="group" aria-label="مسیر حمل">
      <div className="shipment-route-city">
        <MapPin size={22} aria-hidden="true" />
        <small>مبدأ</small>
        <h2>{shipment.origin}</h2>
        {(shipment.origin_zone || shipment.origin_province) && <small>{shipment.origin_zone || shipment.origin_province}</small>}
      </div>
      <div
        className="shipment-route-progress"
        data-motion={motion}
        data-stopped={showProgress && stopped ? true : undefined}
        style={{ "--route-position": position } as CSSProperties}
      >
        <div className="shipment-route-track" aria-hidden="true">
          {milestone && <div className="shipment-route-fill" />}
          <div className="shipment-route-truck"><RouteTruck /></div>
        </div>
        {label && <p className="shipment-route-status">{label}</p>}
      </div>
      <div className="shipment-route-city">
        <MapPin size={22} aria-hidden="true" />
        <small>مقصد</small>
        <h2>{shipment.destination}</h2>
        {(shipment.destination_zone || shipment.destination_province) && <small>{shipment.destination_zone || shipment.destination_province}</small>}
        {destinationLocked && <span className="badge pending"><LockKeyhole size={13} aria-hidden="true" /> نشانی محدود</span>}
      </div>
    </div>
  );
}
