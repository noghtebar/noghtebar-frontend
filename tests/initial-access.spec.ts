import { expect, test, type Page } from "@playwright/test";
import { roleOrigin } from "./targets";

test.use({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  serviceWorkers: "block",
  viewport: { width: 1366, height: 768 },
});

const ownerMessage =
  "برای ثبت بار، پروفایل خود را در «پرونده و مدارک من» تکمیل کنید.";
const driverMessage =
  "برای قبول بار، ابتدا «پرونده و مدارک من» را تکمیل کنید و منتظر تأیید مدارک بمانید.";
const offer = {
  id: 25,
  code: "AL-25000",
  title: "بار آزمایشی بازار",
  status: "approved",
  origin: "تهران",
  destination: "قزوین",
  weight: "5.0",
  vehicle_type: "truck",
  price: 5000000,
  pickup_date: "2027-01-01",
  destination_locked: true,
};
const empty = { count: 0, results: [], next: null, previous: null };

async function setup(page: Page, role: "driver" | "owner") {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/auth/csrf/") {
      return route.fulfill({ json: { csrfToken: "initial-access" } });
    }
    if (url.pathname === "/api/auth/me/") {
      return route.fulfill({
        json: {
          id: 1,
          username: "phone-only",
          name: "",
          first_name: "",
          last_name: "",
          national_id: "",
          postal_code: "",
          phone: "09120000985",
          role,
          verified: false,
          driver_market_enabled: false,
          capabilities: [],
          kyc_status: "missing",
          owner_shipment_block: role === "owner" ? ownerMessage : "",
        },
      });
    }
    if (url.pathname === "/api/dashboard/") {
      return route.fulfill({
        json: {
          total: 0,
          active: 0,
          delivered: 0,
          pending: 0,
          revenue: 0,
          unpaid: 0,
          by_status: [],
          recent: [],
          notifications: 0,
          open_tickets: 0,
          driver: role === "driver" ? { offered: 1, active: 1, history: 1 } : null,
        },
      });
    }
    if (url.pathname === "/api/shipments/25/accept/") {
      expect(request.method()).toBe("POST");
      return route.fulfill({
        status: 403,
        json: { code: "driver_documents_required", detail: driverMessage },
      });
    }
    const active = { ...offer, id: 26, title: "سفر فعال تهران", driver: 1, status: "assigned" };
    const history = { ...offer, id: 27, title: "سفر لغوشده قزوین", driver: 1, status: "cancelled", cancel_reason: "لغو توسط عملیات" };
    if (url.pathname === "/api/shipments/25/") return route.fulfill({ json: offer });
    if (url.pathname === "/api/shipments/27/") return route.fulfill({ json: history });
    if (url.pathname === "/api/shipments/route-search/") {
      const destination = url.searchParams.get("destination");
      const province = url.searchParams.get("destination_province");
      if (destination === "ساری" && province === "مازندران") {
        return route.fulfill({ json: [{ ...offer, destination: "شهر ساری", title: "بار قدیمی ساری" }] });
      }
      if (destination === "بهارستان") {
        const results = province === "بوشهر"
          ? [{ ...offer, destination: "بهارستان", title: "بار بهارستان بوشهر" }]
          : province === "اصفهان"
            ? [{ ...offer, destination: "شهر بهارستان", title: "بار بهارستان اصفهان" }]
            : [];
        return route.fulfill({ json: results });
      }
      return route.fulfill({ json: destination ? [offer] : [] });
    }
    if (url.pathname === "/api/shipments/nearby/") {
      return route.fulfill({ json: [{ ...offer, distance_km: Number(url.searchParams.get("band")) / 2 }] });
    }
    if (url.pathname === "/api/shipments/" && role === "driver") {
      const shipment = url.searchParams.get("tab") === "active" ? active
        : url.searchParams.get("tab") === "history" ? history : null;
      if (shipment) return route.fulfill({ json: { ...empty, count: 1, results: [shipment] } });
    }
    if (
      url.pathname === "/api/shipments/" &&
      role === "driver" &&
      (url.searchParams.get("tab") === "offered" ||
        url.searchParams.get("status") === "approved")
    ) {
      return route.fulfill({ json: { ...empty, count: 1, results: [offer] } });
    }
    if (url.pathname === "/api/places/") {
      return route.fulfill({ json: {
        provinces: ["قزوین", "تهران", "اصفهان", "بوشهر", "مازندران"],
        cities: [
          { name: "تهران", province: "تهران", lat: 35.7, lng: 51.4 },
          { name: "قزوین", province: "قزوین" },
          { name: "ساری", province: "مازندران" },
          { name: "بهارستان", province: "اصفهان" },
          { name: "بهارستان", province: "بوشهر" },
        ],
      } });
    }
    if (request.method() === "GET") return route.fulfill({ json: empty });
    return route.abort();
  });
  await page.goto(roleOrigin(role) + "/" + role + "/app");
  return page.getByRole("navigation", { name: "منوی پنل" });
}

test("phone-only owner can open account sections but new freight requires documents", async ({
  page,
}) => {
  const menu = await setup(page, "owner");
  await expect(page.locator(".desktop-crumb b")).toHaveText("نمای کلی");
  await expect(menu.getByRole("link", { name: "گزارش‌ها" })).toHaveCount(0);
  for (const [label, path] of [
    ["محموله‌ها", "/owner/shipments"],
    ["مرکز پشتیبانی", "/owner/tickets"],
    ["دفترچه نشانی", "/owner/addresses"],
  ] as const) {
    await menu.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(roleOrigin("owner") + path);
    await expect(page.locator(".desktop-crumb b")).toHaveText(label);
    await expect(page.getByText("کد ملی را کامل کنید")).toHaveCount(0);
  }
  await menu.getByRole("link", { name: "ثبت بار", exact: true }).click();
  const notice = page.getByRole("alert").filter({ hasText: ownerMessage });
  await expect(notice).toBeVisible();
  await expect(page.locator(".wizard input")).toHaveCount(0);
  await notice.getByRole("link", { name: "پرونده و مدارک من" }).click();
  await expect(page).toHaveURL(roleOrigin("owner") + "/owner/documents");
  await expect(
    page.getByRole("heading", { name: "احراز هویت صاحب بار" }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: /کد ملی/ })).toBeVisible();
});

test("phone-only driver sees shipments and gets the documents message when accepting freight", async ({
  page,
}) => {
  const menu = await setup(page, "driver");
  await expect(menu.getByRole("link", { name: "گزارش‌ها" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "بازار بار", exact: true })).toHaveCount(0);
  await menu.getByRole("link", { name: "پیشنهادها", exact: true }).click();
  await expect(page).toHaveURL(roleOrigin("driver") + "/driver/shipments");
  await page.getByRole("link", { name: new RegExp(offer.title) }).click();
  await expect(page).toHaveURL(roleOrigin("driver") + "/driver/shipments/25");
  await expect(page.getByRole("heading", { name: offer.title })).toBeVisible();
  const facts = page.getByRole("region", { name: "اطلاعات بار" });
  const group = (name: string) => facts.getByRole("region", { name });
  const cargo = group("مشخصات کالا و خودرو");
  await expect(cargo).toContainText("۵ تن");
  await expect(group("زمان و شرایط حمل")).toContainText("تاریخ بارگیری");
  await expect(group("کرایه، ارزش کالا و بیمه")).toContainText("کرایه");
  await expect(group("مسیر و نشانی‌ها")).toContainText("نشانی دقیق پس از تخصیص و صدور بارنامه نمایش داده می‌شود.");
  await expect(group("افراد مرتبط")).toHaveCount(0);
  const grid = facts.locator(".review-groups");
  const columnCount = () => grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);
  await expect.poll(columnCount).toBe(2);
  const rows = cargo.locator(".wizard-review-value");
  const rowColors = await rows.evaluateAll((elements) => elements.map((row) => getComputedStyle(row).backgroundColor));
  expect(rowColors[0]).not.toBe(rowColors[1]);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect.poll(columnCount).toBe(1);
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.getByRole("heading", { name: "اسناد و پیوست‌ها" })).toHaveCount(0);
  await page.getByRole("button", { name: "قبول مأموریت", exact: true }).click();
  const notice = page.getByRole("alert").filter({ hasText: driverMessage });
  await expect(notice).toBeVisible();
  await expect(
    notice.getByRole("link", { name: "پرونده و مدارک من" }),
  ).toHaveAttribute("href", "/driver/onboarding");
  await expect(page).toHaveURL(roleOrigin("driver") + "/driver/shipments/25");
  await expect(page.getByText(offer.title)).toBeVisible();
});

test("driver shipments tabs, searches and old links work on a compact screen", async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await context.grantPermissions(["geolocation"], { origin: roleOrigin("driver") });
  await context.setGeolocation({ latitude: 35.7, longitude: 51.4 });
  await setup(page, "driver");
  const sections = page.getByRole("navigation", { name: "دسته‌های محموله" });

  await page.goto(roleOrigin("driver") + "/driver/market");
  await expect(page).toHaveURL(roleOrigin("driver") + "/driver/shipments");
  await expect(sections.getByRole("link", { name: "پیشنهادها ۱" })).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: "جست‌وجوی دستی" }).click();
  await expect(page.getByRole("heading", { name: "مبدأ یا مقصد را وارد کنید" })).toBeVisible();
  await expect(page.getByText(offer.title)).toHaveCount(0);
  const origin = page.getByRole("combobox", { name: "مبدأ" });
  await origin.click();
  await expect(page.getByRole("option")).toHaveCount(5);
  await expect(page.getByRole("option", { name: "استان تهران", exact: true })).toBeVisible();
  await origin.fill("بهار‌ستان");
  await expect(page.getByRole("option")).toHaveCount(2);
  const routeOriginRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname === "/api/shipments/route-search/" &&
      url.searchParams.get("origin") === "بهارستان" &&
      url.searchParams.get("origin_province") === "اصفهان";
  });
  await page.getByRole("option", { name: "بهارستان استان اصفهان" }).click();
  await routeOriginRequest;
  await expect(page.getByRole("heading", { name: "باری در این مسیر پیدا نشد" })).toBeVisible();
  const destination = page.getByRole("combobox", { name: "مقصد" });
  await destination.click();
  await expect(page.getByRole("option")).toHaveCount(5);
  await destination.fill("قزوين");
  await expect(page.getByRole("option")).toHaveCount(2);
  await page.getByRole("option", { name: "استان قزوین", exact: true }).click();
  await expect(page.getByText(offer.title)).toBeVisible();

  await page.getByRole("button", { name: "بارهای اطراف من" }).click();
  await page.getByRole("button", { name: "فعال‌سازی موقعیت مکانی" }).click();
  await expect(page.getByText("۲۵ کیلومتر تا مبدأ")).toBeVisible();
  const nearbyDestination = page.getByRole("combobox", { name: "استان مقصد (اختیاری)" });
  await nearbyDestination.click();
  await expect(page.getByRole("option")).toHaveCount(5);
  await nearbyDestination.fill("بهارستان");
  const nearbyRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname === "/api/shipments/nearby/" &&
      url.searchParams.get("destination") === "بوشهر";
  });
  await page.getByRole("option", { name: "بهارستان استان بوشهر" }).click();
  await nearbyRequest;
  await page.getByRole("button", { name: "۱۰۰ کیلومتر", exact: true }).click();
  await expect(page.getByText("۵۰ کیلومتر تا مبدأ")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

  await sections.getByRole("link", { name: "فعال ۱", exact: true }).click();
  await expect(page).toHaveURL(/shipments\?tab=active$/);
  await expect(page.getByText("سفر فعال تهران")).toBeVisible();
  await expect(page.getByRole("button", { name: "بارهای اطراف من" })).toHaveCount(0);
  await sections.getByRole("link", { name: "سوابق ۱", exact: true }).click();
  await page.getByRole("link", { name: /سفر لغوشده قزوین/ }).click();
  await expect(page).toHaveURL(/shipments\/27\?tab=history$/);
  await expect(page.getByText("لغو توسط عملیات")).toBeVisible();
  await page.getByRole("link", { name: "بازگشت به فهرست" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/shipments\?tab=history$/);

  await page.goto(roleOrigin("driver") + "/driver/market/25");
  await expect(page).toHaveURL(roleOrigin("driver") + "/driver/shipments/25");
  await expect(page.getByRole("heading", { name: offer.title })).toBeVisible();
});


test("driver route search keeps the province for legacy and same-named destinations", async ({ page }) => {
  await setup(page, "driver");
  await page.goto(roleOrigin("driver") + "/driver/shipments");
  await page.getByRole("button", { name: "جست‌وجوی دستی" }).click();
  const destination = page.getByRole("combobox", { name: "مقصد" });

  await destination.fill("ساری");
  await page.getByRole("option", { name: "ساری استان مازندران", exact: true }).click();
  await expect(page.getByText("بار قدیمی ساری")).toBeVisible();
  await expect(page.getByText("شهر ساری", { exact: true })).toBeVisible();

  await destination.fill("بهارستان");
  await page.getByRole("option", { name: "بهارستان استان بوشهر", exact: true }).click();
  await expect(page.getByText("بار بهارستان بوشهر")).toBeVisible();
  await expect(page.getByText("بار بهارستان اصفهان")).toHaveCount(0);

  await destination.fill("بهارستان");
  await page.getByRole("option", { name: "بهارستان استان اصفهان", exact: true }).click();
  await expect(page.getByText("بار بهارستان اصفهان")).toBeVisible();
  await expect(page.getByText("بار بهارستان بوشهر")).toHaveCount(0);
});
