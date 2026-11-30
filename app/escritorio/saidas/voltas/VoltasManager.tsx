"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import SaidasNav from "../SaidasNav";
import { chamarApi, type VoltaVista } from "../tipos";

type VoltaComSaidas = VoltaVista & { nSaidas: number };

interface LinhaDestino {
  id?: number;
  nome: string;
  morada: string;
  lat: number | null;
  lng: number | null;
}

export default function VoltasManager({ voltas }: { voltas: VoltaComSaidas[] }) {
  const router = useRouter();
  const [form, setForm] = useState<{ inicial?: VoltaComSaidas } | null>(null);
  const [erro, setErro] = useState("");

  async function apagar(v: VoltaComSaidas) {
    const aviso = v.nSaidas > 0 ? ` Há ${v.nSaidas} saída(s) ligadas; ficam sem volta.` : "";
    if (!confirm(`Apagar a volta “${v.nome}”?${aviso} Os pedidos para estes destinos ficam “sem volta”.`)) return;
    setErro("");
    const r = await chamarApi("DELETE", `/api/voltas-modelo/${v.id}`);
    if (!r.ok) return setErro(r.erro ?? "Erro.");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Saídas</h1>
        <button onClick={() => setForm({})} className="btn text-sm">+ Nova volta-modelo</button>
      </div>
      <SaidasNav />
      <p className="text-sm text-gray-600">
        Uma volta-modelo é um grupo de destinos (ex.: “Lisboa”). Quando um pedido chega com um destino que já está numa volta,
        entra nela sozinho. A ordem das paragens é só o ponto de partida — o sistema pode reordená-las.
      </p>

      {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}

      {voltas.length === 0 ? (
        <div className="card text-sm text-gray-500">Ainda não há voltas-modelo. Crie a primeira com “Nova volta-modelo”.</div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {voltas.map((v) => (
            <div key={v.id} className="card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{v.nome}{!v.ativa && <span className="ml-2 text-xs font-normal text-gray-400">(inativa)</span>}</p>
                  {v.etiqueta && <p className="text-xs text-gray-500">{v.etiqueta}</p>}
                </div>
                <div className="flex gap-3 text-sm">
                  <button onClick={() => setForm({ inicial: v })} className="text-brand hover:underline">Editar</button>
                  <button onClick={() => apagar(v)} className="text-gray-400 hover:text-red-600">Apagar</button>
                </div>
              </div>
              {v.destinos.length === 0 ? (
                <p className="text-sm text-gray-400">Sem destinos.</p>
              ) : (
                <ol className="space-y-1 text-sm">
                  {v.destinos.map((d, i) => (
                    <li key={d.id}>
                      <span className="text-gray-400">{i + 1}.</span> <span className="font-medium">{d.nome}</span>
                      {d.morada && <span className="block pl-5 text-xs text-gray-500">{d.morada}</span>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
        </div>
      )}

      {form && (
        <VoltaForm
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

function VoltaForm({ inicial, onClose, onSaved }: { inicial?: VoltaComSaidas; onClose: () => void; onSaved: () => void }) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [etiqueta, setEtiqueta] = useState(inicial?.etiqueta ?? "");
  const [ativa, setAtiva] = useState(inicial?.ativa ?? true);
  const [destinos, setDestinos] = useState<LinhaDestino[]>(
    inicial?.destinos.length ? inicial.destinos.map((d) => ({ id: d.id, nome: d.nome, morada: d.morada, lat: d.lat, lng: d.lng })) : [{ nome: "", morada: "", lat: null, lng: null }],
  );
  const [erro, setErro] = useState("");
  const [aGravar, setAGravar] = useState(false);

  function mudar(i: number, parcial: Partial<LinhaDestino>) {
    setDestinos((ds) => ds.map((d, k) => (k === i ? { ...d, ...parcial } : d)));
  }

  function mover(i: number, delta: number) {
    setDestinos((ds) => {
      const j = i + delta;
      if (j < 0 || j >= ds.length) return ds;
      const novo = [...ds];
      [novo[i], novo[j]] = [novo[j], novo[i]];
      return novo;
    });
  }

  async function guardar() {
    setErro("");
    if (!nome.trim()) return setErro("Dê um nome à volta.");
    const validos = destinos.filter((d) => d.nome.trim());
    const corpo = {
      nome: nome.trim(),
      etiqueta: etiqueta.trim() || null,
      ativa,
      destinos: validos.map((d) => ({ ...(d.id ? { id: d.id } : {}), nome: d.nome.trim(), morada: d.morada.trim(), lat: d.lat, lng: d.lng })),
    };
    setAGravar(true);
    const r = inicial ? await chamarApi("PATCH", `/api/voltas-modelo/${inicial.id}`, corpo) : await chamarApi("POST", "/api/voltas-modelo", corpo);
    setAGravar(false);
    if (!r.ok) return setErro(r.erro ?? "Erro ao gravar.");
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="my-6 w-full max-w-lg rounded-xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">{inicial ? `Editar “${inicial.nome}”` : "Nova volta-modelo"}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700" aria-label="Fechar">✕</button>
        </div>
        {erro && <p className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{erro}</p>}

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Nome</label>
              <input className="input" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="ex.: Lisboa" />
            </div>
            <div>
              <label className="label">Etiqueta (opcional)</label>
              <input className="input" value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} placeholder="ex.: Sul" />
            </div>
          </div>

          <div>
            <label className="label">Destinos (nome e morada)</label>
            <div className="space-y-2">
              {destinos.map((d, i) => (
                <div key={i} className="rounded-lg border border-gray-200 p-2">
                  <div className="flex gap-2">
                    <input className="input" value={d.nome} onChange={(e) => mudar(i, { nome: e.target.value })} placeholder="Nome do destino" />
                    <button onClick={() => mover(i, -1)} disabled={i === 0} className="px-1 text-gray-400 hover:text-gray-800 disabled:opacity-30" title="Subir">↑</button>
                    <button onClick={() => mover(i, 1)} disabled={i === destinos.length - 1} className="px-1 text-gray-400 hover:text-gray-800 disabled:opacity-30" title="Descer">↓</button>
                    <button onClick={() => setDestinos((ds) => ds.filter((_, k) => k !== i))} className="px-1 text-gray-400 hover:text-red-600" aria-label="Remover destino">✕</button>
                  </div>
                  <input className="input mt-2" value={d.morada} onChange={(e) => mudar(i, { morada: e.target.value })} placeholder="Morada" />
                </div>
              ))}
            </div>
            <button onClick={() => setDestinos((ds) => [...ds, { nome: "", morada: "", lat: null, lng: null }])} className="mt-2 text-sm text-brand hover:underline">
              + adicionar destino
            </button>
          </div>

          {inicial && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={ativa} onChange={(e) => setAtiva(e.target.checked)} /> Volta ativa
            </label>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="btn-secondary">Cancelar</button>
          <button onClick={guardar} disabled={aGravar} className="btn">{aGravar ? "A gravar…" : "Gravar"}</button>
        </div>
      </div>
    </div>
  );
}
