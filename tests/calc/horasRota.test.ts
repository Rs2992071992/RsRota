import { describe, it, expect } from "vitest";
import { configHorasDaRota, horasDaRota, custoFixoPorHora } from "@/lib/calc/horasRota";

const p = (data: string, noitesFora = 0, horasExtra = 0) => ({ data, noitesFora, horasExtra });

describe("horasDaRota", () => {
  it("rota de 1 dia sem noite: 8 h", () => {
    expect(horasDaRota([p("2026-12-01"), p("2026-12-01")]).horas).toBe(8);
  });
  it("3 dias, 2 noites e 1 h extra: 13 + 13 + 8 + 1 = 35 h", () => {
    const r = horasDaRota([p("2026-12-01", 1), p("2026-12-02", 1), p("2026-12-03", 0, 1)]);
    expect(r).toMatchObject({ dias: 3, noites: 2, diasSemNoite: 1, horasExtra: 1, horas: 35 });
  });
  it("conta os dias pelo intervalo, mesmo sem paragem num dia", () => {
    expect(horasDaRota([p("2026-12-01"), p("2026-12-03")]).dias).toBe(3);
  });
  it("sem paragens: 0", () => {
    expect(horasDaRota([]).horas).toBe(0);
  });
});

describe("custoFixoPorHora", () => {
  it("exercício do curso: (14 400 + 4 000 + 500 + 2 500 + 11 100) ÷ 3 000 = 10,83 €/h", () => {
    expect(custoFixoPorHora(32500)).toBeCloseTo(10.8333, 3);
  });
});

describe("configuração congelada por rota", () => {
  it("usa as horas do snapshot da rota; sem snapshot, 13 e 8 (não os parâmetros de hoje)", () => {
    const paragens = [{ data: "2026-12-01", noitesFora: 1, horasExtra: 0 }, { data: "2026-12-02", noitesFora: 0, horasExtra: 0 }];
    expect(horasDaRota(paragens, configHorasDaRota([null, {}])).horas).toBe(13 + 8);
    expect(horasDaRota(paragens, configHorasDaRota([{ horasPorNoite: 12, horasPorDiaSemNoite: 9 }])).horas).toBe(12 + 9);
  });
});
