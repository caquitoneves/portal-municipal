import { expect, it } from "vitest";
import { estimatedRadarScore, type RadarItem } from "./radar.ts";

const items = [
  { id: "receitas", weight: 30, status: "passed" },
  { id: "despesas", weight: 30, status: "failed" },
  { id: "relatorio-rreo", weight: 25, status: "missing" },
  { id: "ouvidoria-contatos", weight: 10, status: "outside" },
] satisfies Pick<RadarItem, "id" | "weight" | "status">[];

it("aplica o mesmo cálculo no cenário real e no hipotético sem modificar os itens", () => {
  expect(estimatedRadarScore(items)).toEqual({ score: 50, eligibleWeight: 85, verifiedWeight: 60 });
  expect(estimatedRadarScore(items, new Set(["despesas", "ouvidoria-contatos"]))).toEqual({
    score: 100,
    eligibleWeight: 85,
    verifiedWeight: 60,
  });
  expect(estimatedRadarScore(items, new Set(["relatorio-rreo"]))).toEqual({
    score: 64.7,
    eligibleWeight: 85,
    verifiedWeight: 85,
  });
  expect(estimatedRadarScore(items).score).toBe(50);
});

it("só calcula a nota quando existe peso verificado no cenário", () => {
  const undocumented = items.filter((item) => item.status === "missing");
  expect(estimatedRadarScore(undocumented).score).toBeNull();
  expect(estimatedRadarScore(undocumented, new Set(["relatorio-rreo"])).score).toBe(100);
});
