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
    name: "آخرین محموله‌ها",
    exact: true,
  });
  await expect(overview).toBeVisible();
  await expect(page.locator(".dashboard-middle")).toHaveCount(0);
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

test("owner profile aligns account and documents without overflowing", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me/") {
      return route.fulfill({ json: {
        id: 21, role: "owner", name: "صاحب بار با نام خانوادگی طولانی برای آزمون چیدمان",
        first_name: "صاحب", last_name: "بار آزمایشی", phone: "09120000000",
        national_id: "0000000019", postal_code: "1234567890", kyc_status: "pending",
      } });
    }
    return route.fulfill({ json: { count: 0, results: [], unread: 0, by_status: [], recent: [] } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(roleOrigin("owner") + "/owner/documents");
  const profile = page.locator(".workspace-profile");
  const account = profile.getByRole("region", { name: "اطلاعات شخصی" });
  const documents = profile.locator(".owner-documents");
  const cards = documents.locator(".owner-documents-sections > section");
  await expect(account).toBeVisible();
  await expect(cards).toHaveCount(2);
  await expect(profile.getByRole("button", { name: "خروج از حساب" })).toBeVisible();
  await expect.poll(async () => {
    const bounds = await cards.evaluateAll(items => items.map(item => item.getBoundingClientRect().top));
    return Math.abs(bounds[0] - bounds[1]);
  }).toBeLessThan(2);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const summary = await account.boundingBox();
    const details = await documents.boundingBox();
    expect(summary).not.toBeNull();
    expect(details).not.toBeNull();
    expect(Math.abs(summary!.x - details!.x)).toBeLessThan(2);
    expect(Math.abs(summary!.width - details!.width)).toBeLessThan(2);
    if (width <= 390) {
      const positions = await cards.evaluateAll(items => items.map(item => item.getBoundingClientRect().top));
      expect(positions[1]).toBeGreaterThan(positions[0]);
    }
  }
});

for (const [role, accountPath, accountParts] of [
  ["driver", "onboarding", [".personal-account-card", ".onboarding-progress", ".onboarding-summary"]],
  ["inspector", "settings", [".settings-grid"]],
] as const) {
  test(role + " account and support use the same content edges", async ({ page }) => {
    const user = {
      id: 22,
      role,
      name: "کاربر آزمایشی چیدمان",
      phone: "09120000000",
      driver_market_enabled: true,
      driver_onboarding_status: "approved",
    };
    await page.routeWebSocket("**/ws/v1/events/**", () => {});
    await page.route("**/api/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      const data: Record<string, unknown> = {
        "/api/auth/me/": user,
        "/api/dashboard/": {
          total: 0, active: 0, delivered: 0, unpaid: 0, by_status: [], recent: [],
        },
        "/api/onboarding/": {
          user, profile: { status: "approved", national_id: "0000000019" },
          vehicle: null, documents: [], required_documents: [], editable: false,
        },
      };
      return route.fulfill({ json: data[path] ?? { count: 0, results: [], unread: 0 } });
    });

    const base = roleOrigin(role) + "/" + role;
    const sections = [
      [accountPath, accountParts],
      ["dashboard", [".stats-grid"]],
      ["tickets", [".tickets-layout"]],
    ] as const;
    for (const [section, selectors] of sections) {
      await page.goto(base + "/" + section);
      for (const width of [320, 768, 1440, 2400]) {
        await page.setViewportSize({ width, height: 900 });
        for (const selector of selectors) {
          const content = page.locator(".workspace-main").locator(selector);
          await expect(content).toBeVisible();
          await expect.poll(() => content.evaluate((element) => {
            const main = element.closest("main")!;
            const { left, right } = main.getBoundingClientRect();
            const style = getComputedStyle(main);
            const bounds = element.getBoundingClientRect();
            return Math.max(
              Math.abs(bounds.left - left - parseFloat(style.paddingLeft)),
              Math.abs(right - bounds.right - parseFloat(style.paddingRight)),
            );
          })).toBeLessThan(2);
        }
        if (section === "dashboard") {
          const dashboardCards = page.locator(".dashboard-middle");
          if (role === "driver") await expect(dashboardCards).toHaveCount(0);
          else await expect(dashboardCards).toBeVisible();
        }
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    }
  });
}
