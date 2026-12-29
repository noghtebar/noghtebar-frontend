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
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAE0lEQVR4nGP8//8/AwMDEwMYAAAkBgMBXaJOiAAAAABJRU5ErkJggg==",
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
    const uploaded = page.waitForResponse(response => response.url().endsWith("/inspection-photos/"));
    await form.locator("label.upload-btn").filter({ hasText: "عکس کالا" })
      .locator('input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: photo });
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
  await expect(page.getByLabel("روش بارگیری")).toHaveCount(0);
  await expect(page.getByLabel("روش تخلیه")).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-12-17T10:30:00Z"));
  await page.getByRole("button", { name: "انتخاب تاریخ" }).click();
  await page.locator('.pickup-calendar-days button[aria-current="date"]').click();
  const morning = page.getByRole("button", { name: "۸ تا ۱۲", exact: true });
  await expect(morning).toBeDisabled();
  await expect(page.getByRole("button", { name: "۱۲ تا ۱۶", exact: true })).toBeDisabled();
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
  const fare = page.getByLabel(/کرایه پیشنهادی/);
  await fare.fill("۱۰۰۰۰۰۰۰");
  await expect(fare).toHaveValue("10,000,000");
  await page.getByLabel(/ارزش کالا/).fill("100,000,000");
  await expect(page.locator('output[for="shipment-cargo-value"]'))
    .toHaveText("معادل ارزش کالا ده میلیون تومان");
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
  await page.getByText("سایر (بار مخصوص تست)", { exact: true }).click();
  await expect(page.getByRole("button", { name: "کالا", exact: true })).toHaveAttribute("aria-current", "step");
  await page.getByRole("button", { name: "بازگشت به بازبینی", exact: true }).click();
  await expect(page.getByText("۱۶ تا ۲۴", { exact: true })).toBeVisible();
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
  expect(payload).toMatchObject({ price: 10000000, cargo_value: 10000000, recipient_is_self: false });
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
  await page.getByLabel("جایگزینی first.png").setInputFiles({
    name: "replacement.png", mimeType: "image/png", buffer: png,
  });
  await expect(page.getByRole("img", { name: "replacement.png" })).toBeVisible();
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
      pickup_date: "2026-12-17", pickup_window: "16-20,20-24", weight: "2.0",
    };
    const responses: Record<string, unknown> = {
      "/api/auth/me/": user,
      "/api/dashboard/": { notifications: 0 },
      "/api/places/": { provinces: [], cities: [] },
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
  await expect(page.getByText(/۱۶ تا ۲۴/)).toBeVisible();
  await expect(guide).toHaveCount(0);
  await page.goto(roleOrigin("driver") + "/driver/onboarding");
  await expect(page.getByText("ظرفیت استاندارد خودرو")).toBeVisible();
  await expect(page.getByText(/تا ۲۷ تن/)).toBeVisible();
  await expect(page.locator(".wizard-review-value")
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
    recipient_name: "گیرنده آزمایشی", recipient_phone: "09120000000",
    events: [], offers: [], documents: [], inspections: [],
  } }));
  await page.goto(roleOrigin("owner") + "/owner/shipments/42");
  const recipient = page.getByRole("region", { name: "گیرنده بار" });
  await expect(recipient.getByRole("heading", { name: "گیرنده بار" })).toBeVisible();
  await expect(recipient).toContainText("گیرنده آزمایشی");
  await expect(page.getByText("۸ تا ۱۶، ۲۰ تا ۲۴", { exact: true })).toBeVisible();
  await expect(page.getByText(/تریلی، ترانزیت/)).toBeVisible();
  expect((await recipient.boundingBox())!.y).toBeLessThan((await page.locator(".big-route").boundingBox())!.y);
  await expect(page.getByRole("heading", { name: "داستان این مسیر" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "درخواست ویرایش حمل", exact: true })).toHaveAttribute("href", /\/owner\/shipments\/new\?edit=42$/);
  await page.getByRole("button", { name: "درخواست لغو", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("درخواست لغو");
});

test("owner and driver see the same cargo facts and live shipment updates", async ({ page }) => {
  const cargo = {
    id: 42, code: "QA-42", title: "بار مشترک", status: "assigned", driver: 12,
    origin: "آبادان", destination: "آزادشهر", vehicle_type: "trailer",
    tractor_type: "trailer", trailer_variants: ["transit_tent"],
    pickup_date: "2027-01-01", pickup_window: "16-20,08-12,12-16",
    weight: "2.5", length_m: "3.5", height_m: "1.5", cargo_type: "کالا",
    price: 10000000, cargo_value: 25000000, recipient_name: "گیرنده آزمایشی",
    origin_address: "نشانی مبدأ آزمون", destination_address: "نشانی مقصد آزمون",
    events: [], offers: [], documents: [], inspections: [],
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
    "تریلی، ترانزیت (چادری)", "۸ تا ۲۰", "۲٫۵ تن (۲٬۵۰۰ کیلوگرم)",
    "طول ۳٫۵ متر، ارتفاع ۱٫۵ متر",
  ];
  for (const value of sharedFacts) await expect(page.getByText(value, { exact: true })).toBeVisible();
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
  await expect(page.getByText("نشانی مقصد آزمون", { exact: true })).toBeVisible();
  await expect.poll(() => Boolean(socket)).toBe(true);
  cargo.cargo_type = "مشخصات به‌روزشده کالا";
  socket!.send(JSON.stringify({ v: 1, type: "shipment.changed", event_id: 2 }));
  await expect(page.getByText(cargo.cargo_type, { exact: true })).toBeVisible();
});
