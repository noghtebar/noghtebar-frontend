import Link from "next/link";
import { servicePages } from "@/lib/seo";
export const metadata = {
  title: "خدمات حمل و لجستیک",
  description: "مدیریت حمل، همکاری راننده و بازرسی و پیگیری محموله در نقطه بار.",
  alternates: { canonical: "/services" },
};
export default function Services() {
  return (
    <main id="main" className="content-page">
      <section className="content-hero">
        <h1>خدمات نقطه بار</h1>
      </section>
      <div className="article-grid">
        {Object.entries(servicePages).map(([slug, page]) => (
          <article key={slug} className="card article-card">
            <h2>{page.title}</h2>
            <p>{page.description}</p>
            <Link className="text-link" href={"/services/" + slug}>
              جزئیات خدمت ←
            </Link>
          </article>
        ))}
      </div>
    </main>
  );
}
