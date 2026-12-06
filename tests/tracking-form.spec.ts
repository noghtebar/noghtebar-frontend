import { expect, test, type Route } from "@playwright/test";

for (const width of [360, 1280]) {
  test(`public tracking supports keyboard lookup and retry at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const requests: string[] = [];
    let pending: Route | undefined;
    await page.route("**/api/tracking/?*", async (route) => {
      const code = new URL(route.request().url()).searchParams.get("code")!;
      requests.push(code);
      if (code === "AL-UNKNOWN") await route.fulfill({ status: 404, json: {} });
      else pending = route;
    });

    await page.goto("/tracking");
    const form = page
      .locator("form")
      .filter({ has: page.getByLabel("کد پیگیری محموله") });
    const input = form.getByRole("textbox");
    const button = form.getByRole("button");
    await expect(form).toHaveCSS("direction", "rtl");
    await expect(input).toHaveCSS("direction", "ltr");
    await input.fill("   ");
    await input.press("Enter");
    await expect(input).toBeFocused();
    expect(
      await input.evaluate(
        (el) => (el as HTMLInputElement).validity.patternMismatch,
      ),
    ).toBe(true);
    await input.fill("al-unknown");
    await input.press("Tab");
    await expect(button).toBeFocused();
    await button.press("Enter");
    await expect(form.getByRole("alert")).toContainText(
      "محموله‌ای با این کد پیدا نشد",
    );
    await input.fill(" al-1234567890 ");
    await input.press("Enter");
    await expect(button).toBeDisabled();
    await expect(button).toContainText("در حال پیگیری");
    await expect.poll(() => Boolean(pending)).toBe(true);
    await pending!.fulfill({
      json: {
        code: "AL-1234567890",
        origin: "قزوین",
        destination: "تهران",
        status: "completed",
        updated_at: "2026-01-01T12:00:00Z",
      },
    });
    const result = form.getByRole("status");
    await expect(result).toContainText("قزوین ← تهران");
    await expect(result).toContainText("AL-1234567890");
    await expect(button).toBeEnabled();
    await expect(form.getByRole("alert")).toHaveCount(0);
    expect(requests).toEqual(["AL-UNKNOWN", "AL-1234567890"]);
    const bounds = await form.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
  });
}
