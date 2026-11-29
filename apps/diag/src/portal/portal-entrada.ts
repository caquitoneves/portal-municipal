function baseGovernamental(hostname: string): string {
  return hostname.split(".").slice(-4).join(".");
}

/**
 * Entre os links de "transparencia" achados na homepage, filtra os que
 * provavelmente sao outra pagina do MESMO orgao (mesma zona .gov.br, ex.:
 * "transparencia.piata.ba.gov.br" a partir de "www.piata.ba.gov.br"),
 * descartando fornecedores externos (Fator Sistemas, IPM, Radar da
 * Transparencia...) que so por acaso tem "transparencia" no texto ou na
 * URL. Achado real: em Aiquara, o primeiro link de "transparencia" achado
 * por ordem de descoberta era uma consulta de receitas num fornecedor
 * externo, nao uma pagina do portal do municipio.
 *
 * Nao escolhe pelo texto do link (ex.: "Portal da Transparencia") porque
 * nem todo municipio rotula assim -- so pela zona do dominio, que e um
 * sinal generico e nao especifico de nenhuma prefeitura.
 */
export function candidatosEntradaPortal(linksTransparencia: string[], urlAtual: string): string[] {
  let hostAtual: string;
  try {
    hostAtual = new URL(urlAtual).hostname;
  } catch {
    return [];
  }
  const baseAtual = baseGovernamental(hostAtual);

  const vistos = new Set<string>();
  const candidatos: string[] = [];

  for (const url of linksTransparencia) {
    if (url === urlAtual || vistos.has(url)) continue;
    let host: string;
    try {
      host = new URL(url).hostname;
    } catch {
      continue;
    }
    if (baseGovernamental(host) === baseAtual) {
      vistos.add(url);
      candidatos.push(url);
    }
  }

  return candidatos;
}
