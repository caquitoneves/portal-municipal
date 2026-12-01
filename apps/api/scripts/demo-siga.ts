import { readdirSync, readFileSync } from "node:fs";

const origem = new URL("../test/fixtures/d1-siga-105/", import.meta.url);
export const exerciciosD1 = ["2022", "2023", "2024", "2025"] as const;
type ExercicioD1 = (typeof exerciciosD1)[number];

const classificacoes: Record<ExercicioD1, string> = {
  "2022": "12361 ",
  "2023": "10301 ",
  "2024": "12365 ",
  "2025": "04122 ",
};

export function remessaD1(exercicio: ExercicioD1) {
  const files = readdirSync(origem)
    .filter((nome) => nome.endsWith(".txt"))
    // O pagamento em janeiro só pertence ao controle de 2025/2026.
    .filter((nome) => exercicio === "2025" || !nome.startsWith("PagEmp2-"))
    .map((nome) => {
      const original = readFileSync(new URL(nome, origem), "latin1");
      const fimCabecalho = original.indexOf("\n") + 1;
      // Na amostra, 2025 só aparece em campos de exercício, competência, data
      // e referência de licitação dos detalhes. A largura e o cabeçalho não mudam.
      const bytes = Buffer.from(
        original.slice(0, fimCabecalho) +
          original.slice(fimCabecalho).replaceAll("2025", exercicio),
        "latin1",
      );
      if (nome.startsWith("Empenho-")) {
        bytes.write(classificacoes[exercicio], fimCabecalho + 478, "ascii");
        bytes.write("12345678900   1", fimCabecalho + 442, "ascii");
        bytes.write(
          ("Material de consumo (demonstração " + exercicio + ")").padEnd(255),
          fimCabecalho + 106,
          "latin1",
        );
      }
      return { name: nome.replace("2025", exercicio), bytes };
    });
  const scopes = [{ managementUnit: "9001", period: exercicio + "12" }];
  if (exercicio === "2025") scopes.push({ managementUnit: "9001", period: "202601" });
  return { files, scopes };
}
