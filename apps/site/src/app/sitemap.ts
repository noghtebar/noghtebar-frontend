import type { MetadataRoute } from "next";
import { siteUrl, servicePages } from "@/lib/seo";
import { articleSitemapEntries } from "@/lib/articles";
// The build has no database service. Read published articles when crawlers request the sitemap.
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = [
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
    ...Object.keys(servicePages).map((slug) => "/services/" + slug),
  ];
  const entries = await articleSitemapEntries();
  return [
    ...paths.map((path) => ({ url: siteUrl + path })),
    ...entries.map(({ slug, updated_at }) => ({
      url: siteUrl + "/articles/" + encodeURIComponent(slug),
      lastModified: updated_at,
    })),
  ];
}
