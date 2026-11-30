/**
 * Contagem que o DataTables mostra sob a tabela: "Mostrando de 1 até 15 de 106
 * registros" (Macajuba) ou "Mostrando 1 a 10 de 37 registros". Quando o
 * último registro mostrado é menor que o total, a tabela está paginada e só
 * parte dos registros está na página (erro real da 2ª rodada do lote de
 * 30/11/2026: a série histórica de Macajuba saiu com 2024 em 0/6, e 2024 estava
 * nas páginas seguintes).
 */
const REGEX_CONTAGEM =
  /mostrando\s+(?:de\s+)?([\d.]+)\s+(?:até|ate|a)\s+([\d.]+)\s+de\s+([\d.]+)\s+registros/gi;

function numero(texto: string): number {
  return Number(texto.replace(/\./g, ""));
}

/** Tabelas da página que mostram menos registros que o total ("15 de 106 registros"). */
export function tabelasIncompletas(html: string): string[] {
  const texto = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const incompletas: string[] = [];
  for (const m of texto.matchAll(REGEX_CONTAGEM)) {
    const ate = numero(m[2]!);
    const total = numero(m[3]!);
    if (total > 0 && ate < total) {
      incompletas.push(`${ate} de ${total} registros`);
    }
  }
  return incompletas;
}
