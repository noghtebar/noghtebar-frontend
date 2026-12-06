import { toPersianDigits } from "@/lib/digits";
import type { JournalArticle } from "@/lib/articles";

const pageSize = 3;


export default function JournalSlides({
  articles,
}: {
  articles: JournalArticle[];
}) {
  const pages: JournalArticle[][] = [];
  for (let index = 0; index < articles.length; index += pageSize) {
    pages.push(articles.slice(index, index + pageSize));
  }
  return pages.map((page, index) => (
    <div className="journal-deck" key={index}>
      {page.map((item) => (
        <a
          className="journal-slide"
          href={"/articles/" + item.slug}
          key={item.slug}
        >
          <img src="/alamut-road.jpg" alt="" />
          <span>
            <small>{item.category}</small>
            <strong>{item.title}</strong>
            <em>{item.summary}</em>
            <b>
              مطالعه بیشتر
              <i>
                {item.publishedLabel}
                {" · "}
                {toPersianDigits(item.minutes)} دقیقه
              </i>
            </b>
          </span>
        </a>
      ))}
    </div>
  ));
}
