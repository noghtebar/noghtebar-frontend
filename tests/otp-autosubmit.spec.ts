import { expect, test } from "@playwright/test";
import { roleOrigin } from "./targets";

test.use({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  serviceWorkers: "block",
});

for (const [role, method] of [
  ["owner", "keyboard"],
  ["driver", "autofill"],
] as const) {
  test(role + " signs in after receiving a complete code via " + method, async ({ page }) => {
    if (method !== "keyboard") await page.setViewportSize({ width: 390, height: 844 });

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

    await expect(page.locator(".workspace")).toBeVisible();
    expect(submissions).toBe(method === "keyboard" ? 2 : 1);
  });
}
