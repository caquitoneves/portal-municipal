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
}
