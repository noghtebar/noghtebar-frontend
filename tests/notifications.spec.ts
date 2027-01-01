import { expect, test, type Page } from "@playwright/test";
import type { User } from "../shared/lib/api";
import type { Dash, Notice } from "../shared/lib/workspace-types";
import { multiApp, roleOrigin, siteOrigin } from "./targets";

test.use({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  serviceWorkers: "block",
  viewport: { width: 1366, height: 768 },
});

const operatorOrigin =
  process.env.E2E_REACT_OPERATOR_URL || (!multiApp ? siteOrigin : "");
if (
  operatorOrigin &&
  !["127.0.0.1", "localhost"].includes(new URL(operatorOrigin).hostname)
) {
  throw new Error("The React operator test must target loopback.");
}
const panels = ["owner", "driver", "inspector", "admin"] as const;
type Panel = (typeof panels)[number];
const user: User = {
  id: 1,
  username: "notice-fixture",
  name: "کاربر آزمایشی",
  first_name: "کاربر",
  last_name: "آزمایشی",
  phone: "09120000671",
  email: "",
  company: "",
  national_id: "1234567891",
  postal_code: "1419733111",
  role: "owner",
  verified: true,
  driver_market_enabled: false,
  capabilities: [],
  kyc_status: "approved",
};
const dashboard: Omit<Dash, "notifications"> = {
  total: 0,
  active: 0,
  delivered: 0,
  pending: 0,
  revenue: 0,
  unpaid: 0,
  by_status: [],
  recent: [],
  open_tickets: 0,
};

function notice(id: number): Notice {
  return {
    id,
    title: "اعلان آزمایشی " + id,
    body: "به‌روزرسانی وضعیت محموله",
    kind: "info",
    shipment: null,
    read: false,
    created_at: new Date().toISOString(),
  };
}

async function mockNotifications(
  page: Page,
  notices: Notice[],
  {
    failFirstList = false,
    panel = "owner",
    listGate,
    dashboardGate,
  }: {
    failFirstList?: boolean;
    panel?: Panel;
    listGate?: Promise<void>;
    dashboardGate?: Promise<void>;
  } = {},
) {
  let shouldFail = failFirstList;
  let markedAll = false;
  const origin = panel === "admin" ? operatorOrigin : roleOrigin(panel);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    switch (request.method() + " " + pathname) {
      case "GET /api/auth/csrf/":
        return route.fulfill({ json: { csrfToken: "notification-test" } });
      case "GET /api/auth/me/":
        return route.fulfill({
          json: {
            ...user,
            role: panel === "admin" ? "operator" : panel,
            capabilities: panel === "admin" ? ["dispatch"] : [],
          },
        });
      case "GET /api/dashboard/":
        if (markedAll && dashboardGate) await dashboardGate;
        return route.fulfill({
          json: {
            ...dashboard,
            notifications: notices.filter((item) => !item.read).length,
          },
        });
      case "GET /api/notifications/summary/": {
        const unread = notices.filter((item) => !item.read);
        return route.fulfill({
          json: {
            unread: unread.length,
            latest_unread_id: unread.length ? Math.max(...unread.map((item) => item.id)) : null,
          },
        });
      }
      case "GET /api/notifications/":
        if (listGate) await listGate;
        if (shouldFail) {
          shouldFail = false;
          return route.fulfill({
            status: 503,
            json: { detail: "دریافت اعلان‌ها انجام نشد." },
          });
        }
        const results = searchParams.get("unread") === "1"
          ? notices.filter((item) => !item.read)
          : notices;
        return route.fulfill({
          json: {
            results,
            count: results.length,
            next: null,
            previous: null,
          },
        });
      case "POST /api/notifications/read_all/":
        expect(request.headers()["x-csrftoken"]).toBe("notification-test");
        markedAll = true;
        for (const item of notices) item.read = true;
        return route.fulfill({ json: { detail: "اعلان‌ها خوانده شدند." } });
      default: {
        const selected = pathname.match(/^\/api\/notifications\/(\d+)\/read\/$/);
        const item = selected && notices.find((entry) => entry.id === Number(selected[1]));
        if (item && request.method() === "POST") {
          expect(request.headers()["x-csrftoken"]).toBe("notification-test");
          item.read = true;
          return route.fulfill({ json: item });
        }
        return route.abort();
      }
    }
  });
  await page.goto(origin + "/" + panel + "/app");
}

function bell(page: Page) {
  return page.getByRole("button", { name: /^اعلان‌ها(?:،|$)/ });
}

function badge(page: Page) {
  return page.locator(".notification-btn .MuiBadge-badge");
}

function recent(page: Page) {
  return page.getByRole("dialog", { name: "اعلان‌های اخیر" });
}

test("notification bell shows the latest five notices and opens the full list", async ({
  page,
}) => {
  const notices = Array.from({ length: 6 }, (_, index) => notice(index + 1));
  await mockNotifications(page, notices);
  await expect(badge(page)).toHaveText("۶");
  await expect(bell(page).locator("svg")).toHaveCSS("animation-name", "notification-bell-swing");
  await bell(page).click();

  await expect(recent(page).locator("li.unread")).toHaveCount(5);
  for (const item of notices.slice(0, 5)) {
    await expect(
      recent(page).getByText(item.title, { exact: true }),
    ).toBeVisible();
  }
  await expect(
    recent(page).getByText(notices[5].title, { exact: true }),
  ).toHaveCount(0);

  await recent(page).getByRole("link", { name: "همه اعلان‌ها" }).click();
  await expect(page).toHaveURL(/\/owner\/notifications$/);
  await expect(page.locator(".notice.unread")).toHaveCount(6);

  const read = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/notifications/read_all/" &&
      response.request().method() === "POST",
    { timeout: 10000 },
  );
  await page.getByRole("button", { name: "همه را خواندم" }).click();
  expect((await read).status()).toBe(200);
  await expect(page.locator(".notice")).toHaveCount(6);
  await expect(page.locator(".notice.unread")).toHaveCount(0);
  await expect(page.getByText("خوانده‌شده", { exact: true })).toHaveCount(0);
  await expect(badge(page)).toHaveClass(/MuiBadge-invisible/);
  await expect(bell(page).locator("svg")).toHaveCSS("animation-name", "none");
});

test("notification rows open their content and retain separate read state and actions", async ({ page }) => {
  const shipment = { ...notice(1), title: "AL-CF0A6CA2C2 · رسیده به بارگیری", shipment: 42 };
  const general = notice(2);
  const read = { ...notice(3), read: true };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockNotifications(page, [shipment, general, read]);
  await expect(badge(page)).toHaveText("۲");
  await expect(bell(page).locator("svg")).toHaveCSS("animation-name", "none");
  await bell(page).click();
  await recent(page).getByRole("link", { name: "همه اعلان‌ها" }).click();

  const card = (item: Notice) => page.getByRole("article").filter({
    has: page.getByRole(item.shipment ? "link" : "button", { name: "مشاهدهٔ " + item.title }),
  });
  await expect(card(shipment)).toHaveClass(/\bunread\b/);
  await expect(card(read)).not.toHaveClass(/\bunread\b/);
  expect(await card(shipment).evaluate((row) => getComputedStyle(row).backgroundColor))
    .not.toBe(await card(read).evaluate((row) => getComputedStyle(row).backgroundColor));

  await expect(card(shipment).locator(".notice-content b")).toHaveText("AL-CF0A6CA2C2");
  await expect(card(shipment).locator("time")).toHaveAttribute("datetime", shipment.created_at);
  await expect(card(shipment).locator(".notice-status")).toHaveText("رسیده به بارگیری");
  await expect(card(shipment).locator(".notice-status")).toHaveCSS("font-size", "14px");
  await expect(page.getByRole("button", { name: "خواندم", exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 800 });
  await card(general).click({ position: { x: 120, y: 25 } });
  const detail = page.getByRole("dialog", { name: general.title });
  await expect(detail).toContainText(general.body!);
  await detail.getByRole("button", { name: "بستن" }).click();
  await expect(detail).toHaveCount(0);
  await expect(card(general)).not.toHaveClass(/\bunread\b/);

  const link = card(shipment).getByRole("link", { name: "مشاهدهٔ " + shipment.title });
  const placement = await link.evaluate((view) => ({
    view: view.getBoundingClientRect().right,
    status: view.closest("article")!.querySelector(".notice-status")!.getBoundingClientRect().left,
  }));
  expect(placement.view).toBeLessThan(placement.status);
  await card(shipment).click({ position: { x: 120, y: 25 } });
  await expect(page).toHaveURL(/\/owner\/shipments\/42$/);
  expect(shipment.read).toBe(true);
});

test("recent cards open their destination and disappear from the bell", async ({ page }) => {
  const shipment = { ...notice(1), shipment: 42 };
  const general = notice(2);
  await mockNotifications(page, [shipment, general]);
  await bell(page).click();
  const cards = recent(page).locator("li.unread");
  await expect(cards).toHaveCount(2);
  await expect(cards.first().locator("b")).toHaveCSS("font-size", "14px");
  expect(await cards.nth(1).evaluate((card) =>
    card.getBoundingClientRect().top - card.previousElementSibling!.getBoundingClientRect().bottom,
  )).toBeGreaterThan(0);

  await cards.filter({ hasText: general.title }).click({ position: { x: 30, y: 14 } });
  const detail = page.getByRole("dialog", { name: general.title });
  await expect(detail).toContainText(general.body!);
  await detail.getByRole("button", { name: "بستن" }).click();
  await expect(badge(page)).toHaveText("۱");
  await bell(page).click();
  await expect(cards).toHaveCount(1);
  await cards.click({ position: { x: 30, y: 14 } });
  await expect(page).toHaveURL(/\/owner\/shipments\/42$/);
  expect(shipment.read).toBe(true);
  await bell(page).click();
  await expect(cards).toHaveCount(0);
  await expect(recent(page).getByText("اعلان خوانده‌نشده‌ای ندارید.")).toBeVisible();
});

test("notification bell and list show their empty states", async ({ page }) => {
  await mockNotifications(page, []);
  await bell(page).click();

  await expect(recent(page).getByText("اعلان خوانده‌نشده‌ای ندارید.")).toBeVisible();
  await expect(badge(page)).toHaveClass(/MuiBadge-invisible/);
  await recent(page).getByRole("link", { name: "همه اعلان‌ها" }).click();
  await expect(
    page.getByText("همه‌چیز آرام است", { exact: true }),
  ).toBeVisible();
});

test("notification bell recovers after a temporary list error", async ({
  page,
}) => {
  const item = notice(1);
  await mockNotifications(page, [item], { failFirstList: true });
  await bell(page).click();

  await expect(
    recent(page).getByText(/سرویس موقتاً در دسترس نیست/),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(recent(page)).toHaveCount(0);
  await bell(page).click();
  await expect(
    recent(page).getByText(item.title, { exact: true }),
  ).toBeVisible();
});

for (const panel of panels) {
  test(
    panel + " shows its unread count and marks all from the bell",
    async ({ page }) => {
      test.skip(
        panel === "admin" && !operatorOrigin,
        "The multi-app management URL serves Django Admin. Set E2E_REACT_OPERATOR_URL to a loopback single-app frontend.",
      );
      let releaseDashboard!: () => void;
      const dashboardGate = new Promise<void>((resolve) => {
        releaseDashboard = resolve;
      });
      const notices = [notice(1), { ...notice(2), read: true }];
      await mockNotifications(page, notices, { panel, dashboardGate });
      test.skip(
        panel === "admin" && new URL(page.url()).pathname.startsWith("/django-admin/"),
        "This local deployment serves Django Admin instead of the React operator panel.",
      );

      await expect(badge(page)).toHaveText("۱");
      await expect(badge(page)).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate((key) => {
            const stored = localStorage.getItem(
              "persist:alamut-notifications-" + key,
            );
            const data = stored ? JSON.parse(stored) : {};
            return {
              fields: Object.keys(data).sort(),
              count: data.unreadCount,
            };
          }, panel),
        )
        .toEqual({ fields: ["_persist", "unreadCount"], count: "1" });

      await bell(page).click();
      const dialog = recent(page);
      await expect(dialog.locator("li.unread")).toHaveCount(1);
      const readNotice = dialog.getByText(notices[1].title);
      await expect(readNotice).toHaveCount(0);

      try {
        const request = page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname ===
              "/api/notifications/read_all/" &&
            response.request().method() === "POST",
        );
        await dialog
          .getByRole("button", { name: "علامت‌گذاری همه به‌عنوان خوانده‌شده" })
          .click();
        expect((await request).status()).toBe(200);
        // The refresh of the dashboard is still pending here.
        await expect(badge(page)).toHaveClass(/MuiBadge-invisible/);
        await expect(dialog.locator("li.unread")).toHaveCount(0);
        await expect(dialog.getByText(notices[0].title)).toHaveCount(0);
        await expect
          .poll(() =>
            page.evaluate((key) => {
              const stored = localStorage.getItem(
                "persist:alamut-notifications-" + key,
              );
              return stored ? JSON.parse(stored).unreadCount : undefined;
            }, panel),
          )
          .toBe("0");
      } finally {
        releaseDashboard();
      }
    },
  );
}

test("notification popover shows loading before the list arrives", async ({
  page,
}) => {
  let releaseList!: () => void;
  const listGate = new Promise<void>((resolve) => {
    releaseList = resolve;
  });
  const item = notice(1);
  await mockNotifications(page, [item], { listGate });
  await bell(page).click();
  try {
    await expect(recent(page).getByRole("status")).toContainText(
      "در حال دریافت اعلان‌ها",
    );
  } finally {
    releaseList();
  }
  await expect(
    recent(page).getByText(item.title, { exact: true }),
  ).toBeVisible();
});
