import { cache } from "react";
import { siteUrl } from "./seo";
import { publicUpstream } from "./public-upstream";
export type PublicArticle = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  body: string;
  category: string;
  published_at: string;
  updated_at: string;
};
type ArticlePage = {
  count: number;
  next: string | null;
  results: PublicArticle[];
};
export type JournalArticle = {
  slug: string;
  title: string;
  summary: string;
  category: string;
  published_at: string;
  publishedLabel: string;
  minutes: number;
};
export type ArticleCategory = { name: string };
export function readingMinutes(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}
async function read<T>(path: string): Promise<T | null> {
  const headers = new Headers();
  if (process.env.MULTI_APP !== "0") headers.set("Host", new URL(siteUrl).host);
  if (siteUrl.startsWith("https://")) headers.set("X-Forwarded-Proto", "https");
  const r = await publicUpstream("/api/" + path, { headers, timeout: 8000 });
  if (!r.ok) {
    await r.body?.cancel();
    if (r.status === 404) return null;
    throw new Error("Public content unavailable");
  }
  return (await r.json()) as T;
}
export const article = cache((slug: string) =>
  read<PublicArticle>("articles/" + encodeURIComponent(slug) + "/"),
);
export const articles = cache(
  (page = 1, q = "", category = "", sort = "", onHome = false) => {
    const params = new URLSearchParams({ page: String(page) });
    if (q) params.set("q", q);
    if (category) params.set("category", category);
    if (sort && sort !== "new") params.set("sort", sort);
    if (onHome) params.set("on_home", "1");
    return read<ArticlePage>("articles/?" + params.toString());
  },
);
export const articleCategories = cache(() =>
  read<ArticleCategory[]>("articles/categories/"),
);

export async function articleSitemapEntries() {
  const entries = await read<Pick<PublicArticle, "slug" | "updated_at">[]>(
    "articles/sitemap/entries/",
  );
  if (!entries) throw new Error("Article sitemap unavailable");
  return entries;
}
