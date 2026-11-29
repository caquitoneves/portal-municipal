import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

  beforeEach(async () => {
    diretorio = mkdtempSync(join(tmpdir(), "diag-coletor-"));
    coletor = await criarColetor(join(diretorio, ".cache"));
  });

  afterEach(async () => {
    await coletor.encerrar();
    rmSync(diretorio, { recursive: true, force: true });
  });

  function escreverFixture(nome: string, html: string): string {
    const caminho = join(diretorio, nome);
    writeFileSync(caminho, html, "utf8");
    return pathToFileURL(caminho).href;
  }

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

  it("pagina sem menu nem tabela dinamica continua funcionando normalmente", async () => {
    const url = escreverFixture("simples.html", "<!DOCTYPE html><html><body>Ola</body></html>");

    const pagina = await coletor.visitarPagina(url, { semCache: true });

    expect(pagina.html).toContain("Ola");
    expect(pagina.statusHttp).not.toBeNull();
  });
}, 30000);
