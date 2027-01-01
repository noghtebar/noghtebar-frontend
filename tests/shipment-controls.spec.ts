import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { roleOrigin } from "./targets";

const shipmentCsrf = { "/api/auth/csrf/": { csrfToken: "shipment-test" } };

test.use({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  serviceWorkers: "block",
});

async function mockPanel(page: Page, role: "owner" | "driver" | "inspector") {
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
    if (path === "/api/shipments/" && route.request().method() === "POST") {
      return route.fulfill({ json: { id: 987 } });
    }
    const responses: Record<string, unknown> = {
      "/api/auth/me/": user,
      ...shipmentCsrf,
      "/api/notifications/summary/": { unread: 0, latest_unread_id: null },
      "/api/shipments/": { count: 0, results: [] },
      "/api/shipments/recent-places/": {
        origin: [], destination: [{ name: "تهران" }, { name: "تهران", province: "تهران" }],
      },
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
        vehicle: { kind: "truck", tractor_type: "single_truck", trailer_type: "open" },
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

test("driver dashboard shows a check or a cross for live active shipment status", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPanel(page, "driver");
  let active = 0;
  await page.route("**/api/dashboard/", route => route.fulfill({ json: {
    total: 1, active, delivered: 0, unpaid: 0, by_status: [], recent: [],
    driver: {
      active, offered: 0, completed: 0, rating: null, mission_count: 1,
      joined: "2026-12-17", rejected_documents: [],
    },
  } }));
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket("**/ws/v1/events/**", connection => {
    socket = connection;
    connection.send(JSON.stringify({ v: 1, type: "ready" }));
  });
  await page.goto(roleOrigin("driver") + "/driver/app");
  const card = page.getByRole("article").filter({ hasText: "حمل‌های فعال" });
  const status = card.locator(".active-trip-status");
  await expect(card.getByRole("img", { name: "بدون حمل فعال", exact: true })).toBeVisible();
  await expect(status).toHaveClass(/\blucide-x\b/);
  await expect(card).toHaveText("حمل‌های فعال");
  await expect.poll(() => Boolean(socket)).toBe(true);

  active = 1;
  socket!.send(JSON.stringify({ v: 1, type: "shipment.changed", event_id: 2 }));
  await expect(card.getByRole("img", { name: "حمل فعال", exact: true })).toBeVisible();
  await expect(status).toHaveClass(/\blucide-check\b/);
  await expect(card).toHaveText("حمل‌های فعال");
  const summary = page.getByRole("article").filter({ hasText: "مأموریت فعال" });
  await expect(summary.getByRole("img", { name: "حمل فعال", exact: true })).toBeVisible();
  await expect(summary).toHaveText("مأموریت فعال");

  active = 0;
  socket!.send(JSON.stringify({ v: 1, type: "shipment.changed", event_id: 3 }));
  await expect(status).toHaveClass(/\blucide-x\b/);
  await expect(card).toHaveText("حمل‌های فعال");
});

test("inspector uploads and submits the report for the active inspection stage", async ({ page }) => {
  await mockPanel(page, "inspector");
  let status = "en_route_pickup";
  let holdResume = "";
  await page.route("**/api/shipments/42/", (route) => route.fulfill({ json: {
    id: 42, code: "QA-42", title: "بار آزمایشی", status, hold_resume: holdResume, inspector: 12, driver: 13,
    origin: "تهران", destination: "مشهد", weight: "8", vehicle_type: "truck",
    price: 10000000, pickup_date: "2027-01-01",
    events: [], offers: [], documents: [], inspections: [],
  } }));
  await page.route("**/api/shipments/42/inspection-photos/", (route) => route.fulfill({
    status: 200,
    json: { photos: [{ id: 1, kind: "cargo", name: "photo.png", url: "/photo.png" }] },
  }));
  await page.route("**/api/shipments/42/inspection-report/", (route) =>
    route.fulfill({ status: 200, json: { id: 1 } }),
  );
  await page.goto(roleOrigin("inspector") + "/inspector/inspections/42");
  await expect(page.getByText("بازرسی بارگیری بعد از ثبت رسیدن راننده", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "ارسال به مرکز عملیات" })).toHaveCount(0);

  const photo = Buffer.from(
    "Qk1GAAAAAAAAADYAAAAoAAAAAgAAAAIAAAABABgAAAAAABAAAADEDgAAxA4AAAAAAAAAAAAAAAD/AAD/AAAAAP8AAP8AAA==",
    "base64",
  );
  for (const [shipmentStatus, resume, stage, label] of [
    ["arrived_pickup", "", "loading", "بارگیری"],
    ["on_hold", "near_destination", "delivery", "تحویل"],
  ]) {
    status = shipmentStatus;
    holdResume = resume;
    await page.reload();
    const heading = page.getByRole("heading", { name: new RegExp("بازرسی " + label) });
    await expect(heading).toBeVisible();
    if (stage === "delivery")
      await expect(page.getByRole("heading", { name: /بازرسی بارگیری/ })).toHaveCount(0);
    const form = page.locator("section").filter({ has: heading }).last();
    await form.getByLabel("شماره پلمب").fill("QA-42");
    const picker = form.locator("label.upload-btn").filter({ hasText: "عکس کالا" })
      .locator('input[type="file"]');
    await expect(picker).toHaveAttribute("accept", /image\/\*/);
    if (stage === "loading") {
      await picker.setInputFiles({
        name: "large.bmp", mimeType: "image/bmp", buffer: Buffer.alloc(20 * 1024 * 1024 + 1),
      });
      await expect(form.getByRole("alert")).toHaveText("حجم هر تصویر حداکثر ۲۰ مگابایت است.");
    }
    const uploaded = page.waitForResponse(response => response.url().endsWith("/inspection-photos/"));
    await picker.setInputFiles({ name: "photo.bmp", mimeType: "image/bmp", buffer: photo });
    expect((await uploaded).status()).toBe(200);
    const saved = page.waitForRequest("**/api/shipments/42/inspection-report/");
    await form.getByRole("button", { name: "ارسال به مرکز عملیات", exact: true }).click();
    expect((await saved).postDataJSON()).toMatchObject({ stage, finalize: true, seal_number: "QA-42" });
  }
});

test("owner selects route cities with keyboard and validates the pin and origin address", async ({
  page,
}) => {
  const browserErrors: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(error.message));
  await page.clock.setFixedTime(new Date("2026-12-17T08:00:00Z"));
  await mockPanel(page, "owner");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => {
    const key = "owner-shipment-draft:12:new";
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, JSON.stringify({ draft: { title: "بار تست", weight: "11" }, step: 0 }));
    }
  });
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
  const weight = page.getByLabel(/وزن \(تن\)/);
  const weightWarning = page.locator("#cargo-weight-traffic-warning");
  const vehicleSuggestion = page.getByRole("status", { name: "پیشنهاد خودرو بر اساس وزن" });
  await weight.clear();
  await expect(vehicleSuggestion).toBeEmpty();
  for (const [value, vehicle] of [
    ["۸", "خاور/۹۱۱"], ["۸٫۱", "کامیون تک"], ["۱۰", "کامیون تک"], ["۱۰٫۱", "کامیون جفت"],
    ["۱۵", "کامیون جفت"], ["۱۵٫۱", "تریلی"], ["۲۷", "تریلی"],
  ] as const) {
    await weight.fill(value);
    const illustration = vehicleSuggestion.getByRole("img", { name: vehicle, exact: true });
    await expect(illustration).toBeVisible();
    const bounds = await illustration.evaluate((svg) => {
      const image = svg.getBoundingClientRect();
      const area = svg.closest("figure")!.parentElement!.getBoundingClientRect();
      return { ratio: image.width / image.height, offset: (image.left + image.right - area.left - area.right) / 2 };
    });
    expect(bounds.ratio).toBeGreaterThan(3);
    expect(Math.abs(bounds.offset)).toBeLessThan(1);
    await expect(vehicleSuggestion.locator("figcaption")).toHaveText(vehicle);
  }
  await expect(weightWarning).toBeEmpty();
  await expect(weight).not.toHaveAttribute("data-traffic-warning");
  await weight.press("ArrowUp");
  await expect(weight).toHaveValue("۲۷.۱");
  await expect(vehicleSuggestion.getByRole("img", { name: "تریلی" })).toBeVisible();
  await expect(vehicleSuggestion).toHaveText("تریلی");
  await expect(weightWarning).toHaveText("بار شما با این وزن بار ترافیکی محسوب می‌شود.");
  await expect(weight).toHaveAccessibleDescription(/بار ترافیکی/);
  await expect(weight).toHaveCSS("border-top-color", "rgb(211, 163, 27)");
  await expect(weight).toHaveCSS("outline-color", "rgb(211, 163, 27)");
  await expect(weight).not.toHaveCSS("box-shadow", "none");
  const length = page.getByLabel("طول (متر)");
  const width = page.getByLabel("عرض (متر)");
  const height = page.getByLabel("ارتفاع (متر)");
  const warning = page.locator("#cargo-traffic-warning");
  for (const [field, limit, exceeds] of [
    [length, "۱۳٫۶", "۱۳٫۶۱"],
    [width, "۲٫۶", "۲٫۶۱"],
    [height, "۳", "۳٫۰۱"],
  ] as const) {
    await field.fill(limit);
    await expect(warning).toBeEmpty();
    await expect(field).not.toHaveAttribute("data-traffic-warning");
    await field.fill(exceeds);
    await expect(warning).toHaveText("بار شما با این ابعاد بار ترافیکی محسوب می‌شود.");
    await expect(field).toHaveAccessibleDescription(/بار ترافیکی/);
    await expect(field).toHaveAttribute("aria-invalid", "false");
    await expect(field).toHaveCSS("border-top-color", "rgb(211, 163, 27)");
    await expect(field).toHaveCSS("outline-color", "rgb(211, 163, 27)");
    await expect(field).not.toHaveCSS("box-shadow", "none");
    await field.fill("۲۲");
    await expect(field).toHaveAttribute("aria-invalid", "false");
    await expect(warning).toBeVisible();
    await expect(page.getByRole("group", { name: "ابعاد بار (اختیاری)" }))
      .not.toContainText("حداکثر دو رقم اعشار");
    await expect(field).toHaveAccessibleDescription("بار شما با این ابعاد بار ترافیکی محسوب می‌شود.");
    await field.clear();
  }
  await length.fill("۲۲٫۰۰۱");
  await expect(length).toHaveAttribute("aria-invalid", "true");
  await next.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("حداکثر دو رقم اعشار");
  await length.fill("۲۲");
  await width.fill("۵۰۰٫۲۵");
  await height.fill("۹۹۹۹٫۹۹");
  const bounds = await Promise.all(["طول (متر)", "عرض (متر)", "ارتفاع (متر)"].map(
    (label) => page.getByLabel(label).boundingBox(),
  ));
  expect(new Set(bounds.map((box) => box?.y)).size).toBe(1);
  await next.click();
  await next.click();
  const origin = page.getByRole("combobox", { name: /شهر مبدأ/ });
  const formAlert = page.getByRole("main").getByRole("alert");
  const previous = page.getByRole("button", { name: "مرحله قبل", exact: true });
  await expect(previous).toBeVisible();
  for (const viewport of [{ width: 360, height: 800 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport);
    const previousBounds = (await previous.boundingBox())!;
    const nextBounds = (await next.boundingBox())!;
    expect(previousBounds.width).toBeCloseTo(nextBounds.width);
    expect(previousBounds.height).toBeCloseTo(nextBounds.height);
    expect(previousBounds.x - (nextBounds.x + nextBounds.width)).toBeCloseTo(12);
  }
  await previous.hover();
  await expect(previous.locator("svg")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 4, 0)");
  await next.hover();
  await expect(next.locator("svg")).toHaveCSS("transform", "matrix(1, 0, 0, 1, -4, 0)");
  await page.setViewportSize({ width: 360, height: 800 });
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
  await expect(page.getByRole("button", { name: "بله، بار برای خودم است" })).toHaveAttribute("aria-pressed", "true");
  await expect(recipientNameBeforeChoice).toHaveCount(0);
  await next.click();
  await expect(page.getByRole("group", { name: "تاریخ بارگیری" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("group", { name: "تاریخ بارگیری" })).toBeVisible();
  await page.getByRole("button", { name: "گیرنده", exact: true }).click();
  await page.getByRole("button", { name: "خیر، بار برای شخص دیگری است" }).click();
  const recipientName = page.getByLabel(/نام و نام خانوادگی گیرنده/);
  await expect(recipientName).toBeEditable();
  await recipientName.fill("گیرندهٔ ۲تست9");
  await expect(recipientName).toHaveValue("گیرندهٔ تست");
  await page.getByLabel(/شماره تماس گیرنده/).fill("٠٩١٢٣٤٥٦٧٨٩");
  const nationalId = page.getByLabel(/کد ملی گیرنده/);
  await nationalId.fill("۱۲۳۴۵۶۷۸۹۰");
  await next.click();
  await expect(formAlert).toContainText("کد ملی معتبر وارد کنید");
  await nationalId.fill("۱۲۳۴۵۶۷۸۹۱");
  await page.getByLabel(/کد پستی گیرنده/).fill("۱۳۴۷۶۹۸۲۱۴");
  await next.click();
  await expect(recipientName).toHaveCount(0);
  await expect(page.getByLabel("روش بارگیری")).toHaveCount(0);
  await expect(page.getByLabel("روش تخلیه")).toHaveCount(0);
  await page.getByRole("button", { name: "انتخاب تاریخ" }).click();
  await page.locator('.pickup-calendar-days button[aria-current="date"]').click();
  const morning = page.getByRole("button", { name: "۸ تا ۱۲", exact: true });
  await morning.click();
  await expect(morning).toHaveAttribute("aria-pressed", "true");
  await page.clock.setFixedTime(new Date("2026-12-17T08:30:00Z"));
  await expect(morning).toBeDisabled();
  await expect(morning).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "۱۲ تا ۱۶", exact: true }).click();
  await page.getByRole("button", { name: "۱۶ تا ۲۰", exact: true }).click();
  await page.getByRole("button", { name: "۲۰ تا ۲۴", exact: true }).click();
  await next.click();
  const khavar = page.getByRole("button", { name: /^خاور/ });
  await expect(khavar).toContainText("ارتفاع");
  await expect(khavar).toHaveAttribute("data-mismatch", "true");
  await khavar.click();
  await expect(khavar).toHaveAttribute("aria-pressed", "true");
  const trailer = page.getByRole("button", { name: "مسقف", exact: true });
  await trailer.click();
  await expect(trailer).toHaveAttribute("aria-pressed", "true");
  await next.click();
  await expect(page.getByLabel(/کرایه پیشنهادی/)).toHaveCount(0);
  const declaredValue = page.getByLabel(/ارزش کالا/);
  await declaredValue.fill("صد میلیون");
  await expect(declaredValue).toHaveValue("");
  for (const value of ["100000000", "۱۰۰abc۰۰۰۰۰۰"]) {
    await declaredValue.fill(value);
    await expect(declaredValue).toHaveValue("۱۰۰٬۰۰۰٬۰۰۰");
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const fieldWidthRatio = await declaredValue.evaluate((input) =>
    input.getBoundingClientRect().width / input.closest(".form-grid")!.getBoundingClientRect().width,
  );
  expect(fieldWidthRatio).toBeCloseTo(0.5);
  await page.setViewportSize({ width: 360, height: 800 });
  const tomanEquivalent = page.locator('output[for="shipment-cargo-value"]');
  await expect(tomanEquivalent).toHaveText("معادل ارزش کالا ۱۰ میلیون تومان");
  await declaredValue.fill("230000000");
  await expect(tomanEquivalent).toHaveText("معادل ارزش کالا ۲۳ میلیون تومان");
  await declaredValue.fill("۲۳۴۵۰۰۰۰۰");
  await expect(tomanEquivalent).toHaveText("معادل ارزش کالا ۲۳ میلیون و ۴۵۰ هزار تومان");
  await declaredValue.fill("100000000");
  await next.click();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=",
    "base64",
  );
  const photo = (name: string) => ({ name, buffer: png, mimeType: "image/png" });
  const uploaded: string[] = [];
  let nextPhoto = 1;
  await page.route("**/api/draft-photos/shipment/**", (route) => {
    const request = route.request();
    if (request.method() === "DELETE") return route.fulfill({ status: 204 });
    uploaded.push(request.postDataBuffer()?.toString().match(/filename="([^"]+)"/)?.[1] ?? "");
    const currentId = new URL(request.url()).pathname.match(/shipment\/(\d+)\/$/)?.[1];
    return route.fulfill({ json: { id: currentId ?? String(nextPhoto++) } });
  });
  const picker = page.getByLabel(/تصاویر کالا/);
  await picker.setInputFiles(photo("first.png"));
  await expect(page.getByText("first.png", { exact: true })).toBeVisible();
  await picker.setInputFiles([photo("second.png"), photo("third.png")]);
  const photos = page.locator(".photo-gallery");
  await expect(photos.getByRole("img")).toHaveCount(3);
  await page.getByLabel("جایگزینی تصویر 2").setInputFiles(photo("second-new.png"));
  await page.getByRole("button", { name: "حذف تصویر 3" }).click();
  await expect(photos.getByRole("img")).toHaveCount(2);
  await expect(photos.getByText("first.png")).toBeVisible();
  await expect(photos.getByText("second-new.png")).toBeVisible();
  expect(uploaded).toEqual(["first.png", "second.png", "third.png", "second-new.png"]);
  await next.click();
  const review = page.getByRole("region", { name: "بازبینی درخواست حمل" });
  await expect(review.getByRole("region")).toHaveCount(4);
  const groups = review.locator(".review-groups");
  const columnCount = () => groups.evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length);
  await expect.poll(columnCount).toBe(1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(columnCount).toBe(2);
  await page.setViewportSize({ width: 360, height: 800 });
  await review.getByRole("region", { name: "مشخصات کالا" }).getByText("سایر (بار مخصوص تست)", { exact: true }).click();
  await expect(page.getByRole("button", { name: "کالا", exact: true })).toHaveAttribute("aria-current", "step");
  await page.getByRole("button", { name: "بازگشت به بازبینی", exact: true }).click();
  await expect(page.getByText("۱۲ تا ۲۴", { exact: true })).toBeVisible();
  for (const [field, section] of [
    ["مبدأ", "مبدأ"], ["مقصد", "مقصد"], ["گیرنده بار", "گیرنده"],
    ["بازه بارگیری", "زمان"], ["خودرو", "خودرو"], ["ارزش کالا", "ارزش"],
    ["تصویر کالا", "تصویر"],
  ]) {
    await page.getByRole("button", { name: "ویرایش " + field, exact: true }).click();
    await expect(page.getByRole("button", { name: section, exact: true }))
      .toHaveAttribute("aria-current", "step");
    await page.getByRole("button", { name: "بازگشت به بازبینی", exact: true }).click();
  }
  await page.getByRole("button", { name: "ویرایش عنوان", exact: true }).click();
  const title = page.getByLabel(/عنوان محموله/);
  const originalTitle = await title.inputValue();
  await title.fill("");
  await page.getByRole("button", { name: "بازگشت به بازبینی", exact: true }).click();
  await expect(formAlert).toContainText("عنوان را بنویسید");
  await title.fill(originalTitle + " ویرایش‌شده");
  await page.getByRole("button", { name: "بازگشت به بازبینی", exact: true }).click();
  await expect(page.getByText(originalTitle + " ویرایش‌شده", { exact: true })).toBeVisible();

  const submit = page.waitForRequest((request) =>
    request.method() === "POST" && new URL(request.url()).pathname === "/api/shipments/",
  );
  await page.getByRole("button", { name: "ثبت درخواست حمل" }).click();
  const payload = (await submit).postDataJSON();
  expect(payload).toMatchObject({ cargo_value: 10000000, recipient_is_self: false, weight: "27.1" });
  expect(payload).not.toHaveProperty("price");
  expect(payload).toMatchObject({ length_m: 22, width_m: 500.25, height_m: 9999.99 });
  expect(payload.pickup_window).toBe("12-16,16-20,20-24");
  expect(payload).not.toHaveProperty("unloading_method");
  expect(payload.photo_tokens).toEqual(["1", "2"]);
  expect(browserErrors).toEqual([]);
});

test("owner can replace and delete one saved cargo photo without changing the others", async ({ page }) => {
  await mockPanel(page, "owner");
  let documents = ["first", "second"].map((name, index) => ({
    id: index + 1, name: name + ".png", url: "/api/cargo-photo/" + name + ".png", uploaded_by: 12, is_image: true,
  }));
  await page.route("**/api/shipments/42/", (route) => route.fulfill({ json: {
    id: 42, owner: 12, code: "QA-42", status: "pending", title: "بار آزمایشی",
    origin: "تهران", destination: "مشهد", weight: "2", vehicle_type: "truck",
    price: 10000000, pickup_date: "2099-01-01", events: [], offers: [], inspections: [], documents,
  } }));
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=",
    "base64",
  );
  await page.route("**/api/cargo-photo/**", (route) =>
    route.fulfill({ body: png, contentType: "image/png" }));
  await page.route("**/api/documents/1/photo/", (route) => {
    if (route.request().method() === "DELETE") {
      documents = documents.filter((doc) => doc.id !== 1);
      return route.fulfill({ status: 204 });
    }
    expect(route.request().method()).toBe("PATCH");
    documents = documents.map((doc) => doc.id === 1
      ? { ...doc, name: "replacement.png", url: "/api/cargo-photo/replacement.png" }
      : doc);
    return route.fulfill({ json: documents[0] });
  });
  await page.goto(roleOrigin("owner") + "/owner/shipments/42");
  await expect(page.getByRole("img", { name: "first.png" })).toBeVisible();
  await page.route("**/api/documents/1/photo/", (route) =>
    route.fulfill({ status: 400, json: { detail: "ذخیرهٔ تصویر انجام نشد." } }),
    { times: 1 },
  );
  await page.getByLabel("جایگزینی first.png").setInputFiles({
    name: "replacement.png", mimeType: "image/png", buffer: png,
  });
  await expect(page.getByRole("alert").filter({ hasText: "ذخیرهٔ تصویر انجام نشد." })).toHaveCount(1);
  await expect(page.locator(".photo-upload-picker").getByRole("alert")).toHaveText("ذخیرهٔ تصویر انجام نشد.");
  await page.getByLabel("جایگزینی first.png").setInputFiles({
    name: "replacement.png", mimeType: "image/png", buffer: png,
  });
  await expect(page.getByRole("img", { name: "replacement.png" })).toBeVisible();
  await expect(page.getByText("ذخیرهٔ تصویر انجام نشد.")).toHaveCount(0);
  await expect(page.getByRole("img", { name: "first.png" })).toHaveCount(0);
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "حذف replacement.png" }).click();
  await expect(page.getByRole("img", { name: "replacement.png" })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "second.png" })).toBeVisible();
});

test("owner can replace and delete complaint photos before submission and while pending", async ({ page }) => {
  await mockPanel(page, "owner");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=",
    "base64",
  );
  const file = (name: string) => ({ name, buffer: png, mimeType: "image/png" });
  const complaint = {
    id: 8, type: "other", description: "شرح آزمایشی برای ثبت شکایت", created_at: "2026-01-01",
    status: "pending", photos: [] as { id: number; url: string }[], messages: [],
  };
  const uploaded: string[] = [];
  let nextPhoto = 1;
  await page.route("**/api/draft-photos/complaint/**", (route) => {
    const request = route.request();
    if (request.method() === "DELETE") return route.fulfill({ status: 204 });
    uploaded.push(request.postDataBuffer()?.toString().match(/filename="([^"]+)"/)?.[1] ?? "");
    const currentId = new URL(request.url()).pathname.match(/complaint\/(\d+)\/$/)?.[1];
    return route.fulfill({ json: { id: currentId ?? String(nextPhoto++) } });
  });
  await page.route("**/api/complaints/", (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON().photo_tokens).toEqual(["1"]);
      complaint.photos = [{ id: 1, url: "/api/complaint-test/photo.png?v=1" }];
      return route.fulfill({ json: complaint });
    }
    return route.fulfill({ json: { results: [complaint] } });
  });
  await page.route("**/api/complaints/8/", (route) => route.fulfill({ json: complaint }));
  await page.route("**/api/complaint-test/**", (route) => route.fulfill({ body: png, contentType: "image/png" }));
  await page.route("**/api/complaint-photos/1/", (route) => {
    if (route.request().method() === "DELETE") {
      complaint.photos = [];
      return route.fulfill({ status: 204 });
    }
    expect(route.request().method()).toBe("PATCH");
    const photo = { id: 1, url: "/api/complaint-test/photo.png?v=2" };
    complaint.photos = [photo];
    return route.fulfill({ json: photo });
  });
  await page.goto(roleOrigin("owner") + "/owner/complaints");
  await page.getByLabel("انتخاب تصاویر").setInputFiles([file("first.png"), file("second.png")]);
  await expect(page.getByRole("img", { name: "پیش‌نمایش second.png" })).toBeVisible();
  await page.getByLabel("جایگزینی تصویر 1", { exact: true }).setInputFiles(file("new.png"));
  await expect(page.getByRole("img", { name: "پیش‌نمایش new.png" })).toBeVisible();
  await page.getByRole("button", { name: "حذف تصویر 2", exact: true }).click();
  await expect(page.getByRole("img", { name: "پیش‌نمایش new.png" })).toBeVisible();
  await expect(page.getByRole("img", { name: /پیش‌نمایش (first|second)/ })).toHaveCount(0);
  const subject = page.getByLabel("موضوع");
  await expect(subject).toHaveValue("");
  const prompt = subject.locator("option:checked");
  await expect(prompt).toHaveText("انتخاب کنید");
  await expect(prompt).toBeDisabled();
  await subject.click();
  await expect(prompt).toBeHidden();
  await page.keyboard.press("Escape");
  await subject.selectOption("other");
  await expect(page.getByLabel("محموله مرتبط").locator('option[value=""]')).toBeEnabled();
  await page.getByLabel("شرح شکایت").fill(complaint.description);
  await page.getByRole("button", { name: "ثبت شکایت", exact: true }).click();
  expect(uploaded).toEqual(["first.png", "second.png", "new.png"]);
  const preview = page.getByRole("img", { name: "تصویر ۱", exact: true });
  await expect(preview).toHaveAttribute("src", /v=1&preview=1$/);
  await page.getByLabel("جایگزینی تصویر ثبت‌شده 1").setInputFiles(file("saved.png"));
  await expect(preview).toHaveAttribute("src", /v=2&preview=1$/);
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "حذف تصویر ثبت‌شده 1" }).click();
  await expect(preview).toHaveCount(0);
});

test("choosing a saved destination fills its saved recipient", async ({ page }) => {
  await mockPanel(page, "owner");
  await page.addInitScript(() => sessionStorage.setItem("owner-shipment-draft:12:new", JSON.stringify({
    draft: { title: "بار تست", weight: "2", cargo_type: "کاغذ تحریر" }, step: 2,
  })));
  await page.route("**/api/addresses/**", (route) => route.fulfill({ json: {
    next: null, results: [{ id: 21, city: "قم", label: "انبار مشتری", address: "قم، انبار مشتری",
      recipient_name: "گیرنده آزمایشی", phone: "09123456780" }],
  } }));
  await page.goto(roleOrigin("owner") + "/owner/shipments/new");
  await page.getByRole("combobox", { name: /شهر مقصد/ }).click();
  await page.getByRole("option", { name: /انبار مشتری/ }).click();
  await expect(page.getByLabel(/نشانی دقیق مقصد/)).toHaveValue("قم، انبار مشتری");
  await page.getByRole("button", { name: "مرحله بعد" }).click();
  await expect(page.getByRole("button", { name: "خیر، بار برای شخص دیگری است" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel(/نام و نام خانوادگی گیرنده/)).toHaveValue("گیرنده آزمایشی");
});

test("owner edits the existing shipment from the registration wizard", async ({ page }) => {
  await mockPanel(page, "owner");
  await page.route("**/api/shipments/42/", (route) => route.fulfill({ json: {
    id: 42, code: "QA-42", status: "pending", title: "بار قبلی", cargo_type: "کاغذ تحریر", weight: "2.00",
    origin: "قزوین", origin_province: "قزوین", origin_address: "انبار قدیمی قزوین",
    origin_lat: "36.27", origin_lng: "50.00", destination: "ساری", destination_province: "مازندران",
    recipient_is_self: true, pickup_date: "2099-01-01",
    tractor_type: "trailer", trailer_variants: ["flatbed"], price: 10000000, cargo_value: 10000000,
  } }));
  await page.goto(roleOrigin("owner") + "/owner/shipments/new?edit=42");
  await page.getByLabel(/عنوان محموله/).fill("بار ویرایش‌شده");
  await page.getByRole("button", { name: "بازبینی", exact: true }).click();
  const saved = page.waitForRequest((request) =>
    new URL(request.url()).pathname === "/api/shipments/42/" && request.method() === "PATCH",
  );
  await page.getByRole("button", { name: "ذخیرهٔ تغییرات" }).click();
  expect((await saved).postDataJSON().title).toBe("بار ویرایش‌شده");
});

for (const knownRecipient of [true, false]) {
  test(`repeating a shipment clears its past pickup date and ${knownRecipient ? "keeps the other recipient" : "asks about an ambiguous recipient"}`, async ({ page }) => {
    await mockPanel(page, "owner");
    const recipient = {
      recipient_name: "گیرنده اصلی",
      recipient_phone: knownRecipient ? "09120000008" : "09123456789",
      recipient_national_id: "",
      recipient_postal_code: "1347698214",
    };
    const shipment = {
      id: 42, title: "بار قبلی", cargo_type: "کاغذ تحریر", weight: "2.00",
      code: "QA-42", status: "completed",
      origin: "قزوین", origin_province: "قزوین", origin_address: "انبار قدیمی قزوین",
      origin_lat: "36.27", origin_lng: "50.00",
      destination: "ساری", destination_province: "مازندران",
      ...recipient,
      pickup_date: "2020-01-01", pickup_window: "08-12",
      tractor_type: "trailer", trailer_variants: ["flatbed"], price: 10000000, cargo_value: 10000000,
    };
    await page.route("**/api/shipments/42/", (route) => route.fulfill({ json: shipment }));
    await page.route(
      (url) => url.pathname === "/api/shipments/" && url.searchParams.has("page"),
      (route) => route.fulfill({ json: { count: 1, results: [shipment] } }),
    );
    await page.goto(roleOrigin("owner") + "/owner/shipments");
    const actions = page.locator("[data-actions]");
    await expect(actions.getByRole("link", { name: "جزئیات QA-42" })).toBeVisible();
    await expect(actions.locator("svg")).toHaveCount(0);
    await actions.getByRole("link", { name: "ثبت مجدد بار", exact: true }).click();
    await page.getByRole("button", { name: "گیرنده", exact: true }).click();
    const other = page.getByRole("button", { name: "خیر، بار برای شخص دیگری است" });
    const self = page.getByRole("button", { name: "بله، بار برای خودم است" });
    await expect(self).toHaveAttribute("aria-pressed", "false");
    await expect(other).toHaveAttribute("aria-pressed", String(knownRecipient));
    if (!knownRecipient) {
      await page.getByRole("button", { name: "مرحله بعد" }).click();
      await expect(page.getByRole("main").getByRole("alert")).toContainText("مشخص کنید گیرندهٔ بار چه کسی است");
      await other.click();
    }
    await expect(page.getByLabel(/نام و نام خانوادگی گیرنده/)).toHaveValue(recipient.recipient_name);
    await page.getByRole("button", { name: "بازبینی", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("تاریخ بارگیری را انتخاب کنید");
    await page.getByRole("button", { name: "انتخاب تاریخ" }).click();
    await page.locator('.pickup-calendar-days button[aria-current="date"]').click();
    await page.getByRole("button", { name: "بازبینی", exact: true }).click();
    const saved = page.waitForRequest((request) =>
      new URL(request.url()).pathname === "/api/shipments/" && request.method() === "POST",
    );
    await page.getByRole("button", { name: "ثبت درخواست حمل" }).click();
    const payload = (await saved).postDataJSON();
    expect(payload).toMatchObject({ ...recipient, recipient_is_self: false });
    expect(payload.pickup_date).not.toBe("2020-01-01");
  });
}

test("mobile shipment drawer applies and removes filters from the API and CSV", async ({
  page,
}) => {
  await mockPanel(page, "owner");
  await page.route(/\/api\/shipments\/\?/, (route) => route.fulfill({ json: {
    count: 1,
    results: [{
      id: 42, title: "بار آزمایشی", code: "AL-TEST", status: "completed",
      origin: "قزوین", destination: "تهران", weight: "2.5", price: 10000,
      tractor_type: "trailer", trailer_variants: ["flatbed"], pickup_date: "2027-01-01",
    }],
  } }));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(roleOrigin("owner") + "/owner/shipments");
  await expect(page.locator('td[data-label="مسیر حمل"] small')).toHaveText("تریلی، کفی · ۲٫۵ تن");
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
  await expect(page.getByText("بخش پیشنهادها پس از تأیید پرونده و در صورت معتبر بودن مدارک در دسترس قرار می‌گیرد.")).toBeVisible();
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
      ...shipmentCsrf,
      "/api/notifications/summary/": { unread: 0, latest_unread_id: null },
      "/api/onboarding/": {
        user, profile, vehicle, documents: [], required_documents: ["license", "license_selfie"],
      },
    };
    return route.fulfill({ json: data[path] || {} });
  });

  await page.goto(roleOrigin("driver") + "/driver/onboarding");
  await page.getByRole("textbox", { name: /نام و نام خانوادگی/ }).fill("علی احمدی نژاد");
  await page.getByLabel(/کد ملی/).fill("۰۰۰۰۰۰۰۰۱۹");
  await page.getByLabel(/شماره گواهینامه/).fill("۰۱۲۳۴۵۶۷۸۹");
  await page.getByRole("button", { name: "ذخیره و ادامه" }).click();
  await expect.poll(() => [user.first_name, user.last_name]).toEqual(["علی", "احمدی نژاد"]);
  await page.getByRole("button", { name: "تریلی", exact: true }).click();
  await page.getByRole("button", { name: /تیغه/ }).click();
  await page.getByLabel("دو رقم پلاک").fill("12");
  await page.getByLabel("سه رقم پلاک").fill("345");
  await page.getByLabel("کد ایران").fill("67");
  await page.getByLabel(/شمارهٔ هوشمند/).fill("1234567");
  await page.getByRole("button", { name: "بازبینی", exact: true }).click();
  const saved = page.waitForRequest((request) =>
    new URL(request.url()).pathname === "/api/vehicle/" && request.method() === "PUT",
  );
  await page.getByRole("button", { name: "تأیید و ذخیره خودرو" }).click();
  expect((await saved).postDataJSON()).toMatchObject({ license_number: "0123456789", capacity: 27 });
  await expect(page.getByRole("heading", { name: "سلفی با گواهینامه" })).toBeVisible();
});

test("editing a saved truck accepts capacity to one decimal and preserves ground height", async ({ page }) => {
  await mockPanel(page, "driver");
  const user = { id: 12, role: "driver", name: "علی احمدی", first_name: "علی", last_name: "احمدی" };
  const profile = { status: "draft", national_id: "0000000019", license_number: "0123456789" };
  const vehicle = {
    kind: "trailer", tractor_type: "trailer", trailer_type: "dump",
    plate: "12 ب 345 ایران 67", capacity: "22.00", smart_card_number: "1234567",
    license_number: profile.license_number, available: true, specs: { groundHeight: "1.7" },
  };
  await page.route("**/api/onboarding/", (route) => route.fulfill({ json: {
    user, profile, vehicle, documents: [], required_documents: ["license", "license_selfie"],
  } }));
  await page.route("**/api/vehicle/", (route) => route.fulfill({ json: route.request().postDataJSON() }));
  await page.goto(roleOrigin("driver") + "/driver/onboarding");
  await page.getByRole("tab", { name: "خودرو", exact: true }).click();
  await page.getByRole("button", { name: "تریلی", exact: true }).click();
  await page.getByRole("button", { name: "کمپرسی", exact: true }).click();
  await expect(page.getByLabel("ارتفاع از کف زمین")).toHaveCount(0);
  const capacity = page.getByLabel("ظرفیت ثبت‌شده (تن)");
  await expect(capacity).toHaveValue("۲۲");
  await capacity.fill("۲۲٫۵۵");
  await expect(capacity).toHaveAttribute("aria-invalid", "true");
  await capacity.fill("۲۲٫۵");
  await expect(capacity).toHaveAttribute("aria-invalid", "false");
  await page.getByLabel(/شمارهٔ هوشمند/).fill("7654321");
  await page.getByLabel("سه رقم پلاک").fill("543");
  await page.getByRole("button", { name: "بازبینی", exact: true }).click();
  const saved = page.waitForRequest((request) =>
    new URL(request.url()).pathname === "/api/vehicle/" && request.method() === "PUT",
  );
  await page.getByRole("button", { name: "تأیید و ذخیره خودرو" }).click();
  expect((await saved).postDataJSON()).toMatchObject({
    capacity: 22.5, smart_card_number: "7654321", specs: { groundHeight: "1.7" },
  });
  expect((await saved).postDataJSON().plate).toContain("543");
});

test("driver offer list updates after a notification and links to incomplete profile", async ({ page }) => {
  let socket: WebSocketRoute | undefined;
  let approved = false;
  let assigned = false;
  await page.routeWebSocket("**/ws/v1/events/**", (client) => {
    socket = client;
    client.send(JSON.stringify({ v: 1, type: "ready" }));
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const user = {
      id: 61, role: "driver", name: "راننده آزمایشی", phone: "09120000000",
      driver_market_enabled: approved, driver_onboarding_status: approved ? "approved" : "draft",
    };
    const offer = {
      id: 100, title: "پیشنهاد تازه", code: "NB-100", status: "approved",
      origin: "قزوین", destination: "تهران", vehicle_type: "truck",
      tractor_type: "single_truck", trailer_variants: ["open"],
      pickup_date: "2026-12-17", pickup_window: "16-20,20-24", weight: "2.0", price: null,
    };
    const shipment = assigned ? { ...offer, status: "assigned", driver: user.id } : offer;
    if (path === "/api/shipments/100/accept/" && route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({});
      assigned = true;
      return route.fulfill({ json: { ...shipment, status: "assigned", driver: user.id } });
    }
    const responses: Record<string, unknown> = {
      ...shipmentCsrf,
      "/api/auth/me/": user,
      "/api/dashboard/": { notifications: 0 },
      "/api/places/": { provinces: [], cities: [] },
      "/api/shipments/100/": shipment,
      "/api/shipments/": { count: approved ? 1 : 0, results: approved ? [offer] : [] },
      "/api/onboarding/": {
        user, profile: { status: "approved", national_id: "" }, editable: false,
        vehicle: { kind: "trailer", tractor_type: "trailer", trailer_type: "flatbed", capacity: 22 },
        documents: [], required_documents: [],
      },
      "/api/notifications/summary/": { unread: 0, latest_unread_id: null },
    };
    return route.fulfill({ json: responses[path] || {} });
  });

  await page.goto(roleOrigin("driver") + "/driver/shipments?tab=offered");
  const guide = page.getByRole("link", { name: /تکمیل پروفایل/ });
  await expect(guide).toHaveAttribute("href", "/driver/onboarding");
  await expect.poll(() => Boolean(socket)).toBe(true);
  approved = true;
  socket!.send(JSON.stringify({ v: 1, type: "notifications.changed", event_id: 1 }));
  await expect(page.getByRole("heading", { name: "پیشنهاد تازه" })).toBeVisible();
  await expect(page.locator(".driver-mission-meta").getByText("۲ تن", { exact: true })).toBeVisible();
  await expect(page.getByText(/۱۶ تا ۲۴/)).toBeVisible();
  await expect(guide).toHaveCount(0);
  await page.goto(roleOrigin("driver") + "/driver/shipments/100");
  await expect(page.getByRole("button", { name: "پیشنهاد کرایه" })).toHaveCount(0);
  const accepted = page.waitForResponse((response) =>
    response.url().endsWith("/api/shipments/100/accept/") && response.request().method() === "POST",
    { timeout: 10000 },
  );
  await page.getByRole("button", { name: "قبول مأموریت" }).click();
  expect((await accepted).ok()).toBe(true);
  await expect(page.getByRole("button", { name: "قبول مأموریت" })).toHaveCount(0);
  await page.goto(roleOrigin("driver") + "/driver/onboarding");
  const vehicleGroup = page.getByRole("region", { name: "خودرو و پلاک" });
  await expect(page.getByRole("region", { name: "هویت و تماس" }).getByText("راننده آزمایشی")).toBeVisible();
  await expect(page.getByRole("region", { name: "گواهینامه و اعتبار مدارک" })).toBeVisible();
  await expect(vehicleGroup.getByRole("link", { name: "درخواست اصلاح پلاک" })).toHaveAttribute("href", "/driver/tickets");
  await expect(vehicleGroup.getByText("ظرفیت استاندارد خودرو")).toBeVisible();
  await expect(vehicleGroup.getByText(/تا ۲۷ تن/)).toBeVisible();
  await expect(vehicleGroup.locator(".wizard-review-value")
    .filter({ hasText: "ظرفیت ثبت‌شده" })).toContainText("۲۲ تن");
});

test("owner shipment details show recipient first and use the review labels and formatting", async ({ page }) => {
  await mockPanel(page, "owner");
  await page.route("**/api/shipments/42/", route => route.fulfill({ json: {
    id: 42, code: "QA-42", title: "بار آزمایشی", status: "pending",
    origin: "آبادان", destination: "آزادشهر", vehicle_type: "trailer",
    tractor_type: "trailer", trailer_variants: ["transit_tent"],
    pickup_date: "2027-01-01", pickup_window: "۰۸ تا ۱۲، ۱۲ تا ۱۶، ۲۰ تا ۲۴",
    weight: "2", price: 10000000, cargo_value: 25000000,
    recipient_name: "گیرنده آزمایشی", recipient_phone: "09120000000", recipient_is_self: false,
    events: [], offers: [], documents: [], inspections: [],
  } }));
  await page.goto(roleOrigin("owner") + "/owner/shipments/42");
  const recipient = page.getByRole("region", { name: "گیرنده بار" });
  await expect(recipient.getByRole("heading", { name: "گیرنده بار" })).toBeVisible();
  await expect(recipient).toContainText("گیرنده آزمایشی");
  const sidebar = page.locator(".timeline-card");
  await expect(sidebar.getByRole("heading", { name: "گیرنده بار", exact: true })).toBeVisible();
  await expect(sidebar.locator(":scope > p")).toHaveText("گیرنده آزمایشی");
  const facts = page.getByRole("region", { name: "اطلاعات بار" });
  await expect(facts.getByRole("region", { name: "زمان و شرایط حمل" })).toContainText("۸ تا ۱۶، ۲۰ تا ۲۴");
  await expect(facts.getByRole("region", { name: "مشخصات کالا و خودرو" })).toContainText(/تریلی، ترانزیت/);
  await expect(facts.getByRole("region", { name: "مسیر و نشانی‌ها" })).toBeVisible();
  await expect(facts.getByRole("region", { name: "کرایه، ارزش کالا و بیمه" })).toBeVisible();
  await page.setViewportSize({ width: 1600, height: 900 });
  const columnCount = () => facts.locator(".review-groups").evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length);
  await expect.poll(columnCount).toBe(2);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect.poll(columnCount).toBe(1);
  expect((await recipient.boundingBox())!.y).toBeLessThan((await page.locator(".big-route").boundingBox())!.y);
  await expect(page.getByRole("heading", { name: "داستان این مسیر" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "درخواست ویرایش حمل", exact: true })).toHaveAttribute("href", /\/owner\/shipments\/new\?edit=42$/);
  await page.getByRole("button", { name: "درخواست لغو", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("درخواست لغو");
});

test("driver mission labels remain separate from the current status through delivery", async ({ page }) => {
  await mockPanel(page, "driver");
  let status = "assigned";
  await page.route("**/api/shipments/42/", route => route.fulfill({
    json: {
      id: 42, code: "QA-42", title: "بار آزمایشی", driver: 12, status,
      origin: "آبادان", destination: "آزادشهر",
      waybill: status === "waybill" ? { sms_sent: true, code_verified: false } : undefined,
      pod: ["delivered", "completed"].includes(status) ? { verified: true, photo_count: 0 } : undefined,
    },
  }));
  await page.route("**/api/shipments/42/pod/", route => {
    expect(route.request().postDataJSON()).toEqual({ code: "1234", reason: "" });
    status = "delivered";
    return route.fulfill({ json: { status } });
  });
  const trip = page.getByRole("list", { name: "پیشرفت مأموریت" });
  const stage = trip.locator('[aria-current="step"]');
  const stages = [
    ["assigned", "در مسیر محل بارگیری"],
    ["arrived_pickup", "رسیدن به محل بارگیری"],
    ["loading", "بازرسی و بارگیری"],
    ["waybill", "بارنامه صادر شد"],
    ["in_transit", "در مسیر مقصد"],
    ["near_destination", "رسیدن به مقصد"],
  ] as const;
  const detailsUrl = roleOrigin("driver") + "/driver/shipments/42";
  for (const [value, label] of stages) {
    status = value;
    await page.goto(detailsUrl + "?tab=active");
    await expect(stage).toHaveText(label + " در حال انجام");
    await expect(stage.locator("small")).toHaveText("در حال انجام");
    const gap = await stage.evaluate(row => {
      const title = row.querySelector("span")!.getBoundingClientRect();
      const progress = row.querySelector("small")!.getBoundingClientRect();
      return title.left - progress.right;
    });
    expect(gap).toBeGreaterThanOrEqual(10);
    if (value === "waybill") {
      await expect(page.getByLabel("کد پیامک‌شدهٔ بارنامه را وارد کنید")).toBeVisible();
    }
  }
  const delivery = page.locator(".pod-box");
  await expect(delivery.getByRole("heading", { name: "تحویل بار" })).toBeVisible();
  await expect(delivery.locator('input[type="file"]')).toHaveCount(0);
  const submitWithoutCode = delivery.getByRole("button", { name: "ثبت تحویل بدون کد" });
  await expect(submitWithoutCode).toBeDisabled();
  await delivery.getByLabel("دلیل تحویل بدون کد").fill("گیرنده پیامک را دریافت نکرد.");
  await expect(submitWithoutCode).toBeEnabled();
  const verifyDelivery = delivery.getByRole("button", { name: "تأیید و ثبت تخلیه" });
  await expect(verifyDelivery).toBeDisabled();
  await delivery.getByLabel("کد تحویل", { exact: true }).fill("۱۲۳۴");
  await verifyDelivery.click();
  await expect(page.getByRole("heading", { name: "خلاصهٔ تحویل" })).toBeVisible();
  await expect(page.getByText("تصاویر تحویل", { exact: true })).toHaveCount(0);

  status = "completed";
  await page.goto(detailsUrl + "?tab=history");
  await expect(page.getByRole("heading", { name: "خلاصهٔ تحویل" })).toBeVisible();
  await expect(page.getByText("کد تحویل تأیید شد")).toBeVisible();
});

for (const role of ["driver", "owner"] as const) {
  test(`${role} route illustration follows live shipment stages`, async ({ page }) => {
    const mobile = role === "owner";
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: mobile ? "reduce" : "no-preference" });
    await mockPanel(page, role);
    const shipment = {
      id: 42, code: "QA-42", title: "بار آزمایشی", driver: 12, status: "assigned",
      origin: "آبادان", destination: "آزادشهر", hold_resume: "",
      events: [], destination_locked: true,
    };
    await page.route("**/api/shipments/42/", route => route.fulfill({ json: shipment }));
    let socket: WebSocketRoute | undefined;
    await page.routeWebSocket("**/ws/v1/events/**", connection => {
      socket = connection;
      connection.send(JSON.stringify({ v: 1, type: "ready" }));
    });

    await page.goto(roleOrigin(role) + `/${role}/shipments/42`);
    const route = page.getByRole("group", { name: "مسیر حمل" });
    const truck = route.locator(".shipment-route-truck");
    const truckIcon = truck.locator("svg");
    const position = () => route.locator(".shipment-route-track").evaluate(track => {
      const { right, width } = track.getBoundingClientRect();
      const marker = track.querySelector(".shipment-route-truck")!.getBoundingClientRect();
      return (right - (marker.left + marker.width / 2)) / width;
    });
    await expect(route.getByText("در مسیر محل بارگیری", { exact: true })).toBeVisible();
    await expect(truckIcon).toHaveCSS("animation-name", mobile ? "none" : "shipment-truck-drive");
    expect((await truckIcon.boundingBox())!.width).toBeGreaterThanOrEqual(60);
    const wheel = truck.locator(".route-wheel").first();
    const cab = truck.locator(".route-cab");
    await expect(wheel).toHaveCSS("animation-name", mobile ? "none" : "shipment-wheel");
    const transition = await truck.evaluate(marker => parseFloat(getComputedStyle(marker).transitionDuration));
    if (mobile) {
      expect(transition).toBeLessThan(0.001);
    } else {
      expect(transition).toBeCloseTo(0.85, 2);
    }
    await expect.poll(position).toBeCloseTo(0, 2);
    if (role === "driver") await expect(route.getByText("نشانی محدود")).toBeVisible();
    await expect.poll(() => Boolean(socket)).toBe(true);

    const stages = [
      { status: "loading", label: "در حال بارگیری", position: 0 },
      { status: "waybill", label: "مرحلهٔ بارنامه", position: 0 },
      { status: "in_transit", label: "در مسیر مقصد", position: 0.5 },
      { status: "on_hold", label: "حمل بار متوقف است", position: 0.5 },
      { status: "near_destination", label: "نزدیک مقصد", position: 0.88 },
      { status: "delivered", label: "تحویل بار ثبت شد", position: 1 },
      { status: "completed", label: "مأموریت تکمیل شد", position: 1 },
    ];
    for (const [index, stage] of stages.entries()) {
      shipment.hold_resume = stage.status === "on_hold" ? shipment.status : "";
      shipment.status = stage.status;
      socket!.send(JSON.stringify({ v: 1, type: "shipment.changed", event_id: index + 2 }));
      await expect(route.getByText(stage.label, { exact: true })).toBeVisible();
      await expect.poll(position).toBeCloseTo(stage.position, 2);
      const driving = ["in_transit", "near_destination"].includes(stage.status);
      const running = driving || ["loading", "waybill"].includes(stage.status);
      await expect(wheel).toHaveCSS("animation-name", !mobile && driving ? "shipment-wheel" : "none");
      await expect(cab).toHaveCSS("animation-name", !mobile && running ? "shipment-engine" : "none");
      if (stage.status === "on_hold") await expect(truckIcon).toHaveCSS("animation-name", "none");
    }
  });
}

test("owner and driver see the same cargo facts and live shipment updates", async ({ page }) => {
  const cargo = {
    id: 42, code: "QA-42", title: "بار مشترک", status: "assigned", driver: 12,
    origin: "آبادان", destination: "آزادشهر", vehicle_type: "trailer",
    tractor_type: "trailer", trailer_variants: ["transit_tent"],
    pickup_date: "2027-01-01", pickup_window: "16-20,08-12,12-16",
    weight: "2.5", length_m: "3.5", height_m: "1.5", cargo_type: "کالا",
    price: 10000000, cargo_value: 25000000, recipient_name: "صاحب بار آزمایشی", recipient_is_self: true,
    origin_address: "نشانی مبدأ آزمون", destination_address: "نشانی مقصد آزمون",
    events: [{ id: 1, status: "pending", note: "درخواست ثبت شد", actor_name: "صاحب بار آزمایشی", created_at: "2026-12-27T09:00:00Z" }],
    offers: [], documents: [], inspections: [],
  };
  await mockPanel(page, "driver");
  await page.route("**/api/shipments/42/", route => route.fulfill({
    json: { ...cargo, destination_address: "", destination_locked: true },
  }));
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket("**/ws/v1/events/**", connection => {
    socket = connection;
    connection.send(JSON.stringify({ v: 1, type: "ready" }));
  });
  await page.route("**/api/shipments/42/transition/", async route => {
    expect(route.request().postDataJSON()).toEqual({ status: "arrived_pickup" });
    cargo.status = "arrived_pickup";
    await route.fulfill({ json: cargo });
  });

  await page.goto(roleOrigin("driver") + "/driver/shipments/42?tab=active");
  const sharedFacts = [
    "تریلی، ترانزیت (چادری)", "۸ تا ۲۰", "۲٫۵ تن",
    "طول ۳٫۵ متر، ارتفاع ۱٫۵ متر",
  ];
  for (const value of sharedFacts) await expect(page.getByText(value, { exact: true })).toBeVisible();
  const sidebar = page.locator(".timeline-card");
  await expect(sidebar.getByRole("heading", { name: "گیرنده بار", exact: true })).toBeVisible();
  await expect(sidebar.locator(":scope > p")).toHaveText("صاحب بار آزمایشی");
  await expect(sidebar.locator(".timeline")).toContainText("درخواست ثبت شد");
  await expect(page.getByText("نشانی مقصد آزمون", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /شروع به حرکت/ })).toHaveCount(0);
  await page.getByRole("button", { name: "رسیدم به محل بارگیری" }).click();
  await expect(page.getByText("در انتظار ثبت بازرسی توسط متصدی.")).toBeVisible();

  await page.unroute("**/api/shipments/42/");
  await mockPanel(page, "owner");
  await page.route("**/api/shipments/42/", route => route.fulfill({ json: cargo }));
  await page.routeWebSocket("**/ws/v1/events/**", connection => {
    socket = connection;
    connection.send(JSON.stringify({ v: 1, type: "ready" }));
  });
  socket = undefined;
  await page.goto(roleOrigin("owner") + "/owner/shipments/42");
  for (const value of sharedFacts) await expect(page.getByText(value, { exact: true })).toBeVisible();
  await expect(sidebar.getByRole("heading", { name: "گیرنده بار", exact: true })).toBeVisible();
  await expect(sidebar.locator(":scope > p")).toHaveText("صاحب بار آزمایشی");
  await expect(sidebar.locator(".timeline")).toContainText("درخواست ثبت شد");
  await expect(page.getByText("نشانی مقصد آزمون", { exact: true })).toBeVisible();
  await expect.poll(() => Boolean(socket)).toBe(true);
  cargo.cargo_type = "مشخصات به‌روزشده کالا";
  socket!.send(JSON.stringify({ v: 1, type: "shipment.changed", event_id: 2 }));
  await expect(page.getByText(cargo.cargo_type, { exact: true })).toBeVisible();
});
