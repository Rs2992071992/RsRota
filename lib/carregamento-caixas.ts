// Caixas de carga (veículo + reboque anexado) para o motor de empacotamento.
// Puro (sem Prisma): usado também no ecrã da planta de cargas.

import type { CaixaInput } from "@/lib/calc/paletePacking";

/** Constrói a lista de caixas (veículo + reboque anexado, por esta ordem) para
 * o motor de empacotamento. Veículo sem comprimento/largura definidos não entra. */
export function construirCaixas(
  veiculo: { nome: string; caixaComprimentoMm: number | null; caixaLarguraMm: number | null },
  reboque: { id: number; nome: string; comprimentoMm: number; larguraMm: number } | null,
): CaixaInput[] {
  const caixas: CaixaInput[] = [];
  if (veiculo.caixaComprimentoMm != null && veiculo.caixaLarguraMm != null) {
    caixas.push({
      id: "veiculo",
      label: veiculo.nome,
      comprimentoMm: veiculo.caixaComprimentoMm,
      larguraMm: veiculo.caixaLarguraMm,
    });
  }
  if (reboque) {
    caixas.push({
      id: `reboque-${reboque.id}`,
      label: reboque.nome,
      comprimentoMm: reboque.comprimentoMm,
      larguraMm: reboque.larguraMm,
    });
  }
  return caixas;
}
