import { describe, expect, it } from "vitest";
import {
  countBusinessDays,
  dateInBahia,
  deadline,
  newProtocol,
  remainingDays,
  sicTerms,
} from "./terms.ts";

describe("prazos de atendimento da demonstração", () => {
  it("exclui o dia inicial, conta dias corridos e transfere apenas o vencimento", () => {
    expect(deadline("2026-12-05", sicTerms.response)).toBe("2026-12-28");
    expect(deadline("2026-12-05", sicTerms.response, ["2026-12-28"])).toBe("2026-12-29");
    expect(deadline("2026-12-05", sicTerms.response + sicTerms.extension)).toBe("2027-01-04");
    expect(remainingDays("2026-12-04", "2026-12-24")).toBe(20);
    expect(dateInBahia(new Date("2026-12-05T01:30:00Z"))).toBe("2026-12-04");
  });
  it("conta dias úteis do edital sem o dia de publicação e com feriados do órgão", () => {
    expect(countBusinessDays("2026-12-23", "2026-12-29")).toBe(3);
    expect(countBusinessDays("2026-12-23", "2026-12-29", ["2026-12-28"])).toBe(2);
    expect(countBusinessDays("2026-12-29", "2026-12-23")).toBe(0);
  });
  it("emite protocolo separado da chave de acompanhamento", () => {
    const result = newProtocol("SIC", "2026-05-01");
    expect(result.protocol).toMatch(/^SIC-2026-[0-9A-F]{16}$/);
    expect(result.token).toHaveLength(43);
    expect(result.hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
