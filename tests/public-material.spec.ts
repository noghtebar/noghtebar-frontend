import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 360, height: 800 } });

test("contact validates inline and keeps the draft for retry", async ({
  page,
}) => {
  let attempt = 0;
  await page.route("**/api/auth/csrf/", (route) =>
    route.fulfill({ json: { csrfToken: "test" } }),
  );
  await page.route("**/api/contact/", async (route) => {
    expect(route.request().postDataJSON().phone).toBe("09123456789");
    attempt++;
    if (attempt === 1)
      await route.fulfill({
        status: 400,
        json: { phone: ["شماره پذیرفته نشد."] },
      });
    else if (attempt === 2) await route.fulfill({ status: 503, json: {} });
    else await route.fulfill({ status: 201, json: { detail: "ثبت شد" } });
  });
  await page.goto("/contact");
  const submit = page.getByRole("button", { name: "ارسال درخواست" });
  await submit.click();
  const name = page.getByLabel("نام و نام خانوادگی");
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await name.fill("کاربر ۲آزمایشی9");
  await expect(name).toHaveValue("کاربر آزمایشی");
  const phone = page.getByLabel("شماره موبایل");
  await phone.fill("۰۹۱۲۳۴۵۶۷۸۹");
  const message = page.getByLabel("موضوع همکاری یا پرسش");
  await message.fill("درخواست همکاری برای حمل بار");
  await submit.click();
  await expect(phone).toHaveAccessibleDescription("شماره پذیرفته نشد.");
  await phone.fill("09123456789");
  await expect(phone).toHaveValue("۰۹۱۲۳۴۵۶۷۸۹");
  await submit.click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "سرویس موقتاً",
  );
  await expect(message).toHaveValue("درخواست همکاری برای حمل بار");
  await submit.click();
  await expect(page.getByRole("status")).toContainText("درخواست شما ثبت شد");
  await page.getByRole("button", { name: "ثبت موضوع دیگر" }).click();
  await expect(message).toHaveValue("");
});

test("FAQ combines role and search and expands from the keyboard", async ({
  page,
}) => {
  await page.goto("/faq");
  await page.getByRole("combobox", { name: "موضوع" }).click();
  await page.getByRole("option", { name: "راننده", exact: true }).click();
  const search = page.getByRole("searchbox");
  await search.fill("مدارک");
  const question = page.getByRole("button", {
    name: "چه مدارکی برای همکاری لازم است؟",
  });
  await question.focus();
  await question.press("Enter");
  await expect(question).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("region", { name: "چه مدارکی برای همکاری لازم است؟" }),
  ).toContainText("گواهینامه");
  await search.fill("کرایه و وزن");
  await expect(page.getByRole("status")).toContainText(
    "پرسشی با این عبارت پیدا نشد",
  );
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "همه", exact: true }).click();
  await expect(page.getByRole("button", { name: /کرایه و وزن/ })).toBeVisible();
});
