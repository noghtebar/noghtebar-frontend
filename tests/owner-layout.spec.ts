import { expect, test } from "@playwright/test";
import { roleOrigin } from "./targets";

test.use({ serviceWorkers: "block" });

test("owner navigation keeps the same workspace shell", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me/") {
      return route.fulfill({
        json: {
          id: 1,
          role: "owner",
          owner_shipment_block: "تکمیل مدارک لازم است.",
        },
      });
    }
    if (path === "/api/dashboard/") {
      return route.fulfill({
        json: {
          total: 0,
          active: 0,
          delivered: 0,
          unpaid: 0,
          notifications: 0,
          by_status: [],
          recent: [],
        },
      });
    }
    return route.fulfill({ json: { count: 0, results: [], unread: 0 } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(roleOrigin("owner") + "/owner/app");
  const overview = page.locator("main").getByRole("heading", {
    name: "وضعیت محموله‌ها",
    exact: true,
  });
  await expect(overview).toBeVisible();
  const shell = page.locator(".workspace");
  const sidebar = page.getByRole("navigation", { name: "منوی پنل" });
  const sidebarNode = await sidebar.elementHandle();
  const headerNode = await page.locator(".workspace-header").elementHandle();
  await page.getByRole("button", { name: "جمع کردن منو" }).click();
  await sidebar.getByRole("link", { name: "محموله‌ها", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "محموله‌ای پیدا نشد" }),
  ).toBeVisible();
  await expect(shell).toHaveClass(/menu-collapsed/);

  await page.setViewportSize({ width: 390, height: 844 });
  const tabs = page.getByRole("navigation", { name: "ناوبری برنامه" });
  const tabsNode = await tabs.elementHandle();
  const create = tabs.getByRole("link", { name: "ثبت بار" });
  await create.click();
  await expect(page).toHaveURL(/\/owner\/shipments\/new$/);
  await expect(create).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("تکمیل مدارک لازم است.", { exact: true })).toBeVisible();

  await tabs.getByRole("link", { name: "مالی" }).click();
  await expect(
    page.getByRole("heading", { name: "صورتحساب‌ها", exact: true }),
  ).toBeVisible();
  const home = tabs.getByRole("link", { name: "خانه" });
  await home.click();
  await expect(overview).toBeVisible();
  await expect(home).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(tabs.getByRole("link", { name: "مالی" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  for (const node of [headerNode, sidebarNode, tabsNode]) {
    expect(await node.evaluate((element) => element.isConnected)).toBe(true);
  }
  await expect(shell).toHaveClass(/menu-collapsed/);

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("alamut:session-expired"));
  });
  await expect(page).toHaveURL(/\/owner\/app$/);
  await expect(page.locator('input[name="phone"]')).toBeVisible();
});
