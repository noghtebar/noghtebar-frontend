import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import NotificationProvider from "@/components/notification-provider";
import { OwnerPanel } from "@/components/panel-entry";
import { panelRole, type PanelKey } from "@/lib/panels";

export default async function PanelLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ panel: string }>;
}) {
  const { panel } = await params;
  if (!panelRole(panel)) notFound();
  return (
    <NotificationProvider key={panel} panel={panel as PanelKey}>
      {panel === "owner" && <OwnerPanel />}
      {children}
    </NotificationProvider>
  );
}
