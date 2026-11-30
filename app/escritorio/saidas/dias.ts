// Utilidades de datas ("AAAA-MM-DD") para o calendário de saídas. Seguras para o browser
// (sem dependências do servidor).

const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const paraDate = (dia: string) => new Date(`${dia}T00:00:00Z`);
const paraDia = (d: Date) => d.toISOString().slice(0, 10);

export function somarDias(dia: string, n: number): string {
  const d = paraDate(dia);
  d.setUTCDate(d.getUTCDate() + n);
  return paraDia(d);
}

/** Segunda-feira da semana a que o dia pertence. */
export function segundaDaSemana(dia: string): string {
  const s = paraDate(dia).getUTCDay(); // 0 = domingo
  return somarDias(dia, s === 0 ? -6 : 1 - s);
}

export function ehDia(s: string | undefined | null): s is string {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(paraDate(s).getTime());
}

export function nomeDiaCurto(dia: string): string {
  return DIAS_CURTOS[paraDate(dia).getUTCDay()];
}

export const ehFimDeSemana = (dia: string) => {
  const s = paraDate(dia).getUTCDay();
  return s === 0 || s === 6;
};

/** "22/01" */
export function ddmm(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

/** "ter 22/01" */
export function diaCurto(dia: string): string {
  return `${nomeDiaCurto(dia)} ${ddmm(dia)}`;
}

/** "20 – 26 jan 2027" (ou "28 dez – 3 jan 2027") */
export function intervaloSemana(segunda: string): string {
  const fim = somarDias(segunda, 6);
  const a = paraDate(segunda);
  const b = paraDate(fim);
  const mesA = MESES_CURTOS[a.getUTCMonth()];
  const mesB = MESES_CURTOS[b.getUTCMonth()];
  const ini = a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()}` : `${a.getUTCDate()} ${mesA}`;
  return `${ini} – ${b.getUTCDate()} ${mesB} ${b.getUTCFullYear()}`;
}
