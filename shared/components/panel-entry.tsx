"use client";
import { Suspense, useEffect, useState } from "react";
import { api, ApiError, type User } from "@/lib/api";
import { panelApps, type PanelKey } from "@/lib/panels";
import Auth from "./auth";
import LogoutConfirmation from "./logout-confirmation";
import Workspace from "./workspace";
import PWA from "./pwa";
import { Loading } from "./ui";
import { useNotificationStore } from "./notification-provider";
export default function PanelEntry({ panel }: { panel: PanelKey }) {
  const notificationStore = useNotificationStore();
  const [user, setUser] = useState<User | null | undefined>(),
    [error, setError] = useState(""),
    [confirmingLogout, setConfirmingLogout] = useState(false);
  const app = panelApps[panel];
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
    const expire = () => setUser(null);
    window.addEventListener("alamut:session-expired", expire);
    return () => window.removeEventListener("alamut:session-expired", expire);
  }, []);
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
  if (user === undefined)
    return (
      <main id="main">
        <Loading />
      </main>
    );
  if (user?.role === app.role)
    return <Workspace role={app.role} section="dashboard" />;
  if (user)
    return (
      <main id="main" className="standalone-state">
        <div className="app-entry-tools">
          <PWA panel={panel} />
        </div>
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
        entryTools={<PWA panel={panel} />}
      />
    </Suspense>
  );
}
