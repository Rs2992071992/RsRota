"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PedidoForm, { type DestinoSugerido } from "../PedidoForm";
import SaidasNav from "../SaidasNav";
import { chamarApi, type PedidoVista } from "../tipos";
import { ddmm } from "../dias";

const ESTADOS: Record<string, { rotulo: string; cor: string }> = {
  PENDENTE: { rotulo: "Pendente", cor: "bg-amber-100 text-amber-800" },
  ACEITE: { rotulo: "Por planear", cor: "bg-blue-100 text-blue-800" },
  PLANEADO: { rotulo: "Planeado", cor: "bg-green-100 text-green-800" },
  EM_ROTA: { rotulo: "Em rota", cor: "bg-indigo-100 text-indigo-800" },
  ENTREGUE: { rotulo: "Entregue", cor: "bg-gray-100 text-gray-600" },
  CANCELADO: { rotulo: "Cancelado", cor: "bg-red-100 text-red-700" },
};

export default function PedidosManager({
  pedidos,
  clientes,
  tiposPalete,
  destinos,
  hoje,
}: {
  pedidos: PedidoVista[];
  clientes: { id: number; nome: string }[];
  tiposPalete: { id: number; nome: string }[];
  destinos: DestinoSugerido[];
  hoje: string;
}) {
  const router = useRouter();
  const [filtro, setFiltro] = useState("");
  const [form, setForm] = useState<{ inicial?: PedidoVista } | null>(null);
  const [erro, setErro] = useState("");

  const lista = filtro ? pedidos.filter((p) => p.estado === filtro) : pedidos;

  async function acao(fn: () => Promise<{ ok: boolean; erro: string | null }>) {
    setErro("");
    const r = await fn();
    if (!r.ok) return setErro(r.erro ?? "Erro.");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Saídas</h1>
        <button onClick={() => setForm({})} className="btn text-sm">+ Novo pedido</button>
      </div>
      <SaidasNav />

      {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}

      <div className="flex items-center gap-2">
        <label className="text-sm text-gray-600">Estado</label>
        <select className="input w-auto" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="">Todos</option>
          {Object.entries(ESTADOS).map(([k, v]) => (
            <option key={k} value={k}>{v.rotulo}</option>
          ))}
        </select>
        <span className="text-sm text-gray-500">{lista.length} pedido(s)</span>
      </div>

      {lista.length === 0 ? (
        <div className="card text-sm text-gray-500">Não há pedidos {filtro ? "com este estado" : "registados"}.</div>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Quem pede</th>
                <th className="px-3 py-2">Destino</th>
                <th className="px-3 py-2">Paletes</th>
                <th className="px-3 py-2">Entregar entre</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => {
                const e = ESTADOS[p.estado] ?? { rotulo: p.estado, cor: "bg-gray-100 text-gray-600" };
                const editavel = p.estado === "ACEITE" || p.estado === "PENDENTE" || p.estado === "PLANEADO";
                return (
                  <tr key={p.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-3 py-2 text-gray-400">{p.id}</td>
                    <td className="px-3 py-2 font-medium">{p.clienteNome}</td>
                    <td className="px-3 py-2">
                      {p.destinoNome}
                      <span className="block text-xs text-gray-500">{p.voltaModelo ? p.voltaModelo.nome : "sem volta"}</span>
                    </td>
                    <td className="px-3 py-2">
                      {p.paletes}
                      <span className="block text-xs text-gray-500">{p.linhas.map((l) => `${l.quantidade}× ${l.tipoPaleteNome}`).join(", ")}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">{ddmm(p.janelaInicio)} – {ddmm(p.janelaFim)}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${e.cor}`}>{e.rotulo}</span>
                      {p.saidaId != null && <span className="ml-1 text-xs text-gray-500">saída #{p.saidaId}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-sm">
                      {editavel && <button onClick={() => setForm({ inicial: p })} className="mr-3 text-brand hover:underline">Editar</button>}
                      {editavel && (
                        <button
                          onClick={() => confirm("Cancelar este pedido?") && acao(() => chamarApi("PATCH", `/api/pedidos-transporte/${p.id}`, { estado: "CANCELADO" }))}
                          className="mr-3 text-gray-500 hover:text-red-600"
                        >
                          Cancelar
                        </button>
                      )}
                      {p.saidaId == null && (
                        <button
                          onClick={() => confirm("Apagar este pedido definitivamente?") && acao(() => chamarApi("DELETE", `/api/pedidos-transporte/${p.id}`))}
                          className="text-gray-400 hover:text-red-600"
                        >
                          Apagar
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <PedidoForm
          clientes={clientes}
          tiposPalete={tiposPalete}
          destinos={destinos}
          hoje={hoje}
          inicial={form.inicial}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
