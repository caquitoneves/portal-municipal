export interface LinkEncontrado {
  href: string;
  texto: string;
}

function limparTexto(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extrai os links `<a href="...">texto</a>` de um HTML ja renderizado
 * (`page.content()` do Playwright, depois do JavaScript rodar). Regex, nao
 * um parser de DOM de verdade -- o suficiente para achar links de menu, que
 * e tudo que as heuristicas desta etapa precisam.
 */
export function extrairLinks(html: string): LinkEncontrado[] {
  const links: LinkEncontrado[] = [];
  const regexAncora = /<a\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let resultado: RegExpExecArray | null;
  while ((resultado = regexAncora.exec(html)) !== null) {
    const href = resultado[1]!.trim();
    const texto = limparTexto(resultado[2]!);
    if (href === "" || href.startsWith("javascript:") || href.startsWith("#")) {
      continue;
    }
    links.push({ href, texto });
  }

  return links;
}

/** Resolve um href relativo contra a URL base do portal. Descarta hrefs invalidos. */
export function resolverUrl(href: string, urlBase: string): string | null {
  try {
    return new URL(href, urlBase).toString();
  } catch {
    return null;
  }
}
