import type { ReactNode } from "react";
import { Icone } from "./icone.tsx";
import type { PublicSiteEntry, SitePayload } from "@portal/contracts";

type Document = Extract<SitePayload, { kind: "page" }>["body"];
type Paragraph = Extract<Document["content"][number], { type: "paragraph" }>;

const entryPaths = {
  page: "/paginas/",
  news: "/noticias/",
  service: "/servicos/",
  "org-unit": "/estrutura-organizacional/",
  menu: "/",
} satisfies Record<SitePayload["kind"], string>;

export function entryHref({ payload, slug }: PublicSiteEntry) {
  return contentHref(payload.kind, slug);
}

export function contentHref(kind: SitePayload["kind"], slug: string) {
  return entryPaths[kind] + slug;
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
    <div className="conteudo-texto">
      {document.content.map((block, index) => {
        if (block.type === "paragraph") return <p key={index}>{renderText(block.content)}</p>;
        if (block.type === "heading") {
          const Heading = (["h2", "h3", "h4", "h5", "h6"] as const)[block.attrs.level - 2] ?? "h2";
          return <Heading key={index}>{renderText(block.content)}</Heading>;
        }
        if (block.type === "table") {
          const [heading, ...rows] = block.content;
          return (
            <div className="tabela" key={index}>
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

/** Fotos de exemplo da demonstração (CC0, créditos em public/fotos/CREDITOS.txt). */
const fotosDemo = ["/fotos/escola.avif", "/fotos/saude.avif", "/fotos/calcamento.avif"];

export function fotoDaNoticia(entry: PublicSiteEntry, indice: number, demo: boolean) {
  if (isNews(entry) && entry.payload.image)
    return { src: "/api/media/" + entry.payload.image.assetId, alt: entry.payload.image.alt };
  return demo ? { src: fotosDemo[indice % fotosDemo.length]!, alt: "" } : null;
}

/**
 * Notícias em xadrez (V8): foto e texto alternados; no celular, foto em cima e
 * texto embaixo. Foto nas cores do órgão (duotone por filtro SVG, sem JS);
 * notícia sem foto vira bloco no tom escuro com o ícone grande.
 */
export function NewsDates({
  entry,
  showLabel = false,
}: {
  entry: PublicSiteEntry;
  showLabel?: boolean;
}) {
  return (
    <>
      {(showLabel || entry.originalPublishedAt) && "Publicado em "}
      <PublishedDate date={entry.originalPublishedAt ?? entry.publishedAt} />
      {entry.originalPublishedAt && (
        <small className="news-imported">
          Migrado em <PublishedDate date={entry.publishedAt} />
        </small>
      )}
    </>
  );
}

export function Xadrez({
  entries,
  demo,
  heading = "h3",
  inicio = 0,
}: {
  entries: PublicSiteEntry[];
  demo: boolean;
  heading?: "h2" | "h3";
  inicio?: number;
}) {
  const Heading = heading;
  const noticias = entries.filter(isNews);
  if (noticias.length === 0) return <p className="vazio">Nenhuma notícia publicada.</p>;
  return (
    <ul className="xadrez">
      {noticias.map((entry, i) => {
        const foto = fotoDaNoticia(entry, inicio + i, demo);
        return (
          <li key={entry.id}>
            {foto ? (
              <div className="foto duotone">
                <img
                  src={foto.src}
                  alt={foto.alt}
                  width={640}
                  height={360}
                  loading="lazy"
                  decoding="async"
                />
              </div>
            ) : (
              <div className="foto sem-foto">
                <Icone nome="megaphone" />
              </div>
            )}
            <div className="texto">
              <p className="meta">
                {entry.payload.category && <strong>{entry.payload.category}</strong>}
                <NewsDates entry={entry} />
              </p>
              <Heading>
                <a href={entryHref(entry)}>{entry.payload.title}</a>
              </Heading>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
