import type { ReactNode } from "react";
import type { PublicSiteEntry, SitePayload } from "@portal/contracts";

type Document = Extract<SitePayload, { kind: "page" }>["body"];
type Paragraph = Extract<Document["content"][number], { type: "paragraph" }>;

export function entryHref(entry: PublicSiteEntry) {
  return (entry.payload.kind === "news" ? "/noticias/" : "/paginas/") + entry.slug;
}

export const isNews = (
  entry: PublicSiteEntry,
): entry is PublicSiteEntry & {
  payload: Extract<SitePayload, { kind: "news" }>;
} => entry.payload.kind === "news";

export function synopsis(document: Document) {
  const text =
    document.content
      .find((block): block is Paragraph => block.type === "paragraph" && !!block.content?.length)
      ?.content?.map((part) => part.text)
      .join("") ?? "";
  return text.length > 155 ? text.slice(0, 152).trimEnd() + "…" : text;
}

export function documentText(document: Document): string {
  return document.content
    .flatMap((block) => {
      if (block.type === "table")
        return block.content.flatMap((row) =>
          row.content.flatMap((cell) =>
            cell.content.flatMap((p) => p.content?.map((part) => part.text) ?? []),
          ),
        );
      if (block.type === "bulletList" || block.type === "orderedList")
        return block.content.flatMap((item) =>
          item.content.flatMap((p) => p.content?.map((part) => part.text) ?? []),
        );
      if (block.type === "paragraph" || block.type === "heading")
        return block.content?.map((part) => part.text) ?? [];
      return [];
    })
    .join(" ");
}

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Fortaleza",
  day: "numeric",
  month: "long",
  year: "numeric",
});
export function PublishedDate({ date }: { date: string }) {
  return <time dateTime={date}>{dateFormat.format(new Date(date))}</time>;
}

function renderText(content: Paragraph["content"]) {
  return content?.map((part, index) => {
    let rendered: ReactNode = part.text;
    for (const mark of part.marks ?? []) {
      if (mark.type === "bold") rendered = <strong>{rendered}</strong>;
      if (mark.type === "italic") rendered = <em>{rendered}</em>;
      if (mark.type === "link") rendered = <a href={mark.attrs.href}>{rendered}</a>;
    }
    return <span key={index}>{rendered}</span>;
  });
}

export function DocumentBody({ document }: { document: Document }) {
  return (
    <div className="document-body">
      {document.content.map((block, index) => {
        if (block.type === "paragraph") return <p key={index}>{renderText(block.content)}</p>;
        if (block.type === "heading") {
          const Heading = (["h2", "h3", "h4", "h5", "h6"] as const)[block.attrs.level - 2] ?? "h2";
          return <Heading key={index}>{renderText(block.content)}</Heading>;
        }
        if (block.type === "table") {
          const [heading, ...rows] = block.content;
          return (
            <div className="table-scroll" key={index}>
              <table>
                <thead>
                  <tr>
                    {heading!.content.map((cell, i) => (
                      <th key={i} scope="col">
                        {cell.content.map((p, j) => (
                          <p key={j}>{renderText(p.content)}</p>
                        ))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      {row.content.map((cell, j) => (
                        <td key={j}>
                          {cell.content.map((p, k) => (
                            <p key={k}>{renderText(p.content)}</p>
                          ))}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        const List = block.type === "bulletList" ? "ul" : "ol";
        return (
          <List key={index}>
            {block.content.map((item, i) => (
              <li key={i}>
                {item.content.map((p, j) => (
                  <p key={j}>{renderText(p.content)}</p>
                ))}
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

export function NewsCards({
  entries,
  heading = "h3",
}: {
  entries: PublicSiteEntry[];
  heading?: "h2" | "h3";
}) {
  const Heading = heading;
  const news = entries.filter(isNews);
  if (news.length === 0) return <p className="empty-state">Nenhuma notícia publicada.</p>;
  return (
    <div className="news-grid">
      {news.map((entry) => (
        <article className="news-card" key={entry.id}>
          {entry.payload.image && (
            <img
              className="card-photo"
              src={"/api/media/" + entry.payload.image.assetId}
              alt={entry.payload.image.alt}
              loading="lazy"
            />
          )}
          <div className="card-body">
            <p className="card-meta">
              <PublishedDate date={entry.publishedAt} />
              {entry.payload.category ? " · " + entry.payload.category : ""}
            </p>
            <Heading>
              <a href={entryHref(entry)}>{entry.payload.title}</a>
            </Heading>
            <p>{synopsis(entry.payload.body)}</p>
          </div>
        </article>
      ))}
    </div>
  );
}
