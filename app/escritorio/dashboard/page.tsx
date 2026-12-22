import Link from "next/link";
import { prisma } from "@/lib/db";
import { avisosDePrazos } from "@/lib/calc/prazosControlo";
import { carregarBase, carregarDashboard, carregarPoupancaEspanha } from "@/lib/dashboard-service";
import { fmtEuro, fmtNum } from "@/lib/format";
import {
  GraficoCustoReceita,
  GraficoEstrutura,
  GraficoEvolucao,
  GraficoRanking,
} from "./Charts";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const base = await carregarBase();
  const [d, espanha, veiculosPrazo, reboquesPrazo] = await Promise.all([
    carregarDashboard(base),
    carregarPoupancaEspanha(base),
    prisma.veiculo.findMany({ select: { id: true, nome: true, matricula: true, ativo: true, dataAfericaoTacografo: true } }),
    prisma.reboque.findMany({ select: { id: true, nome: true, matricula: true, ativo: true, dataInspecao: true } }),
  ]);
  const avisosPrazo = avisosDePrazos(veiculosPrazo, reboquesPrazo);
  const caixaAvisos = avisosPrazo.length > 0 && (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
      <h2 className="mb-2 font-semibold text-amber-900">⚠️ Prazos a acabar</h2>
      <ul className="space-y-1 text-sm">
        {avisosPrazo.map((a) => (
          <li key={`${a.tipo}-${a.nome}`}>
            <Link href={a.href} className="underline">
              {a.tipo === "TACOGRAFO" ? "Aferição do tacógrafo" : "Inspeção do reboque"} — {a.nome}
              {a.matricula ? ` (${a.matricula})` : ""}
            </Link>
            :{" "}
            <span className={a.estado === "VENCIDO" ? "font-semibold text-red-700" : "text-amber-900"}>
              {a.dias < 0
                ? `vencida há ${-a.dias} dia${a.dias === -1 ? "" : "s"}`
                : a.dias === 0
                  ? "vence hoje"
                  : `faltam ${a.dias} dia${a.dias === 1 ? "" : "s"}`}
            </span>{" "}
            <span className="text-gray-500">(prazo {a.prazo.split("-").reverse().join("/")})</span>
          </li>
        ))}
      </ul>
    </div>
  );

  if (d.kpis.nRotas === 0) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        {caixaAvisos}
        <div className="card text-gray-500">
          Ainda não há rotas registadas. Comece por{" "}
          <Link href="/escritorio/importar" className="text-brand underline">
            importar o Excel
          </Link>{" "}
          ou registar paragens.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Dashboard de Rentabilidade</h1>
      {caixaAvisos}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        <Kpi titulo="Rotas" valor={fmtNum(d.kpis.nRotas)} />
        <Kpi titulo="KM totais" valor={fmtNum(d.kpis.kmTotais)} />
        <Kpi titulo="Custo total" valor={fmtEuro(d.kpis.custoTotal)} />
        <Kpi titulo="Receita total" valor={fmtEuro(d.kpis.receitaTotal)} />
        <Kpi
          titulo="Lucro total"
          valor={fmtEuro(d.kpis.lucroTotal)}
          cor={d.kpis.lucroTotal < 0 ? "text-red-600" : "text-green-600"}
        />
        <Kpi titulo="Margem média" valor={`${d.kpis.margemMedia.toFixed(1)} %`} />
        <Kpi
          titulo="Rotas em prejuízo"
          valor={fmtNum(d.kpis.nPrejuizo)}
          cor={d.kpis.nPrejuizo > 0 ? "text-red-600" : "text-green-600"}
        />
      </div>

      {/* Km a vazio (camião sem carga: paragens com tipo de veículo VAZIO) */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        <Kpi titulo="KM a vazio" valor={fmtNum(d.kpis.kmVazio)} />
        <Kpi titulo="% KM a vazio" valor={`${d.kpis.pctKmVazio.toFixed(1)} %`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 font-semibold">Evolução mensal</h2>
          <GraficoEvolucao dados={d.evolucaoMensal} />
        </div>
        <Link href="/escritorio/dashboard/despesas" className="card block transition hover:shadow-md">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Estrutura de custos</h2>
            <span className="text-xs text-brand underline">Ver detalhe por rota →</span>
          </div>
          <GraficoEstrutura dados={d.estruturaCustos} />
        </Link>
        <div className="card">
          <h2 className="mb-3 font-semibold">Custo vs. receita por rota</h2>
          <GraficoCustoReceita dados={d.custoVsReceita} />
        </div>
        <div className="card">
          <h2 className="mb-3 font-semibold">Rotas menos rentáveis</h2>
          <GraficoRanking dados={d.rankingMenosRentaveis} />
        </div>
      </div>

      {/* Poupança combustível Espanha (informativo) — só aparece se houver dados */}
      {espanha.litrosTotal > 0 && (
        <Link
          href="/escritorio/dashboard/espanha"
          className="card block transition hover:shadow-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">💡 Poupança combustível — Espanha</h2>
            <span className="text-xs text-brand underline">Ver detalhe →</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <p className="text-xs text-gray-500">Últimos 12 meses</p>
              <p className={`text-lg font-bold ${espanha.totalUltimos12Meses < 0 ? "text-red-600" : "text-green-600"}`}>
                {fmtEuro(espanha.totalUltimos12Meses)}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Total acumulado</p>
              <p className={`text-lg font-bold ${espanha.totalGeral < 0 ? "text-red-600" : "text-green-600"}`}>
                {fmtEuro(espanha.totalGeral)}
              </p>
            </div>
          </div>
        </Link>
      )}

      {/* Rentabilidade por cliente */}
      <div className="card scroll-fade-x overflow-x-auto">
        <h2 className="mb-3 font-semibold">Rentabilidade por cliente</h2>
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="th">Cliente</th>
              <th className="th text-right">Custo atribuído</th>
              <th className="th text-right">Receita</th>
              <th className="th text-right">Lucro</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {d.porCliente.map((c) => (
              <tr key={c.cliente}>
                <td className="td font-medium">{c.cliente}</td>
                <td className="td text-right">{fmtEuro(c.custo)}</td>
                <td className="td text-right">{fmtEuro(c.receita)}</td>
                <td className={`td text-right font-semibold ${c.lucro < 0 ? "text-red-600" : "text-green-600"}`}>
                  {fmtEuro(c.lucro)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Kpi({ titulo, valor, cor }: { titulo: string; valor: string; cor?: string }) {
  return (
    <div className="card">
      <p className="text-xs text-gray-500">{titulo}</p>
      <p className={`text-lg font-bold ${cor ?? ""}`}>{valor}</p>
    </div>
  );
}
