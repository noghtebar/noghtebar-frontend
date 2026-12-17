import { expect, test, type Page } from "@playwright/test";
import { roleOrigin } from "./targets";

for (const [caseName, previousLicense] of [
      ["older vehicle with no identity license", ""],
    ["older vehicle with an invalid identity license", "OLD-REFERENCE"],
  ] as const) {
  test(caseName + " uses the license saved in the identity step", async ({ page }) => {
    const user = { id: 12, role: "driver", name: "کاربر آزمون", first_name: "", last_name: "" };
    let profile = { status: "draft", national_id: "", license_number: previousLicense };
    let vehicle: Record<string, unknown> = {
      kind: "truck", plate: "12 ب 345 ایران 67", capacity: "12.00",
      license_number: "OLD-VEHICLE-REFERENCE", tractor_type: "", trailer_type: "",
    };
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
        "/api/auth/csrf/": { csrfToken: "shipment-test" },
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
    const license = page.getByLabel(/شماره گواهینامه/);
    await expect(license).toBeVisible();
    await expect(page.getByRole("tab", { name: "خودرو", exact: true })).toBeDisabled();
    await license.fill("۰۱۲۳۴۵۶۷۸۹");
    const identitySaved = page.waitForRequest((request) =>
      new URL(request.url()).pathname === "/api/onboarding/" && request.method() === "PATCH",
    );
    await page.getByRole("button", { name: "ذخیره و ادامه" }).click();
    expect((await identitySaved).postDataJSON().license_number).toBe("0123456789");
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
    expect((await saved).postDataJSON()).toMatchObject({
      license_number: "0123456789",
      tractor_type: "trailer",
      trailer_type: "blade_container",
    });
    await expect(page.getByRole("heading", { name: "سلفی با گواهینامه" })).toBeVisible();
  });
}
