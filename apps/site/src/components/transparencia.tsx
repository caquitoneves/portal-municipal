import type { ReactNode } from "react";
import type {
  PublicTransparencyMeta,
  PublicTransparencyResponse,
  TransparencySection,
} from "@portal/contracts";

/** Seções do D1 e o critério do PNTP que cada uma atende (Cartilha PNTP 2026). */
export const secoesTransparencia: Record<
  TransparencySection,
  { titulo: string; descricao: string; criterio: string }
> = {
  receitas: {
    titulo: "Receitas",
    descricao: "Previsão e arrecadação por natureza da receita.",
    criterio: "Critério 3.1 do PNTP",
  },
  despesas: {
    titulo: "Despesas",
    descricao:
      "Empenhado, liquidado e pago por órgão, unidade, função, categoria, grupo, elemento e fonte.",
    criterio: "Critérios 4.1 e 4.2 do PNTP",
  },
  empenhos: {
    titulo: "Empenhos",
    descricao: "Cada empenho com credor, objeto, valores e o procedimento de origem.",
    criterio: "Critério 4.3 do PNTP",
  },
};

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const reais = (centavos: number) => moeda.format(centavos / 100);
const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const mesesExtenso = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
export const competencia = (aaaamm: string) =>
  meses[Number(aaaamm.slice(4)) - 1] + "/" + aaaamm.slice(0, 4);
const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const data = (iso: string) => iso.split("-").reverse().join("/");

/** Endereço da própria consulta com os filtros atuais e alterações. */
export function hrefConsulta(
  base: string,
  busca: URLSearchParams,
  mudancas: Record<string, string | undefined>,
) {
  const nova = new URLSearchParams(busca);
  for (const [chave, valor] of Object.entries(mudancas)) {
    if (valor === undefined || valor === "") nova.delete(chave);
    else nova.set(chave, valor);
  }
  const texto = nova.toString();
  return texto ? base + "?" + texto : base;
}

/** Faixa com a marca de demonstração, a publicação, as competências e a origem. */
export function Recorte({ meta }: { meta: PublicTransparencyMeta }) {
  return (
    <div className="recorte">
      <p className="selo-demo">
        <strong>Demonstração:</strong> dados fictícios, que não correspondem a nenhuma prefeitura
        real.
      </p>
      <dl className="recorte-dados">
        <div>
          <dt>Última publicação</dt>
          <dd>
            {meta.publicadoEm ? dataHora.format(new Date(meta.publicadoEm)) : "Sem publicação"}
          </dd>
        </div>
        <div>
          <dt>Competências com dados no recorte</dt>
          <dd>
            {meta.competencias.length
              ? meta.competencias.map(competencia).join(", ")
              : "Nenhuma competência publicada neste recorte"}
          </dd>
        </div>
        <div>
          <dt>Origem</dt>
          <dd>{meta.origem}</dd>
        </div>
      </dl>
    </div>
  );
}

function Selecao({
  nome,
  rotulo,
  valor,
  opcoes,
  todas = "Todos",
}: {
  nome: string;
  rotulo: string;
  valor: string;
  opcoes: { valor: string; texto: string }[];
  todas?: string | null;
}) {
  const id = "filtro-" + nome;
  return (
    <div className="filtro">
      <label htmlFor={id}>{rotulo}</label>
      <select id={id} name={nome} defaultValue={valor}>
        {todas !== null && <option value="">{todas}</option>}
        {opcoes.map((opcao) => (
          <option key={opcao.valor} value={opcao.valor}>
            {opcao.texto}
          </option>
        ))}
      </select>
    </div>
  );
}

const comDescricao = (o: { codigo: string; descricao: string | null }) => ({
  valor: o.codigo,
  texto: o.descricao ? `${o.codigo} – ${o.descricao}` : o.codigo,
});

/** Filtros do PNTP em formulário GET: funciona sem JavaScript e gera links compartilháveis. */
export function Filtros({
  secao,
  meta,
  busca,
}: {
  secao: TransparencySection;
  meta: PublicTransparencyMeta;
  busca: URLSearchParams;
}) {
  const v = (chave: string) => busca.get(chave) ?? "";
  const mesesOpcoes = mesesExtenso.map((nome, i) => ({ valor: String(i + 1), texto: nome }));
  return (
    <form className="filtros-consulta" method="get" action={"/transparencia/" + secao}>
      <fieldset>
        <legend>Filtros</legend>
        <div className="filtros-grade">
          <Selecao
            nome="exercicio"
            rotulo="Exercício"
            valor={meta.exercicio ?? ""}
            todas={null}
            opcoes={meta.exercicios.map((ano) => ({ valor: ano, texto: ano }))}
          />
          <Selecao
            nome="mes_inicio"
            rotulo="Do mês"
            valor={String(meta.mesInicio)}
            todas={null}
            opcoes={mesesOpcoes}
          />
          <Selecao
            nome="mes_fim"
            rotulo="Até o mês"
            valor={String(meta.mesFim)}
            todas={null}
            opcoes={mesesOpcoes}
          />
          {secao !== "receitas" && (
            <>
              <Selecao
                nome="orgao"
                rotulo="Órgão"
                valor={v("orgao")}
                opcoes={meta.opcoes.orgaos.map(comDescricao)}
              />
              {secao === "despesas" && (
                <>
                  <Selecao
                    nome="categoria"
                    rotulo="Categoria econômica"
                    valor={v("categoria")}
                    todas="Todas"
                    opcoes={[
                      { valor: "3", texto: "3 – Despesas Correntes" },
                      { valor: "4", texto: "4 – Despesas de Capital" },
                    ]}
                  />
                  <Selecao
                    nome="grupo"
                    rotulo="Grupo de despesa"
                    valor={v("grupo")}
                    opcoes={[
                      ["1", "Pessoal e Encargos Sociais"],
                      ["2", "Juros e Encargos da Dívida"],
                      ["3", "Outras Despesas Correntes"],
                      ["4", "Investimentos"],
                      ["5", "Inversões Financeiras"],
                      ["6", "Amortização da Dívida"],
                    ].map(([valor, texto]) => ({ valor: valor!, texto: `${valor} – ${texto}` }))}
                  />
                </>
              )}
              <Selecao
                nome="elemento"
                rotulo="Elemento"
                valor={v("elemento")}
                opcoes={meta.opcoes.elementos.map(comDescricao)}
              />
              <Selecao
                nome="fonte"
                rotulo="Fonte"
                valor={v("fonte")}
                todas="Todas"
                opcoes={meta.opcoes.fontes.map(comDescricao)}
              />
            </>
          )}
          {secao === "empenhos" && (
            <>
              <div className="filtro">
                <label htmlFor="filtro-numero">Número do empenho</label>
                <input
                  id="filtro-numero"
                  name="numero"
                  inputMode="numeric"
                  pattern="\d{1,10}"
                  maxLength={10}
                  defaultValue={v("numero")}
                />
              </div>
              <div className="filtro filtro-largo">
                <label htmlFor="filtro-credor">Credor</label>
                <input
                  id="filtro-credor"
                  name="credor"
                  maxLength={80}
                  defaultValue={v("credor")}
                  aria-describedby="filtro-credor-ajuda"
                />
                <p id="filtro-credor-ajuda" className="ajuda-campo">
                  Nome, CNPJ ou o identificador de pessoa física como aparece nesta página, por
                  exemplo ***.456.789-**.
                </p>
              </div>
            </>
          )}
        </div>
        <div className="filtros-acoes">
          <button type="submit" className="botao-consulta">
            Consultar
          </button>
          <a href={"/transparencia/" + secao}>Limpar filtros</a>
        </div>
      </fieldset>
    </form>
  );
}

function Codigo({ valor }: { valor: { codigo: string; descricao: string | null } | null }) {
  if (!valor) return <span className="sem-dado">Não informado</span>;
  return (
    <>
      <span className="codigo">{valor.codigo}</span>
      {valor.descricao && <> {valor.descricao}</>}
    </>
  );
}

/** Vários atributos numa célula, cada um com o próprio nome. */
function Partes({ itens }: { itens: [string, ReactNode][] }) {
  return (
    <span className="partes">
      {itens.map(([rotulo, valor]) => (
        <span key={rotulo}>
          <span className="parte-rotulo">{rotulo}:</span> {valor}
        </span>
      ))}
    </span>
  );
}

/** Somas do recorte filtrado inteiro (todas as páginas), acima da tabela. */
function Totais({ resposta }: { resposta: PublicTransparencyResponse }) {
  const { totais, total } = resposta.meta;
  const valores: [string, number][] =
    "arrecadado" in totais
      ? [
          ["Previsão inicial", totais.previsaoInicial],
          ["Previsão atualizada", totais.previsaoAtualizada],
          ["Arrecadado no período", totais.arrecadado],
        ]
      : [
          ["Empenhado", totais.empenhado],
          ["Liquidado", totais.liquidado],
          ["Pago", totais.pago],
        ];
  return (
    <div className="totais-consulta">
      <p className="totais-titulo">
        Total do recorte filtrado ({total} registro{total === 1 ? "" : "s"}, todas as páginas)
      </p>
      <dl>
        {valores.map(([rotulo, centavos]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{reais(centavos)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Tabela da consulta; no celular cada linha vira um bloco com o nome de cada coluna. */
export function Tabela({ resposta }: { resposta: PublicTransparencyResponse }) {
  const { meta } = resposta;
  if (!resposta.linhas.length) {
    return (
      <p className="sem-resultado" role="status">
        {meta.competencias.length
          ? "Nenhum registro atende aos filtros neste recorte."
          : "Não há competência publicada para o exercício e os meses escolhidos."}
      </p>
    );
  }
  const legenda = `${secoesTransparencia[resposta.secao].titulo}: ${meta.total} registro${
    meta.total === 1 ? "" : "s"
  }${meta.paginas > 1 ? `, página ${meta.pagina} de ${meta.paginas}` : ""}. Valores em reais.`;
  if (resposta.secao === "receitas") {
    return (
      <>
        <Totais resposta={resposta} />
        <div className="tabela-consulta" role="region" aria-label={legenda} tabIndex={0}>
          <table>
            <caption>{legenda}</caption>
            <thead>
              <tr>
                <th scope="col">Natureza da receita</th>
                <th scope="col">Unidade gestora</th>
                <th scope="col">Previsão inicial</th>
                <th scope="col">Previsão atualizada</th>
                <th scope="col">Arrecadado no período</th>
              </tr>
            </thead>
            <tbody>
              {resposta.linhas.map((l) => (
                <tr key={l.unidadeGestora + l.natureza.codigo}>
                  <th scope="row">
                    <Codigo valor={l.natureza} />
                  </th>
                  <td data-rotulo="Unidade gestora">{l.unidadeGestora}</td>
                  <td data-rotulo="Previsão inicial" className="valor">
                    {reais(l.previsaoInicial)}
                  </td>
                  <td data-rotulo="Previsão atualizada" className="valor">
                    {reais(l.previsaoAtualizada)}
                  </td>
                  <td data-rotulo="Arrecadado no período" className="valor">
                    {reais(l.arrecadado)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }
  if (resposta.secao === "despesas") {
    return (
      <>
        <Totais resposta={resposta} />
        <div className="tabela-consulta" role="region" aria-label={legenda} tabIndex={0}>
          <table>
            <caption>{legenda}</caption>
            <thead>
              <tr>
                <th scope="col">Elemento</th>
                <th scope="col">Empenhado</th>
                <th scope="col">Liquidado</th>
                <th scope="col">Pago</th>
                <th scope="col">Função e subfunção</th>
                <th scope="col">Categoria econômica e grupo</th>
                <th scope="col">Fonte</th>
                <th scope="col">Órgão e unidades</th>
                <th scope="col">Exercício do empenho</th>
              </tr>
            </thead>
            <tbody>
              {resposta.linhas.map((l, i) => (
                <tr key={i}>
                  <th scope="row">
                    <Codigo valor={l.elemento} />
                  </th>
                  <td data-rotulo="Empenhado" className="valor">
                    {reais(l.empenhado)}
                  </td>
                  <td data-rotulo="Liquidado" className="valor">
                    {reais(l.liquidado)}
                  </td>
                  <td data-rotulo="Pago" className="valor">
                    {reais(l.pago)}
                  </td>
                  <td data-rotulo="Função e subfunção">
                    <Partes
                      itens={[
                        ["Função", <Codigo key="f" valor={l.funcao} />],
                        ["Subfunção", <Codigo key="s" valor={l.subfuncao} />],
                      ]}
                    />
                  </td>
                  <td data-rotulo="Categoria econômica e grupo">
                    <Partes
                      itens={[
                        ["Categoria", <Codigo key="c" valor={l.categoria} />],
                        ["Grupo", <Codigo key="g" valor={l.grupo} />],
                      ]}
                    />
                  </td>
                  <td data-rotulo="Fonte">
                    <Codigo valor={l.fonte} />
                  </td>
                  <td data-rotulo="Órgão e unidades">
                    <Partes
                      itens={[
                        ["Órgão", <Codigo key="o" valor={l.orgao} />],
                        ["Unidade orçamentária", <Codigo key="u" valor={l.unidadeOrcamentaria} />],
                        ["Unidade gestora", l.unidadeGestora],
                      ]}
                    />
                  </td>
                  <td data-rotulo="Exercício do empenho">{l.exercicioEmpenho}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }
  return (
    <>
      <Totais resposta={resposta} />
      <div className="tabela-consulta" role="region" aria-label={legenda} tabIndex={0}>
        <table>
          <caption>{legenda}</caption>
          <thead>
            <tr>
              <th scope="col">Empenho</th>
              <th scope="col">Credor</th>
              <th scope="col">Objeto</th>
              <th scope="col">Empenhado</th>
              <th scope="col">Liquidado</th>
              <th scope="col">Pago</th>
              <th scope="col">Data</th>
              <th scope="col">Documento do credor</th>
              <th scope="col">Procedimento</th>
              <th scope="col">Classificação</th>
              <th scope="col">Unidade gestora</th>
            </tr>
          </thead>
          <tbody>
            {resposta.linhas.map((l) => (
              <tr key={l.unidadeGestora + l.orgao.codigo + l.exercicio + l.numero}>
                <th scope="row">
                  {l.numero}/{l.exercicio}
                </th>
                <td data-rotulo="Credor">{l.credor}</td>
                <td data-rotulo="Objeto">{l.objeto}</td>
                <td data-rotulo="Empenhado" className="valor">
                  {reais(l.empenhado)}
                </td>
                <td data-rotulo="Liquidado" className="valor">
                  {reais(l.liquidado)}
                </td>
                <td data-rotulo="Pago" className="valor">
                  {reais(l.pago)}
                </td>
                <td data-rotulo="Data">{data(l.data)}</td>
                <td data-rotulo="Documento do credor">
                  {l.documento ?? <span className="sem-dado">Não informado</span>}
                </td>
                <td data-rotulo="Procedimento">
                  {l.procedimento ?? <span className="sem-dado">Sem procedimento vinculado</span>}
                </td>
                <td data-rotulo="Classificação">
                  <Partes
                    itens={[
                      ["Órgão", <Codigo key="o" valor={l.orgao} />],
                      ["Elemento", <Codigo key="e" valor={l.elemento} />],
                      ["Fonte", <Codigo key="f" valor={l.fonte} />],
                    ]}
                  />
                </td>
                <td data-rotulo="Unidade gestora">{l.unidadeGestora}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function Paginacao({
  meta,
  base,
  busca,
}: {
  meta: PublicTransparencyMeta;
  base: string;
  busca: URLSearchParams;
}) {
  if (meta.paginas <= 1) return null;
  const anterior = meta.pagina > 1 ? meta.pagina - 1 : null;
  const proxima = meta.pagina < meta.paginas ? meta.pagina + 1 : null;
  return (
    <nav className="paginacao" aria-label="Páginas da consulta">
      {anterior ? (
        <a href={hrefConsulta(base, busca, { pagina: String(anterior) })}>Página anterior</a>
      ) : (
        <span aria-hidden="true" />
      )}
      <span>
        Página {meta.pagina} de {meta.paginas}
      </span>
      {proxima ? (
        <a href={hrefConsulta(base, busca, { pagina: String(proxima) })}>Próxima página</a>
      ) : (
        <span aria-hidden="true" />
      )}
    </nav>
  );
}

/** Download do recorte inteiro com os mesmos filtros (sem a página). */
export function Exportar({
  secao,
  busca,
  total,
}: {
  secao: TransparencySection;
  busca: URLSearchParams;
  total: number;
}) {
  const base = "/transparencia/" + secao + "/dados";
  const semPagina = { pagina: undefined };
  return (
    <p className="exportar">
      Baixar o recorte completo ({total} registro{total === 1 ? "" : "s"}, todas as páginas):{" "}
      <a href={hrefConsulta(base, busca, { ...semPagina, formato: "csv" })} download>
        CSV
      </a>{" "}
      ·{" "}
      <a href={hrefConsulta(base, busca, { ...semPagina, formato: "json" })} download>
        JSON
      </a>
    </p>
  );
}
