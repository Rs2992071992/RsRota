// Cores da planta de carga — partilhadas pelo ecrã (components/CarregamentoFloorPlan.tsx) e pelo
// PDF (lib/pdf/PlantaCargaDocument.tsx), para o mesmo cliente/tipo de palete ter a mesma cor nos dois.
// Puro (sem React) para poder ser usado nos dois.

// Paleta categórica fixa (8 cores) — atribuída por ordem de 1.ª aparição do cliente no
// carregamento (nunca reordenada por tamanho/frequência). Nunca depende só da cor: cada
// retângulo tem texto + legenda, para acessibilidade e para não ambiguar com mais de 8 clientes.
export const CORES_CATEGORICAS = [
  "#2a78d6",
  "#008300",
  "#e87ba4",
  "#eda100",
  "#1baf7a",
  "#eb6834",
  "#4a3aa7",
  "#e34948",
];

/** Variação de tom por LINHA de pedido do mesmo cliente (tipos de palete diferentes ficam com
 * tons diferentes da cor do cliente; a 1.ª linha fica com a cor base). */
export const VARIACOES_LINHA = [0, 0.32, -0.28, 0.52, -0.45];

/** Mistura a cor com branco (k > 0) ou preto (k < 0); k em [-1, 1]. */
export function variar(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const alvo = k >= 0 ? 255 : 0;
  const t = Math.min(Math.abs(k), 1);
  const canal = (c: number) => Math.round(c + (alvo - c) * t);
  const r = canal((n >> 16) & 255);
  const g = canal((n >> 8) & 255);
  const b = canal(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Cor do texto sobre um fundo: branco em fundos escuros, escuro em fundos claros. */
export function corTexto(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.62 ? "#1a202c" : "#ffffff";
}

/** Cor de uma linha de pedido: cor base do cliente (pelo índice do cliente) com o tom da linha. */
export function corDaLinhaDe(indiceCliente: number, indiceLinha: number): string {
  const base = CORES_CATEGORICAS[Math.max(indiceCliente, 0) % CORES_CATEGORICAS.length];
  return variar(base, VARIACOES_LINHA[Math.max(indiceLinha, 0) % VARIACOES_LINHA.length]);
}

/** "1200x800" → "1200×800". */
export const dimensao = (nome: string) => nome.replace(/x/gi, "×");
