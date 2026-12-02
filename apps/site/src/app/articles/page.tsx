import type { Metadata } from "next";
import Link from "next/link";
import { articleCategories, articles, readingMinutes } from "@/lib/articles";
import PublicShell from "@/components/public-shell";
export const metadata: Metadata = {
  title: "مقالات و راهنمای حمل‌ونقل",
  description:
    "راهنمای درخواست بار، مدارک راننده، بازرسی و پیگیری محموله در نقطه بار.",
  alternates: { canonical: "/articles" },
};
type Sort = "new" | "old" | "short";
const sorts: { id: Sort; label: string }[] = [
  { id: "new", label: "تازه‌ترین" },
  { id: "old", label: "قدیمی‌ترین" },
  { id: "short", label: "کوتاه‌ترین" },
];
function listHref(next: {
  q?: string;
  category?: string;
  sort?: Sort;
  page?: number;
}) {
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.category) params.set("category", next.category);
  if (next.sort && next.sort !== "new") params.set("sort", next.sort);
  if ((next.page || 1) > 1) params.set("page", String(next.page));
  const query = params.toString();
  return query ? "/articles?" + query : "/articles";
}
export default async function Articles({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    page?: string;
    category?: string;
    sort?: string;
  }>;
}) {
  const query = await searchParams,
    q = String(query.q || "").slice(0, 100),
    category = String(query.category || "").slice(0, 60),
    sort: Sort =
      query.sort === "old" || query.sort === "short" ? query.sort : "new",
    page = Math.max(1, Math.min(10000, Number(query.page) || 1));
  let data = null,
    categories: { name: string }[] = [],
    failed = false;
  try {
    data = await articles(page, q, category, sort);
  } catch {
    failed = true;
  }
  try {
    categories = (await articleCategories()) ?? [];
  } catch {
    categories = [];
  }
  if (!categories.length && data?.results.length) {
    categories = [...new Set(data.results.map((item) => item.category))].map(
      (name) => ({ name }),
    );
  }
  const featured =
    data && page === 1 && !q && !category && sort === "new"
      ? data.results[0]
      : null;
  const cards = featured ? data!.results.slice(1) : (data?.results ?? []);
  return (
    <PublicShell>
      <main id="main" className="content-page">
        <section className="content-hero">
          <span className="eyebrow">دانستن، بخشی از مسیر است</span>
          <h1>مقالات و راهنماها</h1>
          <p>
            نکته‌های کاربردی برای ثبت بار، همکاری راننده، بازرسی و پیگیری شفاف.
            فهرست از همان نوشته‌هایی می‌آید که در مرکز محتوا منتشر شده‌اند.
          </p>
        </section>
        <div className="library-tools">
          <form className="article-search" action="/articles">
            {category ? (
              <input type="hidden" name="category" value={category} />
            ) : null}
            {sort !== "new" ? (
              <input type="hidden" name="sort" value={sort} />
            ) : null}
            <label>
              جست‌وجوی مقاله
              <input
                type="search"
                name="q"
                defaultValue={q}
                maxLength={100}
                placeholder="مدارک، موقعیت، تحویل…"
              />
            </label>
            <button className="btn">جست‌وجو</button>
          </form>
          <nav className="library-cats" aria-label="دسته‌بندی مقالات">
            <Link
              href={listHref({ q, sort })}
              aria-current={!category ? "page" : undefined}
            >
              همه
            </Link>
            {categories.map((item) => (
              <Link
                key={item.name}
                href={listHref({ q, category: item.name, sort })}
                aria-current={category === item.name ? "page" : undefined}
              >
                {item.name}
              </Link>
            ))}
          </nav>
          <nav className="library-sorts" aria-label="ترتیب مقالات">
            {sorts.map((item) => (
              <Link
                key={item.id}
                href={listHref({ q, category, sort: item.id })}
                aria-current={sort === item.id ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        {failed ? (
          <section className="card info-card" role="alert">
            <h2>دریافت مقالات انجام نشد.</h2>
            <p>سرویس محتوا موقتاً در دسترس نیست؛ کمی بعد دوباره تلاش کنید.</p>
            <Link className="btn" href="/articles">
              تلاش مجدد
            </Link>
          </section>
        ) : (
          <>
            {featured ? (
              <article className="card guide-featured">
                <div>
                  <span className="eyebrow">تازه‌ترین · {featured.category}</span>
                  <h2>
                    <Link href={"/articles/" + featured.slug}>
                      {featured.title}
                    </Link>
                  </h2>
                  <p>{featured.summary}</p>
                  <div>
                    <time dateTime={featured.published_at}>
                      {new Date(featured.published_at).toLocaleDateString(
                        "fa-IR",
                      )}
                    </time>
                    <span>
                      {readingMinutes(featured.body).toLocaleString("fa-IR")}{" "}
                      دقیقه مطالعه
                    </span>
                  </div>
                  <Link className="text-link" href={"/articles/" + featured.slug}>
                    خواندن راهنما ←
                  </Link>
                </div>
              </article>
            ) : null}
            <div className="article-grid">
              {cards.map((a) => (
                <article className="card article-card" key={a.id}>
                  <span className="eyebrow">{a.category}</span>
                  <h2>
                    <Link href={"/articles/" + a.slug}>{a.title}</Link>
                  </h2>
                  <p>{a.summary}</p>
                  <div>
                    <time dateTime={a.published_at}>
                      {new Date(a.published_at).toLocaleDateString("fa-IR")}
                    </time>
                    <span>
                      {readingMinutes(a.body).toLocaleString("fa-IR")} دقیقه
                      مطالعه
                    </span>
                  </div>
                  <Link className="text-link" href={"/articles/" + a.slug}>
                    خواندن راهنما ←
                  </Link>
                </article>
              ))}
            </div>
            {!data?.results.length && (
              <section className="card info-card">
                <h2>مقاله‌ای پیدا نشد.</h2>
                <p>عبارت دیگری جست‌وجو کنید یا به صفحه نخست مقالات برگردید.</p>
                <Link href="/articles">همه مقالات</Link>
              </section>
            )}
            <nav className="pagination" aria-label="صفحه‌های مقالات">
              {page > 1 && (
                <Link
                  className="secondary-btn"
                  href={listHref({ q, category, sort, page: page - 1 })}
                >
                  صفحه قبل
                </Link>
              )}
              {data?.next && (
                <Link
                  className="secondary-btn"
                  href={listHref({ q, category, sort, page: page + 1 })}
                >
                  صفحه بعد
                </Link>
              )}
            </nav>
          </>
        )}
      </main>
    </PublicShell>
  );
}
