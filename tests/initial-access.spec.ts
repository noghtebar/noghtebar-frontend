import { expect, test, type Page } from "@playwright/test";
import { roleOrigin } from "./targets";

test.use({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  serviceWorkers: "block",
  viewport: { width: 1366, height: 768 },
});

const ownerMessage =
  "برای ثبت بار، کد ملی و کد پستی معتبر را در «پرونده و مدارک من» تکمیل کنید.";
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
    if (
      url.pathname === "/api/shipments/" &&
      role === "driver" &&
      (url.searchParams.get("tab") === "offered" ||
        url.searchParams.get("status") === "approved")
    ) {
      return route.fulfill({ json: { ...empty, count: 1, results: [offer] } });
    }
    if (url.pathname === "/api/places/") {
      return route.fulfill({ json: { cities: [] } });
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
  await expect(
    page.getByRole("heading", { name: /نمای کلی/ }),
  ).toBeVisible();
  for (const [label, path] of [
    ["محموله‌ها", "/owner/shipments"],
    ["گزارش‌ها", "/owner/reports"],
    ["مرکز پشتیبانی", "/owner/tickets"],
    ["دفترچه نشانی", "/owner/addresses"],
  ] as const) {
    await menu.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(roleOrigin("owner") + path);
    await expect(page.locator("main h1").first()).toBeVisible();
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

test("phone-only driver sees the market and gets the documents message when accepting freight", async ({
  page,
}) => {
  const menu = await setup(page, "driver");
  await menu.getByRole("link", { name: "بازار بار", exact: true }).click();
  await expect(page).toHaveURL(roleOrigin("driver") + "/driver/market");
  await expect(page.getByText(offer.title)).toBeVisible();
  await page.getByRole("button", { name: "قبول مأموریت", exact: true }).click();
  const notice = page.getByRole("alert").filter({ hasText: driverMessage });
  await expect(notice).toBeVisible();
  await expect(
    notice.getByRole("link", { name: "پرونده و مدارک من" }),
  ).toHaveAttribute("href", "/driver/onboarding");
  await expect(page).toHaveURL(roleOrigin("driver") + "/driver/market");
  await expect(page.getByText(offer.title)).toBeVisible();
});
