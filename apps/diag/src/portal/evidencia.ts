export type ResultadoVerificacao = "atende" | "parcial" | "nao_atende" | "nao_verificado";

export interface Evidencia {
  item: string;
  resultado: ResultadoVerificacao;
  url: string;
  coletadoEm: string;
  trecho: string;
  atalhos?: {
    categoria: string;
    rotulo: string;
    origem: string;
    destino: string;
    destinoFinal?: string;
  }[];
  /** Só na evidência "plataforma": fornecedores reconhecidos, para a linha "Fornecedores: ...". */
  fornecedores?: { nome: string; papel?: string }[];
  /** Captura de tela da prova (caminho relativo à pasta de saída), nos achados "não atende" e "parcial". */
  captura?: string;
  /** Por que não há captura (ex.: o link é um PDF). */
  semCaptura?: string;
}
