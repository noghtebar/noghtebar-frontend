export type DriverShipmentTab = "offered" | "active" | "history";

export function driverShipmentTab(value: string | null): DriverShipmentTab {
  return value === "active" || value === "history" ? value : "offered";
}

export function driverShipmentHref(tab: DriverShipmentTab, id?: number | string) {
  return "/driver/shipments" + (id ? "/" + id : "") +
    (tab === "offered" ? "" : "?tab=" + tab);
}
