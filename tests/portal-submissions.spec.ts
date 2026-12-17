import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { multiApp, roleOrigin } from "./targets";

const passwordFile = process.env.QA_ADMIN_PASSWORD_FILE;
test.skip(!passwordFile || !multiApp, "Requires local demo panels, development codes and the test staff account.");
test.use({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL, serviceWorkers: "block" });

const operations = roleOrigin("operator") + "/django-admin/operations/";
const image = {
  name: "test.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAE0lEQVR4nGP8//8/AwMDEwMYAAAkBgMBXaJOiAAAAABJRU5ErkJggg==",
    "base64",
  ),
};

async function signIn(page: Page, role: "owner" | "driver", phone: string) {
  await page.goto(roleOrigin(role) + "/" + role + "/app");
  await page.locator('[name="phone"]').fill(phone);
  await page.getByRole("button", { name: "دریافت کد" }).click();
  const code = await page.locator(".demo-note code").innerText();
  await page.locator('[name="code"]').fill(code);
  await expect(page.getByRole("heading", { name: "نمای کلی", exact: true })).toBeVisible();
}

async function staff(page: Page) {
  await page.goto(operations);
  await page.locator('[name="phone"]').fill("09120000006");
  await page.locator('[name="username"]').fill("admin.demo");
  await page.locator('[name="send_sms"]').click();
  const code = await page.locator("#login-form code, .content code, #content code").first().innerText();
  await page.locator('[name="sms_code"]').fill(code);
  await page.locator('[name="password"]').fill((await readFile(passwordFile!, "utf8")).trim());
  await page.locator('#login-form input[type="submit"]').click();
  await expect(page).toHaveURL(operations);
}

test("new mobile driver reaches operations, is approved and unlocks the market", async ({ page, context }) => {
  const id = String(Date.now());
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "driver", "0939" + id.slice(-7));
  await page.goto(roleOrigin("driver") + "/driver/onboarding");
  const base = id.slice(-9);
  const sum = [...base].reduce((n, d, i) => n + Number(d) * (10 - i), 0) % 11;
  await page.getByRole("textbox", { name: /^نام\s*\*?$/ }).fill("راننده");
  await page.getByLabel(/نام خانوادگی/).fill("آزمایشی");
  await page.getByLabel(/کد ملی/).fill(base + (sum < 2 ? sum : 11 - sum));
  await page.getByLabel(/شماره گواهینامه/).fill(id.slice(-10));
  await page.getByRole("button", { name: "ذخیره و ادامه" }).click();
  await page.getByRole("button", { name: "تریلی", exact: true }).click();
  await page.getByRole("button", { name: /تیغه/ }).click();
  await page.getByLabel("دو رقم پلاک").fill("12");
  await page.getByLabel("سه رقم پلاک").fill(id.slice(-5, -2));
  await page.getByLabel("کد ایران").fill("67");
  await page.getByLabel(/شمارهٔ هوشمند/).fill(id.slice(-7));
  await page.getByRole("button", { name: "بازبینی", exact: true }).click();
  await page.getByRole("button", { name: "تأیید و ذخیره خودرو" }).click();
  for (const label of ["گواهینامه رانندگی", "سلفی با گواهینامه"]) {
    const input = page.getByLabel(label, { exact: true });
    await expect(input).toBeEnabled();
    const saved = page.waitForResponse("**/api/onboarding/documents/");
    await input.setInputFiles(image);
    const response = await saved;
    expect(response.status(), await response.text()).toBe(201);
  }
  await page.getByRole("button", { name: "بازبینی و ارسال پرونده" }).click();
  await page.getByRole("button", { name: "ارسال پرونده برای بررسی" }).click();
  await expect(page.getByText("پرونده برای بررسی ارسال شد.", { exact: true })).toBeVisible();
  const account = () => page.evaluate(async () => (await fetch("/api/auth/me/")).json());
  const driver = await account();
  expect(driver.driver_market_enabled).toBe(false);
  const admin = await context.newPage();
  await staff(admin);
  await admin.locator('a[href="?driver=' + driver.id + '"]').click();
  const documents = admin.locator('select[name^="document_"]');
  await expect(documents).toHaveCount(2);
  for (const result of await documents.all()) await result.selectOption("approved");
  await admin.getByRole("button", { name: "ثبت نتیجه بررسی" }).click();
  await expect(admin.locator(".success")).toContainText("عملیات ثبت شد.");
  await expect.poll(async () => (await account()).driver_market_enabled).toBe(true);
});

test("owner wizard submits a self-recipient load with a photo to operations", async ({ page, context }) => {
  await page.route("https://*.tile.openstreetmap.org/**", route => route.abort());
  await page.route("https://nominatim.openstreetmap.org/**", route => route.fulfill({ json: [] }));
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "owner", "09120000001");
  await page.goto(roleOrigin("owner") + "/owner/shipments/new");
  const next = page.getByRole("button", { name: "مرحله بعد" });
  await page.getByLabel(/عنوان محموله/).fill("بار نمونه برای بررسی پنل");
  await page.getByRole("combobox", { name: "نوع کالا" }).fill("کاغذ");
  await page.getByRole("option", { name: "کاغذ تحریر", exact: true }).click();
  await page.locator("#shipment-weight").fill("۲");
  await next.click();
  const city = page.getByRole("combobox", { name: /شهر مبدأ/ });
  await city.fill("قزوین");
  await city.press("ArrowDown");
  await city.press("Enter");
  await page.locator(".map-canvas.leaflet-container").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.getByLabel(/نشانی دقیق مبدأ/).fill("نشانی آزمایشی انبار بارگیری");
  await next.click();
  await page.getByRole("combobox", { name: /شهر مقصد/ }).fill("تهران");
  await page.getByRole("option", { name: "تهران استان تهران", exact: true }).click();
  await page.getByRole("combobox", { name: /محدودهٔ مقصد تهران/ }).fill("غرب");
  await page.getByRole("option", { name: "غرب و شمال غرب", exact: true }).click();
  await next.click();
  await expect(page.getByRole("button", { name: "بله، بار برای خودم است" })).toHaveAttribute("aria-pressed", "true");
  await next.click();
  await page.getByRole("button", { name: "انتخاب تاریخ" }).click();
  const available = page.locator('.pickup-calendar-days button:enabled:not([aria-current="date"])');
  if (!(await available.count())) await page.getByRole("button", { name: "ماه بعد" }).click();
  await available.first().click();
  await page.getByRole("button", { name: "۱۶ تا ۲۰", exact: true }).click();
  await next.click();
  await page.getByRole("button", { name: /^خاور/ }).click();
  await page.getByRole("button", { name: "مسقف", exact: true }).click();
  await next.click();
  await page.getByLabel(/کرایه پیشنهادی/).fill("۱۰۰۰۰۰۰۰");
  await page.getByLabel(/ارزش کالا/).fill("۱۰۰۰۰۰۰۰۰");
  await next.click();
  await page.getByLabel(/تصاویر کالا/).setInputFiles(image);
  await expect(page.locator(".photo-gallery img")).toHaveCount(1);
  await next.click();
  const posted = page.waitForResponse(response => response.url().endsWith("/api/shipments/") && response.request().method() === "POST");
  await page.getByRole("button", { name: "ثبت درخواست حمل" }).click();
  const response = await posted;
  expect(response.status(), await response.text()).toBe(201);
  const shipment = await response.json();
  expect(shipment).toMatchObject({ status: "pending", recipient_is_self: true, recipient_phone: "09120000001" });
  await page.getByRole("button", { name: "مشاهده بار" }).click();
  await expect(page).toHaveURL(roleOrigin("owner") + "/owner/shipments/" + shipment.id);
  const admin = await context.newPage();
  await staff(admin);
  await admin.goto(operations + "?section=shipment&record=" + shipment.id);
  await expect(admin.getByText(shipment.code, { exact: false }).first()).toBeVisible();
  await admin.locator('select[name="status"]').selectOption("approved");
  await admin.getByRole("button", { name: "ثبت مرحله" }).click();
  await expect(admin.locator(".success")).toContainText("عملیات ثبت شد.");
  await expect.poll(() => page.evaluate(async id =>
    (await (await fetch("/api/shipments/" + id + "/")).json()).status, shipment.id,
  )).toBe("approved");
});
