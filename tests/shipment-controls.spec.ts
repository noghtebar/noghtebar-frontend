import { expect, test, type Page } from "@playwright/test";
import { roleOrigin } from "./targets";

test.use({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  serviceWorkers: "block",
});

async function mockPanel(page: Page, role: "owner" | "driver") {
  const user = {
    id: 12,
    role,
    name: "کاربر آزمون",
    phone: "09123456789",
    national_id: "1234567891",
    postal_code: "1234567890",
    kyc_status: "approved",
    capabilities: [],
  };
  await page.routeWebSocket("**/ws/v1/events/**", () => {});
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const responses: Record<string, unknown> = {
      "/api/auth/me/": user,
      "/api/auth/csrf/": { csrfToken: "test-csrf" },
      "/api/notifications/summary/": { unread: 0, latest_unread_id: null },
      "/api/shipments/": { count: 0, results: [] },
      "/api/onboarding/": {
        user,
        profile: {
          status: "draft",
          national_id: user.national_id,
          birth_date: "1990-01-01",
          license_expiry: "2030-01-01",
          insurance_expiry: "2030-01-01",
          emergency_name: "تست",
          emergency_phone: "09123456789",
          address: "قزوین",
        },
        vehicle: { kind: "truck" },
        required_documents: ["license", "insurance"],
        documents: [
          {
            id: 1,
            kind: "license",
            status: "rejected",
            name: "license.pdf",
            url: "/file",
            note: "تصویر ناخوانا",
          },
        ],
      },
    };
    return route.fulfill({ json: responses[path] || {} });
  });
}

test("owner selects route cities with keyboard and validates the pin and origin address", async ({
  page,
}) => {
  const browserErrors: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(error.message));
  await mockPanel(page, "owner");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() =>
    localStorage.setItem(
      "owner-shipment-draft",
      JSON.stringify({ title: "بار تست", weight: "2" }),
    ),
  );
  await page.route("https://*.tile.openstreetmap.org/**", (route) =>
    route.abort(),
  );
  await page.route("https://nominatim.openstreetmap.org/**", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto(roleOrigin("owner") + "/owner/shipments/new");
  const next = page.getByRole("button", { name: "مرحله بعد" });
  const cargo = page.getByRole("combobox", { name: "نوع کالا" });
  await expect(page.getByRole("button", { name: "گفتن وزن" })).toHaveCount(0);
  await cargo.press("ArrowDown");
  const cargoList = page.getByRole("listbox");
  await expect(cargoList.getByRole("option")).toHaveCount(49);
  await cargoList.evaluate((list) => { list.scrollTop = list.scrollHeight; });
  await expect(cargoList.getByRole("option")).toHaveCount(97);
  await cargo.fill("كاغذ");
  await expect(page.getByRole("option", { name: "کاغذ تحریر", exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "سایر", exact: true })).toBeInViewport();
  await cargo.fill("بدون‌نتیجهٔ‌آزمایشی");
  await page.getByRole("option", { name: "سایر", exact: true }).click();
  await page.getByLabel(/توضیح نوع کالا/).fill("بار مخصوص تست");
  const length = page.getByLabel("طول (متر)");
  await length.fill("۲۰٫۰۱");
  await expect(length).toHaveAttribute("aria-invalid", "true");
  await next.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("۲۰ متر");
  await length.fill("۶٫۲");
  const bounds = await Promise.all(["طول (متر)", "عرض (متر)", "ارتفاع (متر)"].map(
    (label) => page.getByLabel(label).boundingBox(),
  ));
  expect(new Set(bounds.map((box) => box?.y)).size).toBe(1);
  await next.click();
  await next.click();
  const origin = page.getByRole("combobox", { name: /شهر مبدأ/ });
  const formAlert = page.getByRole("main").getByRole("alert");
  await expect(origin).toHaveAccessibleDescription(/از فهرست/);
  await origin.fill("قزوین");
  await origin.press("ArrowDown");
  await origin.press("Enter");
  await expect(origin).toHaveValue("قزوین");
  await expect(formAlert).toContainText("روی نقشه");
  expect((await page.locator(".map-canvas").boundingBox())?.height).toBeGreaterThan(300);
  await page.locator(".map-canvas.leaflet-container").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "ثبت مرکز نقشه" })).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(formAlert).toContainText("نشانی دقیق");
  await page.getByLabel(/نشانی دقیق مبدأ/).fill("آدرس آزمایشی بارگیری");
  await next.click();
  const destination = page.getByRole("combobox", { name: /شهر مقصد/ });
  await expect(page.getByRole("button", { name: "ثبت مرکز نقشه" })).toHaveCount(0);
  await destination.fill("تهران");
  await page
    .getByRole("option", { name: "تهران استان تهران", exact: true })
    .click();
  const zone = page.getByRole("combobox", { name: /محدودهٔ مقصد تهران/ });
  await expect(zone).toBeVisible();
  await zone.fill("غرب");
  await page.getByRole("option", { name: "غرب و شمال غرب", exact: true }).click();
  await next.click();
  const recipientNameBeforeChoice = page.getByLabel(/نام و نام خانوادگی گیرنده/);
  await expect(recipientNameBeforeChoice).toHaveCount(0);
  await page.getByRole("button", { name: "بله، بار برای خودم است" }).click();
  await expect(recipientNameBeforeChoice).toHaveCount(0);
  await next.click();
  await expect(page.getByRole("group", { name: "تاریخ بارگیری" })).toBeVisible();
  await page.getByRole("button", { name: "گیرنده", exact: true }).click();
  await page.getByRole("button", { name: "خیر، بار برای شخص دیگری است" }).click();
  const recipientName = page.getByLabel(/نام و نام خانوادگی گیرنده/);
  await expect(recipientName).toBeEditable();
  await recipientName.fill("گیرندهٔ تست");
  await page.getByLabel(/شماره تماس گیرنده/).fill("٠٩١٢٣٤٥٦٧٨٩");
  const nationalId = page.getByLabel(/کد ملی گیرنده/);
  await nationalId.fill("۱۲۳۴۵۶۷۸۹۰");
  await next.click();
  await expect(formAlert).toContainText("کد ملی معتبر وارد کنید");
  await nationalId.fill("۱۲۳۴۵۶۷۸۹۱");
  await page.getByLabel(/کد پستی گیرنده/).fill("۱۳۴۷۶۹۸۲۱۴");
  await next.click();
  await expect(recipientName).toHaveCount(0);
  expect(browserErrors).toEqual([]);
});

test("mobile shipment drawer applies and removes filters from the API and CSV", async ({
  page,
}) => {
  await mockPanel(page, "owner");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(roleOrigin("owner") + "/owner/shipments");
  await page.getByRole("button", { name: "فیلتر محموله‌ها" }).click();
  const dialog = page.getByRole("dialog", { name: "فیلتر محموله‌ها" });
  await dialog.getByLabel("جستجوی محموله").fill("AL-TEST");
  await dialog.getByLabel("فیلتر وضعیت").selectOption("completed");
  const request = page.waitForRequest(
    (r) =>
      r.url().includes("/api/shipments/?") &&
      new URL(r.url()).searchParams.get("status") === "completed",
  );
  await dialog.getByRole("button", { name: "اعمال فیلترها" }).click();
  expect(new URL((await request).url()).searchParams.get("q")).toBe("AL-TEST");
  const csv = page.getByRole("link", { name: "خروجی CSV" });
  await expect(csv).toHaveAttribute("href", /q=AL-TEST&status=completed/);
  await page.getByRole("button", { name: /وضعیت:/ }).press("Delete");
  await expect(csv).toHaveAttribute("href", /q=AL-TEST&status=$/);
  await page.setViewportSize({ width: 1280, height: 850 });
  await expect(page.getByLabel("فیلتر وضعیت")).toBeVisible();
});

test("driver steps reflect saved progress and cards distinguish rejected and missing documents", async ({
  page,
}) => {
  await mockPanel(page, "driver");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(roleOrigin("driver") + "/driver/onboarding");
  await expect(page.getByRole("tab", { name: /مدارک/ })).toHaveAttribute(
    "aria-current",
    "step",
  );
  await expect(
    page.getByRole("tab", { name: /بازبینی و ارسال/ }),
  ).toBeDisabled();
  await expect(
    page
      .locator("article.credential")
      .filter({
        has: page.getByRole("heading", { name: "گواهینامه رانندگی" }),
      }),
  ).toContainText("نیازمند اصلاح");
  await expect(
    page
      .locator("article.credential")
      .filter({ has: page.getByRole("heading", { name: "بیمه‌نامه معتبر" }) }),
  ).toContainText("ارسال نشده");
});

test("first vehicle uses the license saved in the identity step", async ({ page }) => {
  const user = { id: 12, role: "driver", name: "کاربر آزمون", first_name: "", last_name: "" };
  let profile = { status: "draft", national_id: "", license_number: "" };
  let vehicle: Record<string, unknown> | null = null;
  await page.routeWebSocket("**/ws/v1/events/**", () => {});
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/onboarding/" && request.method() === "PATCH") {
      const { first_name, last_name, national_id, license_number } = request.postDataJSON();
      Object.assign(user, { first_name, last_name });
      profile = { ...profile, national_id, license_number };
    }
    if (path === "/api/vehicle/" && request.method() === "PUT") {
      vehicle = request.postDataJSON();
      return route.fulfill({ json: vehicle });
    }
    const data: Record<string, unknown> = {
      "/api/auth/me/": user,
      "/api/auth/csrf/": { csrfToken: "test-csrf" },
      "/api/notifications/summary/": { unread: 0, latest_unread_id: null },
      "/api/onboarding/": {
        user, profile, vehicle, documents: [], required_documents: ["license", "license_selfie"],
      },
    };
    return route.fulfill({ json: data[path] || {} });
  });

  await page.goto(roleOrigin("driver") + "/driver/onboarding");
  await page.getByRole("textbox", { name: /^نام\s*\*?$/ }).fill("علی");
  await page.getByLabel(/نام خانوادگی/).fill("احمدی");
  await page.getByLabel(/کد ملی/).fill("۰۰۰۰۰۰۰۰۱۹");
  await page.getByLabel(/شماره گواهینامه/).fill("۰۱۲۳۴۵۶۷۸۹");
  await page.getByRole("button", { name: "ذخیره و ادامه" }).click();
  await page.getByRole("button", { name: "تریلی", exact: true }).click();
  await page.getByRole("button", { name: /تیغه/ }).click();
  await page.getByLabel("دو رقم پلاک").fill("12");
  await page.getByLabel("سه رقم پلاک").fill("345");
  await page.getByLabel("کد ایران").fill("67");
  await page.getByLabel("شماره هوشمند").fill("1234567");
  await page.getByRole("button", { name: "بازبینی", exact: true }).click();
  const saved = page.waitForRequest((request) =>
    new URL(request.url()).pathname === "/api/vehicle/" && request.method() === "PUT",
  );
  await page.getByRole("button", { name: "تأیید و ذخیره خودرو" }).click();
  expect((await saved).postDataJSON()).toMatchObject({ license_number: "0123456789", capacity: 27 });
  await expect(page.getByRole("heading", { name: "سلفی با گواهینامه" })).toBeVisible();
});

test("editing a saved truck plate and smart card keeps the registered capacity", async ({ page }) => {
  await mockPanel(page, "driver");
  const user = { id: 12, role: "driver", name: "علی احمدی", first_name: "علی", last_name: "احمدی" };
  const profile = { status: "draft", national_id: "0000000019", license_number: "0123456789" };
  const vehicle = {
    kind: "trailer", tractor_type: "trailer", trailer_type: "blade_container",
    plate: "12 ب 345 ایران 67", capacity: "22.00", smart_card_number: "1234567",
    license_number: profile.license_number, available: true, specs: {},
  };
  await page.route("**/api/onboarding/", (route) => route.fulfill({ json: {
    user, profile, vehicle, documents: [], required_documents: ["license", "license_selfie"],
  } }));
  await page.route("**/api/vehicle/", (route) => route.fulfill({ json: route.request().postDataJSON() }));
  await page.goto(roleOrigin("driver") + "/driver/onboarding");
  await page.getByRole("tab", { name: "خودرو", exact: true }).click();
  await page.getByRole("button", { name: "تریلی", exact: true }).click();
  await page.getByRole("button", { name: /تیغه/ }).click();
  await page.getByLabel("شماره هوشمند").fill("7654321");
  await page.getByLabel("سه رقم پلاک").fill("543");
  await page.getByRole("button", { name: "بازبینی", exact: true }).click();
  const saved = page.waitForRequest((request) =>
    new URL(request.url()).pathname === "/api/vehicle/" && request.method() === "PUT",
  );
  await page.getByRole("button", { name: "تأیید و ذخیره خودرو" }).click();
  expect((await saved).postDataJSON()).toMatchObject({ capacity: 22, smart_card_number: "7654321" });
  expect((await saved).postDataJSON().plate).toContain("543");
});
