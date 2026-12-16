// Semana de trabalho por camião, para o PDF que se entrega aos motoristas.
import { prisma } from "@/lib/db";
import { includePedido } from "@/lib/saidas-service";
import { somarDias } from "@/app/escritorio/saidas/dias";

export interface ParagemSemana {
  cliente: string;
  destino: string;
  morada: string;
  paletes: number;
  /** "10 × 1200x800, 4 × 1300x1100" */
  detalhePaletes: string;
  notas: string | null;
}

export interface DiaSemana {
  dia: string;
  saida: { reboque: string | null; volta: string | null; porConfirmar: boolean; notas: string | null; paragens: ParagemSemana[] } | null;
  indisponivel: string | null;
}

export interface SemanaCamiao {
  veiculo: string;
  matricula: string | null;
  dias: DiaSemana[];
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const data = (dia: string) => new Date(`${dia}T00:00:00Z`);

/** Camiões com saídas na semana que começa em `segunda` (por ordem de nome). */
export async function carregarSemanaCamioes(segunda: string): Promise<SemanaCamiao[]> {
  const periodo = { gte: data(segunda), lte: data(somarDias(segunda, 6)) };
  const [saidas, indisponibilidades] = await Promise.all([
    prisma.saida.findMany({
      where: { dia: periodo, estado: { not: "CANCELADA" } },
      include: {
        veiculo: true,
        reboque: true,
        voltaModelo: true,
        pedidos: { orderBy: { ordem: "asc" }, include: { pedido: { include: includePedido } } },
      },
    }),
    prisma.indisponibilidadeVeiculo.findMany({ where: { dia: periodo } }),
  ]);

  const veiculos = new Map(saidas.map((s) => [s.veiculoId, s.veiculo]));
  return [...veiculos.values()]
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt"))
    .map((v) => ({
      veiculo: v.nome,
      matricula: v.matricula,
      dias: Array.from({ length: 7 }, (_, i) => somarDias(segunda, i))
        .map((dia): DiaSemana => {
          const s = saidas.find((x) => x.veiculoId === v.id && iso(x.dia) === dia);
          const ind = indisponibilidades.find((x) => x.veiculoId === v.id && iso(x.dia) === dia);
          return {
            dia,
            indisponivel: ind ? ind.motivo || "Indisponível" : null,
            saida: s
              ? {
                  reboque: s.reboque?.nome ?? null,
                  volta: s.voltaModelo?.nome ?? null,
                  porConfirmar: s.estado !== "CONFIRMADA",
                  notas: s.notas,
                  paragens: s.pedidos.map(({ pedido: p }) => ({
                    cliente: p.cliente.nome,
                    destino: p.destinoNome,
                    morada: p.destinoMorada || p.destino?.morada || "",
                    paletes: p.linhas.reduce((a, l) => a + l.quantidade, 0),
                    detalhePaletes: p.linhas.map((l) => `${l.quantidade} × ${l.tipoPalete.nome}`).join(", "),
                    notas: p.notas,
                  })),
                }
              : null,
          };
        })
        // Fim de semana só aparece se houver trabalho ou indisponibilidade.
        .filter((d, i) => i < 5 || d.saida || d.indisponivel),
    }));
}
