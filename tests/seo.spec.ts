import { test, expect } from "@playwright/test";
import { multiApp, siteOrigin } from "./targets";
test("public pages provide canonical, social metadata and structured content", async ({
  request,
}) => {
  const home = await request.get("/");
  expect(home.ok()).toBeTruthy();
  const html = await home.text();
  expect(html).toContain('rel="canonical"');
  expect(html).toContain('property="og:locale" content="fa_IR"');
  expect(html).toContain("application/ld+json");
  for (const slug of [
    "freight-management",
    "driver-cooperation",
    "tracking-inspection",
  ]) {
    const r = await request.get("/services/" + slug);
    expect(r.status()).toBe(200);
    const page = await r.text();
    expect(page).toContain("FAQPage");
    expect(page).toContain("BreadcrumbList");
    expect(page).toContain("/services/" + slug);
    expect((page.match(/<h1[ >]/g) || []).length).toBe(1);
  }
});
test("private pages and API responses cannot be indexed or cached", async ({
  request,
}) => {
  for (const path of [
    "/login",
    "/register",
    "/recover",
    "/owner",
    "/admin/control",
  ]) {
    const r = await request.get(path, { maxRedirects: multiApp ? 0 : 20 });
    expect(r.status()).toBe(multiApp ? 307 : 200);
    if (multiApp) expect(r.headers()["x-robots-tag"]).toContain("noindex");
    else
      expect(await r.text()).toMatch(
        /name="robots" content="noindex, nofollow"/,
      );
  }
  const csrf = await request.get("/api/auth/csrf/");
  expect(csrf.headers()["cache-control"]).toContain("no-store");
  expect(csrf.headers()["x-robots-tag"]).toContain("noindex");
});
test("sitemap lists exactly the canonical public pages and published articles", async ({
  request,
}) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("xml");
  const xml = await response.text();
  const expected = [
    "/",
    "/about",
    "/services",
    "/how-it-works",
    "/articles",
    "/faq",
    "/contact",
    "/tracking",
    "/help",
    "/apps",
    "/security",
    "/terms",
    "/privacy",
    "/status",
    "/services/freight-management",
    "/services/driver-cooperation",
    "/services/tracking-inspection",
  ];
  for (let page = 1; ; page++) {
    const r = await request.get("/api/articles/?page=" + page);
    expect(r.status()).toBe(200);
    const data = await r.json();
    for (const article of data.results) {
      expected.push("/articles/" + encodeURIComponent(article.slug));
    }
    if (!data.next) break;
  }
  const locations = Array.from(
    xml.matchAll(/<loc>([^<]+)<\/loc>/g),
    (m) => m[1],
  );
  expect(locations.sort()).toEqual(
    expected.map((p) => new URL(p, siteOrigin).href).sort(),
  );
});

test("local robots policy disallows crawling", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/plain");
  expect((await response.text()).trim()).toBe("User-Agent: *\nDisallow: /");
});

test("downloaded WOFF2 fonts are available", async ({ request }) => {
  for (const name of ["Regular", "Medium", "Bold"]) {
    const r = await request.get("/fonts/Vazirmatn-" + name + ".woff2");
    expect(r.status()).toBe(200);
    expect((await r.body()).byteLength).toBeGreaterThan(10000);
  }
});
