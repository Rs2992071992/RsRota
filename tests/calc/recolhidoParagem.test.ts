import { describe, it, expect } from "vitest";
import { recolhidoDaParagem } from "@/lib/calc/recolhidoParagem";

const base = { paleteComprimentoMm: 1200, paleteLarguraMm: 800, tipoPalete: null, tipoPaleteId: 1, nPaletes: 0 };

describe("recolhidoDaParagem", () => {
  it("descarga pura não recolheu nada", () => {
    expect(recolhidoDaParagem({ ...base, nPaletes: 10, recolha: false, pesoAproximado: 5000 })).toBeNull();
  });

  it("recolha pura: paletes, meias e kg (formato antigo: kg e meias nos campos únicos)", () => {
    const r = recolhidoDaParagem({ ...base, nPaletes: 12, nMeiasPaletes: 3, recolha: true, pesoAproximado: 8400 });
    expect(r).toEqual({ linhas: [{ tipoPaleteId: 1, nPaletes: 12 }], meias: 3, kg: 8400 });
  });

  it("MISTA: só conta o lado recolhido (não a descarga)", () => {
    const r = recolhidoDaParagem({
      ...base,
      nPaletes: 6,
      recolha: true,
      nMeiasPaletes: 2,
      nMeiasPaletesCarregadas: 1,
      pesoAproximado: 3000,
      pesoAproximadoCarregado: 8400,
      paletes: [
        { tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 6, sentido: "ENTREGA" },
        { tipoPaleteId: 2, comprimentoMm: 1200, larguraMm: 1000, nPaletes: 12, sentido: "RECOLHA" },
      ],
    });
    expect(r).toEqual({ linhas: [{ tipoPaleteId: 2, nPaletes: 12 }], meias: 1, kg: 8400 });
  });

  it("MISTA com recolha só de meias: as meias não viram paletes inteiras", () => {
    const r = recolhidoDaParagem({
      ...base,
      nPaletes: 4,
      recolha: true,
      nMeiasPaletesCarregadas: 5,
      paletes: [
        { tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 4, sentido: "ENTREGA" },
      ],
    });
    expect(r?.linhas).toEqual([]);
    expect(r?.meias).toBe(5);
  });
});
