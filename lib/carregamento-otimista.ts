// Rodar uma palete na planta de cargas sem esperar pelo servidor (puro, usado no ecrã).

import { empacotar, expandirPedidosEmUnidades } from "@/lib/calc/paletePacking";
import { construirCaixas } from "@/lib/carregamento-caixas";
import type { CarregamentoDetalhe } from "@/lib/carregamento-service";

type DetalheBase = Pick<CarregamentoDetalhe, "pedidos" | "veiculo" | "reboque" | "packing">;

/** Roda já no ecrã (sem esperar pelo servidor): muda a orientação da palete e refaz só o
 * empacotamento da planta. Os restantes números (quantas ainda cabem, sugestões de reboque)
 * ficam como estavam até chegar a resposta do servidor. `tempId` ≠ null = a palete sai da linha
 * (que tem mais do que uma) para uma linha nova de 1, com esse id provisório. */
export function rodarOtimista<D extends DetalheBase>(d: D, pedidoId: number, alvo: "COMPRIDO" | "TRAVES", tempId: number | null): D {
  let pedidos = d.pedidos;
  if (tempId === null) {
    pedidos = pedidos.map((p) => (p.id === pedidoId ? { ...p, orientacao: alvo } : p));
  } else {
    pedidos = pedidos.flatMap((p) =>
      p.id === pedidoId
        ? [{ ...p, quantidade: p.quantidade - 1 }, { ...p, id: tempId, quantidade: 1, orientacao: alvo }]
        : [p],
    );
  }
  pedidos = pedidos.map((p, i) => ({ ...p, ordem: i + 1 }));
  const caixas = construirCaixas(d.veiculo, d.reboque);
  const unidades = expandirPedidosEmUnidades(pedidos.map((p) => ({ ...p, pedidoId: p.id })));
  return { ...d, pedidos, packing: empacotar(caixas, unidades) };
}
