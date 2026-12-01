/* global document, fetch, FormData, URLSearchParams */
const seletor = (id) => document.getElementById(id);
const form = seletor("consulta");
const uf = seletor("uf");
const historico = seletor("historico");
const perfil = seletor("perfil");
const nomeRegiao = (sigla) => (sigla === "BR" ? "Brasil todo" : sigla);
const lista = seletor("lista");
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const inteiro = new Intl.NumberFormat("pt-BR");
const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Fortaleza",
});
let atual = null;
let carregando = 0;
let consultando = false;
let primeiroCliente;
let regiaoPadrao;
let acompanhandoConsulta = false;

function elemento(tag, texto, classe) {
  const no = document.createElement(tag);
  if (texto !== undefined) no.textContent = texto;
  if (classe) no.className = classe;
  return no;
}
function opcao(valor, texto) {
  const item = elemento("option", texto);
  item.value = valor;
  return item;
}
function status(texto, erro = false) {
  const no = seletor("estado");
  no.textContent = texto;
  no.toggleAttribute("data-erro", erro);
}
function dataCurta(iso) {
  return iso.split("-").reverse().join("/");
}
function prazo(iso) {
  const partes = iso?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (!partes) return "Não informado";
  const instante = /(?:Z|[+-]\d{2}:\d{2})$/i.test(iso) && Date.parse(iso);
  return instante ? dataHora.format(instante) : dataCurta(partes[1]) + " às " + partes[2];
}
function textoBusca(texto) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}
function desenhar() {
  const itens = atual?.itens ?? [];
  const query = textoBusca(seletor("busca").value);
  const grupo = seletor("exibir").value;
  const visiveis = itens.filter(
    (i) =>
      (!grupo || i[grupo]) &&
      textoBusca([i.municipio, i.uf, i.orgao, i.objeto, i.numero].join(" ")).includes(query),
  );
  lista.replaceChildren(
    ...visiveis.map((i) => {
      const item = elemento("li");
      const titulo = elemento("div", undefined, "item-topo");
      const local = atual?.filtros.uf === "BR" && i.uf ? i.municipio + " · " + i.uf : i.municipio;
      titulo.append(elemento("h3", local));
      if (i.novo) titulo.append(elemento("span", "Nova", "selo"));
      if (i.urgente) titulo.append(elemento("span", "Prazo próximo", "selo prazo"));
      const dados = elemento("dl", undefined, "item-dados");
      for (const [rotulo, valor] of [
        ["Prazo", prazo(i.prazo)],
        ["Valor estimado", i.valor === null ? "Não informado" : moeda.format(i.valor)],
      ]) {
        const grupoDado = elemento("div");
        grupoDado.append(elemento("dt", rotulo), elemento("dd", valor));
        dados.append(grupoDado);
      }
      const link = elemento("a", "Abrir edital no PNCP");
      link.href = i.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.setAttribute("aria-label", "Abrir edital no PNCP, " + i.municipio + ", " + i.numero);
      const objeto = i.objeto.trim();
      const corpo = elemento("p", objeto.length > 320 ? objeto.slice(0, 320) + "…" : objeto);
      item.append(
        titulo,
        elemento(
          "p",
          i.orgao + (i.habitantes ? " · " + inteiro.format(i.habitantes) + " hab." : ""),
          "apoio",
        ),
        corpo,
      );
      if (objeto.length > 320) {
        const detalhes = elemento("details");
        detalhes.append(elemento("summary", "Ler objeto completo"), elemento("p", objeto));
        item.append(detalhes);
      }
      item.append(dados, link);
      return item;
    }),
  );
  const vazio = seletor("vazio");
  vazio.hidden = visiveis.length > 0;
  vazio.textContent = !atual
    ? "Ainda não há consultas salvas para esta região."
    : itens.length === 0
      ? "Nenhuma oportunidade passou pelos filtros da rodada."
      : "Nenhuma oportunidade corresponde à busca.";
  seletor("total").textContent = atual ? inteiro.format(itens.length) : "—";
  seletor("novas").textContent = atual?.temAnterior
    ? inteiro.format(itens.filter((i) => i.novo).length)
    : "—";
  seletor("urgentes").textContent = atual
    ? inteiro.format(itens.filter((i) => i.urgente).length)
    : "—";
  const corte = atual?.filtros.populacaoMaxima;
  seletor("data-coleta").textContent = atual
    ? "Coletado em " +
      dataHora.format(new Date(atual.coletadoEm)) +
      " · " +
      (atual.filtros.perfil ? "Primeiro cliente · " : "") +
      nomeRegiao(atual.filtros.uf) +
      " · " +
      atual.filtros.dias +
      " dia(s) · " +
      (corte ? "até " + inteiro.format(corte) + " hab." : "todos os órgãos")
    : "Sem rodada selecionada";
}
async function requisitar(url, opcoes) {
  const resposta = await fetch(url, opcoes);
  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(dados.erro);
  return dados;
}
async function carregar(inicial = false) {
  const id = ++carregando;
  const filtros = new URLSearchParams({ uf: uf.value || "BA" });
  if (perfil.value) filtros.set("perfil", perfil.value);
  if (historico.value) filtros.set("dia", historico.value);
  const dados = await requisitar("/api/painel?" + filtros);
  if (id !== carregando) return;
  if (inicial) {
    primeiroCliente = dados.primeiroCliente;
    const estado = uf.value;
    uf.replaceChildren(...dados.ufs.map((item) => opcao(item, nomeRegiao(item))));
    uf.value = estado;
    form.elements.objetos.value = dados.padrao.objetos.join(", ");
    form.elements.excluir.value = dados.padrao.excluir.join(", ");
  }
  atual = dados.atual;
  const dia = historico.value;
  historico.replaceChildren(
    opcao("", "Mais recente"),
    ...dados.historico.map((item) => opcao(item, dataCurta(item))),
  );
  historico.value = dia;
  desenhar();
  return dados.ocupado;
}
async function acompanharConsulta() {
  const no = seletor("progresso");
  try {
    const { consulta } = await requisitar("/api/progresso");
    const ativa = consulta?.situacao === "consultando";
    seletor("consultar").disabled = ativa || consultando;
    if (ativa) {
      acompanhandoConsulta = true;
      const escopo = consulta.perfil ? "Primeiro cliente" : nomeRegiao(consulta.uf);
      const pagina = consulta.pagina;
      const modalidade = { 6: "Pregão eletrônico", 8: "Dispensa" }[pagina?.modalidade];
      const texto = pagina
        ? [
            escopo,
            modalidade ?? "Modalidade " + pagina.modalidade,
            "Página " + pagina.pagina + (pagina.totalPaginas ? " de " + pagina.totalPaginas : ""),
            "Oportunidades até agora: " + inteiro.format(pagina.oportunidades),
          ].join(" · ")
        : "Preparando consulta · " + escopo;
      if (no.textContent !== texto) no.textContent = texto;
      no.hidden = false;
    } else if (acompanhandoConsulta) {
      acompanhandoConsulta = false;
      no.hidden = true;
      if (!consultando) {
        if (consulta?.situacao === "concluida") {
          status("Consulta concluída · " + inteiro.format(consulta.total) + " oportunidade(s).");
          if (!historico.value) await carregar();
        } else {
          status(
            "A consulta terminou com falha. O último resultado salvo continua disponível.",
            true,
          );
        }
      }
    }
  } catch {
    // A próxima leitura recupera o acompanhamento após uma interrupção local.
  } finally {
    globalThis.setTimeout(acompanharConsulta, 3000);
  }
}
function ajustarCorte() {
  const corte = seletor("corte");
  corte.disabled = uf.value !== "BA";
  const ativo = !perfil.value && !corte.disabled && corte.checked;
  seletor("pop-label").hidden = !ativo;
  form.elements.populacaoMaxima.disabled = !ativo;
  form.elements.populacaoMaxima.required = ativo;
}
function navegar() {
  void carregar().catch((erro) => status(erro.message, true));
}
perfil.addEventListener("change", () => {
  const ativo = Boolean(perfil.value);
  if (ativo) {
    regiaoPadrao = uf.value;
    uf.value = primeiroCliente.uf;
  } else {
    uf.value = regiaoPadrao;
  }
  uf.disabled = ativo;
  seletor("modalidades").hidden = ativo;
  seletor("corte").parentElement.hidden = ativo;
  seletor("termos-e-valores").hidden = ativo;
  seletor("perfil-ajuda").hidden = !ativo;
  ajustarCorte();
  historico.value = "";
  navegar();
});
form.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (consultando) return;
  const dados = new FormData(form);
  const modalidades = dados.getAll("modalidades").map(Number);
  if (!perfil.value && !modalidades.length) {
    status("Selecione pelo menos uma modalidade.", true);
    form.querySelector("[name=modalidades]").focus();
    return;
  }
  const filtros = {
    uf: uf.value,
    dias: Number(dados.get("dias")),
    modalidades,
    objetos: String(dados.get("objetos"))
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
    excluir: String(dados.get("excluir"))
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  };
  for (const campo of ["valorMin", "valorMax", "populacaoMaxima"]) {
    if (dados.get(campo)) filtros[campo] = Number(dados.get(campo));
  }
  if (perfil.value) Object.assign(filtros, primeiroCliente);
  consultando = true;
  seletor("consultar").disabled = true;
  status(
    filtros.uf === "BR"
      ? "Consultando o PNCP em todo o Brasil. A busca nacional pode levar mais tempo."
      : "Consultando o PNCP. Os resultados anteriores continuam disponíveis.",
  );
  try {
    await requisitar("/api/consultar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(filtros),
    });
    if (uf.value === filtros.uf && perfil.value === (filtros.perfil ?? "")) {
      historico.value = "";
      await carregar();
    }
    status(
      "Consulta concluída · " +
        (filtros.perfil ? "Primeiro cliente" : nomeRegiao(filtros.uf)) +
        ".",
    );
  } catch (erro) {
    status(erro.message, true);
  } finally {
    consultando = false;
    seletor("consultar").disabled = false;
  }
});
uf.addEventListener("change", () => {
  historico.value = "";
  ajustarCorte();
  navegar();
});
historico.addEventListener("change", navegar);
seletor("corte").addEventListener("change", ajustarCorte);
seletor("busca").addEventListener("input", desenhar);
seletor("exibir").addEventListener("change", desenhar);
try {
  const ocupado = await carregar(true);
  ajustarCorte();
  perfil.disabled = false;
  status(ocupado ? "Já existe uma consulta em andamento." : "");
  seletor("consultar").disabled = ocupado;
  void acompanharConsulta();
} catch (erro) {
  status(erro.message, true);
}
