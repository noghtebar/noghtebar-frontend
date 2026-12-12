import type { Metadata } from "next";
import Workspace from "@/components/workspace";
import PanelEntry from "@/components/panel-entry";
import {
  panelApps,
  panelIconHref,
  panelRole,
  validPanelRoute,
  type PanelKey,
} from "@/lib/panels";
import { driverShipmentHref, driverShipmentTab } from "@/lib/driver-shipments";
import { notFound, redirect } from "next/navigation";
type Props = {
  params: Promise<{ panel: string; section?: string[] }>;
  searchParams: Promise<{ tab?: string | string[] }>;
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { panel } = await params;
  const app = Object.hasOwn(panelApps, panel)
    ? panelApps[panel as PanelKey]
    : undefined;
  if (!app) return { robots: { index: false, follow: false } };
  return {
    title: app.name,
    robots: { index: false, follow: false },
    manifest: "/pwa/" + panel + "/manifest.webmanifest",
    appleWebApp: { capable: true, statusBarStyle: "default", title: app.name },
    icons: { apple: panelIconHref(panel) },
  };
}
export default async function PanelPage({ params, searchParams }: Props) {
  const { panel, section = [] } = await params;
  if (
    (panel === "owner" || panel === "driver") &&
    section.length === 1 && ["login", "register", "recover"].includes(section[0])
  ) redirect("/" + panel + "/app");
  if (!validPanelRoute(panel, section)) notFound();
  if (!section.length) redirect("/" + panel + "/app");
  if (panel === "owner") return null; // The panel layout renders the owner workspace.
  if (panel === "driver" && section[0] === "market") {
    const { tab } = await searchParams;
    redirect(driverShipmentHref(driverShipmentTab(typeof tab === "string" ? tab : null), section[1]));
  }
  if (section[0] === "app") return <PanelEntry panel={panel as PanelKey} />;
  return (
    <Workspace
      role={panelRole(panel)!}
      section={section[0] || "dashboard"}
      detailId={section[1]}
    />
  );
}
