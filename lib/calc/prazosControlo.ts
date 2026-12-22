// Prazos de controlo: próxima inspeção do reboque e próxima aferição do tacógrafo.
// A data guardada é o PRAZO (o dia limite); avisa-se 30 dias antes e fica "vencido" depois.
// Puro (sem Prisma/React).

export const DIAS_AVISO = 30;

export type EstadoPrazo = "OK" | "PROXIMO" | "VENCIDO" | "SEM_DATA";

export interface ResultadoPrazo {
  estado: EstadoPrazo;
  /** Dias até ao prazo (negativo = já passou). null sem data. */
  dias: number | null;
}

const DIA_MS = 86_400_000;
const diaUtc = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

export function estadoPrazo(
  prazo: Date | string | null | undefined,
  hoje: Date = new Date(),
  diasAviso: number = DIAS_AVISO,
): ResultadoPrazo {
  if (!prazo) return { estado: "SEM_DATA", dias: null };
  const p = new Date(prazo);
  if (Number.isNaN(p.getTime())) return { estado: "SEM_DATA", dias: null };
  const dias = Math.round((diaUtc(p) - diaUtc(hoje)) / DIA_MS);
  if (dias < 0) return { estado: "VENCIDO", dias };
  if (dias <= diasAviso) return { estado: "PROXIMO", dias };
  return { estado: "OK", dias };
}

/** "Vencido há 3 dias" / "Vence hoje" / "Faltam 12 dias" — null se não há nada a avisar. */
export function textoPrazo(r: ResultadoPrazo): string | null {
  if (r.dias === null || r.estado === "OK" || r.estado === "SEM_DATA") return null;
  if (r.dias < 0) return `Vencido há ${-r.dias} dia${r.dias === -1 ? "" : "s"}`;
  if (r.dias === 0) return "Vence hoje";
  return `Falta${r.dias === 1 ? "" : "m"} ${r.dias} dia${r.dias === 1 ? "" : "s"}`;
}

export interface AvisoPrazo {
  tipo: "TACOGRAFO" | "REBOQUE";
  /** Nome do veículo ou do reboque. */
  nome: string;
  matricula: string | null;
  estado: "PROXIMO" | "VENCIDO";
  dias: number;
  prazo: string; // yyyy-mm-dd
  href: string;
}

/** Avisos a mostrar (só ativos com prazo vencido ou a menos de 30 dias), mais urgentes primeiro. */
export function avisosDePrazos(
  veiculos: { id: number; nome: string; matricula: string | null; ativo: boolean; dataAfericaoTacografo?: Date | string | null }[],
  reboques: { id: number; nome: string; matricula: string | null; ativo: boolean; dataInspecao?: Date | string | null }[],
  hoje: Date = new Date(),
): AvisoPrazo[] {
  const avisos: AvisoPrazo[] = [];
  const juntar = (
    tipo: AvisoPrazo["tipo"],
    nome: string,
    matricula: string | null,
    data: Date | string | null | undefined,
    href: string,
  ) => {
    const r = estadoPrazo(data, hoje);
    if ((r.estado === "PROXIMO" || r.estado === "VENCIDO") && r.dias !== null) {
      avisos.push({ tipo, nome, matricula, estado: r.estado, dias: r.dias, prazo: new Date(data as Date | string).toISOString().slice(0, 10), href });
    }
  };
  for (const v of veiculos) if (v.ativo) juntar("TACOGRAFO", v.nome, v.matricula, v.dataAfericaoTacografo, `/escritorio/veiculos/${v.id}`);
  for (const r of reboques) if (r.ativo) juntar("REBOQUE", r.nome, r.matricula, r.dataInspecao, "/escritorio/reboques");
  return avisos.sort((a, b) => a.dias - b.dias);
}
