"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api, ApiError, type User } from "@/lib/api";
import { usePathname, useRouter } from "@/lib/navigation";
import { panelApps, validPanelRoute, type PanelKey } from "@/lib/panels";
import Auth from "./auth";
import LogoutConfirmation from "./logout-confirmation";
import Workspace from "./workspace";
import { Loading } from "./ui";
import { useNotificationStore } from "./notification-provider";
export function OwnerPanel() {
  const [panel, ...segments] = usePathname().split("/").filter(Boolean);
  if (
    panel !== "owner" ||
    !segments.length ||
    !validPanelRoute(panel, segments)
  )
    return null;
  const [section, detailId] = segments;
  return <PanelEntry panel={panel} section={section} detailId={detailId} />;
}

export default function PanelEntry({
  panel,
  section = "app",
  detailId,
}: {
  panel: PanelKey;
  section?: string;
  detailId?: string;
}) {
  const notificationStore = useNotificationStore();
  const router = useRouter();
  const [user, setUser] = useState<User | null | undefined>(),
    [error, setError] = useState(""),
    [confirmingLogout, setConfirmingLogout] = useState(false);
  const app = panelApps[panel];
  const needsEntry =
    section !== "app" && user !== undefined && user?.role !== app.role;
  const expireSession = useCallback(() => setUser(null), []);
  async function load() {
    setError("");
    try {
      setUser(await api<User>("auth/me/"));
    } catch (e) {
      if (e instanceof ApiError && e.code === "not_authenticated")
        setUser(null);
      else setError((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
  }, [panel]);
  useEffect(() => {
    if (needsEntry) router.replace("/" + panel + "/app");
  }, [needsEntry, panel, router]);
  useEffect(() => {
    window.addEventListener("alamut:session-expired", expireSession);
    return () => window.removeEventListener("alamut:session-expired", expireSession);
  }, [expireSession]);
  if (error)
    return (
      <main id="main" className="standalone-state">
        <h1>{app.name}</h1>
        <p className="error" role="alert">
          {error}
        </p>
        <button className="btn" onClick={() => void load()}>
          تلاش مجدد
        </button>
      </main>
    );
  if (user === undefined || needsEntry)
    return (
      <main id="main">
        <Loading />
      </main>
    );
  if (user?.role === app.role)
    return (
      <Workspace
        role={app.role}
        section={section === "app" ? "dashboard" : section}
        detailId={detailId}
        sessionUser={panel === "owner" ? user : undefined}
        onSessionExpired={panel === "owner" ? expireSession : undefined}
      />
    );
  if (user)
    return (
      <main id="main" className="standalone-state">
        <h1>این برنامه ویژهٔ {app.short} است.</h1>
        <p>
          حساب فعلی به نقش دیگری تعلق دارد. برای استفاده، از حساب فعلی خارج و با
          حساب {app.short} وارد شوید.
        </p>
        <button className="btn" onClick={() => setConfirmingLogout(true)}>
          خروج و ورود با نقش {app.short}
        </button>
        {confirmingLogout && (
          <LogoutConfirmation
            onClose={() => setConfirmingLogout(false)}
            onLogout={async () => {
              await api("auth/logout/", "POST", {});
              try {
                await notificationStore.clearUnread();
              } finally {
                setUser(null);
              }
            }}
          />
        )}
      </main>
    );
  return (
    <Suspense fallback={<Loading />}>
      <Auth
        fixedRole={app.role}
        onSignedIn={setUser}
      />
    </Suspense>
  );
}
