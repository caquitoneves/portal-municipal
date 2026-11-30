import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarColetor, type Coletor } from "./coletar.ts";

/**
 * Testes com Playwright de verdade, mas sem rede: as paginas vem de
 * arquivos locais (`file://`), nao de um servidor. Cobrem dois achados
 * reais que nao dependem de nenhum site especifico: um menu que so mostra
 * os links depois de clicado (Aiquara) e uma tabela que comeca vazia e
 * so recebe os dados um instante depois (SAI, RREO/RGF/LDO).
 */
describe("criarColetor: menu escondido e tabela com carregamento tardio (sem rede)", () => {
  let diretorio: string;
  let coletor: Coletor;

  beforeAll(async () => {
    diretorio = mkdtempSync(join(tmpdir(), "diag-coletor-"));
    coletor = await criarColetor(join(diretorio, ".cache"));
  });

  // As fixtures têm URLs distintas. Compartilhar o coletor evita abrir e
  // encerrar um processo Chromium por teste, o que é lento no Windows.
  afterAll(async () => {
    try {
      await coletor?.encerrar();
    } finally {
      if (diretorio) rmSync(diretorio, { recursive: true, force: true });
    }
  }, 120_000);

  function escreverFixture(nome: string, html: string): string {
    const caminho = join(diretorio, nome);
    writeFileSync(caminho, html, "utf8");
    return pathToFileURL(caminho).href;
  }

  it("captura a tela da página em PNG, com a tabela carregada por script (passo 6.4)", async () => {
    const url = escreverFixture(
      "captura.html",
      `<!DOCTYPE html><html><body><table id="t"></table>
        <script>
          setTimeout(() => {
            document.getElementById("t").innerHTML = "<tr><td>LDO 2027</td></tr>";
          }, 300);
        </script>
      </body></html>`,
    );
    const destino = join(diretorio, "capturas", "01-ldo-do-exercicio-vigente.png");

    const resultado = await coletor.capturarTela(url, destino);

    expect(resultado).toEqual({ ok: true });
    const png = readFileSync(destino);
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
  });

  // Erro real (2ª rodada do lote de 30/11/2026): Macajuba mostrava "Mostrando
  // de 1 até 15 de 106 registros" (DataTables, paginação por botão), e só 15
  // registros eram lidos. A página local imita a API do DataTables
  // (page.info, page.len(-1).draw), que o site da prefeitura carrega.
  it("amplia a tabela paginada por botão para todos os registros", async () => {
    const url = escreverFixture(
      "datatables.html",
      `<!DOCTYPE html><html><body>
        <table id="t"><tbody></tbody></table>
        <div class="dataTables_info" id="t_info"></div>
        <script>
          const total = 30;
          let len = 15;
          function draw() {
            const n = len === -1 ? total : Math.min(len, total);
            document.querySelector("#t tbody").innerHTML = Array.from({ length: n },
              (_, i) => "<tr><td>RREO " + (i + 1) + "</td><td>01/01/2024</td></tr>").join("");
            document.getElementById("t_info").textContent =
              "Mostrando de 1 até " + n + " de " + total + " registros";
          }
          draw();
          const api = {
            page: Object.assign(() => 0, {
              info: () => ({ start: 0, end: len === -1 ? total : len, recordsDisplay: total }),
              len: (n) => { len = n; return { draw }; },
            }),
          };
          window.jQuery = Object.assign((alvo) => ({
            each: (fn) => [document.getElementById("t")].forEach((t, i) => fn(i, t)),
            DataTable: () => api,
          }), { fn: { dataTable: { isDataTable: () => true } } });
        </script>
      </body></html>`,
    );

    const pagina = await coletor.visitarPagina(url, { semCache: true });

    expect(pagina.html).toContain("Mostrando de 1 até 30 de 30 registros");
    expect(pagina.html).toContain("RREO 30");
  });

  it("expande um menu que so mostra os links (ex.: SIC em /e-sic) depois de aberto", async () => {
    const url = escreverFixture(
      "menu.html",
      `<!DOCTYPE html><html><body>
        <button class="menu-toggle">menu</button>
        <nav id="escondido" style="display:none"><a href="/e-sic">SIC</a></nav>
        <script>
          document.querySelector(".menu-toggle").addEventListener("click", () => {
            document.getElementById("escondido").style.display = "block";
          });
        </script>
      </body></html>`,
    );

    const pagina = await coletor.visitarPagina(url, { semCache: true });

    expect(pagina.html).toContain('href="/e-sic"');
  });

  it("nunca clica em botoes dentro de um <form> (nunca envia formulario)", async () => {
    const url = escreverFixture(
      "form.html",
      `<!DOCTYPE html><html><body>
        <form id="busca">
          <button class="menu-toggle" type="submit">menu</button>
        </form>
        <script>
          document.getElementById("busca").addEventListener("submit", function (e) {
            e.preventDefault();
            var idMarcador = "marcador" + "-envio";
            document.body.insertAdjacentHTML("beforeend", '<div id="' + idMarcador + '">ENVIOU</div>');
          });
        </script>
      </body></html>`,
    );

    const pagina = await coletor.visitarPagina(url, { semCache: true });

    // O botao bate no heuristico de "menu", mas esta dentro de um <form> --
    // tem que ter sido ignorado, nao clicado (se tivesse clicado, o
    // submit teria inserido o marcador de envio no corpo da pagina).
    expect(pagina.html).not.toContain("marcador-envio");
  });

  it(
    "espera a tabela terminar de carregar, em vez de concluir pelo estado vazio " +
      "inicial (achado real: RREO/RGF/LDO em paginas SAI)",
    async () => {
      const url = escreverFixture(
        "tabela.html",
        `<!DOCTYPE html><html><body>
          <table><tbody id="corpo"><tr><td colspan="5">Nenhum dado cadastrado</td></tr></tbody></table>
          <script>
            setTimeout(() => {
              document.getElementById("corpo").innerHTML = "<tr><td>LDO - 2026</td></tr>";
            }, 1800);
          </script>
        </body></html>`,
      );

      const pagina = await coletor.visitarPagina(url, { semCache: true });

      expect(pagina.html).toContain("LDO - 2026");
      expect(pagina.html).not.toContain("Nenhum dado cadastrado");
      expect(pagina.conteudoEstavel).toBe(true);
    },
  );

  it("junta as linhas de todas as páginas de uma listagem ngx-pagination (achado real: SAI)", async () => {
    const url = escreverFixture(
      "paginada.html",
      `<!DOCTYPE html><html><body>
        <table><tbody id="corpo"></tbody></table>
        <ul class="ngx-pagination"><li id="prox" class="pagination-next"><a href="javascript:void(0)">Próximo</a></li></ul>
        <script>
          const paginas = [["5º BIMESTRE 2026"], ["6º BIMESTRE 2025"], ["1º BIMESTRE 2024"]];
          let atual = 0;
          function mostrar() {
            document.getElementById("corpo").innerHTML =
              paginas[atual].map((t) => "<tr><td>" + t + "</td></tr>").join("");
            document.getElementById("prox").className =
              "pagination-next" + (atual === paginas.length - 1 ? " disabled" : "");
          }
          document.querySelector("#prox a").addEventListener("click", () => {
            if (atual < paginas.length - 1) { atual++; mostrar(); }
          });
          mostrar();
        </script>
      </body></html>`,
    );

    const pagina = await coletor.visitarPagina(url, { semCache: true });

    expect(pagina.html).toContain("5º BIMESTRE 2026");
    expect(pagina.html).toContain("6º BIMESTRE 2025");
    expect(pagina.html).toContain("1º BIMESTRE 2024");
    expect(pagina.conteudoEstavel).toBe(true);
  });

  it("acha a linha na 2ª página, clica em 'Visualizar arquivo' e captura a URL do PDF sem baixá-lo", async () => {
    // O fetch vai para um domínio externo, mas a rota bloqueia antes de
    // sair: nada chega à rede.
    const url = escreverFixture(
      "sai.html",
      `<!DOCTYPE html><html><body>
        <table><tbody id="corpo"></tbody></table>
        <ul class="ngx-pagination"><li id="prox" class="pagination-next"><a>Próximo</a></li></ul>
        <script>
          const paginas = [
            [["5º BIMESTRE", "2026", "g5"]],
            [["6º BIMESTRE", "2025", "g6"], ["1º BIMESTRE", "2026", "g1"]],
          ];
          let atual = 0;
          function mostrar() {
            document.getElementById("corpo").innerHTML = paginas[atual].map(([p, a, g]) =>
              '<tr><td data-title="Período"><span> ' + p + ' </span></td><td data-title="Ano">' + a +
              '</td><td data-title="Data">30/01/2026</td><td><button type="button" data-g="' + g +
              '">Visualizar arquivo</button></td></tr>').join("");
            document.getElementById("prox").className =
              "pagination-next" + (atual === paginas.length - 1 ? " disabled" : "");
            document.querySelectorAll("button[data-g]").forEach((b) => b.addEventListener("click", () => {
              fetch("https://sai2.io.org.br/Handler.ashx?f=f&query=" + b.dataset.g + ".pdf").catch(() => {});
            }));
          }
          document.querySelector("#prox a").addEventListener("click", () => { atual++; mostrar(); });
          mostrar();
        </script>
      </body></html>`,
    );

    const captura = {
      celulas: { Período: "6º BIMESTRE", Ano: "2025" },
      textoBotao: /visualizar\s+arquivo/i,
      requisicao: /\.pdf(?:$|[?#&])/i,
    };
    const resultado = await coletor.capturarUrlAoClicar(url, captura, { semCache: true });
    expect(resultado.url).toBe("https://sai2.io.org.br/Handler.ashx?f=f&query=g6.pdf");

    const ausente = await coletor.capturarUrlAoClicar(
      url,
      { ...captura, celulas: { Período: "2º BIMESTRE", Ano: "2019" } },
      { semCache: true },
    );
    expect(ausente).toMatchObject({ url: null, motivo: "a linha não foi encontrada na listagem" });
  });

  it("pagina sem menu nem tabela dinamica continua funcionando normalmente", async () => {
    const url = escreverFixture("simples.html", "<!DOCTYPE html><html><body>Ola</body></html>");

    const pagina = await coletor.visitarPagina(url, { semCache: true });

    expect(pagina.html).toContain("Ola");
    expect(pagina.statusHttp).not.toBeNull();
  });
}, 30000);
