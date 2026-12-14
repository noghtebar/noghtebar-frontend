"use client";
import { jalaliDateTime } from "@/lib/jalali-date";
import Alert from "@mui/material/Alert";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import Popover from "@mui/material/Popover";
import Typography from "@mui/material/Typography";
import { ago, api, type Page } from "@/lib/api";
import { usePortalRefresh } from "@/lib/realtime";
import PushPreferences from "./push-preferences";
import { toPersianDigits } from "@/lib/digits";
import type { Mutate, Notice } from "@/lib/workspace-types";
import { ArrowLeft, Bell, Check } from "lucide-react";
import Link from "@/lib/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Empty } from "../ui";
import { useUnreadCount } from "../notification-provider";

export function NotificationBell({
  base,
  onReadAll,
  unreadOnly,
}: {
  base: string;
  onReadAll: () => Promise<void>;
  unreadOnly: boolean;
}) {
  const count = useUnreadCount();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<Notice[] | null>(null);
  const [listError, setListError] = useState("");
  const [readError, setReadError] = useState("");
  const [marking, setMarking] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const panelId = useId();

  usePortalRefresh(Boolean(anchor), (event) => event.type === "notifications.changed", async (signal) => {
    try {
      const path = "notifications/?page=1" + (unreadOnly ? "&unread=1" : "");
      const page = await api<Page<Notice>>(path, "GET", undefined, signal);
      if (!signal.aborted) {
        const notices = unreadOnly
          ? page.results.filter((notice) => !notice.read)
          : page.results;
        setItems(notices.slice(0, 5));
        setListError("");
      }
    } catch (reason) {
      if (!signal.aborted) setListError((reason as Error).message);
    }
  }, String(attempt));

  async function readAll() {
    setReadError("");
    setMarking(true);
    try {
      await onReadAll();
      if (unreadOnly) {
        setItems([]);
        setAttempt((current) => current + 1);
      } else {
        setItems(
          (notices) =>
            notices?.map((notice) => ({ ...notice, read: true })) ?? null,
        );
      }
    } catch (reason) {
      setReadError((reason as Error).message);
    } finally {
      setMarking(false);
    }
  }

  return (
    <>
      <IconButton
        className="notification-btn"
        color="inherit"
        aria-label={count ? `اعلان‌ها، ${toPersianDigits(count)} خوانده‌نشده` : "اعلان‌ها"}
        aria-expanded={Boolean(anchor)}
        aria-haspopup="dialog"
        aria-controls={anchor ? panelId : undefined}
        onClick={(event) => {
          setItems(null);
          setListError("");
          setReadError("");
          setAnchor(event.currentTarget);
        }}
      >
        <Badge
          color="primary"
          invisible={!count}
          badgeContent={toPersianDigits(count > 99 ? "99+" : count)}
        >
          <Bell size={20} />
        </Badge>
      </IconButton>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          paper: {
            id: panelId,
            className: "notifications-paper",
            role: "dialog",
            "aria-label": "اعلان‌های اخیر",
            dir: "rtl",
          },
        }}
      >
        <Box sx={{ display: "grid", gap: 1, p: 1.5 }}>
          <Typography component="h2" variant="subtitle1">
            اعلان‌های اخیر
          </Typography>
          {listError ? (
            <Alert severity="error">
              {listError}
              <Button
                size="small"
                onClick={() => {
                  setListError("");
                  setItems(null);
                  setAttempt((current) => current + 1);
                }}
              >
                تلاش مجدد
              </Button>
            </Alert>
          ) : items === null ? (
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 1 }}
              role="status"
            >
              <CircularProgress size={16} aria-hidden />
              در حال دریافت اعلان‌ها…
            </Box>
          ) : items.length === 0 ? (
            <Typography variant="body2">
              {unreadOnly ? "اعلان خوانده‌نشده‌ای ندارید." : "اعلانی ثبت نشده است."}
            </Typography>
          ) : (
            <List disablePadding aria-label="فهرست اعلان‌های اخیر">
              {items.map((item) => (
                <ListItem
                  key={item.id}
                  className={item.read ? undefined : "unread"}
                  disableGutters
                  sx={{ display: "grid", gap: 0.5, px: 1, borderRadius: 1 }}
                >
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: item.read ? 400 : 700 }}
                  >
                    {item.title}
                  </Typography>
                  {item.body && (
                    <Typography variant="caption">{item.body}</Typography>
                  )}
                </ListItem>
              ))}
            </List>
          )}
          {readError && <Alert severity="error">{readError}</Alert>}
          <Button
            variant="outlined"
            size="small"
            disabled={!count || marking || (items === null && !listError)}
            onClick={() => void readAll()}
          >
            {marking ? "در حال ثبت…" : "علامت‌گذاری همه به‌عنوان خوانده‌شده"}
          </Button>
          <Link
            className="text-link"
            href={base + "/notifications"}
            onClick={() => setAnchor(null)}
          >
            همه اعلان‌ها
            <ArrowLeft size={15} />
          </Link>
        </Box>
      </Popover>
    </>
  );
}

export default function Notifications({
  notices,
  busy,
  mutate,
  base,
  pager,
  showReadStatus,
}: {
  notices: Page<Notice>;
  busy: boolean;
  mutate: Mutate;
  base: string;
  pager: (count: number) => ReactNode;
  showReadStatus: boolean;
}) {
  const marked = useRef(false);
  useEffect(() => {
    if (marked.current || !notices.results.some((item) => !item.read)) return;
    marked.current = true;
    void mutate("notifications/read_all/", {}, "");
  }, [notices]);
  return (
    <>
      <div className="section-actions">
        <button
          className="secondary-btn"
          disabled={busy}
          onClick={() => mutate("notifications/read_all/", {})}
        >
          <Check size={17} />
          همه را خواندم
        </button>
      </div>
      <PushPreferences />
      <section className="card">
        {notices.results.length ? (
          notices.results.map((n) => (
            <div className={"notice " + (!n.read ? "unread" : "")} key={n.id}>
              <span className="notice-icon">
                <Bell size={20} />
              </span>
              <div>
                <b>{n.title}</b>
                {n.body && <p>{n.body}</p>}
                <small>{ago(n.created_at)}</small>
                {showReadStatus && n.read && <p>خوانده‌شده</p>}
                {n.acknowledged_at ? (
                  <p>دریافت تأیید شد.</p>
                ) : n.acknowledge_by && (
                  <p>مهلت تأیید: {jalaliDateTime(n.acknowledge_by)}</p>
                )}
              </div>
              <div className="wizard-actions">
                {!n.read && (
                  <button
                    className="secondary-btn"
                    disabled={busy}
                    onClick={() =>
                      void mutate("notifications/" + n.id + "/read/", {})
                    }
                  >
                    خواندم
                  </button>
                )}
                {n.acknowledge_by && !n.acknowledged_at && (
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => void mutate(`notifications/${n.id}/acknowledge/`, {}, "دریافت تأیید شد.")}
                  >
                    دریافت شد
                  </button>
                )}
                {n.kind === "offer" && n.shipment && (
                  <>
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        void mutate("shipments/" + n.shipment + "/accept/", {})
                      }
                    >
                      قبول بار
                    </button>
                    <button
                      className="danger-btn"
                      disabled={busy}
                      onClick={() =>
                        void mutate("shipments/" + n.shipment + "/decline/", {})
                      }
                    >
                      رد پیشنهاد
                    </button>
                  </>
                )}
                {n.shipment && (
                  <Link
                    className="text-link"
                    href={base + "/shipments/" + n.shipment}
                  >
                    مشاهده
                    <ArrowLeft size={15} />
                  </Link>
                )}
              </div>
            </div>
          ))
        ) : (
          <Empty
            title="همه‌چیز آرام است"
            text="اعلان‌های جدید در این صفحه نمایش داده می‌شوند."
          />
        )}
        {pager(notices.count)}
      </section>
    </>
  );
}
