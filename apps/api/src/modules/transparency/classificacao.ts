/**
 * Classificações nacionais usadas para descrever códigos da remessa.
 *
 * - Funções: Portaria MOG nº 42/1999, Anexo (funções 01 a 28).
 * - Categoria econômica e grupo de natureza da despesa: Portaria Interministerial
 *   STN/SOF nº 163/2001, Anexo II (1º e 2º dígitos da natureza da despesa).
 *
 * - Subfunções usadas na série D1: Manual de Demonstrativos Fiscais da STN,
 *   15ª edição, pp. 205–206, tabela da Portaria MOG 42/1999 e Portaria SOF/MPO 169/2024.
 */
const funcoes: Record<string, string> = {
  "01": "Legislativa",
  "02": "Judiciária",
  "03": "Essencial à Justiça",
  "04": "Administração",
  "05": "Defesa Nacional",
  "06": "Segurança Pública",
  "07": "Relações Exteriores",
  "08": "Assistência Social",
  "09": "Previdência Social",
  "10": "Saúde",
  "11": "Trabalho",
  "12": "Educação",
  "13": "Cultura",
  "14": "Direitos da Cidadania",
  "15": "Urbanismo",
  "16": "Habitação",
  "17": "Saneamento",
  "18": "Gestão Ambiental",
  "19": "Ciência e Tecnologia",
  "20": "Agricultura",
  "21": "Organização Agrária",
  "22": "Indústria",
  "23": "Comércio e Serviços",
  "24": "Comunicações",
  "25": "Energia",
  "26": "Transporte",
  "27": "Desporto e Lazer",
  "28": "Encargos Especiais",
};

const subfuncoes: Record<string, string> = {
  "122": "Administração Geral",
  "301": "Atenção Básica",
  "361": "Ensino Fundamental",
  "365": "Educação Infantil",
};

const categorias: Record<string, string> = {
  "3": "Despesas Correntes",
  "4": "Despesas de Capital",
};

const grupos: Record<string, string> = {
  "1": "Pessoal e Encargos Sociais",
  "2": "Juros e Encargos da Dívida",
  "3": "Outras Despesas Correntes",
  "4": "Investimentos",
  "5": "Inversões Financeiras",
  "6": "Amortização da Dívida",
};

export const descricaoFuncao = (codigo: string) => funcoes[codigo] ?? null;
export const descricaoSubfuncao = (codigo: string) => subfuncoes[codigo] ?? null;
export const descricaoCategoria = (codigo: string) => categorias[codigo] ?? null;
export const descricaoGrupo = (codigo: string) => grupos[codigo] ?? null;
