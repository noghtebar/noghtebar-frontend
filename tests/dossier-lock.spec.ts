import { expect, test } from "@playwright/test";
import { roleOrigin } from "./targets";

for (const role of ["owner", "driver"] as const) {
  test(`${role} can edit a submitted dossier until verification opens it`, async ({ page }) => {
    let editable = true;
    let driverStatus = "submitted";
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
          user, profile: { status: driverStatus, national_id: user.national_id, license_number: "0123456789" },
          vehicle: null, documents: [], required_documents: ["license", "license_selfie"], editable,
          documents_expired: driverStatus === "approved",
        },
      };
      return route.fulfill({ json: responses[path] ?? {} });
    });
    const path = role === "owner" ? "/owner/documents" : "/driver/onboarding";
    await page.goto(roleOrigin(role) + path);
    if (role === "owner") {
      await expect(page.getByRole("textbox", { name: /^نام\s*\*?$/ })).toHaveValue("کاربر");
      await expect(page.getByRole("textbox", { name: /نام خانوادگی/ })).toHaveValue("آزمون");
    } else {
      await expect(page.getByRole("tab", { name: /هویت و تماس/ })).toBeEnabled();
      await page.getByRole("tab", { name: /هویت و تماس/ }).click();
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
      await expect(page.getByRole("textbox", { name: /نام خانوادگی/ })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "درخواست اصلاح نام و نام خانوادگی" })).toContainText("کاربر آزمون");
    } else {
      const identity = page.getByRole("tab", { name: /هویت و تماس/ });
      await expect(identity).toBeDisabled();
      driverStatus = "approved";
      await page.reload();
      await expect(identity).toBeDisabled();
      await expect(page.getByText(/اعتبار مدارک تمام شده است/)).toBeVisible();
      await expect(support).toHaveAttribute("href", "/driver/tickets");
      const steps = page.getByRole("tab");
      await expect(steps).toHaveCount(4);
      for (const step of await steps.all()) {
        await expect(step).toHaveCSS("opacity", "1");
        await expect(step.locator(".MuiStepIcon-root.Mui-completed")).toBeVisible();
      }
      const colors = await steps.locator(".MuiStepIcon-root").evaluateAll(
        (icons) => icons.map((icon) => getComputedStyle(icon).color),
      );
      expect(new Set(colors).size).toBe(1);
    }
  });
}
