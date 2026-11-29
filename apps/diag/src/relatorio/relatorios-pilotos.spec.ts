import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gerarDiagnostico } from "../cli.ts";
import { montarRelatorio } from "./relatorio.ts";

const DATA = "2026-11-29";
const MOTIVO = "reprocessamento em modo somente cache; nenhuma requisição de rede foi feita";
const FIXTURES = join(import.meta.dirname, "../../test/fixtures/pilotos/relatorios");

const PILOTOS = [
  { ibge: "2900603", slug: "aiquara" },
  { ibge: "2913002", slug: "ibitiara" },
  { ibge: "2918308", slug: "jitauna" },
  { ibge: "2924306", slug: "piata" },
  { ibge: "2930808", slug: "souto-soares" },
];

describe("relatórios reproduzíveis dos cinco pilotos", () => {
  for (const piloto of PILOTOS) {
    it(`${piloto.slug}: reproduz o relatório oficial sem afirmar coleta do portal`, () => {
      const diagnostico = gerarDiagnostico({ ibge: piloto.ibge });
      const evidencias = JSON.parse(
        readFileSync(join(FIXTURES, piloto.slug, "evidencias.json"), "utf8"),
      );
      const relatorio = montarRelatorio(
        diagnostico.resultado,
        diagnostico.comparaveis,
        DATA,
        undefined,
        evidencias,
        MOTIVO,
      );
      const esperado = readFileSync(join(FIXTURES, piloto.slug, "relatorio.md"), "utf8");

      expect(relatorio).toBe(esperado);
      expect(relatorio).toContain("## Coleta do portal não concluída");
      expect(relatorio).toContain(
        "Quais critérios essenciais: consulte o Radar da Transparência (o CSV oficial não informa)",
      );
    });
  }
});
