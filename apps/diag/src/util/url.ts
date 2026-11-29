/**
 * Normaliza a URL de um portal vinda da coluna `site` do CSV do PNTP:
 * adiciona o esquema "https://" quando faltar e passa esquema e host para
 * minusculas (ex.: "WWW.PIATA.BA.GOV.BR" -> "https://www.piata.ba.gov.br").
 */
export function normalizarUrlPortal(bruto: string): string {
  const texto = bruto.trim();
  if (texto === "") {
    throw new Error("URL do portal vazia");
  }

  const comEsquema = /^https?:\/\//i.test(texto) ? texto : `https://${texto}`;
  const url = new URL(comEsquema);

  const posHost = comEsquema.indexOf("://") + 3;
  const temCaminho = comEsquema.slice(posHost).includes("/");

  return temCaminho ? url.toString() : `${url.protocol}//${url.host}`;
}
