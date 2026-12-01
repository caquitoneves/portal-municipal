import type { SitePayload } from "@portal/contracts";

type Content = {
  content?: readonly Content[];
  marks?: readonly { type: string; attrs?: { href: string } }[];
};

function* contentLinks(node: Content): Generator<string> {
  for (const mark of node.marks ?? []) {
    if (mark.type === "link" && mark.attrs) yield mark.attrs.href;
  }
  for (const child of node.content ?? []) yield* contentLinks(child);
}

const editorialSections = { page: "paginas", news: "noticias" };
const origin = "https://portal.invalid";

/** Confere destinos editoriais locais contra a publicação do órgão, sem iniciar requisições. */
export function brokenEditorialLinks(
  entries: readonly { slug: string; published: SitePayload | null }[],
) {
  const paths = new Set<string>();
  const sources: { source: string; links: Iterable<string> }[] = [];
  for (const { slug, published } of entries) {
    if (published?.kind === "page" || published?.kind === "news") {
      const source = "/" + editorialSections[published.kind] + "/" + slug;
      paths.add(source);
      sources.push({ source, links: contentLinks(published.body) });
    } else if (published?.kind === "menu") {
      sources.push({
        source: "Menu " + published.title,
        links: published.links.map((link) => link.href),
      });
    }
  }

  return sources.flatMap(({ source, links }) => {
    const broken = new Set<string>();
    for (const href of links) {
      if (!href.startsWith("/") || href.startsWith("//")) continue;
      const url = new URL(href, origin);
      let path = url.pathname;
      try {
        path = decodeURI(path);
      } catch {
        // Um escape inválido mantém o caminho sem destino canônico.
      }
      const target = path.replace(/\/$/, "");
      if (url.origin === origin && /^\/(paginas|noticias)\/.+/.test(target) && !paths.has(target)) {
        broken.add(target);
      }
    }
    return [...broken].map((target) => ({ source, target }));
  });
}
