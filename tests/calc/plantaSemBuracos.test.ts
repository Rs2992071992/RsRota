import { describe, it, expect } from "vitest";
import { empacotar, expandirPedidosEmUnidades, type CaixaInput, type PedidoParaExpandir } from "@/lib/calc/paletePacking";

// Carga real AO-33-PJ (caixa 7500×2480): 1 palete da Tec-santa tecla (1100×900, atravessada)
// seguida de 8 da Tec-apoutada. Antes, o motor escolhia sempre a arrumação "por filas" em
// caso de empate no nº de paletes, e deixava uma bolsa livre de 1380×900 ao lado da 1.ª palete,
// junto à cabine (6400 mm gastos), quando a palete J cabia lá. Agora escolhe a que gasta menos.
const CAIXA: CaixaInput = { id: "veiculo", label: "AO-33-PJ", comprimentoMm: 7500, larguraMm: 2480 };

const ped = (ordem: number, cliente: string, clienteId: number, q: number, c: number, l: number, o?: "AUTO" | "COMPRIDO" | "TRAVES"): PedidoParaExpandir => ({
  pedidoId: ordem,
  clienteId,
  clienteNome: cliente,
  tipoPaleteId: c,
  tipoPaleteNome: `${c}x${l}`,
  comprimentoMm: c,
  larguraMm: l,
  ordem,
  quantidade: q,
  orientacao: o,
});

const PEDIDOS = [
  ped(1, "Tec-santa tecla", 1, 1, 1100, 900, "TRAVES"),
  ped(2, "Tec-apoutada", 2, 4, 1300, 1100, "AUTO"),
  ped(3, "Tec-apoutada", 2, 2, 1100, 900, "AUTO"),
  ped(4, "Tec-apoutada", 2, 1, 1100, 900, "TRAVES"),
  ped(5, "Tec-apoutada", 2, 1, 1100, 900, "TRAVES"),
  ped(6, "Tec-apoutada", 2, 1, 1100, 900, "TRAVES"),
];

describe("planta sem buracos à frente", () => {
  const r = empacotar([CAIXA], expandirPedidosEmUnidades(PEDIDOS));

  it("continua a colocar todas as 10 paletes", () => {
    expect(r.colocados).toHaveLength(10);
    expect(r.naoColocados).toHaveLength(0);
  });

  it("gasta bastante menos comprimento (antes 6400 mm)", () => {
    expect(r.caixas[0].comprimentoUsadoMm).toBeLessThanOrEqual(5500);
  });

  it("a 1.ª fila, junto à cabine, fica praticamente completa (antes só tinha 1 palete de 1100 mm)", () => {
    const primeiraFila = r.colocados.filter((p) => p.y === 0);
    const largura = primeiraFila.reduce((s, p) => s + p.larguraOcupada, 0);
    expect(largura).toBeGreaterThanOrEqual(2200); // de 2480 mm
  });

  it("nunca coloca menos paletes só para gastar menos comprimento", () => {
    // 18 paletes 1200×800 cabem na caixa (6 filas de 3, ou 9 de 2): o motor deve colocá-las todas.
    const todas = empacotar([CAIXA], expandirPedidosEmUnidades([ped(1, "X", 1, 18, 1200, 800)]));
    expect(todas.colocados).toHaveLength(18);
  });
});
