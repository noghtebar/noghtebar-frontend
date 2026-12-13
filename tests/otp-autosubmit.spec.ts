import { expect, test } from "@playwright/test";
import { roleOrigin } from "./targets";

test.use({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  serviceWorkers: "block",
});

for (const [role, method] of [
  ["owner", "keyboard"],
  ["driver", "autofill"],
  ["owner", "webotp"],
] as const) {
  test(role + " signs in after receiving a complete code via " + method, async ({ page }) => {
    if (method !== "keyboard") await page.setViewportSize({ width: 390, height: 844 });
    if (method === "webotp") {
      await page.addInitScript(() => {
        Object.defineProperty(window, "OTPCredential", { value: class {} });
        Object.defineProperty(navigator.credentials, "get", {
          value: (options: { otp: { transport: string[] }; signal: AbortSignal }) => {
            if (!options.otp.transport.includes("sms")) throw new Error("Invalid WebOTP transport");
            return new Promise((resolve) => {
              window.addEventListener("test-sms", () => resolve({ code: "0042" }), {
                once: true,
                signal: options.signal,
              });
            });
          },
        });
      });
    }

    let submissions = 0;
    let loggedIn = false;
    const user = { id: 1, role, name: "کاربر آزمایشی", capabilities: [], verified: true };
    await page.routeWebSocket("**/ws/v1/events/**", () => {});
    await page.route("**/api/**", async (route) => {
      switch (new URL(route.request().url()).pathname) {
        case "/api/auth/me/":
          return loggedIn
            ? route.fulfill({ json: user })
            : route.fulfill({ status: 403, json: { code: "not_authenticated", detail: "Please sign in." } });
        case "/api/auth/csrf/":
          return route.fulfill({ json: { csrfToken: "test" } });
        case "/api/auth/otp/request/":
          if (method === "webotp") {
            // An SMS may arrive while the provider request is still in flight.
            await page.evaluate(() => window.dispatchEvent(new Event("test-sms")));
          }
          return route.fulfill({ json: { expires_in: 120 } });
        case "/api/auth/otp/verify/":
          submissions += 1;
          if (method === "keyboard" && submissions === 1) {
            expect(route.request().postDataJSON()).toMatchObject({ role, code: "0043" });
            return route.fulfill({ status: 400, json: { detail: "کد واردشده اشتباه است." } });
          }
          expect(route.request().postDataJSON()).toMatchObject({ role, code: "0042" });
          loggedIn = true;
          return route.fulfill({ json: user });
        case "/api/dashboard/":
          return route.fulfill({ json: { recent: [], by_status: [] } });
        default:
          return route.fulfill({ json: { count: 0, results: [] } });
      }
    });

    await page.goto(roleOrigin(role) + "/" + role + "/app");
    await page.locator('input[name="phone"]').fill("09120000671");
    await page.getByRole("button", { name: "دریافت کد" }).click();
    const code = page.locator('input[name="code"]');
    if (method === "keyboard") {
      await code.pressSequentially("004");
      expect(submissions).toBe(0);
      await code.pressSequentially("3");
      await expect(page.getByRole("alert")).toHaveText("کد واردشده اشتباه است.");
      await code.fill("0042");
    } else if (method === "autofill") {
      await expect(code).toHaveAttribute("autocomplete", "one-time-code");
      await code.fill("۰۰۴۲");
    }

    await expect(page.locator(".workspace")).toBeVisible();
    expect(submissions).toBe(method === "keyboard" ? 2 : 1);
  });
}
