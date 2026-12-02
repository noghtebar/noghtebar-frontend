import Home from "@/components/home";
import JournalSlides from "@/components/journal-slides";
import { articles, readingMinutes, type JournalArticle } from "@/lib/articles";
import { siteUrl } from "@/lib/seo";
export const metadata = { alternates: { canonical: "/" } };
export default async function Page() {
  let journal: JournalArticle[] = [];
  try {
    const data = await articles(1, "", "", "", true);
    journal = (data?.results ?? []).map((item) => ({
      slug: item.slug,
      title: item.title,
      summary: item.summary,
      category: item.category,
      published_at: item.published_at,
      publishedLabel: new Date(item.published_at).toLocaleDateString("fa-IR"),
      minutes: readingMinutes(item.body),
    }));
  } catch {
    journal = [];
  }
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "نقطه بار",
            url: siteUrl,
            inLanguage: "fa-IR",
          }).replace(/</g, "\\u003c"),
        }}
      />
      <Home
        journalCount={journal.length}
        slides={journal.length ? <JournalSlides articles={journal} /> : null}
      />
    </>
  );
}
