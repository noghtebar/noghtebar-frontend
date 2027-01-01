"use client";
import { jalaliDateTime } from "@/lib/jalali-date";
import Alert from "@mui/material/Alert";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import Popover from "@mui/material/Popover";
import Typography from "@mui/material/Typography";
import { ago, api, statuses, type Page } from "@/lib/api";
import { usePortalRefresh } from "@/lib/realtime";
import PushPreferences from "./push-preferences";
import { toPersianDigits } from "@/lib/digits";
import type { Mutate, Notice } from "@/lib/workspace-types";
import { ArrowLeft, Bell, Check } from "lucide-react";
import Link, { useRouter } from "@/lib/navigation";
import { useId, useRef, useState, type ReactNode } from "react";
import { Empty } from "../ui";
import { useUnreadCount } from "../notification-provider";

type ReadNotice = (notice: Notice) => Promise<void>;

function noticeDestination(base: string, notice: Notice) {
  if (notice.shipment) return base + "/shipments/" + notice.shipment;
  if (notice.kind === "document" && base === "/owner")
    return base + "/documents";
  if (notice.kind === "document" && base === "/driver")
    return base + "/onboarding";
  return null;
}

function noticeStatus(notice: Notice) {
  const shipmentTitle =
    notice.shipment && notice.title.match(/^(AL-[A-Z0-9]+)\s*·\s*(.+)$/i);
  if (shipmentTitle) {
    const [, code, label] = shipmentTitle;
    const status = Object.keys(statuses).find((key) => statuses[key] === label);
    if (status) {
      const tone = ["pending", "on_hold"].includes(status)
        ? "warning"
        : ["approved", "delivered", "completed"].includes(status)
          ? "success"
          : status === "cancelled"
            ? "danger"
            : "neutral";
      return {
        code,
        label: status === "approved" ? "تأیید شده · " + label : label,
        tone,
      };
    }
  }
  if (notice.kind === "document") {
    if (/نیاز به اصلاح|رد شده|رد شد/.test(notice.title)) {
      return { label: "نیاز به اصلاح", tone: "danger" };
    }
    if (notice.title.includes("تأیید شد"))
      return { label: "تأیید شده", tone: "success" };
    return { label: "مدارک", tone: "neutral" };
  }
  if (notice.acknowledged_at)
    return { label: "دریافت تأیید شد", tone: "success" };
  if (notice.acknowledge_by)
    return { label: "منتظر تأیید دریافت", tone: "warning" };
  if (notice.priority === "urgent") return { label: "فوری", tone: "warning" };
  if (notice.kind === "offer")
    return { label: "پیشنهاد مأموریت", tone: "neutral" };
  return { label: "اطلاع‌رسانی", tone: "neutral" };
}

function NoticeOpen({
  href,
  notice,
  onRead,
  onOpen,
  onError,
}: {
  href: string | null;
  notice: Notice;
  onRead: ReadNotice;
  onOpen: () => void;
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const opening = useRef(false);
  async function open() {
    if (opening.current) return;
    opening.current = true;
    onError("");
    try {
      if (!notice.read) await onRead(notice);
      onOpen();
      if (href) router.push(href);
    } catch (reason) {
      onError((reason as Error).message);
    } finally {
      opening.current = false;
    }
  }
  const props = {
    className: "text-link notice-open",
    "aria-label": "مشاهدهٔ " + notice.title,
  };
  const content = (
    <>
      مشاهده <ArrowLeft size={15} aria-hidden="true" />
    </>
  );
  return href ? (
    <Link
      {...props}
      href={href}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey
        ) return;
        event.preventDefault();
        void open();
      }}
    >
      {content}
    </Link>
  ) : (
    <button
      {...props}
      type="button"
      aria-haspopup="dialog"
      onClick={() => void open()}
    >
      {content}
    </button>
  );
}

function NoticeDetails({
  notice,
  onClose,
}: {
  notice: Notice | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  return (
    <Dialog
      open={notice !== null}
      onClose={onClose}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      slotProps={{ paper: { dir: "rtl", className: "notice-details" } }}
    >
      <DialogTitle id={titleId}>{notice?.title}</DialogTitle>
      <DialogContent id={bodyId}>
        {notice?.body && (
          <Typography sx={{ mb: 1, whiteSpace: "pre-wrap" }}>
            {notice.body}
          </Typography>
        )}
        {notice && (
          <time dateTime={notice.created_at}>
            {jalaliDateTime(notice.created_at)}
          </time>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بستن</Button>
      </DialogActions>
    </Dialog>
  );
}

export function NotificationBell({
  base,
  latestNoticeId,
  onReadAll,
  onRead,
}: {
  base: string;
  latestNoticeId?: number;
  onReadAll: () => Promise<void>;
  onRead: ReadNotice;
}) {
  const count = useUnreadCount();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<Notice[] | null>(null);
  const [listError, setListError] = useState("");
  const [readError, setReadError] = useState("");
  const [marking, setMarking] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const panelId = useId();
  const [detail, setDetail] = useState<Notice | null>(null);

  usePortalRefresh(
    Boolean(anchor),
    (event) => event.type === "notifications.changed",
    async (signal) => {
      try {
        const page = await api<Page<Notice>>(
          "notifications/?page=1&unread=1",
          "GET",
          undefined,
          signal,
        );
        if (!signal.aborted) {
          setItems(page.results.filter((notice) => !notice.read).slice(0, 5));
          setListError("");
        }
      } catch (reason) {
        if (!signal.aborted) setListError((reason as Error).message);
      }
    },
    String(attempt),
  );

  async function readAll() {
    setReadError("");
    setMarking(true);
    try {
      await onReadAll();
      setItems([]);
      setAttempt((current) => current + 1);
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
        aria-label={
          count ? `اعلان‌ها، ${toPersianDigits(count)} خوانده‌نشده` : "اعلان‌ها"
        }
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
          <Bell
            key={latestNoticeId}
            size={20}
            aria-hidden="true"
            className={count ? "notification-bell-ringing" : undefined}
          />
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
              اعلان خوانده‌نشده‌ای ندارید.
            </Typography>
          ) : (
            <List
              disablePadding
              className="recent-notices"
              aria-label="فهرست اعلان‌های اخیر"
            >
              {items.map((item) => {
                const href = noticeDestination(base, item);
                return (
                  <ListItem
                    key={item.id}
                    className="notice-card unread"
                    disableGutters
                  >
                    <div className="notice-content">
                      <b>{item.title}</b>
                      {item.body && <p>{item.body}</p>}
                    </div>
                    <NoticeOpen
                      href={href}
                      notice={item}
                      onError={setReadError}
                      onRead={async (notice) => {
                        await onRead(notice);
                        setItems(
                          (current) =>
                            current?.filter(({ id }) => id !== notice.id) ??
                            null,
                        );
                      }}
                      onOpen={() => {
                        setAnchor(null);
                        if (!href) setDetail(item);
                      }}
                    />
                  </ListItem>
                );
              })}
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
      <NoticeDetails notice={detail} onClose={() => setDetail(null)} />
    </>
  );
}

export default function Notifications({
  notices,
  busy,
  mutate,
  base,
  pager,
  onRead,
}: {
  notices: Page<Notice>;
  busy: boolean;
  mutate: Mutate;
  base: string;
  pager: (count: number) => ReactNode;
  onRead: ReadNotice;
}) {
  const [detail, setDetail] = useState<Notice | null>(null);
  const [readError, setReadError] = useState("");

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
      {readError && <Alert severity="error">{readError}</Alert>}

      <section className="notification-list" aria-label="فهرست اعلان‌ها">
        {notices.results.length ? (
          notices.results.map((n) => {
            const href = noticeDestination(base, n);
            const status = noticeStatus(n);
            const acknowledgeBy = n.acknowledged_at ? null : n.acknowledge_by;
            const isOffer = n.kind === "offer" && n.shipment;
            return (
              <article
                className={"notice notice-card" + (n.read ? "" : " unread")}
                key={n.id}
              >
                <span className="notice-icon" aria-hidden="true">
                  <Bell size={20} />
                </span>
                <div className="notice-content">
                  <b>{status.code ? <bdi>{status.code}</bdi> : n.title}</b>
                  <time
                    dateTime={n.created_at}
                    title={jalaliDateTime(n.created_at)}
                  >
                    {ago(n.created_at)}
                  </time>
                  {n.body && <p>{n.body}</p>}
                  {acknowledgeBy && (
                    <p>مهلت تأیید: {jalaliDateTime(acknowledgeBy)}</p>
                  )}
                </div>
                <span className="notice-status" data-tone={status.tone}>
                  {status.label}
                </span>
                <NoticeOpen
                  href={href}
                  notice={n}
                  onRead={onRead}
                  onError={setReadError}
                  onOpen={() => {
                    if (!href) setDetail(n);
                  }}
                />
                {(acknowledgeBy || isOffer) && (
                  <div className="notice-actions">
                    {acknowledgeBy && (
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          void mutate(
                            `notifications/${n.id}/acknowledge/`,
                            {},
                            "دریافت تأیید شد.",
                          )
                        }
                      >
                        دریافت شد
                      </button>
                    )}
                    {isOffer && (
                      <>
                        <button
                          className="btn"
                          disabled={busy}
                          onClick={() =>
                            void mutate(
                              "shipments/" + n.shipment + "/accept/",
                              {},
                            )
                          }
                        >
                          قبول بار
                        </button>
                        <button
                          className="danger-btn"
                          disabled={busy}
                          onClick={() =>
                            void mutate(
                              "shipments/" + n.shipment + "/decline/",
                              {},
                            )
                          }
                        >
                          رد پیشنهاد
                        </button>
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })
        ) : (
          <Empty
            title="همه‌چیز آرام است"
            text="اعلان‌های جدید در این صفحه نمایش داده می‌شوند."
          />
        )}
        {pager(notices.count)}
      </section>
      <NoticeDetails notice={detail} onClose={() => setDetail(null)} />
    </>
  );
}
