import type { Metadata } from "next";
import ArticleLibrary, {
  type LibraryPost,
} from "@/components/article-library";
import PublicShell from "@/components/public-shell";
import { articles, readingMinutes } from "@/lib/articles";
export const metadata: Metadata = {
  title: "مقالات و راهنمای حمل‌ونقل",
  description:
    "راهنمای درخواست بار، مدارک راننده، بازرسی و پیگیری محموله در نقطه بار.",
  alternates: { canonical: "/articles" },
};
export default async function Articles({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const q = String((await searchParams).q || "").slice(0, 100);
  const posts: LibraryPost[] = [];
  let failed = false;
  try {
    for (let page = 1; page <= 8; page += 1) {
      const data = await articles(page);
      if (!data) break;
      for (const item of data.results) {
        posts.push({
          slug: item.slug,
          title: item.title,
          summary: item.summary,
          category: item.category,
          publishedAt: item.published_at,
          minutes: readingMinutes(item.body),
        });
      }
      if (!data.next) break;
    }
  } catch {
    failed = posts.length === 0;
  }
  return (
    <PublicShell>
      <main id="main" className="content-page article-page">
        <ArticleLibrary posts={posts} failed={failed} initialQuery={q} />
      </main>
    </PublicShell>
  );
}
