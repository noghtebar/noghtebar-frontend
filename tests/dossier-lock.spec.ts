import { expect, test } from "@playwright/test";
import { roleOrigin } from "./targets";

test.use({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL });

test("owner photos upload on selection, lock the alternative type and survive navigation", async ({ page }) => {
  const photo = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=",
    "base64",
  );
  const user = {
    id: 21, role: "owner", name: "کاربر آزمون", first_name: "کاربر", last_name: "آزمون",
    phone: "09123456789", national_id: "0000000019", postal_code: "1234567890",
    kyc_status: "pending", capabilities: [],
  };
  const identity = {
    id: 3, id_type: "national_card", status: "missing", editable: true,
    files: [] as { id: number; slot: string; url: string }[],
  };
  let version = 0;
  await page.routeWebSocket("**/ws/v1/events/**", () => {});
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/owner-identity/3/files/") {
      const body = route.request().postDataBuffer()?.toString() ?? "";
      const slot = body.includes("\r\n\r\nselfie\r\n") ? "selfie" : "document";
      const id = slot === "document" ? 1 : 2;
      const saved = { id, slot, url: `/api/mock-kyc/photo-${id}.png?v=${++version}` };
      identity.files = [...identity.files.filter((file) => file.slot !== slot), saved];
      if (identity.files.length === 2) identity.status = "pending";
      return route.fulfill({ json: identity });
    }
    if (path.startsWith("/api/mock-kyc/")) {
      return route.fulfill({ body: photo, contentType: "image/png" });
    }
    const responses: Record<string, unknown> = {
      "/api/auth/me/": user,
      "/api/auth/csrf/": { csrfToken: "test-csrf-token" },
      "/api/owner-identity/": { results: [identity] },
      "/api/notifications/summary/": { unread: 0, latest_unread_id: null },
    };
    return route.fulfill({ json: responses[path] ?? { results: [] } });
  });
  const origin = roleOrigin("owner");
  await page.goto(origin + "/owner/documents");
  const alternate = page.getByRole("button", { name: "شناسنامه", exact: true });
  await expect(alternate).toBeEnabled();
  for (const label of ["روی کارت ملی", "سلفی با کارت ملی"]) {
    const picker = page.getByLabel(label, { exact: true });
    await expect(picker).toBeEnabled();
    await picker.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: photo });
    await expect(page.getByRole("img", { name: label, exact: true })).toBeVisible();
  }
  await expect(alternate).toBeDisabled();
  await expect(page.getByText("جایگزینی تصویر", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "تأیید و ارسال", exact: true })).toHaveCount(0);
  const documentPhoto = page.getByRole("img", { name: "روی کارت ملی", exact: true });
  await expect(documentPhoto).toHaveAttribute("src", /photo-1\.png\?v=1&preview=1$/);
  await page.getByLabel("روی کارت ملی", { exact: true }).setInputFiles({
    name: "replacement.png", mimeType: "image/png", buffer: photo,
  });
  await expect(documentPhoto).toHaveCount(1);
  await expect(documentPhoto).toHaveAttribute("src", /photo-1\.png\?v=3&preview=1$/);
  await expect(documentPhoto).toHaveJSProperty("naturalWidth", 1);
  await expect(page.getByRole("img", { name: "سلفی با کارت ملی", exact: true }))
    .toHaveAttribute("src", /photo-2\.png\?v=2&preview=1$/);
  await page.goto(origin + "/owner/tickets");
  await page.goto(origin + "/owner/documents");
  await expect(alternate).toBeDisabled();
  await expect(documentPhoto).toBeVisible();
  await expect(documentPhoto).toHaveAttribute("src", /photo-1\.png\?v=3&preview=1$/);
  await expect(page.getByRole("img", { name: "سلفی با کارت ملی", exact: true })).toBeVisible();
});

for (const role of ["owner", "driver"] as const) {
  test(`${role} can edit a submitted dossier until verification opens it`, async ({ page }) => {
    let editable = true;
    let driverStatus = "submitted";
    let documentsExpired = false;
    const user = {
      id: 21, role, name: "کاربر آزمون", first_name: "کاربر", last_name: "آزمون",
      phone: "09123456789", national_id: "0000000019", postal_code: "1234567890",
      kyc_status: "pending", driver_onboarding_status: "submitted", capabilities: [],
    };
    await page.routeWebSocket("**/ws/v1/events/**", () => {});
    await page.route("**/api/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      const responses: Record<string, unknown> = {
        "/api/auth/me/": user,
        "/api/notifications/summary/": { unread: 0, latest_unread_id: null },
        "/api/owner-identity/": {
          results: [{ id: 3, id_type: "national_card", status: "pending", editable, files: [] }],
        },
        "/api/onboarding/": {
          user: { ...user, driver_market_enabled: driverStatus === "approved" && !documentsExpired },
          profile: { status: driverStatus, national_id: user.national_id, license_number: "0123456789" },
          vehicle: null, documents: [], required_documents: ["license", "license_selfie"], editable,
          documents_expired: documentsExpired,
        },
      };
      return route.fulfill({ json: responses[path] ?? {} });
    });
    const path = role === "owner" ? "/owner/documents" : "/driver/onboarding";
    await page.goto(roleOrigin(role) + path);
    if (role === "owner") {
      await expect(page.getByRole("textbox", { name: /نام و نام خانوادگی/ })).toHaveValue("کاربر آزمون");
    } else {
      await expect(page.getByRole("tab", { name: /هویت و تماس/ })).toBeEnabled();
      await page.getByRole("tab", { name: /هویت و تماس/ }).click();
      await expect(page.getByRole("textbox", { name: /نام و نام خانوادگی/ })).toHaveValue("کاربر آزمون");
      await expect(page.getByLabel("کد ملی")).toBeVisible();
      await expect(page.getByText("کد ملی (۱۰ رقم)", { exact: true })).toHaveCount(0);
      await page.getByRole("tab", { name: "خودرو", exact: true }).click();
      await expect(page.getByRole("heading", { name: "خودرو، پلاک و شماره هوشمند" })).toBeVisible();
      await expect(page.getByText(/تطبیق خودکار با سامانه دولتی/)).toHaveCount(0);
    }

    editable = false;
    await page.reload();
    const support = page.getByRole("main").getByRole("link", { name: "مرکز پشتیبانی" });
    await expect(support).toHaveAttribute("href", `/${role}/tickets`);
    if (role === "owner") {
      await expect(page.getByRole("textbox", { name: /نام و نام خانوادگی/ })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "درخواست اصلاح نام و نام خانوادگی" })).toContainText("کاربر آزمون");
    } else {
      const identity = page.getByRole("tab", { name: /هویت و تماس/ });
      await expect(identity).toBeDisabled();
      const progress = page.getByRole("progressbar", { name: "پیشرفت پرونده" });
      await expect(progress).toBeVisible();

      driverStatus = "approved";
      await page.reload();
      const summary = page.getByRole("heading", { name: "بازبینی پرونده" });
      await expect(summary).toBeVisible();
      await expect(progress).toHaveCount(0);
      await expect(page.getByRole("tab")).toHaveCount(0);
      await expect(page.locator(".onboarding-progress")).toHaveCount(0);

      await page.getByRole("button", { name: "مشاهده مدارک" }).click();
      await expect(page.getByRole("heading", { name: "مدارک راننده و خودرو" })).toBeVisible();
      await page.getByRole("button", { name: "بازگشت به بازبینی پرونده" }).click();
      await expect(summary).toBeVisible();

      documentsExpired = true;
      await page.reload();
      await expect(page.getByText(/اعتبار مدارک تمام شده است/)).toBeVisible();
      await expect(support).toHaveAttribute("href", "/driver/tickets");
      await expect(progress).toHaveCount(0);
    }
  });
}
