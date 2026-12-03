"use client";
import { toAsciiDigits } from "@/lib/digits";
import { LocalizedInput } from "@/components/input-normalizer";
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  Clock,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";

export type LibraryPost = {
  slug: string;
  title: string;
  summary: string;
  category: string;
  publishedAt: string;
  minutes: number;
};
type SortId = "new" | "old" | "short";
const sorts: { id: SortId; label: string }[] = [
  { id: "new", label: "تازه‌ترین" },
  { id: "old", label: "قدیمی‌ترین" },
  { id: "short", label: "کوتاه‌ترین" },
];

function norm(value: string) {
  return toAsciiDigits(value)
    .replace(/[\u200c\u200d]/g, " ")
    .replace(/[يﻯ]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإآ]/g, "ا")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function coverPosition(slug: string) {
  let n = 0;
  for (const char of slug) n += char.charCodeAt(0);
  return ["18% center", "50% center", "78% center", "40% 30%"][n % 4];
}

function when(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("fa-IR");
}

export default function ArticleLibrary({
  posts,
  failed,
  initialQuery = "",
}: {
  posts: LibraryPost[];
  failed: boolean;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<SortId>("new");
  const [sheet, setSheet] = useState(false);
  const categories = useMemo(() => {
    const names = new Set(posts.map((post) => post.category).filter(Boolean));
    return [...names];
  }, [posts]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const post of posts) {
      map.set(post.category, (map.get(post.category) ?? 0) + 1);
    }
    return map;
  }, [posts]);
  const visible = useMemo(() => {
    const needle = norm(query);
    const list = posts.filter((post) => {
      if (category !== "all" && post.category !== category) return false;
      if (!needle) return true;
      return norm(`${post.title} ${post.summary} ${post.category}`).includes(
        needle,
      );
    });
    return list.sort((a, b) => {
      if (sort === "short") return a.minutes - b.minutes;
      if (sort === "old") return a.publishedAt < b.publishedAt ? -1 : 1;
      return a.publishedAt < b.publishedAt ? 1 : -1;
    });
  }, [posts, query, category, sort]);
  const featured =
    category === "all" && !query.trim() ? (visible[0] ?? null) : null;
  const cards = featured
    ? visible.filter((post) => post.slug !== featured.slug)
    : visible;
  const filtersActive =
    (category === "all" ? 0 : 1) + (query.trim() ? 1 : 0) + (sort === "new" ? 0 : 1);
  const sortLabel = sorts.find((item) => item.id === sort)?.label ?? "تازه‌ترین";

  function resetAll() {
    setQuery("");
    setCategory("all");
    setSort("new");
  }

  const filters = (
    <>
      <div className="library-group">
        <h2>دسته‌بندی</h2>
        <button
          type="button"
          className="library-cat"
          aria-pressed={category === "all"}
          onClick={() => setCategory("all")}
        >
          <i />
          <span>همه</span>
          <b>{posts.length.toLocaleString("fa-IR")}</b>
        </button>
        {categories.map((name) => (
          <button
            key={name}
            type="button"
            className="library-cat"
            aria-pressed={category === name}
            onClick={() => setCategory(name)}
          >
            <i />
            <span>{name}</span>
            <b>{(counts.get(name) ?? 0).toLocaleString("fa-IR")}</b>
          </button>
        ))}
      </div>
      <div className="library-group">
        <h2>مرتب‌سازی</h2>
        <div className="library-seg" role="group" aria-label="ترتیب نمایش">
          {sorts.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={sort === item.id}
              onClick={() => setSort(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <div className="article-stage">
      <div className="library">
        <div className="library-side">
          <aside className="library-aside" aria-label="جستجو و فیلترها">
            <div className="library-brand">
              <h1>مقالات</h1>
              <BookOpen size={28} strokeWidth={1.5} aria-hidden="true" />
            </div>
            <SearchField value={query} onChange={setQuery} />
            {filtersActive > 0 ? (
              <div className="library-chips">
                {category !== "all" ? (
                  <span>
                    {category}
                    <button
                      type="button"
                      aria-label="حذف دسته"
                      onClick={() => setCategory("all")}
                    >
                      <X size={10} />
                    </button>
                  </span>
                ) : null}
                {query.trim() ? (
                  <span>
                    «{query.trim()}»
                    <button
                      type="button"
                      aria-label="حذف جستجو"
                      onClick={() => setQuery("")}
                    >
                      <X size={10} />
                    </button>
                  </span>
                ) : null}
                {sort !== "new" ? (
                  <span>
                    {sortLabel}
                    <button
                      type="button"
                      aria-label="بازگشت به تازه‌ترین"
                      onClick={() => setSort("new")}
                    >
                      <X size={10} />
                    </button>
                  </span>
                ) : null}
              </div>
            ) : null}
            {filters}
            <button
              type="button"
              className="library-reset"
              onClick={resetAll}
              disabled={filtersActive === 0}
            >
              پاک کردن فیلترها
            </button>
          </aside>
        </div>
        <div className="library-main">
          <div className="library-mbar">
            <div className="library-mbar-in">
              <SearchField value={query} onChange={setQuery} />
              <button
                type="button"
                className={filtersActive ? "library-fbtn is-on" : "library-fbtn"}
                aria-expanded={sheet}
                onClick={() => setSheet(true)}
              >
                <SlidersHorizontal size={18} />
                <span className="sr-only">فیلترها</span>
                {filtersActive > 0 ? (
                  <span className="library-bubble">
                    {filtersActive.toLocaleString("fa-IR")}
                  </span>
                ) : null}
              </button>
            </div>
          </div>
          <div className="library-stage">
            {failed ? (
              <div className="library-empty" role="alert">
                <b>مقالات هنوز نرسیده‌اند</b>
                <p>
                  فهرست از مرکز محتوا خوانده می‌شود. سرویس محتوا روی این سیستم
                  روشن نیست، برای همین نوشته‌ای نمایش داده نمی‌شود.
                </p>
                <Link className="library-reset" href="/articles">
                  تلاش مجدد
                </Link>
              </div>
            ) : null}
            {!failed && visible.length === 0 ? (
              <div className="library-empty">
                <b>چیزی پیدا نشد</b>
                <p>با این عبارت یا فیلتر نوشته‌ای منتشر نشده است.</p>
                <button type="button" className="library-reset" onClick={resetAll}>
                  پاک کردن فیلترها
                </button>
              </div>
            ) : null}
            {featured ? <Featured post={featured} /> : null}
            {cards.length > 0 ? (
              <div className="library-grid">
                {cards.map((post, index) => (
                  <div key={post.slug} style={{ "--i": index } as CSSProperties}>
                    <PostCard post={post} />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {sheet ? (
        <div className="library-sheet">
          <button
            type="button"
            className="library-sheet-bd"
            aria-label="بستن فیلترها"
            onClick={() => setSheet(false)}
          />
          <div
            className="library-sheet-panel"
            role="dialog"
            aria-modal="true"
            aria-label="فیلترها"
          >
            <div className="library-grab" />
            <div className="library-sheet-head">
              <b>فیلترها</b>
              <button type="button" aria-label="بستن" onClick={() => setSheet(false)}>
                <X size={14} />
              </button>
            </div>
            <div className="library-sheet-body">{filters}</div>
            <div className="library-sheet-foot">
              <button type="button" className="library-reset" onClick={resetAll}>
                پاک کردن
              </button>
              <button type="button" className="library-apply" onClick={() => setSheet(false)}>
                نمایش {visible.length.toLocaleString("fa-IR")} نوشته
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SearchField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={value ? "library-search has-value" : "library-search"}>
      <Search size={16} aria-hidden="true" />
      <span className="sr-only">جستجو در نوشته‌ها</span>
      <LocalizedInput
        type="search"
        value={value}
        placeholder="جستجو در عنوان و موضوع…"
        aria-label="جستجو در نوشته‌ها"
        autoComplete="off"
        onValueChange={(inputValue) => onChange(inputValue)}
      />
      {value ? (
        <button type="button" aria-label="پاک کردن جستجو" onClick={() => onChange("")}>
          <X size={12} />
        </button>
      ) : null}
    </label>
  );
}

function Featured({ post }: { post: LibraryPost }) {
  return (
    <Link className="blog-featured" href={"/articles/" + post.slug}>
      <div className="blog-featured-body">
        <span className="eyebrow">مطلب ویژه · {post.category}</span>
        <h2>{post.title}</h2>
        {post.summary ? <p>{post.summary}</p> : null}
        <Meta post={post} />
      </div>
      <div
        className="blog-featured-thumb"
        style={{
          backgroundImage: "url(/alamut-road.jpg)",
          backgroundPosition: coverPosition(post.slug),
        }}
      />
    </Link>
  );
}

function PostCard({ post }: { post: LibraryPost }) {
  return (
    <article className="post-card">
      <Link href={"/articles/" + post.slug}>
        <div className="post-card-copy">
          <span className="post-card-badge">
            <BookOpen size={13} aria-hidden="true" />
            {post.category}
          </span>
          <h2>{post.title}</h2>
          <p>{post.summary}</p>
          <div className="post-card-foot">
            <span className="post-card-more">
              <ChevronLeft size={14} aria-hidden="true" />
              مطالعه بیشتر
            </span>
            <Meta post={post} />
          </div>
        </div>
        <div className="post-card-visual">
          <img
            src="/alamut-road.jpg"
            alt=""
            style={{ objectPosition: coverPosition(post.slug) }}
          />
        </div>
        <span className="post-card-go" aria-hidden="true">
          <ChevronLeft size={16} />
        </span>
      </Link>
    </article>
  );
}

function Meta({ post }: { post: LibraryPost }) {
  return (
    <div className="post-card-meta">
      <span>
        <Clock size={13} aria-hidden="true" />
        {post.minutes.toLocaleString("fa-IR")} دقیقه مطالعه
      </span>
      {post.publishedAt ? (
        <span>
          <Calendar size={13} aria-hidden="true" />
          <time dateTime={post.publishedAt}>{when(post.publishedAt)}</time>
        </span>
      ) : null}
    </div>
  );
}
