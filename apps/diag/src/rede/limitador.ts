/**
 * Uma requisicao por vez por dominio, com intervalo minimo entre elas
 * (CLAUDE.md regra 8). Dominios diferentes podem rodar em paralelo; dentro
 * do mesmo dominio, cada tarefa espera a anterior terminar e, depois disso,
 * espera o que falta do intervalo minimo.
 */
export class LimitadorPorDominio {
  private readonly intervaloMinimoMs: number;
  private readonly filaPorHost = new Map<string, Promise<unknown>>();
  private readonly ultimaExecucaoPorHost = new Map<string, number>();

  constructor(intervaloMinimoMs = 1000) {
    this.intervaloMinimoMs = intervaloMinimoMs;
  }

  async executar<T>(url: string, tarefa: () => Promise<T>): Promise<T> {
    const host = new URL(url).hostname;
    const anterior = this.filaPorHost.get(host) ?? Promise.resolve();

    const atual = anterior
      .catch(() => undefined)
      .then(async () => {
        const ultima = this.ultimaExecucaoPorHost.get(host);
        if (ultima !== undefined) {
          const espera = this.intervaloMinimoMs - (Date.now() - ultima);
          if (espera > 0) {
            await new Promise((resolve) => setTimeout(resolve, espera));
          }
        }
        try {
          return await tarefa();
        } finally {
          this.ultimaExecucaoPorHost.set(host, Date.now());
        }
      });

    this.filaPorHost.set(host, atual);
    return atual as Promise<T>;
  }
}
