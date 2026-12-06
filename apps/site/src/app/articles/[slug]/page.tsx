import { LocalizedInput } from "@/components/input-normalizer";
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
    related = await articles(1);
  } catch {
    related = null;
  }
  const pool = related?.results ?? [];
  const same = pool.filter(
    (item) => item.slug !== a.slug && item.category === a.category,
  );
  const rest = pool.filter(
    (item) => item.slug !== a.slug && item.category !== a.category,
  );
  const others = [...same, ...rest].slice(0, 4);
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
      <main id="main" className="content-page article-read">
        <div className="read-layout">
          <article className="read-main">
            <nav className="breadcrumbs">
              <Link href="/">خانه</Link>
              <Link href="/articles"> / مقالات</Link>
              <span> / {a.category}</span>
            </nav>
            <img className="read-cover" src="/alamut-road.jpg" alt="" />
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
            <div className="article-body">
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
            </div>
          </article>
          <aside className="read-side" aria-label="نوشته‌های دیگر">
            <div className="read-side-brand">
              <b>
                <em>نقطه</em> بار
              </b>
            </div>
            <form className="read-side-search" action="/articles">
              <label>
                جستجو در نوشته‌ها
                <LocalizedInput
                  type="search"
                  name="q"
                  placeholder="جستجو در نوشته‌ها"
                  maxLength={100}
                />
              </label>
            </form>
            <h2>نوشته‌های دیگر</h2>
            {others.length ? (
              <ul>
                {others.map((item) => (
                  <li key={item.slug}>
                    <Link href={"/articles/" + item.slug}>
                      <span>
                        <small>{item.category}</small>
                        <strong>{item.title}</strong>
                        <em>
                          {new Date(item.published_at).toLocaleDateString("fa-IR")}
                          {" · "}
                          {readingMinutes(item.body).toLocaleString("fa-IR")} دقیقه
                        </em>
                      </span>
                      <img src="/alamut-road.jpg" alt="" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p>نوشتهٔ دیگری منتشر نشده است.</p>
            )}
            <Link className="read-side-all" href="/articles">
              همه مطالب
            </Link>
          </aside>
        </div>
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
