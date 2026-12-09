import { canSimulateRadarItem } from "@portal/contracts";
import type { adminApi } from "../../lib/api.ts";
import { radarRisks } from "../radar/riscos.ts";

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const plural = (n: number, um: string, varios: string) => n + " " + (n === 1 ? um : varios);

/** Hoje em Brasília (aaaa-mm-dd), para comparar com os prazos do Protocolo. */
function hoje() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export type Resumo = { numero: string; rotulo: string; detalhe: string; atencao?: boolean };

type Dados<F extends (...args: never[]) => Promise<unknown>> = Awaited<ReturnType<F>>;

export function resumoRadar({ current, brokenLinks }: Dados<typeof adminApi.radar>): Resumo {
  const pendencias = current.items.filter(canSimulateRadarItem).length;
  const riscos = radarRisks(current, brokenLinks).total;
  return {
    numero: current.score === null ? "—" : decimal.format(current.score) + "%",
    rotulo: "nota estimada",
    detalhe:
      plural(pendencias, "pendência", "pendências") +
      " · " +
      plural(riscos, "risco em 30 dias", "riscos em 30 dias"),
    atencao: riscos > 0,
  };
}

export function resumoTransparencia(lista: Dados<typeof adminApi.transparencyLoads>): Resumo {
  const aguardando = lista.filter((carga) => carga.status === "staged").length;
  const ultima = lista
    .filter((carga) => carga.status === "published")
    .flatMap((carga) => carga.scopes.map((s) => s.period))
    .sort()
    .at(-1);
  return {
    numero: String(aguardando),
    rotulo: aguardando === 1 ? "carga a publicar" : "cargas a publicar",
    detalhe: ultima
      ? "Última competência publicada: " + ultima.slice(4) + "/" + ultima.slice(0, 4)
      : "Nenhuma carga publicada",
    atencao: aguardando > 0,
  };
}

export function resumoDiario({ acts, pending, published }: Dados<typeof adminApi.gazette>): Resumo {
  const emAprovacao = acts.filter((ato) => ato.state === "submitted").length;
  const prontas = acts.filter((ato) => ato.state === "approved" && !ato.used).length;
  const ultima = published[0];
  return {
    numero: String(emAprovacao),
    rotulo: emAprovacao === 1 ? "matéria a aprovar" : "matérias a aprovar",
    detalhe: pending
      ? "Edição " + pending.number + "/" + pending.year + " em fechamento"
      : plural(prontas, "matéria pronta", "matérias prontas") +
        " · " +
        (ultima
          ? "última edição " + ultima.number + "/" + ultima.year
          : "nenhuma edição publicada"),
    atencao: emAprovacao > 0,
  };
}

export function resumoProtocolo(
  { requests }: Dados<typeof adminApi.protocolInbox>,
  data = hoje(),
): Resumo {
  const abertos = requests.filter((pedido) => pedido.status !== "granted");
  const vencidos = abertos.filter((pedido) => pedido.due < data).length;
  return {
    numero: String(abertos.length),
    rotulo: abertos.length === 1 ? "pedido em aberto" : "pedidos em aberto",
    detalhe: vencidos ? vencidos + " com prazo vencido" : "Nenhum com prazo vencido",
    atencao: vencidos > 0,
  };
}

export function resumoLicitacoes({ processes }: Dados<typeof adminApi.procurements>): Resumo {
  const preparo = processes.filter((p) => p.status === "draft" || p.status === "validated");
  const erros = processes.filter((p) => p.status === "error").length;
  return {
    numero: String(preparo.length),
    rotulo: preparo.length === 1 ? "processo em preparo" : "processos em preparo",
    detalhe: erros
      ? plural(erros, "envio com falha", "envios com falha")
      : plural(processes.length, "processo cadastrado", "processos cadastrados"),
    atencao: erros > 0,
  };
}
