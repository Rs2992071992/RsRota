import { describe, expect, it } from "vitest";
import { avisosDePrazos, estadoPrazo, textoPrazo } from "@/lib/calc/prazosControlo";

const hoje = new Date("2026-12-22T10:00:00Z");

describe("estadoPrazo", () => {
  it("sem data", () => expect(estadoPrazo(null, hoje)).toEqual({ estado: "SEM_DATA", dias: null }));
  it("longe: OK", () => expect(estadoPrazo("2027-06-01", hoje).estado).toBe("OK"));
  it("30 dias: já avisa; 31: não", () => {
    expect(estadoPrazo("2027-01-21", hoje)).toEqual({ estado: "PROXIMO", dias: 30 });
    expect(estadoPrazo("2027-01-22", hoje).estado).toBe("OK");
  });
  it("hoje ainda não está vencido", () => expect(estadoPrazo("2026-12-22", hoje)).toEqual({ estado: "PROXIMO", dias: 0 }));
  it("ontem: vencido", () => expect(estadoPrazo("2026-12-21", hoje)).toEqual({ estado: "VENCIDO", dias: -1 }));
});

describe("textoPrazo", () => {
  it("frases", () => {
    expect(textoPrazo(estadoPrazo("2026-12-22", hoje))).toBe("Vence hoje");
    expect(textoPrazo(estadoPrazo("2026-12-23", hoje))).toBe("Falta 1 dia");
    expect(textoPrazo(estadoPrazo("2027-01-03", hoje))).toBe("Faltam 12 dias");
    expect(textoPrazo(estadoPrazo("2026-12-19", hoje))).toBe("Vencido há 3 dias");
    expect(textoPrazo(estadoPrazo("2027-09-01", hoje))).toBeNull();
  });
});

describe("avisosDePrazos", () => {
  it("só ativos, só a avisar, mais urgentes primeiro", () => {
    const a = avisosDePrazos(
      [
        { id: 1, nome: "Camião 1", matricula: "AA", ativo: true, dataAfericaoTacografo: "2027-01-10" },
        { id: 2, nome: "Camião 2", matricula: "BB", ativo: false, dataAfericaoTacografo: "2026-12-01" },
        { id: 3, nome: "Camião 3", matricula: "CC", ativo: true, dataAfericaoTacografo: "2028-01-01" },
      ],
      [{ id: 9, nome: "Reboque R2", matricula: "RR", ativo: true, dataInspecao: "2026-12-20" }],
      hoje,
    );
    expect(a.map((x) => [x.tipo, x.nome, x.estado, x.dias])).toEqual([
      ["REBOQUE", "Reboque R2", "VENCIDO", -2],
      ["TACOGRAFO", "Camião 1", "PROXIMO", 19],
    ]);
  });
});
