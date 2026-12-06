import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const { hostname } = new URL(siteUrl);
  if (
    ["localhost", "127.0.0.1", "[::1]"].includes(hostname) ||
    hostname.endsWith(".localhost")
  )
    return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/owner",
        "/driver",
        "/admin",
        "/operator",
        "/django-admin/",
        "/inspector",
        "/login",
        "/register",
        "/recover",
        "/api/",
      ],
    },
    sitemap: siteUrl + "/sitemap.xml",
  };
}
