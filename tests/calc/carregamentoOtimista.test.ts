import { describe, expect, it } from "vitest";
import { rodarOtimista } from "@/lib/carregamento-otimista";
import { construirCaixas } from "@/lib/carregamento-caixas";
import { empacotar, expandirPedidosEmUnidades } from "@/lib/calc/paletePacking";

const veiculo = { id: 1, nome: "Camião", matricula: null, caixaComprimentoMm: 7200, caixaLarguraMm: 2480 };
const linha = (id: number, quantidade: number, orientacao: "AUTO" | "COMPRIDO" | "TRAVES" = "AUTO") => ({
  id, ordem: id, quantidade, clienteId: 1, clienteNome: "A", tipoPaleteId: 1, tipoPaleteNome: "1200x800",
  comprimentoMm: 1200, larguraMm: 800, orientacao,
});
const base = (pedidos: ReturnType<typeof linha>[]) => ({
  veiculo, reboque: null, pedidos,
  packing: empacotar(construirCaixas(veiculo, null), []),
});

describe("rodarOtimista", () => {
  it("linha de 1 palete: só muda a orientação", () => {
    const r = rodarOtimista(base([linha(1, 1), linha(2, 3)]), 1, "TRAVES", null);
    expect(r.pedidos.map((p) => [p.id, p.quantidade, p.orientacao])).toEqual([[1, 1, "TRAVES"], [2, 3, "AUTO"]]);
  });
  it("linha de várias: separa 1 palete logo a seguir, com o id provisório", () => {
    const r = rodarOtimista(base([linha(1, 4), linha(2, 3)]), 1, "TRAVES", -1);
    expect(r.pedidos.map((p) => [p.id, p.quantidade, p.orientacao, p.ordem])).toEqual([
      [1, 3, "AUTO", 1], [-1, 1, "TRAVES", 2], [2, 3, "AUTO", 3],
    ]);
  });
  it("o total de paletes colocadas bate com o empacotamento do mesmo pedido", () => {
    const r = rodarOtimista(base([linha(1, 4), linha(2, 3)]), 1, "TRAVES", -1);
    const esperado = empacotar(construirCaixas(veiculo, null), expandirPedidosEmUnidades(r.pedidos.map((p) => ({ ...p, pedidoId: p.id }))));
    expect(r.packing.colocados.length).toBe(esperado.colocados.length);
    expect(r.packing.colocados.length).toBe(7);
  });
  it("não altera o original", () => {
    const b = base([linha(1, 4)]);
    rodarOtimista(b, 1, "TRAVES", -1);
    expect(b.pedidos).toHaveLength(1);
  });
});
