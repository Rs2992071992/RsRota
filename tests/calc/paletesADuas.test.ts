import { describe, it, expect } from "vitest";
import { empacotar, expandirPedidosEmUnidades, type CaixaInput, type PedidoParaExpandir } from "@/lib/calc/paletePacking";

// Preferência por defeito: as paletes em Automática ficam com o lado maior ao través, ou seja
// as de 1200×800 a DUAS por fila (1200 de través), e não a três (800 de través) — mas só enquanto
// isso não custar paletes.
const CAMIAO: CaixaInput = { id: "veiculo", label: "Camião", comprimentoMm: 7500, larguraMm: 2480 };

const pedido = (q: number, c: number, l: number, o?: "AUTO" | "COMPRIDO" | "TRAVES"): PedidoParaExpandir => ({
  pedidoId: 1,
  clienteId: 1,
  clienteNome: "X",
  tipoPaleteId: 1,
  tipoPaleteNome: `${c}x${l}`,
  comprimentoMm: c,
  larguraMm: l,
  ordem: 1,
  quantidade: q,
  orientacao: o,
});

const porFila = (r: ReturnType<typeof empacotar>) => {
  const filas = new Map<number, number>();
  for (const p of r.colocados) filas.set(p.y, (filas.get(p.y) ?? 0) + 1);
  return [...filas.values()];
};

describe("1200×800 a duas por fila por defeito", () => {
  it("12 paletes ficam todas atravessadas (1200 de través): 6 filas de 2", () => {
    const r = empacotar([CAMIAO], expandirPedidosEmUnidades([pedido(12, 1200, 800)]));
    expect(r.colocados).toHaveLength(12);
    expect(r.colocados.every((p) => p.larguraOcupada === 1200 && p.comprimentoOcupado === 800)).toBe(true);
    expect(porFila(r)).toEqual([2, 2, 2, 2, 2, 2]);
  });

  it("18 paletes (a carga cheia) também ficam a duas por fila: 9 filas", () => {
    const r = empacotar([CAMIAO], expandirPedidosEmUnidades([pedido(18, 1200, 800)]));
    expect(r.colocados).toHaveLength(18);
    expect(r.naoColocados).toHaveLength(0);
    expect(porFila(r).every((n) => n === 2)).toBe(true);
  });

  it("salvaguarda: se a duas por fila NÃO couberem todas, usa três (nunca se perde uma palete)", () => {
    // Caixa de 6000 mm: 15 paletes a 3 por fila = 5 filas × 1200 = 6000 (cabem); a 2 por fila seriam
    // 8 filas × 800 = 6400 (só 14 cabem).
    const curta: CaixaInput = { id: "veiculo", label: "Curta", comprimentoMm: 6000, larguraMm: 2480 };
    const r = empacotar([curta], expandirPedidosEmUnidades([pedido(15, 1200, 800)]));
    expect(r.colocados).toHaveLength(15);
    expect(r.colocados.some((p) => p.larguraOcupada === 800)).toBe(true);
    // e com 14 já volta a ficar tudo a duas por fila
    const r14 = empacotar([curta], expandirPedidosEmUnidades([pedido(14, 1200, 800)]));
    expect(r14.colocados).toHaveLength(14);
    expect(r14.colocados.every((p) => p.larguraOcupada === 1200)).toBe(true);
  });

  it("a orientação escolhida à mão (COMPRIDO = 3 por fila) é sempre respeitada", () => {
    const r = empacotar([CAMIAO], expandirPedidosEmUnidades([pedido(12, 1200, 800, "COMPRIDO")]));
    expect(r.colocados).toHaveLength(12);
    expect(r.colocados.every((p) => p.larguraOcupada === 800 && p.comprimentoOcupado === 1200)).toBe(true);
    expect(porFila(r)).toEqual([3, 3, 3, 3]);
  });

  it("paletes que só cabem uma ao través (1300×1100) não mudam: continuam a duas por fila de lado", () => {
    const r = empacotar([CAMIAO], expandirPedidosEmUnidades([pedido(4, 1300, 1100)]));
    expect(r.colocados).toHaveLength(4);
    expect(r.colocados.every((p) => p.larguraOcupada === 1100 && p.comprimentoOcupado === 1300)).toBe(true);
  });
});
