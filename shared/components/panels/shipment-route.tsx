import { LockKeyhole, MapPin, Truck } from "lucide-react";
import type { CSSProperties } from "react";
import type { Shipment } from "@/lib/api";

type RouteMilestone = {
  position: string;
  label: string;
  motion?: "driving" | "arrival";
};

const routeMilestones: Record<string, RouteMilestone> = {
  assigned: { position: "0%", label: "در مسیر محل بارگیری", motion: "driving" },
  en_route_pickup: { position: "0%", label: "در مسیر محل بارگیری", motion: "driving" },
  arrived_pickup: { position: "0%", label: "رسیده به محل بارگیری" },
  loading: { position: "0%", label: "در حال بارگیری" },
  waybill: { position: "0%", label: "مرحلهٔ بارنامه" },
  in_transit: { position: "50%", label: "در مسیر مقصد", motion: "driving" },
  near_destination: { position: "88%", label: "نزدیک مقصد" },
  delivered: { position: "100%", label: "تحویل بار ثبت شد", motion: "arrival" },
  completed: { position: "100%", label: "مأموریت تکمیل شد", motion: "arrival" },
};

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
          <div className="shipment-route-truck"><Truck size={23} /></div>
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
