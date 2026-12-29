"use client";
import Snackbar from "@mui/material/Snackbar";
import { toPersianDigits } from "@/lib/digits";
import { fullName } from "@/lib/personal-name";
import { capacityTenths } from "@/lib/vehicle-standards";
import { profileEvent, shipmentEvent, usePortalRefresh, usePortalSocket } from "@/lib/realtime";
import ShipmentFilters from "./panels/shipment-filters";
import {
  api,
  ApiError,
  date,
  money,
  number,
  panelPaths,
  roles,
  shipmentEquipmentLabel, shipmentWeightLabel,
  ownerShipmentActions,
  vehicles,
  type Page,
  type Role,
  type Shipment,
  type User,
} from "@/lib/api";
import type {
  Dash,
  Invoice,
  Notice,
  Ops,
  Ticket,
} from "@/lib/workspace-types";
import DriverDesk from "./panels/driver-desk";
import InspectorAdmin from "./panels/inspector-admin";
import { inspectionStage } from "./panels/inspector-visit";
import {
  ArrowLeft,
  ArrowUpLeft,
  Bell,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  LayoutDashboard,
  Mountain,
  MessageSquare,
  Package,
  Plus,
  PanelRight,
  Route,
  Search,
  ShieldAlert,
  CircleUserRound,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "@/lib/navigation";
import { useRouter, useSearchParams } from "@/lib/navigation";
import { driverShipmentHref, driverShipmentTab } from "@/lib/driver-shipments";
import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { ActionForm, ShipmentForm } from "./forms";
import { OwnerDocuments, OwnerKycReview } from "./owner-identity";
import OwnerShipmentWizard from "./owner-shipment-wizard";
import Overview from "./panels/dashboard";
import Finance from "./panels/invoices";
import Notifications, { NotificationBell } from "./panels/notifications";
import ThemeToggle, { usePanelTheme } from "./theme-toggle";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import {
  setUnreadCount,
  useNotificationStore,
  useUnreadCount,
} from "./notification-provider";
import Operations from "./panels/operations";
import Reports from "./panels/reports";
import Account from "./panels/settings";
import LogoutConfirmation from "./logout-confirmation";
import SupportContact from "./support-contact";
import ShipmentDetail from "./panels/shipment-detail";
import { formatPickupWindows } from "@/lib/pickup-window";
import Team from "./panels/team";
import Support from "./panels/tickets";
import Complaints from "./panels/complaints";
import { Badge, Brand, Empty, Loading, Modal } from "./ui";
import Onboarding from "./panels/onboarding";
import ControlRoom from "./panels/control-room";
import Alerts from "./panels/alerts";
import CRM from "./panels/crm";
import Incidents from "./panels/incidents";
import Addresses from "./panels/addresses";
import Editorial from "./panels/articles";
import PWA from "./pwa";
import MobileNavigation, { type WorkspaceLink } from "./mobile-navigation";
import { PanelBoundary, PanelError } from "./panel-feedback";
import type { PanelKey } from "@/lib/panels";
import { siteHref } from "@/lib/deployment-links";
const materialOptions = {
  direction: "rtl" as const,
  typography: {
    fontFamily: "var(--font-vazir, Vazirmatn), Arial, sans-serif",
    button: { textTransform: "none" as const },
  },
};
const lightMaterialTheme = createTheme({
  ...materialOptions,
  palette: { primary: { main: "#087f8c" } },
});
const darkMaterialTheme = createTheme({
  ...materialOptions,
  palette: {
    mode: "dark",
    primary: { main: "#84d8ca" },
    background: { default: "#101919", paper: "#192726" },
    text: { primary: "#edf5f2", secondary: "#adbfba" },
    divider: "#394d49",
  },
});
const nav = [
  {
    key: "articles",
    label: "مقالات و محتوا",
    icon: ClipboardList,
    only: ["operator"],
  },
  {
    key: "control",
    label: "اتاق کنترل و نقشه",
    icon: Route,
    only: ["operator"],
  },
  { key: "alerts", label: "هشدارهای عملیات", icon: Bell, only: ["operator"] },
  { key: "crm", label: "CRM و پیگیری‌ها", icon: Users, only: ["operator"] },
  { key: "incidents", label: "رخدادها و مغایرت‌ها", icon: ClipboardList },
  { key: "addresses", label: "دفترچه نشانی", icon: Package, only: ["owner"] },
  { key: "dashboard", label: "نمای کلی", icon: LayoutDashboard },
  { key: "shipments", label: "محموله‌ها", driverLabel: "پیشنهادها", icon: Package },
  { key: "team", label: "کاربران و ناوگان", icon: Users, only: ["operator"] },
  {
    key: "inspections",
    label: "مأموریت‌های بازرسی",
    icon: ShieldCheck,
    only: ["inspector", "operator"],
  },
  {
    key: "invoices",
    label: "امور مالی",
    icon: Wallet,
    only: ["owner", "driver", "operator"],
  },
  { key: "reports", label: "گزارش‌ها", icon: ChartNoAxesCombined, only: ["operator", "inspector"] },
  { key: "tickets", label: "مرکز پشتیبانی", icon: MessageSquare },
  {
    key: "complaints",
    label: "ثبت شکایت",
    icon: ShieldAlert,
    only: ["owner", "operator"],
  },
  {
    key: "owner-kyc",
    label: "احراز صاحب بار",
    icon: ShieldCheck,
    only: ["operator"],
  },
  {
    key: "operations",
    label: "رویدادها و درخواست‌ها",
    icon: ClipboardList,
    only: ["operator"],
  },
];
const appTabOrder: Record<Role, string[]> = {
  owner: ["shipments", "new", "invoices"],
  driver: ["shipments", "settings", "notifications"],
  operator: [
    "shipments",
    "control",
    "crm",
    "team",
    "invoices",
    "articles",
    "operations",
  ],
  inspector: ["shipments", "inspections", "incidents"],
};
const appPrimary: Record<Role, string> = {
  owner: "new",
  driver: "shipments",
  operator: "control",
  inspector: "inspections",
};
const appTabLabels: Record<string, string> = {
  dashboard: "خانه",
  invoices: "مالی",
  control: "اتاق کنترل",
  crm: "پیگیری‌ها",
  team: "ناوگان",
  articles: "مقالات",
  operations: "رویدادها",
  inspections: "بازرسی",
  incidents: "رخدادها",
};
export default function Workspace({
  role,
  section,
  detailId,
  sessionUser,
  onSessionExpired,
}: {
  role: Role;
  section: string;
  detailId?: string;
  sessionUser?: User;
  onSessionExpired?: () => void;
}) {
  const dark = usePanelTheme();
  const notificationStore = useNotificationStore();
  const unreadCount = useUnreadCount();
  const router = useRouter(),
    base = "/" + panelPaths[role];
  const [user, setUser] = useState<User | null>(sessionUser ?? null),
    [dash, setDash] = useState<Dash | null>(null),
    [shipments, setShipments] = useState<Page<Shipment> | null>(null),
    [shipment, setShipment] = useState<Shipment | null>(null),
    [invoices, setInvoices] = useState<Page<Invoice> | null>(null),
    [tickets, setTickets] = useState<Page<Ticket> | null>(null),
    [ticket, setTicket] = useState<Ticket | null>(null),
    [notices, setNotices] = useState<Page<Notice> | null>(null),
    [team, setTeam] = useState<User[]>([]),
    [ops, setOps] = useState<Ops | null>(null),
    [loading, setLoading] = useState(true),
    [loadedRoute, setLoadedRoute] = useState<string>(),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [confirmingLogout, setConfirmingLogout] = useState(false),
    [documentsNotice, setDocumentsNotice] = useState(""),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [modal, setModal] = useState<{ kind: string; data?: Invoice | Shipment }>(),
    [collapsed, setCollapsed] = useState(false);
  const userId = user?.id;
  usePortalSocket(userId);
  // Shipment refreshes also run on notifications.changed. Only invalidate
  // a pending count when the session or the read state changes.
  const noticeVersion = useRef(0);
  const latestNotice = useRef<number | undefined>(undefined);
  const [incomingNotice, setIncomingNotice] = useState<number | null>(null);
  useEffect(() => {
    noticeVersion.current++;
    latestNotice.current = undefined;
    setIncomingNotice(null);
  }, [userId]);
  const isNew = detailId === "new";
  const [authError, setAuthError] = useState<unknown>(null),
    [authVersion, setAuthVersion] = useState(0);
  const requestVersion = useRef(0);
  const route = section + ":" + (detailId ?? "");
  const currentNav = nav.find((n) => n.key === section);
  const navLabel = (item: (typeof nav)[number]) =>
    role === "driver" ? item.driverLabel ?? item.label : item.label;
  const searchParams = useSearchParams();
  const accountSection = section === "settings" ||
    (section === "documents" && role === "owner") ||
    (section === "onboarding" && role === "driver");
  const title =
    (isNew ? (searchParams.has("edit") ? "ویرایش درخواست حمل" : "ثبت درخواست حمل") : accountSection ? "حساب کاربری" : currentNav && navLabel(currentNav)) ||
    (section === "notifications"
      ? "اعلان‌ها"
      : accountSection
        ? "حساب کاربری"
        : section === "driver-review"
          ? "بررسی پرونده راننده"
          : "نمای کلی");
  const driverTab = driverShipmentTab(searchParams.get("tab"));
  const accountName = fullName(user);
  const shipmentSection = section === "inspections" ? section : "shipments";
  const detailTab = driverTab === "offered" && shipment && user && shipment.driver === user.id
    ? ["delivered", "completed", "cancelled"].includes(shipment.status) ? "history" : "active"
    : driverTab;
  const shipmentBackHref = role === "driver"
    ? driverShipmentHref(detailTab)
    : base + "/" + shipmentSection;
  const backHref = section === "shipments"
    ? shipmentBackHref
    : base + "/" + (section === "driver-review" ? "team" : section);
  const refreshDriverAccess = useCallback((updated: User) => {
    setUser((current) =>
      current?.driver_market_enabled === updated.driver_market_enabled &&
      current?.driver_onboarding_status === updated.driver_onboarding_status &&
      current?.first_name === updated.first_name &&
      current?.last_name === updated.last_name && current?.name === updated.name
        ? current
        : updated,
    );
  }, []);
  const reviewStatus = role === "owner" ? user?.kyc_status : user?.driver_onboarding_status;
  const awaitingReview =
    (role === "owner" && reviewStatus === "pending") ||
    (role === "driver" && reviewStatus === "submitted");
  useEffect(() => {
    if (!userId || !reviewStatus || (role !== "owner" && role !== "driver")) return;
    const key = `alamut:document-review:${role}:${userId}`;
    if (awaitingReview) {
      sessionStorage.setItem(key, "pending");
      return;
    }
    if (!sessionStorage.getItem(key)) return;
    sessionStorage.removeItem(key);
    if (reviewStatus === "approved") {
      const destination = role === "driver" ? driverShipmentHref("offered") : base + "/shipments/new";
      if (window.location.pathname !== destination) router.replace(destination);
    }
  }, [awaitingReview, base, reviewStatus, role, router, userId]);
  usePortalRefresh(Boolean(userId), profileEvent, async (signal) => {
    const updated = await api<User>("auth/me/", "GET", undefined, signal);
    if (signal.aborted) return;
    setUser((current) => {
      if (current?.id !== updated.id) return current;
      return current.kyc_status === updated.kyc_status &&
        current.driver_onboarding_status === updated.driver_onboarding_status &&
        current.driver_market_enabled === updated.driver_market_enabled &&
        current.owner_shipment_block === updated.owner_shipment_block &&
        current.first_name === updated.first_name && current.last_name === updated.last_name &&
        current.name === updated.name &&
        current.avatar_url === updated.avatar_url
        ? current
        : updated;
    });
  }, `${role}:${userId}`);
  useEffect(() => {
    if (sessionUser) return;
    let alive = true;
    setAuthError(null);
    api<User>("auth/me/")
      .then((u) => {
        if (!alive) return;
        if (u.role !== role) router.replace("/" + panelPaths[u.role] + "/app");
        else setUser(u);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof ApiError && e.code === "not_authenticated")
          router.replace(base + "/app");
        else setAuthError(e);
      });
    return () => {
      alive = false;
    };
  }, [role, router, authVersion, base, sessionUser]);
  useEffect(() => {
    if (sessionUser) return;
    const expire = () => {
      setUser(null);
      router.replace(base + "/app");
    };
    window.addEventListener("alamut:session-expired", expire);
    return () => window.removeEventListener("alamut:session-expired", expire);
  }, [base, router, sessionUser]);
  useEffect(() => {
    setPage(1);
    setSearch("");
    setStatus("");
    setTicket(null);
    setShipment(null);
    setModal(undefined);
    setError("");
    setDocumentsNotice("");
    requestVersion.current++;
  }, [section, detailId]);
  const load = useCallback(async (background = false) => {
    if (!user) return;
    const version = ++requestVersion.current;
    if (!background) {
      setLoading(true);
      setError("");
    }
    const current = () => version === requestVersion.current;
    const jobs: Promise<unknown>[] = [];
    jobs.push(
      api<Dash>("dashboard/").then((data) => {
        if (current()) {
          setDash(data);
          if (latestNotice.current === undefined && Number.isSafeInteger(data.notifications)) {
            notificationStore.dispatch(setUnreadCount(data.notifications));
          }
        }
      }),
    );
    if (["shipments", "inspections"].includes(section) && !isNew) {
      if (detailId)
        jobs.push(
          api<Shipment>("shipments/" + detailId + "/").then((data) => {
            if (current()) setShipment(data);
          }),
        );
      else if (role !== "driver")
        jobs.push(
          api<Page<Shipment>>(
            "shipments/?page=" +
              page +
              "&q=" +
              encodeURIComponent(search) +
              "&status=" +
              encodeURIComponent(status),
          ).then((data) => {
            if (current()) setShipments(data);
          }),
        );
    }
    if (section === "invoices")
      jobs.push(
        api<Page<Invoice>>("invoices/?page=" + page).then((data) => {
          if (current()) setInvoices(data);
        }),
      );
    if (section === "tickets")
      jobs.push(
        api<Page<Ticket>>("tickets/?page=" + page).then((data) => {
          if (current()) {
            setTickets(data);
            setTicket((previous) =>
              previous
                ? data.results.find((t) => t.id === previous.id) || previous
                : null,
            );
          }
        }),
      );
    if (section === "notifications")
      jobs.push(
        api<Page<Notice>>("notifications/?page=" + page).then((data) => {
          if (current()) setNotices(data);
        }),
      );
    if (section === "operations")
      jobs.push(
        api<Ops>("operations/").then((data) => {
          if (current()) setOps(data);
        }),
      );
    if (
      section === "team" ||
      (detailId &&
        role === "operator" &&
        ["shipments", "inspections"].includes(section))
    )
      jobs.push(
        api<User[]>("team/").then((data) => {
          if (current()) setTeam(data);
        }),
      );
    try {
      await Promise.all(jobs);
    } catch (e) {
      if (current()) {
        if (e instanceof ApiError && e.code === "not_authenticated") {
          if (onSessionExpired) onSessionExpired();
          else router.replace(base + "/app");
        } else if (!background || (detailId && e instanceof ApiError && [403, 404].includes(e.status))) {
          setError((e as Error).message);
        }
      }
    } finally {
      if (current()) {
        if (!background) setLoadedRoute(route);
        setLoading(false);
      }
    }
  }, [
    user,
    notificationStore,
    section,
    detailId,
    isNew,
    page,
    search,
    status,
    role,
    router,
    base,
    route,
    onSessionExpired,
  ]);
  useEffect(() => {
    void load();
  }, [load]);
  usePortalRefresh(
    Boolean(userId) && loadedRoute === route && !loading && !isNew &&
      ["dashboard", "shipments", "inspections", "invoices", "team", "operations"].includes(section),
    (event) => shipmentEvent(event) || (role === "operator" && profileEvent(event)),
    () => load(true),
    route,
  );
  usePortalRefresh(Boolean(userId), (event) => event.type === "notifications.changed", async (signal) => {
    const version = noticeVersion.current;
    const summary = await api<{ unread: number; latest_unread_id: number | null }>(
      "notifications/summary/", "GET", undefined, signal,
    );
    if (signal.aborted || version !== noticeVersion.current) return;
    const newest = summary.latest_unread_id ?? 0;
    if (!summary.unread) setIncomingNotice(null);
    else if (latestNotice.current !== undefined && newest > latestNotice.current) setIncomingNotice(newest);
    latestNotice.current = Math.max(latestNotice.current ?? 0, newest);
    notificationStore.dispatch(setUnreadCount(summary.unread));
    if (section !== "notifications") return;
    const data = await api<Page<Notice>>("notifications/?page=" + page, "GET", undefined, signal);
    if (!signal.aborted && version === noticeVersion.current) setNotices(data);
  }, `${userId}:${section}:${page}`);
  usePortalRefresh(Boolean(userId) && section === "tickets", (event) => event.type === "ticket.changed", async (signal) => {
    const version = requestVersion.current;
    const [items, detail] = await Promise.all([
      api<Page<Ticket>>("tickets/?page=" + page, "GET", undefined, signal),
      ticket ? api<Ticket>("tickets/" + ticket.id + "/", "GET", undefined, signal) : Promise.resolve(null),
    ]);
    if (signal.aborted || version !== requestVersion.current) return;
    setTickets(items);
    if (detail) setTicket((previous) => previous?.id === detail.id ? detail : previous);
  }, `${userId}:${page}:${ticket?.id ?? ""}`);
  useEffect(() => {
    const storedMenu = localStorage.getItem("alamut-sidebar") === "collapsed";
    setCollapsed(storedMenu);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  async function markAllNotifications() {
    const saved = await api("notifications/read_all/", "POST", {});
    noticeVersion.current++;
    notificationStore.dispatch(setUnreadCount(0));
    setIncomingNotice(null);
    setNotices(
      (current) =>
        current && {
          ...current,
          results: current.results.map((notice) => ({ ...notice, read: true })),
        },
    );
    return saved;
  }

  async function mutate(
    path: string,
    data: unknown,
    success = "اطلاعات با موفقیت ثبت شد.",
  ) {
    setBusy(true);
    try {
      const saved =
        path === "notifications/read_all/"
          ? await markAllNotifications()
          : await api(path, "POST", data);
      if (success) setToast(success);
      await load();
      return saved;
    } catch (e) {
      if (e instanceof ApiError && e.code === "driver_documents_required")
        setDocumentsNotice(e.message);
      else setToast((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function submitted(path: string, data: unknown) {
    await api(path, "POST", data);
    setModal(undefined);
    setToast("اطلاعات با موفقیت ثبت شد.");
    await load();
  }
  async function logout() {
    await api("auth/logout/", "POST", {});
    requestVersion.current++;
    noticeVersion.current++;
    try {
      await notificationStore.clearUnread();
    } finally {
      window.location.assign(base + "/app");
    }
  }
  function pager(count: number) {
    return (
      <div className="pagination">
        <span>
          {number(count)} مورد · صفحه {number(page)} از{" "}
          {number(Math.max(1, Math.ceil(count / 30)))}
        </span>
        <div>
          <button
            className="icon-btn"
            aria-label="صفحه قبل"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronRight size={18} />
          </button>
          <button
            className="icon-btn"
            aria-label="صفحه بعد"
            disabled={page * 30 >= count}
            onClick={() => setPage(page + 1)}
          >
            <ChevronLeft size={18} />
          </button>
        </div>
      </div>
    );
  }
  function shipmentTable(rows: Shipment[]) {
    return rows.length ? (
      <div className="table-wrap app-records shipment-table">
        <table role="table" aria-label="محموله‌ها">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col">
                محموله
              </th>
              <th role="columnheader" scope="col">
                مسیر حمل
              </th>
              <th role="columnheader" scope="col">
                بارگیری
              </th>
              <th role="columnheader" scope="col">
                کرایه
              </th>
              <th role="columnheader" scope="col">
                وضعیت
              </th>
              <th role="columnheader" scope="col">
                <span className="sr-only">جزئیات</span>
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {rows.map((s) => (
              <tr role="row" key={s.id}>
                <td role="cell">
                  <Link
                    href={base + "/" + shipmentSection + "/" + s.id}
                    className="shipment-name"
                  >
                    <span className="cargo-icon">
                      <Package size={19} />
                    </span>
                    <span>
                      <b>{s.title}</b>
                      <small dir="ltr">{toPersianDigits(s.code ?? "")}</small>
                    </span>
                  </Link>
                </td>
                <td role="cell" data-label="مسیر حمل" data-wide="true">
                  <div className="table-route">
                    <span>{s.origin}</span>
                    <ArrowLeft size={12} />
                    <span>{s.destination}</span>
                  </div>
                  <small className="muted">
                    {shipmentEquipmentLabel(s)} · {shipmentWeightLabel(s.weight)}
                    <small className="muted">
                      {" "}
                      ({number(Math.round(Number(s.weight) * 1000))} کیلوگرم)
                    </small>
                  </small>
                </td>
                <td role="cell" data-label="بارگیری">
                  {date(s.pickup_date)}
                  {s.pickup_window && (
                    <small className="block muted">{formatPickupWindows(s.pickup_window)}</small>
                  )}
                </td>
                <td role="cell" data-label="کرایه" className="nowrap">
                  {number(s.price)}
                  <small className="muted"> تومان</small>
                </td>
                <td role="cell" data-label="وضعیت">
                  <Badge status={s.status} />
                </td>
                <td role="cell" data-actions="true">
                  {role === "owner" ? (
                    <div className="shipment-owner-actions">
                      <Link
                        className="text-link small"
                        href={base + "/" + shipmentSection + "/" + s.id}
                        aria-label={"جزئیات " + s.code}
                      >
                        جزئیات
                      </Link>
                      <Link
                        className="text-link small"
                        href={base + "/shipments/new?repeat=" + s.id}
                      >
                        ثبت مجدد بار
                      </Link>
                    </div>
                  ) : (
                    <Link
                      className="icon-btn"
                      href={base + "/" + shipmentSection + "/" + s.id}
                      aria-label={"جزئیات " + s.code}
                    >
                      <span className="app-record-action-label">جزئیات</span>
                      <ArrowUpLeft size={18} />
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <Empty
        title="محموله‌ای پیدا نشد"
        text={role === "driver"
          ? "برای پیدا کردن بار، پیشنهادها و فیلترهای مسیر را بررسی کنید."
          : "با ثبت درخواست جدید یا تغییر فیلترها، مسیر تازه‌ای شروع کنید."}
      />
    );
  }
  const capabilityNav: Record<string, string> = {
    shipments: "dispatch",
    inspections: "dispatch",
    incidents: "dispatch",
    invoices: "finance",
    articles: "content",
    crm: "crm",
    control: "monitoring",
    alerts: "monitoring",
    operations: "monitoring",
  };
  const visibleNav = nav.filter(
    (n) =>
      (!n.only || n.only.includes(role)) &&
      (n.key !== "team" ||
        role !== "operator" ||
        Boolean(
          user?.capabilities.some((c) =>
            ["dispatch", "verification"].includes(c),
          ),
        )) &&
      (role !== "operator" ||
        !capabilityNav[n.key] ||
        Boolean(user?.capabilities.includes(capabilityNav[n.key]))),
  );
  const links: WorkspaceLink[] = visibleNav.map((item) => ({
    key: item.key,
    label: navLabel(item),
    icon: item.icon,
    href: base + (item.key === "dashboard" ? "/app" : "/" + item.key),
    active: item.key === section && !(role === "owner" && isNew),
    shortLabel: appTabLabels[item.key],
    primary: item.key === appPrimary[role],
    badge: item.key === "notifications" ? unreadCount : 0,
  }));
  const newRequest: WorkspaceLink = {
    key: "new",
    label: "ثبت درخواست حمل",
    shortLabel: "ثبت بار",
    href: base + "/shipments/new",
    icon: Plus,
    active: isNew,
    primary: true,
  };
  if (role === "owner") links.push(newRequest);
  if (role === "driver") links.push({
    key: "settings",
    label: "پروفایل",
    icon: CircleUserRound,
    href: base + "/settings",
    active: accountSection,
  });
  const tabs = ["dashboard", ...appTabOrder[role]]
    .flatMap((key) => links.filter((link) => link.key === key))
    .slice(0, 4);
  const mobileAction =
    tabs.find((tab) => tab.primary) ||
    tabs[1] ||
    links.find((link) => link.key === "settings");
  let content: ReactNode = null;
  if (section === "dashboard" && dash)
    content = (
      <Overview
        dash={dash}
        user={user}
        role={role}
        base={base}
        shipmentTable={shipmentTable}
        mobileAction={mobileAction}
      />
    );

  if (["shipments", "inspections"].includes(section)) {
    if (isNew) {
      content = (
        <section className="card form-card request-form-card">
          <div className="section-actions">
            <Link className="text-link desktop-back" href={base + "/shipments"}>
              بازگشت
              <ArrowLeft size={17} />
            </Link>
          </div>
          {role === "owner" ? (
            user?.owner_shipment_block ? (
              <div className="info-note" role="alert">
                <p>{user.owner_shipment_block}</p>
                <Link className="btn" href={base + "/documents"}>
                  پرونده و مدارک من
                </Link>
              </div>
            ) : user ? (
              <OwnerShipmentWizard
                key={user.id + ":" + searchParams.toString()}
                owner={user}
                onBlocked={(message) => {
                  setUser(
                    (current) =>
                      current && { ...current, owner_shipment_block: message },
                  );
                }}
                onDone={(s) => {
                  setToast("درخواست حمل ثبت شد.");
                  router.push(base + "/shipments/" + s.id);
                }}
              />
            ) : null
          ) : (
            <ShipmentForm
              onDone={(s) => {
                setToast("درخواست حمل ثبت شد.");
                router.push(base + "/shipments/" + s.id);
              }}
            />
          )}
        </section>
      );
    } else if (detailId && shipment)
      content = (
        <ShipmentDetail
          shipment={shipment}
          user={user}
          role={role}
          backHref={shipmentBackHref}
          busy={busy}
          setBusy={setBusy}
          setToast={setToast}
          setModal={setModal}
          mutate={mutate}
          reload={() => load()}
        />
      );
    else if (!detailId && role === "driver" && section === "shipments")
      content = (
        <DriverDesk
          tab={driverTab}
          counts={dash?.driver}
          accountNeedsAttention={user?.driver_market_enabled === false}
        />
      );
    else if (shipments)
      content = (
        <>
          {role === "operator" && section === "inspections" && (
            <InspectorAdmin />
          )}
          {["owner", "operator"].includes(role) && (
            <div className="section-actions">
              <Link className="btn" href={base + "/shipments/new"}>
                <Plus size={18} />
                درخواست حمل جدید
              </Link>
            </div>
          )}
          <div className="card">
            <div className="list-toolbar">
              <ShipmentFilters
                search={search}
                status={status}
                showStatus
                apply={(term, nextStatus) => {
                  setPage(1);
                  setSearch(term);
                  setStatus(nextStatus);
                }}
              />
              <a
                className="secondary-btn"
                href={
                  "/api/shipments/export/?q=" +
                  encodeURIComponent(search) +
                  "&status=" +
                  encodeURIComponent(status)
                }
              >
                <Download size={16} />
                خروجی CSV
              </a>
            </div>
            {shipmentTable(shipments.results)}
            {pager(shipments.count)}
          </div>
        </>
      );
  }
  if (section === "invoices" && invoices)
    content = (
      <Finance
        reload={load}
        invoices={invoices}
        dash={dash}
        role={role}
        base={base}
        pager={pager}
        setModal={setModal}
      />
    );

  if (section === "reports" && dash)
    content = (
      <Reports
        dash={dash}
        canExport={
          role !== "operator" ||
          Boolean(user?.capabilities.includes("dispatch"))
        }
      />
    );

  if (section === "tickets" && tickets)
    content = (
      <Support
        tickets={tickets}
        ticket={ticket}
        setTicket={setTicket}
        pager={pager}
        setModal={setModal}
        mutate={mutate}
        load={load}
      />
    );

  if (section === "notifications" && notices)
    content = (
      <Notifications
        notices={notices}
        busy={busy}
        mutate={mutate}
        base={base}
        pager={pager}
      />
    );

  if (section === "team")
    content = (
      <Team
        team={team}
        busy={busy}
        mutate={mutate}
        canVerify={Boolean(user?.capabilities.includes("verification"))}
      />
    );

  if (section === "operations" && ops) content = <Operations ops={ops} />;

  if (accountSection && user) {
    content = (
      <div className="workspace-profile">
        <Account
          user={user}
          role={role}
          setUser={setUser}
          setToast={setToast}
          onLogout={() => setConfirmingLogout(true)}
        />
        {role === "owner" && <OwnerDocuments user={user} onChange={setUser} />}
        {role === "driver" && <Onboarding onUserChange={refreshDriverAccess} />}
      </div>
    );
  }

  if (section === "driver-review" && role === "operator" && detailId)
    content = <Onboarding driverId={detailId} />;
  if (section === "control" && role === "operator") content = <ControlRoom />;
  if (section === "alerts" && role === "operator") content = <Alerts />;
  if (section === "articles" && role === "operator") content = <Editorial />;
  if (section === "crm" && role === "operator") content = <CRM />;
  if (section === "incidents") content = <Incidents role={role} />;
  if (section === "addresses" && role === "owner") content = <Addresses />;
  if (section === "complaints" && ["owner", "operator"].includes(role))
    content = <Complaints role={role} />;
  if (section === "owner-kyc" && role === "operator")
    content = <OwnerKycReview />;
  const showOwnerDocuments = section === "documents" && role === "owner" && user;
  // Updating the driver's profile also refreshes the dashboard. Keep the
  // onboarding form mounted so it retains its current step and submission result.
  const keepDriverForm = role === "driver" && accountSection && user;
  const showLoading = !showOwnerDocuments &&
    (loadedRoute !== route || (loading && !keepDriverForm && !(detailId && shipment)));
  const workspace = (
    <div
      className={"workspace" + (collapsed ? " menu-collapsed" : "")}
      data-role={role}
      data-section={section}
    >
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Brand />
          <button
            type="button"
            className="icon-btn sidebar-toggle"
            aria-label={collapsed ? "باز کردن منو" : "جمع کردن منو"}
            onClick={() => {
              const next = !collapsed;
              setCollapsed(next);
              localStorage.setItem(
                "alamut-sidebar",
                next ? "collapsed" : "open",
              );
            }}
          >
            <PanelRight size={18} />
          </button>
        </div>
        <div className="workspace-label">
          <span className="teal-dot" />
          {roles[role]}
          <small>فضای کار شما</small>
        </div>
        <nav aria-label="منوی پنل">
          {role === "owner" && (
            <Link
              href={base + "/shipments/new"}
              className={"nav-create" + (isNew ? " active" : "")}
              aria-current={isNew ? "page" : undefined}
              aria-label="ثبت بار"
            >
              <Plus size={20} strokeWidth={2.2} />
              <span>ثبت بار</span>
            </Link>
          )}
          {visibleNav.map((n) => (
            <Link
              key={n.key}
              href={base + (n.key === "dashboard" ? "/app" : "/" + n.key)}
              className={
                section === n.key && !(n.key === "shipments" && isNew)
                  ? "active"
                  : ""
              }
              aria-current={
                section === n.key && !(n.key === "shipments" && isNew)
                  ? "page"
                  : undefined
              }
              aria-label={navLabel(n)}
            >
              <n.icon size={20} strokeWidth={1.7} />
              <span>{navLabel(n)}</span>
              {n.key === "notifications" && unreadCount > 0 && (
                <small>{number(unreadCount)}</small>
              )}
              {section === n.key && !(n.key === "shipments" && isNew) && <i />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <ShieldCheck size={25} strokeWidth={1.4} />
            <b>همراه شما در مسیر</b>
            <p>سؤالی دارید؟ ما اینجاییم.</p>
            <Link href={base + "/tickets"}>
              گفت‌وگو با پشتیبانی <ArrowLeft size={15} />
            </Link>
          </div>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="workspace-header">
          <div className="desktop-crumb">
            <span className="muted">فضای کار {roles[role]}</span>
            <ChevronLeft size={13} />
            <b>{title}</b>
          </div>
          <div className="app-heading">
            {detailId ? (
              <Link
                className="icon-btn app-back"
                href={backHref}
                aria-label="بازگشت به فهرست"
              >
                <ChevronRight size={24} />
              </Link>
            ) : (
              <span className="app-mark">
                <Mountain size={24} strokeWidth={1.5} />
              </span>
            )}
            <span className="app-heading-copy">
              <small>نقطه بار · {roles[role]}</small>
              <b>{title}</b>
            </span>
          </div>
          <div>
            <div className="workspace-header-controls">
              <ThemeToggle />
              {user && (
                <NotificationBell
                  base={base}
                  onReadAll={async () => {
                    await markAllNotifications();
                    void load();
                  }}
                />
              )}
            </div>
            <span className="header-divider" />
            <Link
              className="header-user"
              href={base + "/settings"}
              aria-label={
                accountName ? "حساب کاربری «" + accountName + "»" : "حساب کاربری"
              }
            >
              <span className="avatar" aria-hidden="true">
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt="" />
                ) : (
                  accountName[0] || "م"
                )}
              </span>
              <span>
                <b>{accountName || "حساب کاربری"}</b>
                <small>{roles[role]}</small>
              </span>
            </Link>
          </div>
        </header>
        <main id="main" className="workspace-main">
          {(!detailId || isNew) && <h1 className="sr-only">{title}</h1>}
          <PWA panel={panelPaths[role] as PanelKey} showInstallation={false} />
          {authError ? (
            <PanelError
              error={authError}
              retry={() => setAuthVersion((v) => v + 1)}
            />
          ) : showLoading ? (
            <Loading />
          ) : error && !showOwnerDocuments ? (
            <div className="error-state">
              <h2>دریافت اطلاعات انجام نشد</h2>
              <p className="error" role="alert">
                {error}
              </p>
              <button className="btn" onClick={() => void load()}>
                تلاش مجدد
              </button>
            </div>
          ) : (
            <PanelBoundary key={route}>
              {content || (
                <Empty
                  title="این صفحه در دسترس نقش شما نیست"
                  action={
                    <Link className="btn" href={base}>
                      نمای کلی
                    </Link>
                  }
                />
              )}
            </PanelBoundary>
          )}
        </main>
      </div>
      {user && (
        <MobileNavigation
          route={route}
          tabs={tabs}
          links={links}
          help={siteHref("/help#" + role)}
        />
      )}
      {role !== "operator" && <SupportContact />}
      {confirmingLogout && (
        <LogoutConfirmation onClose={() => setConfirmingLogout(false)} onLogout={logout} />
      )}
      {incomingNotice !== null && (
        <Snackbar
          key={incomingNotice}
          open
          autoHideDuration={6000}
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          onClose={(_, reason) => {
            if (reason !== "clickaway") setIncomingNotice(null);
          }}
          message="اعلان تازه دارید."
          action={<Link href={base + "/notifications"} onClick={() => setIncomingNotice(null)}>مشاهده اعلان‌ها</Link>}
          sx={{ "& .MuiSnackbarContent-root": { fontFamily: "inherit", gap: 1 } }}
        />
      )}
      {documentsNotice ? (
        <div className="toast documents-notice" role="alert">
          <span>{documentsNotice}</span>
          <Link className="secondary-btn" href={base + "/onboarding"}>
            پرونده و مدارک من
          </Link>
          <button
            className="icon-btn"
            onClick={() => setDocumentsNotice("")}
            aria-label="بستن پیام"
          >
            <X size={18} />
          </button>
        </div>
      ) : (
        toast && (
          <div className="toast" role="status">
            <span>{toast}</span>
            <button
              className="icon-btn"
              onClick={() => setToast("")}
              aria-label="بستن پیام"
            >
              <X size={18} />
            </button>
          </div>
        )
      )}
      {modal && (
        <Modal
          wide={modal.kind === "edit"}
          title={
            (
              {
                assign: "تخصیص راننده و متصدی",
                offer: "پیشنهاد حمل",
                cancel: role === "owner" ? ownerShipmentActions.cancel : "لغو درخواست حمل",
                inspect: "چک‌لیست بازرسی",
                settle: "ثبت تسویه صورتحساب",
                ticket: "درخواست پشتیبانی جدید",
                edit: role === "owner" ? ownerShipmentActions.edit : "ویرایش درخواست حمل",
              } as Record<string, string>
            )[modal.kind]
          }
          onClose={() => setModal(undefined)}
        >
          {modal.kind === "edit" && (
            <ShipmentForm
              shipment={modal.data as Shipment}
              onDone={async () => {
                setModal(undefined);
                await load();
              }}
            />
          )}
          {modal.kind === "assign" && (
            <ActionForm
              fields={[
                {
                  name: "driver",
                  label: "راننده احراز شده",
                  required: true,
                  full: true,
                  options: team
                    .filter(
                      (u) => u.role === "driver" && u.driver_market_enabled,
                    )
                    .map((u) => ({
                      value: String(u.id),
                      label:
                        fullName(u) +
                        " · " +
                        (u.vehicle
                          ? vehicles[u.vehicle.kind] +
                            " / " +
                            number(capacityTenths(u.vehicle.capacity)) +
                            " تن"
                          : "بدون خودرو"),
                    })),
                },
                {
                  name: "inspector",
                  label: "متصدی بازرسی",
                  required: true,
                  full: true,
                  options: team
                    .filter((u) => u.role === "inspector")
                    .map((u) => ({ value: String(u.id), label: fullName(u) })),
                },
              ]}
              onSubmit={(d) =>
                submitted("shipments/" + modal.data?.id + "/assign/", d)
              }
            >
              <p className="info-note">
                اگر راننده کرایه‌ای پیشنهاد داده باشد، همان مبلغ ثبت می‌شود.
              </p>
            </ActionForm>
          )}
          {modal.kind === "offer" && (
            <ActionForm
              fields={[
                {
                  name: "amount",
                  label: "کرایه پیشنهادی (تومان)",
                  type: "number",
                  groupAmount: true,
                  min: 1000,
                  required: true,
                  full: true,
                  value: (modal.data as Shipment)?.price,
                },
                {
                  name: "note",
                  label: "توضیحات پیشنهاد",
                  type: "textarea",
                  full: true,
                  maxLength: 500,
                },
              ]}
              onSubmit={(d) =>
                submitted("shipments/" + modal.data?.id + "/offer/", d)
              }
            />
          )}
          {modal.kind === "cancel" && (
            <ActionForm
              fields={[
                {
                  name: "note",
                  label: "دلیل لغو",
                  type: "textarea",
                  full: true,
                  required: true,
                  maxLength: 1000,
                },
              ]}
              submit={role === "owner" ? "ثبت " + ownerShipmentActions.cancel : "ثبت لغو درخواست"}
              onSubmit={async (d) => {
                if (d.note.trim().length < 5)
                  throw new Error("دلیل لغو حداقل ۵ نویسه باشد.");
                await submitted(
                  "shipments/" + modal.data?.id + "/transition/",
                  {
                    ...d,
                    status: "cancelled",
                  },
                );
              }}
            />
          )}
          {modal.kind === "inspect" && (
            <ActionForm
              fields={[
                {
                  name: "seal_number",
                  label: "شماره پلمب",
                  required: true,
                  full: true,
                  maxLength: 60,
                },
                ...["packaging_ok", "weight_ok", "vehicle_ok"].map(
                  (name, i) => ({
                    name,
                    label: [
                      "سلامت بسته‌بندی",
                      "تطبیق وزن و کالا",
                      "آمادگی و سلامت خودرو",
                    ][i],
                    required: true,
                    full: true,
                    options: [
                      { value: "true", label: "تأیید می‌شود" },
                      { value: "false", label: "نیازمند اصلاح است" },
                    ],
                  }),
                ),
                {
                  name: "notes",
                  label: "یادداشت بازرسی",
                  type: "textarea",
                  full: true,
                },
              ]}
              submit="ثبت گزارش بازرسی"
              onSubmit={(d) =>
                submitted("shipments/" + modal.data?.id + "/inspect/", {
                  ...d,
                  stage: inspectionStage(modal.data as Shipment),
                  packaging_ok: d.packaging_ok === "true",
                  weight_ok: d.weight_ok === "true",
                  vehicle_ok: d.vehicle_ok === "true",
                })
              }
            />
          )}
          {modal.kind === "settle" && (
            <ActionForm
              fields={[
                {
                  name: "reference",
                  label: "شماره مرجع پرداخت انجام‌شده",
                  required: true,
                  full: true,
                  maxLength: 100,
                },
              ]}
              submit="ثبت تسویه"
              onSubmit={(d) =>
                submitted("invoices/" + modal.data?.id + "/settle/", d)
              }
            >
              <p className="info-note">
                مبلغ: {money((modal.data as Invoice).amount)}. این فرم برای ثبت پرداخت انجام‌شده است.
              </p>
            </ActionForm>
          )}
          {modal.kind === "ticket" && (
            <ActionForm
              fields={[
                {
                  name: "subject",
                  label: "موضوع درخواست",
                  required: true,
                  full: true,
                },
                {
                  name: "priority",
                  label: "اولویت",
                  required: true,
                  full: true,
                  value: "normal",
                  options: [
                    { value: "normal", label: "عادی" },
                    { value: "urgent", label: "فوری" },
                  ],
                },
                {
                  name: "body",
                  label: "توضیح درخواست",
                  type: "textarea",
                  required: true,
                  full: true,
                  maxLength: 4000,
                },
              ]}
              onSubmit={(d) => submitted("tickets/", d)}
            />
          )}
        </Modal>
      )}
    </div>
  );
  return (
    <ThemeProvider theme={dark ? darkMaterialTheme : lightMaterialTheme}>
      {workspace}
    </ThemeProvider>
  );
}
