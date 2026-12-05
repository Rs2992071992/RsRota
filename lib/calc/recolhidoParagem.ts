// "O que recolhi nesta paragem" — usado no registo do motorista para lhe mostrar (e pré-preencher na
// descarga seguinte) as paletes e os kg que apanhou antes. Puro, sem React nem Prisma.
import { linhasCargaParagem } from "@/lib/calc/cargaRota";
import { pesoAproximadoCarregadoEfetivo } from "@/lib/calc/perStop";

export interface RecolhidoParagem {
  /** Paletes inteiras recolhidas, por tipo (sem as meias). */
  linhas: { tipoPaleteId: number; nPaletes: number }[];
  /** Meias-paletes recolhidas. */
  meias: number;
  /** Peso recolhido (kg); 0 = não registado. */
  kg: number;
}

type EntradaParagem = Parameters<typeof linhasCargaParagem>[0] & {
  pesoAproximado?: number | null;
  pesoAproximadoCarregado?: number | null;
};

/** Devolve o que a paragem recolheu, ou `null` se não recolheu nada (descarga pura, vazio). */
export function recolhidoDaParagem(p: EntradaParagem): RecolhidoParagem | null {
  // Sem meias aqui: `linhasCargaParagem` junta-as às linhas como "lugares" no chão e perdia-se a
  // contagem real. As meias lêem-se à parte, com a mesma regra (RECOLHA pura antiga guarda-as em
  // `nMeiasPaletes`).
  const { recolhidas, entregues } = linhasCargaParagem({ ...p, nMeiasPaletes: 0, nMeiasPaletesCarregadas: 0 });
  const legadoRecolhaPura = p.recolha === true && entregues.length === 0 && p.nMeiasPaletesCarregadas == null;
  const meias = Math.floor(legadoRecolhaPura ? (p.nMeiasPaletes ?? 0) : (p.nMeiasPaletesCarregadas ?? 0));
  const kg = pesoAproximadoCarregadoEfetivo({
    recolha: p.recolha,
    pesoAproximado: p.pesoAproximado ?? null,
    pesoAproximadoCarregado: p.pesoAproximadoCarregado ?? null,
    paletes: Array.isArray(p.paletes) ? (p.paletes as Parameters<typeof pesoAproximadoCarregadoEfetivo>[0]["paletes"]) : null,
  });

  const linhas = recolhidas.map((l) => ({ tipoPaleteId: l.tipoPaleteId, nPaletes: l.nPaletes }));
  if (linhas.length === 0 && meias <= 0 && !(kg > 0)) return null;
  return { linhas, meias, kg };
}
