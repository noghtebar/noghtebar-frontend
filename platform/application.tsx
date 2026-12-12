import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, useLocation } from "react-router";
import PanelEntry, { OwnerPanel } from "@/components/panel-entry";
import NotificationProvider from "@/components/notification-provider";
import Workspace from "@/components/workspace";
import Recovery from "@/components/recovery";
import InputNormalizer from "@/components/input-normalizer";
import { PanelBoundary } from "@/components/panel-feedback";
import { panelApps, validPanelRoute } from "@/lib/panels";
import "../shared/styles/globals.css";
import "../shared/styles/mobile-workspace.css";
import "../shared/styles/workspace-dark.css";

export type Panel = "driver" | "owner" | "inspector";
function Application({ panel }: { panel: Panel }) {
  const location = useLocation();
  const parts = location.pathname.split("/").filter(Boolean);
  useEffect(() => {
    document.title = panelApps[panel].name;
    window.scrollTo(0, 0);
  }, [location.pathname, panel]);
  if (!parts.length) return <Navigate to={`/${panel}/app`} replace />;
  const action =
    parts.length === 1
      ? parts[0]
      : parts.length === 2 && parts[0] === panel
        ? parts[1]
        : undefined;
  if (
    action === "login" ||
    action === "register" ||
    (action === "recover" && panel !== "inspector")
  ) {
    return <Navigate to={"/" + panel + "/app"} replace />;
  }
  if (action === "recover") return <Recovery />;
  const [role, section = "app", detailId] = parts;
  if (role !== panel || !validPanelRoute(panel, parts.slice(1)))
    return (
      <main id="main" className="empty">
        <h1>این صفحه در دسترس نیست.</h1>
        <a className="btn" href={`/${panel}/app`}>
          ورود به برنامه
        </a>
      </main>
    );
  if (panel === "driver" && section === "market")
    return (
      <Navigate
        to={"/driver/shipments" + (detailId ? "/" + detailId : "") + location.search}
        replace
      />
    );
  if (panel === "owner") return <OwnerPanel />;
  if (section === "app") return <PanelEntry panel={panel} />;
  return <Workspace role={panel} section={section} detailId={detailId} />;
}
export function mountApplication(panel: Panel) {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <NotificationProvider panel={panel}>
        <BrowserRouter>
          <InputNormalizer />
          <a href="#main" className="skip">
            رفتن به محتوای اصلی
          </a>
          <PanelBoundary>
            <Application panel={panel} />
          </PanelBoundary>
        </BrowserRouter>
      </NotificationProvider>
    </StrictMode>,
  );
}
