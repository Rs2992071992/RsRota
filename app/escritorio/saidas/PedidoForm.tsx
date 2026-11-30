"use client";

import { useState } from "react";
import { chamarApi, type PedidoVista } from "./tipos";
import { somarDias } from "./dias";

export interface DestinoSugerido {
  nome: string;
  morada: string;
  volta: string;
}

interface Linha {
  tipoPaleteId: number | "";
  quantidade: number | "";
}

export default function PedidoForm({
  clientes,
  tiposPalete,
  destinos,
  hoje,
  inicial,
  onClose,
  onSaved,
}: {
  clientes: { id: number; nome: string }[];
  tiposPalete: { id: number; nome: string }[];
  destinos: DestinoSugerido[];
  hoje: string;
  /** Preenchido = editar este pedido; vazio = criar. */
  inicial?: PedidoVista;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [clienteId, setClienteId] = useState<number | "">(inicial?.clienteId ?? "");
  const [destinoNome, setDestinoNome] = useState(inicial?.destinoNome ?? "");
  const [destinoMorada, setDestinoMorada] = useState(inicial?.destinoMorada ?? "");
  const [janelaInicio, setJanelaInicio] = useState(inicial?.janelaInicio ?? hoje);
  const [janelaFim, setJanelaFim] = useState(inicial?.janelaFim ?? somarDias(hoje, 7));
  const [notas, setNotas] = useState(inicial?.notas ?? "");
  const [linhas, setLinhas] = useState<Linha[]>(
    inicial?.linhas.length
      ? inicial.linhas.map((l) => ({ tipoPaleteId: l.tipoPaleteId, quantidade: l.quantidade }))
      : [{ tipoPaleteId: tiposPalete[0]?.id ?? "", quantidade: "" }],
  );
  const [aGravar, setAGravar] = useState(false);
  const [erro, setErro] = useState("");

  const total = linhas.reduce((s, l) => s + (typeof l.quantidade === "number" ? l.quantidade : 0), 0);
  const volta = destinos.find((d) => d.nome.trim().toLowerCase() === destinoNome.trim().toLowerCase())?.volta;

  function mudarLinha(i: number, parcial: Partial<Linha>) {
    setLinhas((ls) => ls.map((l, k) => (k === i ? { ...l, ...parcial } : l)));
  }

  async function guardar() {
    setErro("");
    if (!clienteId) return setErro("Escolha quem pede.");
    if (!destinoNome.trim()) return setErro("Indique o destino.");
    if (!janelaInicio || !janelaFim) return setErro("Indique a janela de entrega.");
    if (janelaInicio > janelaFim) return setErro("A janela termina antes de começar.");
    const validas = linhas.filter((l) => l.tipoPaleteId && typeof l.quantidade === "number" && l.quantidade > 0);
    if (validas.length === 0) return setErro("Indique pelo menos uma linha de paletes.");

    const corpo = {
      clienteId,
      destinoNome: destinoNome.trim(),
      destinoMorada: destinoMorada.trim(),
      janelaInicio,
      janelaFim,
      notas: notas.trim() || null,
      linhas: validas.map((l) => ({ tipoPaleteId: l.tipoPaleteId, quantidade: l.quantidade })),
    };
    setAGravar(true);
    const r = inicial
      ? await chamarApi("PATCH", `/api/pedidos-transporte/${inicial.id}`, corpo)
      : await chamarApi("POST", "/api/pedidos-transporte", corpo);
    setAGravar(false);
    if (!r.ok) return setErro(r.erro ?? "Erro ao gravar.");
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="my-6 w-full max-w-lg rounded-xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">{inicial ? `Editar pedido #${inicial.id}` : "Novo pedido de transporte"}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700" aria-label="Fechar">✕</button>
        </div>

        {erro && <p className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{erro}</p>}

        <div className="space-y-3">
          <div>
            <label className="label">Quem pede (cliente)</label>
            <select className="input" value={clienteId} onChange={(e) => setClienteId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">— escolher —</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Destino da entrega</label>
            <input
              className="input"
              list="destinos-conhecidos"
              value={destinoNome}
              onChange={(e) => setDestinoNome(e.target.value)}
              placeholder="ex.: Armazém Lisboa"
            />
            <datalist id="destinos-conhecidos">
              {destinos.map((d, i) => (
                <option key={i} value={d.nome}>{d.volta}</option>
              ))}
            </datalist>
            <input
              className="input mt-2"
              value={destinoMorada}
              onChange={(e) => setDestinoMorada(e.target.value)}
              placeholder="Morada (opcional se o destino já existe numa volta)"
            />
            <p className={`mt-1 text-xs ${volta ? "text-green-700" : "text-gray-500"}`}>
              {volta
                ? `Já existe na volta “${volta}” — o pedido entra nela.`
                : "Se o nome ou a morada já estiverem numa volta-modelo, o pedido entra nela sozinho; senão fica “sem volta”."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Entregar a partir de</label>
              <input type="date" className="input" value={janelaInicio} onChange={(e) => setJanelaInicio(e.target.value)} />
            </div>
            <div>
              <label className="label">Entregar até</label>
              <input type="date" className="input" value={janelaFim} onChange={(e) => setJanelaFim(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="label">Paletes {total > 0 ? `(${total} no total)` : ""}</label>
            <div className="space-y-2">
              {linhas.map((l, i) => (
                <div key={i} className="flex gap-2">
                  <select className="input" value={l.tipoPaleteId} onChange={(e) => mudarLinha(i, { tipoPaleteId: Number(e.target.value) })}>
                    {tiposPalete.map((t) => (
                      <option key={t.id} value={t.id}>{t.nome}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    className="input w-28"
                    value={l.quantidade}
                    onChange={(e) => mudarLinha(i, { quantidade: e.target.value === "" ? "" : Number(e.target.value) })}
                    placeholder="Qtd."
                  />
                  {linhas.length > 1 && (
                    <button onClick={() => setLinhas((ls) => ls.filter((_, k) => k !== i))} className="px-2 text-gray-400 hover:text-red-600" aria-label="Remover linha">✕</button>
                  )}
                </div>
              ))}
            </div>
            <button
              onClick={() => setLinhas((ls) => [...ls, { tipoPaleteId: tiposPalete[0]?.id ?? "", quantidade: "" }])}
              className="mt-2 text-sm text-brand hover:underline"
            >
              + outro tamanho de palete
            </button>
          </div>

          <div>
            <label className="label">Notas (opcional)</label>
            <textarea className="input" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="btn-secondary">Cancelar</button>
          <button onClick={guardar} disabled={aGravar} className="btn">{aGravar ? "A gravar…" : "Gravar"}</button>
        </div>
      </div>
    </div>
  );
}
