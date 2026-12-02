import type { JournalArticle } from "@/lib/articles";

const pageSize = 3;
const digits = "۰۱۲۳۴۵۶۷۸۹";

function faNum(value: number) {
  return String(value).replace(/\d/g, (digit) => digits[Number(digit)]);
}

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
                {faNum(item.minutes)} دقیقه
              </i>
            </b>
          </span>
        </a>
      ))}
    </div>
  ));
}
