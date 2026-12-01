import { describe, expect, it } from "vitest";
import { lrfDeadlines } from "./rules.ts";
describe("calendário fiscal da demonstração", () => {
  it("leva o encerramento do bimestre e do quadrimestre 30 dias à frente", () => {
    const deadlines = lrfDeadlines("2026-11-28");
    expect(deadlines).toEqual([
      expect.objectContaining({ kind: "rreo", due: "2026-11-30", critical: true }),
      expect.objectContaining({ kind: "rgf", due: "2027-01-30", critical: false }),
    ]);
    expect(lrfDeadlines("2026-12-01").map((row) => row.due)).toEqual(["2027-01-30", "2027-01-30"]);
  });
});
