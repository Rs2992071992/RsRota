// Fonte única do motor de carga: estes ficheiros vivem no site (lib/calc) e a app Android do
// motorista usa uma CÓPIA gerada (src/lib/calc), só com o import `@/lib/calc/` trocado por `./`.
// `npm run sync:android` gera a cópia; o teste tests/calc/androidCalcSync.test.ts falha se divergirem.
export const FICHEIROS_PARTILHADOS = ["paletePacking.ts", "cargaRota.ts", "resumoErros.ts"] as const;

/** Conteúdo do ficheiro do site já adaptado para a app Android (fins de linha normalizados em LF). */
export function paraAndroid(conteudoSite: string): string {
  return conteudoSite.replace(/\r\n/g, "\n").replaceAll('"@/lib/calc/', '"./');
}
