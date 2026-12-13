import { expect, test } from "@playwright/test";
import { roleOrigin } from "./targets";

test.use({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  serviceWorkers: "block",
});

test("unread badge follows the summary and only a new notice opens the snackbar", async ({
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
  await expect(page.getByText("اعلان تازه دارید.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("اعلان تازه دارید.")).toHaveCount(0);
  await bell.click();
  await expect(
    page.getByRole("dialog", { name: "اعلان‌های اخیر" }),
  ).toContainText("اعلان جدید");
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
