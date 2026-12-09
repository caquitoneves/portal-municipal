import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  canSimulateRadarItem,
  estimatedRadarScore,
  radarEffort,
  type AdminMembership,
  type RadarEvidence,
  type RadarItem,
  type RadarReport,
} from "@portal/contracts";
import { ModuleHeader, ModuleLoading } from "../module-header.tsx";
import { adminApi, errorMessage } from "../../lib/api.ts";
import { RadarRisks } from "./risks.tsx";

const levels = { automatic: "Automático", assisted: "Assistido", documental: "Documental" };
const states = {
  passed: "Atendido no recorte",
  failed: "Pendente",
  review: "Pendente de conferência",
  missing: "Sem evidência suficiente",
  outside: "Fora do contrato",
};
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const percent = (score: number | null) =>
  score === null ? "Sem nota" : decimal.format(score) + "%";
const date = (value: string) => value.split("-").reverse().join("/");
const references = [
  ["Prata", 75],
  ["Ouro", 85],
  ["Diamante", 95],
] as const;
const thresholdsSource =
  "https://radardatransparencia.atricon.org.br/pdf/Cartilha-PNTP-2026.pdf#page=42";
const points = (from: number, to: number) => Math.round((to - from) * 10) / 10;
const time = (minutes: number) =>
  minutes < 60
    ? minutes + " min"
    : Math.floor(minutes / 60) + " h" + (minutes % 60 ? " " + (minutes % 60) + " min" : "");
const month = (value: string) => value.slice(5) + "/" + value.slice(0, 4);
const when = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Bahia",
});

async function evidenceFrom(data: FormData): Promise<RadarEvidence> {
  const link = String(data.get("link") ?? "").trim();
  const file = data.get("pdf");
  if (file instanceof File && file.size) {
    if (link) throw new Error("Escolha um link ou um arquivo PDF.");
    if (file.size > 512 * 1024) throw new Error("O PDF pode ter até 512 KiB.");
    let bytes = "";
    for (const byte of new Uint8Array(await file.arrayBuffer())) bytes += String.fromCharCode(byte);
    return { type: "pdf", fileName: file.name, base64: btoa(bytes) };
  }
  if (!link) throw new Error("Informe um link ou escolha um arquivo PDF.");
  return { type: "link", link };
}

function Items({
  report,
  manage,
  live = false,
}: {
  report: RadarReport;
  live?: boolean;
  manage?: {
    busy: boolean;
    attach: (id: RadarItem["id"], data: FormData) => void;
    confirm: (id: RadarItem["id"]) => void;
  };
}) {
  const [level, setLevel] = useState<keyof typeof levels | "all">("all");
  const [selected, setSelected] = useState(new Set<RadarItem["id"]>());
  const [quickWins, setQuickWins] = useState(false);
  const [pendingOnly, setPendingOnly] = useState(false);
  const simulated = estimatedRadarScore(report.items, selected);
  const pending = report.items.filter(canSimulateRadarItem);
  const impacts = new Map(
    pending.map((item) => {
      const alternative = new Set(selected);
      if (!alternative.delete(item.id)) alternative.add(item.id);
      const other = estimatedRadarScore(report.items, alternative).score;
      const [before, after] = selected.has(item.id)
        ? [other, simulated.score]
        : [simulated.score, other];
      return [item.id, before === null || after === null ? null : points(before, after)];
    }),
  );
  const selectedCount = pending.filter((item) => selected.has(item.id)).length;
  const items = (pendingOnly ? pending : report.items).filter(
    (item) => level === "all" || item.level === level,
  );
  if (manage && quickWins) {
    const ranks = new Map(
      pending.map((item) => {
        const standalone = estimatedRadarScore(report.items, new Set([item.id])).score;
        const gain =
          report.score === null || standalone === null ? 0 : points(report.score, standalone);
        return [item.id, gain / radarEffort[item.id].minutes];
      }),
    );
    items.sort((a, b) => {
      const rank = (item: RadarItem) => ranks.get(item.id) ?? 0;
      return (
        Number(canSimulateRadarItem(b)) - Number(canSimulateRadarItem(a)) ||
        rank(b) - rank(a) ||
        radarEffort[a.id].minutes - radarEffort[b.id].minutes ||
        b.weight - a.weight
      );
    });
  }

  return (
    <section
      aria-label={live ? "Itens da verificação atual" : "Itens do relatório mensal"}
      className="radar-section"
    >
      <h2 id={live ? "radar-itens" : undefined}>Itens de verificação</h2>
      {manage && (
        <section className="radar-simulator" aria-labelledby="radar-simulator-title">
          <h3 id="radar-simulator-title">Simulador de nota · E se?</h3>
          <p>Marque as pendências para simular o atendimento. A simulação fica nesta tela.</p>
          <p className="radar-simulator-score" role="status" aria-atomic="true">
            Nota atual estimada {percent(report.score)}. Nota simulada {percent(simulated.score)}.
            {report.score !== null && simulated.score !== null && (
              <> Ganho de {decimal.format(points(report.score, simulated.score))} p.p.</>
            )}{" "}
            Peso verificável na simulação {simulated.verifiedWeight} de {simulated.eligibleWeight}.
          </p>
          <p className="aviso demo">
            A nota atual e a simulada são estimativas técnicas dos itens verificáveis. Elas não
            garantem selo nem substituem a avaliação dos Tribunais de Contas.
          </p>
          {report.cycle === 2026 && (
            <>
              <h4>Distância até os limiares de referência</h4>
              <ul className="radar-reference">
                {references.map(([name, threshold]) => (
                  <li key={name}>
                    <strong>
                      {name} · {threshold}%
                    </strong>
                    <span>
                      {simulated.score === null
                        ? "Sem nota para comparar"
                        : simulated.score >= threshold
                          ? "No limiar ou acima"
                          : "Faltam " +
                            decimal.format(points(simulated.score, threshold)) +
                            " p.p."}
                    </span>
                  </li>
                ))}
              </ul>
              <p>
                Os selos também exigem 100% dos critérios essenciais na avaliação oficial.{" "}
                <a href={thresholdsSource}>Cartilha PNTP 2026, p. 42</a>
              </p>
            </>
          )}
          {pending.length > 0 && (
            <button
              className="botao secundario"
              type="button"
              aria-disabled={selectedCount === 0}
              onClick={() => {
                if (selectedCount > 0) setSelected(new Set());
              }}
            >
              Limpar simulação
            </button>
          )}
          {pending.length === 0 && <p>Nenhuma pendência disponível para simular.</p>}
        </section>
      )}
      <div className="radar-filtros">
        {live && (
          <div className="field radar-field">
            <label htmlFor="radar-filter-status">Exibir itens</label>
            <select
              id="radar-filter-status"
              value={pendingOnly ? "pending" : "all"}
              onChange={(event) => setPendingOnly(event.target.value === "pending")}
            >
              <option value="all">Todos os itens</option>
              <option value="pending">Pendências ({pending.length})</option>
            </select>
          </div>
        )}
        <div className="field radar-field">
          <label htmlFor={live ? "radar-live-level" : "radar-report-level"}>
            Nível de verificação
          </label>
          <select
            id={live ? "radar-live-level" : "radar-report-level"}
            value={level}
            onChange={(event) => setLevel(event.target.value as typeof level)}
          >
            <option value="all">Todos os níveis</option>
            {Object.entries(levels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {manage && (
          <div className="field radar-field">
            <label htmlFor="radar-sort">Ordenar itens</label>
            <select
              id="radar-sort"
              value={quickWins ? "quick" : "weight"}
              onChange={(event) => setQuickWins(event.target.value === "quick")}
            >
              <option value="weight">Maior peso</option>
              <option value="quick">Maior impacto / Menor esforço</option>
            </select>
          </div>
        )}
      </div>
      {items.length === 0 && <p>Nenhum item para os filtros selecionados.</p>}
      {items.map((item) => {
        const effort = radarEffort[item.id];
        const impact = impacts.get(item.id);
        return (
          <div className="radar-item" key={item.id}>
            <details>
              <summary>
                <strong>{item.label}</strong>
                <span>
                  {levels[item.level]} ·{" "}
                  <span className={"radar-estado radar-estado-" + item.status}>
                    {states[item.status]}
                  </span>{" "}
                  · peso {item.weight}
                  {manage && (
                    <>
                      {" "}
                      · esforço {effort.level} ({time(effort.minutes)})
                    </>
                  )}
                </span>
              </summary>
              <div className="radar-item-content">
                <p>
                  <strong>Evidência</strong> {item.evidence}
                </p>
                <a href={item.source} target="_blank" rel="noreferrer">
                  Fonte do item {item.criterion} · {item.label}
                </a>
                {item.status !== "passed" && item.status !== "outside" && (
                  <>
                    <h3>Como resolver</h3>
                    <ol>
                      {item.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </>
                )}
                {item.attachment && (
                  <p>
                    {item.attachment.link && (
                      <a href={item.attachment.link} target="_blank" rel="noreferrer">
                        Abrir evidência de {item.label}
                      </a>
                    )}
                    {item.attachment.fileName &&
                      (manage ? (
                        <a href={"/api/admin/radar/evidence/" + item.id + "/file"}>
                          Baixar {item.attachment.fileName}
                        </a>
                      ) : (
                        item.attachment.fileName
                      ))}
                  </p>
                )}
                {manage && item.level === "documental" && (
                  <>
                    <form
                      className="radar-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        manage.attach(item.id, new FormData(event.currentTarget));
                      }}
                    >
                      <div className="field">
                        <label htmlFor={"radar-link-" + item.id}>Link para a evidência</label>
                        <input
                          id={"radar-link-" + item.id}
                          type="url"
                          name="link"
                          placeholder="https://"
                          maxLength={2048}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={"radar-pdf-" + item.id}>
                          Ou anexe um PDF de até 512 KiB
                        </label>
                        <input
                          id={"radar-pdf-" + item.id}
                          type="file"
                          name="pdf"
                          accept="application/pdf,.pdf"
                        />
                      </div>
                      <button className="botao principal" disabled={manage.busy}>
                        Anexar evidência
                      </button>
                    </form>
                    {item.attachment && !item.attachment.confirmedAt && (
                      <button
                        className="botao principal"
                        disabled={manage.busy}
                        onClick={() => manage.confirm(item.id)}
                      >
                        Confirmar conferência
                      </button>
                    )}
                  </>
                )}
              </div>
            </details>
            {manage && canSimulateRadarItem(item) && (
              <div className="radar-simulate-item">
                <label>
                  <input
                    type="checkbox"
                    checked={selected.has(item.id)}
                    aria-describedby={"radar-impact-" + item.id}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setSelected((previous) => {
                        const next = new Set(previous);
                        if (checked) next.add(item.id);
                        else next.delete(item.id);
                        return next;
                      });
                    }}
                  />
                  Simular correção · {item.label}
                </label>
                <span id={"radar-impact-" + item.id}>
                  {impact == null
                    ? "A correção permite calcular uma nota"
                    : "+" +
                      decimal.format(impact) +
                      " p.p. " +
                      (selected.has(item.id) ? "no cenário" : "se corrigido")}
                </span>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

export default function RadarWorkspace({ org }: { org: AdminMembership }) {
  const canManage = (org.roles ?? [org.role]).includes("admin");
  const client = useQueryClient();
  const key = ["radar", org.orgId] as const;
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const dashboard = useQuery({ queryKey: key, queryFn: () => adminApi.radar(org.orgId) });
  const saved = useQuery({
    queryKey: [...key, selected],
    enabled: !!selected,
    queryFn: () => adminApi.radarReport(org.orgId, selected),
  });
  function refreshed(text: string) {
    setMessage(text);
    void client.invalidateQueries({ queryKey: key });
  }
  const verify = useMutation({
    mutationFn: () => adminApi.verifyRadar(org.orgId),
    onMutate: () => setMessage(""),
    onSuccess: (report) => refreshed("Relatório de " + month(report.month) + " salvo."),
  });
  const attach = useMutation({
    mutationFn: async ({ id, data }: { id: RadarItem["id"]; data: FormData }) =>
      adminApi.radarAttach(org.orgId, id, await evidenceFrom(data)),
    onMutate: () => setMessage(""),
    onSuccess: () => refreshed("Evidência anexada. Confira antes de confirmar."),
  });
  const confirm = useMutation({
    mutationFn: (id: RadarItem["id"]) => adminApi.radarConfirm(org.orgId, id),
    onMutate: () => setMessage(""),
    onSuccess: () => refreshed("Conferência registrada."),
  });
  const expiry = useMutation({
    mutationFn: (data: FormData) =>
      adminApi.radarExpiry(org.orgId, {
        title: String(data.get("title")),
        due: String(data.get("due")),
      }),
    onMutate: () => setMessage(""),
    onSuccess: () => refreshed("Vencimento cadastrado."),
  });
  const busy = verify.isPending || attach.isPending || confirm.isPending || expiry.isPending;
  const error =
    dashboard.error ?? saved.error ?? verify.error ?? attach.error ?? confirm.error ?? expiry.error;
  const current = dashboard.data?.current;
  const reference = dashboard.data?.benchmarks.find((row) => row.cycle === current?.cycle);
  function registerExpiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    expiry.mutate(new FormData(form), { onSuccess: () => form.reset() });
  }
  return (
    <section className="workspace module-workspace radar-workspace" aria-labelledby="radar-title">
      <ModuleHeader
        id="radar-title"
        title="Radar PNTP"
        description="Veja onde agir primeiro e simule o impacto das correções."
        demo="Demonstração. A nota é uma estimativa dos itens verificados. A avaliação oficial é feita pelos Tribunais de Contas."
      >
        {current && (
          <nav aria-label="Atalhos do Radar" className="module-shortcuts">
            {canManage && <a href="#radar-simulator-title">Simular nota</a>}
            <a href="#radar-itens">Itens de verificação</a>
            <a href="#radar-alerts">Vencimentos</a>
            <a href="#radar-history">Relatórios</a>
          </nav>
        )}
      </ModuleHeader>
      {error && (
        <p role="alert" className="notice error">
          {errorMessage(error)}
        </p>
      )}
      {message && (
        <p role="status" className="notice success">
          {message}
        </p>
      )}
      {dashboard.isPending && <ModuleLoading>Verificando o órgão…</ModuleLoading>}
      {current && (
        <>
          <div className="radar-visao">
            <RadarRisks report={current} brokenLinks={dashboard.data?.brokenLinks ?? []} />
            <section className="radar-leitura" aria-labelledby="radar-leitura-title">
              <h2 id="radar-leitura-title">Visão geral da verificação</h2>
              <dl className="radar-metricas">
                <div className="radar-nota">
                  <dt>Nota estimada no recorte</dt>
                  <dd>{percent(current.score)}</dd>
                </div>
                <div className="radar-cobertura">
                  <dt>Cobertura da verificação</dt>
                  <dd>
                    {current.verifiedWeight} de {current.eligibleWeight}
                    {current.eligibleWeight > 0 && (
                      <meter
                        min={0}
                        max={current.eligibleWeight}
                        value={current.verifiedWeight}
                        aria-label="Peso dos itens verificados"
                      />
                    )}
                  </dd>
                </div>
              </dl>
              <p className="radar-referencia-oficial">
                {reference ? (
                  <>
                    <strong>
                      Referência estadual · Bahia {current.cycle}: {percent(reference.score)}
                    </strong>
                    <span>
                      A média oficial de {reference.sample} prefeituras considera um conjunto maior
                      de critérios.
                    </span>
                  </>
                ) : (
                  "Cada peso é interno ao recorte da demonstração."
                )}
              </p>
              <div className="radar-atualizar">
                {canManage && (
                  <button
                    className="botao principal"
                    disabled={busy}
                    onClick={() => verify.mutate()}
                  >
                    {verify.isPending ? "Verificando…" : "Verificar e salvar relatório mensal"}
                  </button>
                )}
                <small>Última leitura em {when.format(new Date(current.checkedAt))}</small>
              </div>
            </section>
          </div>

          <Items
            key={org.orgId + ":" + current.cycle}
            report={current}
            live
            manage={
              canManage
                ? {
                    busy,
                    attach: (id, data) => attach.mutate({ id, data }),
                    confirm: (id) => confirm.mutate(id),
                  }
                : undefined
            }
          />

          <section className="radar-section" aria-labelledby="radar-alerts">
            <h2 id="radar-alerts">Vencimentos</h2>
            <p>
              RREO bimestral e RGF quadrimestral seguem o calendário padrão da demonstração. A
              rodada envia aviso local ao contato cadastrado quando faltam até três dias.
            </p>
            <table className="tabela">
              <caption>Próximos prazos fiscais e validade de documentos cadastrados</caption>
              <thead>
                <tr>
                  <th scope="col">Obrigação</th>
                  <th scope="col">Vencimento</th>
                  <th scope="col">Situação</th>
                </tr>
              </thead>
              <tbody>
                {current.alerts.map((alert) => (
                  <tr key={alert.key}>
                    <th scope="row">{alert.title}</th>
                    <td data-rotulo="Vencimento">{date(alert.due)}</td>
                    <td data-rotulo="Situação">
                      {alert.daysLeft < 0
                        ? "Vencido"
                        : alert.critical
                          ? "Crítico · " + alert.daysLeft + " dia(s)"
                          : alert.daysLeft + " dia(s)"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {canManage && (
              <form className="radar-form" onSubmit={registerExpiry}>
                <div className="field">
                  <label htmlFor="radar-doc-title">Documento com validade</label>
                  <input id="radar-doc-title" name="title" required minLength={3} maxLength={150} />
                </div>
                <div className="field">
                  <label htmlFor="radar-doc-date">Data de vencimento</label>
                  <input id="radar-doc-date" name="due" type="date" required />
                </div>
                <button className="botao principal" disabled={busy}>
                  Cadastrar vencimento
                </button>
              </form>
            )}
          </section>

          <section className="radar-section" aria-labelledby="radar-history">
            <h2 id="radar-history">Histórico por ciclo e relatórios mensais</h2>
            {dashboard.data?.history.length ? (
              <table className="tabela">
                <caption>Rodadas mensais salvas por ciclo do PNTP</caption>
                <thead>
                  <tr>
                    <th scope="col">Mês</th>
                    <th scope="col">Ciclo</th>
                    <th scope="col">Nota estimada</th>
                    <th scope="col">Relatório</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.data.history.map((row) => (
                    <tr key={row.month}>
                      <th scope="row">{month(row.month)}</th>
                      <td data-rotulo="Ciclo">{row.cycle}</td>
                      <td data-rotulo="Nota estimada">{percent(row.score)}</td>
                      <td data-rotulo="Relatório">
                        <button
                          type="button"
                          className="botao texto"
                          onClick={() => setSelected(row.month)}
                        >
                          Ver relatório de {month(row.month)}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>Nenhum relatório mensal salvo.</p>
            )}
            <details className="radar-item">
              <summary>
                <strong>Médias oficiais das prefeituras da Bahia por ciclo</strong>
              </summary>
              <ul>
                {dashboard.data?.benchmarks.map((row) => (
                  <li key={row.cycle}>
                    {row.cycle} · {percent(row.score)} · {row.sample} prefeituras
                  </li>
                ))}
              </ul>
            </details>
            {selected && saved.data && (
              <article
                className="radar-section"
                aria-label={"Relatório de transparência " + month(selected)}
              >
                <h3>Relatório mensal de {month(selected)}</h3>
                <p>
                  Nota estimada {percent(saved.data.score)} · Ciclo {saved.data.cycle} · Verificação
                  em {when.format(new Date(saved.data.checkedAt))}.
                </p>
                <p>
                  <a href={"/api/admin/radar/reports/" + selected + "?format=csv"}>Baixar CSV</a>
                  {" · "}
                  <a href={"/api/admin/radar/reports/" + selected + "?format=json"}>Baixar JSON</a>
                </p>
                <Items key={selected} report={saved.data} />
              </article>
            )}
          </section>
        </>
      )}
    </section>
  );
}
