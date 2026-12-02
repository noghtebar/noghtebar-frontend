import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { article, articles, readingMinutes } from "@/lib/articles";
import { siteUrl } from "@/lib/seo";
import PublicShell from "@/components/public-shell";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const a = await article(slug);
    if (!a)
      return {
        title: "مقاله پیدا نشد",
        robots: { index: false, follow: false },
      };
    return {
      title: a.title,
      description: a.summary,
      alternates: { canonical: "/articles/" + a.slug },
      openGraph: {
        type: "article",
        title: a.title,
        description: a.summary,
        url: "/articles/" + a.slug,
        publishedTime: a.published_at,
        modifiedTime: a.updated_at,
        images: [{ url: "/alamut-road.jpg", alt: "راهنمای حمل‌ونقل نقطه بار" }],
      },
    };
  } catch {
    return { title: "مقالات نقطه بار", robots: { index: false, follow: false } };
  }
}
export default async function Article({ params }: Props) {
  const { slug } = await params;
  let a;
  try {
    a = await article(slug);
  } catch {
    return (
      <PublicShell>
        <main id="main" className="content-page">
          <h1>دریافت مقاله انجام نشد.</h1>
          <p>ارتباط با سرویس محتوا برقرار نیست. دوباره تلاش کنید.</p>
          <Link className="btn" href={"/articles/" + encodeURIComponent(slug)}>
            تلاش مجدد
          </Link>
        </main>
      </PublicShell>
    );
  }
  if (!a) notFound();
  let related: Awaited<ReturnType<typeof articles>> = null;
  try {
    related = await articles(1, "", a.category);
  } catch {
    related = null;
  }
  const others = (related?.results ?? [])
    .filter((item) => item.slug !== a.slug)
    .slice(0, 3);
  const blocks = a.body.split(/\n\s*\n/);
  const schema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.summary,
    datePublished: a.published_at,
    dateModified: a.updated_at,
    author: { "@type": "Organization", name: "تحریریه نقطه بار" },
    publisher: { "@type": "Organization", name: "نقطه بار" },
    image: siteUrl + "/alamut-road.jpg",
    mainEntityOfPage: siteUrl + "/articles/" + a.slug,
    inLanguage: "fa-IR",
  };
  return (
    <PublicShell>
      <main id="main" className="content-page article-detail">
        <nav className="breadcrumbs">
          <Link href="/">خانه</Link>
          <Link href="/articles"> / مقالات</Link>
          <span> / {a.category}</span>
        </nav>
        <header className="content-hero">
          <span className="eyebrow">{a.category}</span>
          <h1>{a.title}</h1>
          <p>{a.summary}</p>
          <div className="article-meta">
            <span>تحریریه نقطه بار</span>
            <time dateTime={a.published_at}>
              {new Date(a.published_at).toLocaleDateString("fa-IR")}
            </time>
            <span>
              {readingMinutes(a.body).toLocaleString("fa-IR")} دقیقه مطالعه
            </span>
          </div>
        </header>
        <article className="article-body">
          {blocks.map((block, i) => {
            const lines = block.split("\n");
            return (
              <section key={i}>
                {lines[0].startsWith("## ") ? (
                  <>
                    <h2>{lines[0].slice(3)}</h2>
                    {lines.slice(1).join("\n").trim() ? (
                      <p>{lines.slice(1).join("\n")}</p>
                    ) : null}
                  </>
                ) : (
                  <p>{block}</p>
                )}
              </section>
            );
          })}
        </article>
        {others.length ? (
          <section className="guide-related" aria-label="نوشته‌های دیگر">
            <h2>نوشته‌های دیگر</h2>
            <div className="article-grid">
              {others.map((item) => (
                <article className="card article-card" key={item.slug}>
                  <span className="eyebrow">{item.category}</span>
                  <h3>
                    <Link href={"/articles/" + item.slug}>{item.title}</Link>
                  </h3>
                  <p>{item.summary}</p>
                  <Link className="text-link" href={"/articles/" + item.slug}>
                    خواندن راهنما ←
                  </Link>
                </article>
              ))}
            </div>
          </section>
        ) : null}
        <aside className="content-cta">
          <h2>قدم بعدی شما</h2>
          <Link className="btn" href="/apps">
            ورود به پنل مناسب
          </Link>
          <Link className="secondary-btn" href="/articles">
            راهنماهای دیگر
          </Link>
        </aside>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
          }}
        />
      </main>
    </PublicShell>
  );
}
