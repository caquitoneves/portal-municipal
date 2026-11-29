export type ResultadoVerificacao = "atende" | "parcial" | "nao_atende" | "nao_verificado";

export interface Evidencia {
  item: string;
  resultado: ResultadoVerificacao;
  url: string;
  coletadoEm: string;
  trecho: string;
}
