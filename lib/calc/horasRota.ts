// Horas trabalhadas de uma rota e custo fixo por hora — SÓ INFORMATIVO (não entra no custo, no
// rateio nem na margem). Regra do Ricardo: cada noite fora conta 13 h; cada dia sem noite conta
// 8 h, mais as horas extra que existam. Método "Cf = custos fixos anuais ÷ horas de exploração"
// do curso de Gestão de Custos de Transportes.

/** Horas de exploração por ano de um camião. Valor do exercício do curso; ajustar quando se
 * conhecer o real (vira parâmetro editável se o Ricardo aprovar). */
export const HORAS_EXPLORACAO_ANUAIS = 3000;
export const HORAS_POR_NOITE = 13;
export const HORAS_POR_DIA_SEM_NOITE = 8;

export interface ParagemTempo {
  data: Date | string;
  noitesFora: number;
  horasExtra: number;
}

export interface HorasRota {
  /** Dias de calendário da rota (do 1.º ao último dia com paragens, inclusive). */
  dias: number;
  noites: number;
  diasSemNoite: number;
  horasExtra: number;
  horas: number;
}

const diaUtc = (d: Date | string) => {
  const x = new Date(d);
  return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
};

/** Horas configuráveis em Parâmetros; o que faltar usa os valores por defeito. */
export interface ConfigHoras {
  horasPorNoite?: number | null;
  horasPorDiaSemNoite?: number | null;
}

/** Configuração de horas congelada na rota (a da 1.ª paragem que a tenha); sem ela, os valores por
 * defeito — nunca os parâmetros de hoje, para uma alteração só valer para as rotas novas. */
export function configHorasDaRota(snapshots: unknown[]): ConfigHoras {
  for (const s of snapshots) {
    const c = s as ConfigHoras | null;
    if (c && (c.horasPorNoite != null || c.horasPorDiaSemNoite != null)) {
      return { horasPorNoite: c.horasPorNoite, horasPorDiaSemNoite: c.horasPorDiaSemNoite };
    }
  }
  return {};
}

export function horasDaRota(paragens: ParagemTempo[], cfg: ConfigHoras = {}): HorasRota {
  if (paragens.length === 0) return { dias: 0, noites: 0, diasSemNoite: 0, horasExtra: 0, horas: 0 };
  const dias = Math.round((Math.max(...paragens.map((p) => diaUtc(p.data))) - Math.min(...paragens.map((p) => diaUtc(p.data)))) / 86_400_000) + 1;
  const noites = paragens.reduce((s, p) => s + (p.noitesFora || 0), 0);
  const horasExtra = paragens.reduce((s, p) => s + (p.horasExtra || 0), 0);
  const diasSemNoite = Math.max(dias - noites, 0);
  const horas = noites * (cfg.horasPorNoite ?? HORAS_POR_NOITE) + diasSemNoite * (cfg.horasPorDiaSemNoite ?? HORAS_POR_DIA_SEM_NOITE) + horasExtra;
  return { dias, noites, diasSemNoite, horasExtra, horas };
}

/** Custo fixo por hora = custos fixos anuais (veículo + motorista) ÷ horas de exploração anuais. */
export const custoFixoPorHora = (custosFixosAnuais: number, horasAnuais = HORAS_EXPLORACAO_ANUAIS) =>
  horasAnuais > 0 ? custosFixosAnuais / horasAnuais : 0;
