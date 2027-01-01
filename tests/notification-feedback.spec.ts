import { expect, test } from "@playwright/test";
import { roleOrigin } from "./targets";

test.use({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  serviceWorkers: "block",
});

test("new notices update the bell and recent list without opening a snackbar", async ({
  page,
}) => {
  let summary: { unread: number; latest_unread_id: number | null } = {
    unread: 1,
    latest_unread_id: 5,
  };
  const notices = [{ id: 5, title: "اعلان قبلی", read: false }];
  await page.routeWebSocket("**/ws/v1/events/**", () => {});
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const data: Record<string, unknown> = {
      "/api/auth/me/": {
        id: 1,
        role: "owner",
        name: "کاربر تست",
        capabilities: [],
      },
      "/api/notifications/summary/": summary,
      "/api/notifications/": { count: notices.length, results: notices },
      "/api/shipments/": { count: 0, results: [] },
    };
    await route.fulfill({ json: data[path] || {} });
  });
  await page.goto(roleOrigin("owner") + "/owner/shipments");
  const bell = page.getByRole("button", { name: /اعلان‌ها،/ });
  await expect(bell).toHaveAccessibleName(/۱ خوانده‌نشده/);
  await expect(page.getByText("اعلان تازه دارید.")).toHaveCount(0);
  const refresh = () =>
    page.evaluate(() =>
      window.dispatchEvent(
        new CustomEvent("alamut:portal-event", {
          detail: { v: 1, type: "notifications.changed" },
        }),
      ),
    );
  summary = { unread: 1, latest_unread_id: 6 };
  notices[0].read = true;
  notices.unshift({ id: 6, title: "اعلان جدید", read: false });
  await refresh();
  await bell.click();
  await expect(
    page.getByRole("dialog", { name: "اعلان‌های اخیر" }),
  ).toContainText("اعلان جدید");
  await expect(page.getByText("اعلان تازه دارید.")).toHaveCount(0);
  summary = { unread: 0, latest_unread_id: null };
  notices[0].read = true;
  await refresh();
  await expect(
    page.getByRole("dialog", { name: "اعلان‌های اخیر" }).getByText("اعلان جدید"),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "علامت‌گذاری همه به‌عنوان خوانده‌شده" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "اعلان‌ها", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("اعلان تازه دارید.")).toHaveCount(0);
});

test("a waiting worker shows no update banner and offline feedback still works", async ({ page }) => {
  await page.addInitScript(() => {
    const worker = navigator.serviceWorker;
    Object.defineProperty(worker, "register", {
      value: async () => {
        document.documentElement.dataset.workerRegistered = "true";
        return { waiting: {} };
      },
    });
    Object.defineProperty(worker, "ready", {
      value: Promise.resolve({ scope: location.origin + "/owner/" }),
    });
  });
  await page.routeWebSocket("**/ws/v1/events/**", () => {});
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json: path === "/api/auth/me/"
        ? { id: 1, role: "owner", name: "کاربر تست", capabilities: [] }
        : { count: 0, results: [] },
    });
  });
  await page.goto(roleOrigin("owner") + "/owner/shipments");
  await expect(page.locator("html")).toHaveAttribute("data-worker-registered", "true");
  await page.context().setOffline(true);
  await expect(page.getByText(/اینترنت قطع است/)).toBeVisible();
  await expect(page.getByRole("button", { name: "به‌روزرسانی و بارگیری دوباره" })).toHaveCount(0);
  await page.context().setOffline(false);
  await expect(page.getByText(/اینترنت قطع است/)).toHaveCount(0);
});
