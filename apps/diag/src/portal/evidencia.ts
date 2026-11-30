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
    /** Destino sem erro confirmado (sem resposta ou código incerto): não serve de prova na captura. */
    incerto?: boolean;
  }[];
  /** Só na evidência "plataforma": fornecedores reconhecidos, para a linha "Fornecedores: ...". */
  fornecedores?: { nome: string; papel?: string }[];
  /** Captura de tela da prova (caminho relativo à pasta de saída), nos achados "não atende" e "parcial". */
  captura?: string;
  /** Por que não há captura (ex.: o link é um PDF). */
  semCaptura?: string;
  /**
   * Nos "não atende" por período ou exercício ausente: o que falta, para
   * procurar nas outras seções (`secao-errada.ts`).
   */
  ausente?: {
    categoria: "ldo" | "loa" | "ppa" | "rreo" | "rgf";
    ano: number;
    tipo?: "bimestre" | "quadrimestre" | "semestre";
    periodo?: number;
  };
}
