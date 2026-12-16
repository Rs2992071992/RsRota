"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PedidoForm from "./PedidoForm";
import SaidasNav from "./SaidasNav";
import { CORES_CATEGORICAS } from "@/lib/planta-cores";
import { chamarApi, type PedidoVista, type Planeamento, type SaidaVista, type SugestaoVista } from "./tipos";
import { ddmm, diaCurto, ehFimDeSemana, intervaloSemana, nomeDiaCurto, segundaDaSemana, somarDias } from "./dias";

type SugestoesDoPedido = SugestaoVista[] | "a-carregar" | { erro: string };

const corOcupacao = (s: SaidaVista) =>
  !s.cabe ? "bg-red-500" : s.ocupacaoPct >= 90 ? "bg-amber-500" : s.ocupacaoPct >= 50 ? "bg-emerald-500" : "bg-sky-500";

const TIPO_ARRASTO = "application/x-pedido";

const foraDoPrazo = (p: { janelaInicio: string; janelaFim: string }, dia: string) => dia < p.janelaInicio || dia > p.janelaFim;

const ROTULO_ALERTA = { ATRASADO: "Atrasado", URGENTE: "Urgente", NORMAL: "" } as const;

export default function SaidasCalendario({ dados, segunda }: { dados: Planeamento; segunda: string }) {
  const router = useRouter();
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState<{ texto: string; semana?: string } | null>(null);
  const [aTrabalhar, setATrabalhar] = useState(false);
  const [sugestoes, setSugestoes] = useState<Record<number, SugestoesDoPedido>>({});
  const [formPedido, setFormPedido] = useState<{ inicial?: PedidoVista } | null>(null);
  const [novaSaida, setNovaSaida] = useState<{ dia: string } | null>(null);
  const [marcarIndisp, setMarcarIndisp] = useState<{ dia: string } | null>(null);

  const dias = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
  const semanaAnterior = somarDias(segunda, -7);
  const semanaSeguinte = somarDias(segunda, 7);
  const semanaDeHoje = segundaDaSemana(dados.hoje);

  const destinosConhecidos = dados.voltas.flatMap((v) => v.destinos.map((d) => ({ nome: d.nome, morada: d.morada, volta: v.nome })));

  async function executar(fn: () => Promise<{ ok: boolean; erro: string | null }>, ok?: { texto: string; semana?: string }) {
    setErro("");
    setAviso(null);
    setATrabalhar(true);
    const r = await fn();
    setATrabalhar(false);
    if (!r.ok) return setErro(r.erro ?? "Erro.");
    if (ok) setAviso(ok);
    router.refresh();
  }

  async function pedirSugestoes(p: PedidoVista) {
    setSugestoes((s) => ({ ...s, [p.id]: "a-carregar" }));
    try {
      const res = await fetch(`/api/pedidos-transporte/${p.id}/sugestoes`);
      const j = await res.json();
      setSugestoes((s) => ({ ...s, [p.id]: res.ok ? (j.sugestoes as SugestaoVista[]) : { erro: j.erro ?? "Erro." } }));
    } catch {
      setSugestoes((s) => ({ ...s, [p.id]: { erro: "Erro de ligação." } }));
    }
  }

  function aplicarSugestao(p: PedidoVista, sv: SugestaoVista) {
    const s = sv.sugestao;
    if (s.tipo === "SAIDA_EXISTENTE") {
      return executar(
        () => chamarApi("PATCH", `/api/saidas/${s.saidaId}`, { adicionarPedidoIds: [p.id] }),
        { texto: `Pedido junto à saída de ${diaCurto(s.dia)}.`, semana: segundaDaSemana(s.dia) },
      ).then(() => setSugestoes((x) => ({ ...x, [p.id]: [] })));
    }
    if (s.tipo === "NOVA_SAIDA") {
      return executar(
        () =>
          chamarApi("POST", "/api/saidas", {
            dia: s.dia,
            veiculoId: s.veiculoId,
            reboqueId: s.reboqueId,
            voltaModeloId: p.voltaModelo?.id ?? null,
            pedidoIds: [p.id],
          }),
        { texto: `Saída criada para ${diaCurto(s.dia)}.`, semana: segundaDaSemana(s.dia) },
      ).then(() => setSugestoes((x) => ({ ...x, [p.id]: [] })));
    }
  }

  /** Largar um pedido da lista no balão de um veículo. */
  function largarPedido(saida: SaidaVista, pedidoId: number) {
    const p = dados.pedidosPorPlanear.find((x) => x.id === pedidoId);
    if (!p) return;
    if (
      foraDoPrazo(p, saida.dia) &&
      !confirm(`Este pedido era para entregar entre ${ddmm(p.janelaInicio)} e ${ddmm(p.janelaFim)}. Juntar mesmo assim à saída de ${diaCurto(saida.dia)}?`)
    )
      return;
    void juntarPedido(saida, p);
  }

  /** Junta o pedido à saída; se não couber só no camião, experimenta acrescentar o reboque habitual. */
  async function juntarPedido(saida: SaidaVista, p: PedidoVista) {
    setErro("");
    setAviso(null);
    setATrabalhar(true);
    let r = await chamarApi("PATCH", `/api/saidas/${saida.id}`, { adicionarPedidoIds: [p.id] });
    let comReboque: string | null = null;
    if (!r.ok && /Não cabe/.test(r.erro ?? "") && saida.reboque == null) {
      for (const c of dados.configs.filter((x) => x.veiculoId === saida.veiculo.id && x.reboqueId != null)) {
        const r2 = await chamarApi("PATCH", `/api/saidas/${saida.id}`, { adicionarPedidoIds: [p.id], reboqueId: c.reboqueId });
        if (r2.ok) {
          r = r2;
          comReboque = c.nome.split(" + ")[1] ?? "reboque";
          break;
        }
      }
      if (!r.ok) {
        r = { ...r, erro: `Não cabe: este pedido (${p.paletes} PL) não cabe neste veículo, nem com reboque. Divida-o em duas partes (Editar) ou use outro veículo.` };
      }
    }
    setATrabalhar(false);
    if (!r.ok) return setErro(r.erro ?? "Erro.");
    setAviso({
      texto: `${p.paletes} PL para ${p.destinoNome} → ${saida.veiculo.nome}${comReboque ? ` + ${comReboque} (o reboque foi acrescentado porque só o camião não chegava)` : ""}, ${diaCurto(saida.dia)}.`,
    });
    router.refresh();
  }

  // Cada veículo tem a sua cor: o balão no calendário e os pedidos que lá estão usam a mesma.
  const corDoVeiculo = (veiculoId: number) =>
    CORES_CATEGORICAS[Math.max(dados.veiculos.findIndex((v) => v.id === veiculoId), 0) % CORES_CATEGORICAS.length];
  const colocados = dados.saidas.flatMap((s) => s.pedidos.map((p) => ({ p, s })));

  const saidasDoDia = (dia: string) => dados.saidas.filter((s) => s.dia === dia);
  const indispDoDia = (dia: string) => dados.indisponibilidades.filter((i) => i.dia === dia);
  const nomeVeiculo = (id: number) => dados.veiculos.find((v) => v.id === id)?.nome ?? `#${id}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Saídas</h1>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setNovaSaida({ dia: dados.hoje })} className="btn-secondary text-sm">+ Nova saída</button>
          <button onClick={() => setFormPedido({})} className="btn text-sm">+ Novo pedido</button>
        </div>
      </div>
      <SaidasNav />

      {aTrabalhar && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">A processar… (pode demorar alguns segundos)</p>}
      {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      {aviso && (
        <p className="flex flex-wrap items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {aviso.texto}
          {aviso.semana && aviso.semana !== segunda && (
            <Link href={`/escritorio/saidas?semana=${aviso.semana}`} className="font-medium underline">Ver essa semana</Link>
          )}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/escritorio/saidas?semana=${semanaAnterior}`} className="btn-secondary px-3 py-1.5 text-sm" aria-label="Semana anterior">←</Link>
        <span className="min-w-44 text-center font-semibold">{intervaloSemana(segunda)}</span>
        <Link href={`/escritorio/saidas?semana=${semanaSeguinte}`} className="btn-secondary px-3 py-1.5 text-sm" aria-label="Semana seguinte">→</Link>
        {segunda !== semanaDeHoje && (
          <Link href="/escritorio/saidas" className="text-sm text-brand hover:underline">Esta semana</Link>
        )}
        {dados.saidas.length > 0 && (
          <a href={`/api/saidas/semana-pdf?semana=${segunda}`} className="btn-secondary ml-auto px-3 py-1.5 text-sm">
            PDF para os motoristas
          </a>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {dias.map((dia) => {
          const hojeEste = dia === dados.hoje;
          return (
            <div key={dia} className={`flex min-h-40 flex-col rounded-xl border p-2 ${hojeEste ? "border-brand bg-blue-50/40" : ehFimDeSemana(dia) ? "border-gray-200 bg-gray-50" : "border-gray-200 bg-white"}`}>
              <div className="mb-2 flex items-center justify-between">
                <span className={`text-sm font-semibold ${hojeEste ? "text-brand" : ""}`}>
                  <span className="capitalize">{nomeDiaCurto(dia)}</span> {ddmm(dia)}
                </span>
                <div className="flex gap-1">
                  <button onClick={() => setMarcarIndisp({ dia })} className="rounded px-1 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-700" title="Marcar um veículo como indisponível neste dia">🚫</button>
                </div>
              </div>

              {indispDoDia(dia).map((i) => (
                <div key={i.id} className="mb-1 flex items-center justify-between rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                  <span title={i.motivo ?? ""}>🚫 {nomeVeiculo(i.veiculoId)}</span>
                  <button onClick={() => executar(() => chamarApi("DELETE", `/api/indisponibilidades?id=${i.id}`))} className="text-gray-400 hover:text-red-600" aria-label="Remover indisponibilidade">✕</button>
                </div>
              ))}

              <div className="space-y-2">
                {saidasDoDia(dia).map((s) => (
                  <CartaoSaida key={s.id} s={s} desabilitado={aTrabalhar} executar={executar} onLargar={(id) => largarPedido(s, id)} cor={corDoVeiculo(s.veiculo.id)} />
                ))}
              </div>

              <button onClick={() => setNovaSaida({ dia })} className="mt-2 w-full rounded-lg border border-dashed border-gray-300 py-1.5 text-xs text-gray-500 hover:border-brand hover:text-brand">
                + Veículo
              </button>
            </div>
          );
        })}
      </div>

      <div>
        {/* Uma linha por pedido ("10 PL para Lisboa – Cliente"), como o Ricardo a escreve no papel. */}
        <h2 className="mb-2 text-lg font-semibold">
          Pedidos <span className="text-sm font-normal text-gray-500">({dados.pedidosPorPlanear.length})</span>
        </h2>
        {dados.pedidosPorPlanear.length === 0 ? (
          <div className="card text-sm text-gray-500">Não há pedidos à espera de saída. Registe um com “Novo pedido”.</div>
        ) : (
          <>
          <p className="mb-2 text-xs text-gray-500">Arraste um pedido para o veículo de um dia (use “+ Veículo” no dia para o adicionar).</p>
          <ul className="card divide-y divide-gray-100 p-0">
            {dados.pedidosPorPlanear.map((p) => (
              <li
                key={p.id}
                draggable
                onDragStart={(ev) => {
                  ev.dataTransfer.setData(TIPO_ARRASTO, String(p.id));
                  ev.dataTransfer.effectAllowed = "move";
                }}
                className={`cursor-grab space-y-2 border-l-4 px-3 py-2 ${p.alerta === "ATRASADO" ? "border-l-red-400" : p.alerta === "URGENTE" ? "border-l-amber-400" : "border-l-transparent"}`}>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-gray-300" aria-hidden>⠿</span>
                    <span className="font-bold">{p.paletes} PL</span>
                    <span>para <strong>{p.destinoNome}</strong> – {p.clienteNome}</span>
                    <span className="text-xs text-gray-500">entregar {ddmm(p.janelaInicio)} – {ddmm(p.janelaFim)}</span>
                    {p.alerta !== "NORMAL" && (
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${p.alerta === "ATRASADO" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>{ROTULO_ALERTA[p.alerta]}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <button onClick={() => pedirSugestoes(p)} disabled={aTrabalhar} className="font-medium text-brand hover:underline disabled:opacity-50">Onde encaixa?</button>
                    <button onClick={() => setFormPedido({ inicial: p })} className="text-gray-600 hover:underline">Editar</button>
                    <button
                      onClick={() => confirm("Cancelar este pedido?") && executar(() => chamarApi("PATCH", `/api/pedidos-transporte/${p.id}`, { estado: "CANCELADO" }))}
                      className="text-gray-400 hover:text-red-600"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
                <ListaSugestoes valor={sugestoes[p.id]} onEscolher={(sv) => aplicarSugestao(p, sv)} desabilitado={aTrabalhar} />
              </li>
            ))}
          </ul>
          </>
        )}
      </div>

      {colocados.length > 0 && (
        <ul className="card divide-y divide-gray-100 p-0">
          {colocados.map(({ p, s }) => (
            <li
              key={p.id}
              className="flex flex-wrap items-baseline justify-between gap-x-3 border-l-4 px-3 py-2 text-sm"
              style={{ borderLeftColor: corDoVeiculo(s.veiculo.id), backgroundColor: `${corDoVeiculo(s.veiculo.id)}14` }}
            >
              <span className="text-gray-600">
                <strong>{p.paletes} PL</strong> para <strong>{p.destinoNome}</strong> – {p.clienteNome}
              </span>
              <span className="font-medium" style={{ color: corDoVeiculo(s.veiculo.id) }}>
                ✓ {s.veiculo.nome} · {diaCurto(s.dia)}
                {foraDoPrazo(p, s.dia) && <span className="ml-2 text-xs text-amber-700">fora do prazo</span>}
              </span>
            </li>
          ))}
        </ul>
      )}

      {formPedido && (
        <PedidoForm
          clientes={dados.clientes}
          tiposPalete={dados.tiposPalete}
          destinos={destinosConhecidos}
          hoje={dados.hoje}
          inicial={formPedido.inicial}
          onClose={() => setFormPedido(null)}
          onSaved={() => {
            setFormPedido(null);
            router.refresh();
          }}
        />
      )}
      {novaSaida && (
        <NovaSaidaModal
          dados={dados}
          diaInicial={novaSaida.dia}
          onClose={() => setNovaSaida(null)}
          onSaved={(dia) => {
            setNovaSaida(null);
            setAviso({ texto: `Saída criada para ${diaCurto(dia)}.`, semana: segundaDaSemana(dia) });
            router.refresh();
          }}
        />
      )}
      {marcarIndisp && (
        <IndisponibilidadeModal
          dados={dados}
          dia={marcarIndisp.dia}
          onClose={() => setMarcarIndisp(null)}
          onSaved={() => {
            setMarcarIndisp(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function ListaSugestoes({ valor, onEscolher, desabilitado }: { valor: SugestoesDoPedido | undefined; onEscolher: (s: SugestaoVista) => void; desabilitado: boolean }) {
  if (valor === undefined) return null;
  if (valor === "a-carregar") return <p className="text-xs text-gray-500">A procurar onde encaixa…</p>;
  if (!Array.isArray(valor)) return <p className="text-xs text-red-600">{valor.erro}</p>;
  if (valor.length === 0) return null;
  return (
    <ul className="space-y-1 border-t border-gray-100 pt-2">
      {valor.map((sv, i) => {
        const s = sv.sugestao;
        if (s.tipo === "SEM_OPCAO") {
          const msg =
            s.motivo === "NAO_CABE"
              ? "Não cabe em nenhum veículo — divida o pedido em duas partes."
              : s.motivo === "JANELA_EXPIRADA"
                ? "A janela de entrega já passou — fale com o cliente para a alargar."
                : "Cabe, mas não há veículo livre dentro da janela.";
          return <li key={i} className="rounded bg-amber-50 p-2 text-xs text-amber-800">{msg}</li>;
        }
        const texto =
          s.tipo === "SAIDA_EXISTENTE"
            ? `Juntar à saída de ${diaCurto(s.dia)} · ${sv.saida?.veiculoNome ?? ""} (${s.ocupacaoAntes}% → ${s.ocupacaoDepois}%)`
            : `Nova saída em ${diaCurto(s.dia)} · ${sv.veiculoNome ?? ""}${sv.reboqueNome ? ` + ${sv.reboqueNome}` : ""} (${s.ocupacaoDepois}%)`;
        return (
          <li key={i}>
            <button onClick={() => onEscolher(sv)} disabled={desabilitado} className="w-full rounded-lg border border-brand/30 bg-blue-50/50 px-2 py-1.5 text-left text-xs font-medium text-brand hover:bg-blue-50 disabled:opacity-50">
              {s.tipo === "SAIDA_EXISTENTE" ? "＋ " : "★ "}
              {texto}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function CartaoSaida({
  s,
  desabilitado,
  executar,
  onLargar,
  cor,
}: {
  cor: string;
  onLargar: (pedidoId: number) => void;
  s: SaidaVista;
  desabilitado: boolean;
  executar: (fn: () => Promise<{ ok: boolean; erro: string | null }>, ok?: { texto: string; semana?: string }) => Promise<void>;
}) {
  const planeada = s.estado === "PLANEADA";
  const ids = s.pedidos.map((p) => p.id);
  const [porCima, setPorCima] = useState(false);
  const aceita = (ev: React.DragEvent) => planeada && !desabilitado && ev.dataTransfer.types.includes(TIPO_ARRASTO);

  function mover(i: number, delta: number) {
    const novo = [...ids];
    const j = i + delta;
    if (j < 0 || j >= novo.length) return;
    [novo[i], novo[j]] = [novo[j], novo[i]];
    executar(() => chamarApi("PATCH", `/api/saidas/${s.id}`, { ordemPedidoIds: novo }));
  }

  return (
    <div
      onDragOver={(ev) => {
        if (!aceita(ev)) return;
        ev.preventDefault();
        setPorCima(true);
      }}
      onDragLeave={(ev) => {
        if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setPorCima(false);
      }}
      onDrop={(ev) => {
        setPorCima(false);
        if (!aceita(ev)) return;
        ev.preventDefault();
        onLargar(Number(ev.dataTransfer.getData(TIPO_ARRASTO)));
      }}
      style={{ borderTop: `5px solid ${cor}` }}
      className={`rounded-lg border p-2 text-xs ${porCima ? "ring-2 ring-brand " : ""}${s.estado === "CONFIRMADA" ? "border-green-300 bg-green-50/50" : "border-gray-200 bg-white shadow-sm"}`}>
      <div className="flex items-start justify-between gap-1">
        <div>
          <p className="font-semibold">{s.veiculo.nome}{s.reboque ? <span className="font-normal text-gray-500"> + {s.reboque.nome}</span> : null}</p>
          <p className="text-gray-500">{s.voltaModelo?.nome ?? "sem volta"}</p>
        </div>
        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${planeada ? "bg-gray-100 text-gray-600" : "bg-green-100 text-green-700"}`}>
          {planeada ? "Planeada" : "Confirmada"}
        </span>
      </div>

      <div className="mt-2" title={`${s.totalPaletes} paletes`}>
        <div className="flex items-center justify-between">
          <span className="text-gray-600">{s.totalPaletes} pal.</span>
          <span className={`font-semibold ${s.cabe ? "" : "text-red-600"}`}>{s.cabe ? `${s.ocupacaoPct}%` : `${s.naoColocados} sem espaço`}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-gray-200">
          <div className={`h-full ${corOcupacao(s)}`} style={{ width: `${Math.min(100, s.ocupacaoPct)}%` }} />
        </div>
      </div>

      <ol className="mt-2 space-y-1">
        {s.pedidos.map((p, i) => (
          <li key={p.id} className="flex items-start justify-between gap-1 rounded bg-gray-50 px-1.5 py-1">
            <span className="min-w-0">
              <span className="text-gray-400">{i + 1}.</span> <span className="font-medium">{p.clienteNome}</span>
              <span className="block break-words text-gray-500">→ {p.destinoNome} · {p.paletes} pal.</span>
            </span>
            {planeada && (
              <span className="flex shrink-0 flex-col">
                <span className="flex">
                  <button disabled={desabilitado || i === 0} onClick={() => mover(i, -1)} className="px-0.5 text-gray-400 hover:text-gray-800 disabled:opacity-30" title="Descarrega mais cedo">↑</button>
                  <button disabled={desabilitado || i === s.pedidos.length - 1} onClick={() => mover(i, 1)} className="px-0.5 text-gray-400 hover:text-gray-800 disabled:opacity-30" title="Descarrega mais tarde">↓</button>
                  <button disabled={desabilitado} onClick={() => executar(() => chamarApi("PATCH", `/api/saidas/${s.id}`, { removerPedidoIds: [p.id] }))} className="px-0.5 text-gray-400 hover:text-red-600" title="Tirar da saída">✕</button>
                </span>
              </span>
            )}
          </li>
        ))}
        {s.pedidos.length === 0 && <li className="text-gray-400">Arraste um pedido para aqui.</li>}
      </ol>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {planeada && (
          <>
            <button
              disabled={desabilitado || s.pedidos.length === 0 || !s.cabe}
              onClick={() => executar(() => chamarApi("POST", `/api/saidas/${s.id}/confirmar`), { texto: "Saída confirmada: a carga e a planta foram criadas." })}
              className="rounded-md bg-brand px-2 py-1 font-medium text-white hover:bg-brand-light disabled:opacity-40"
            >
              Confirmar
            </button>
            <button
              disabled={desabilitado}
              onClick={() => confirm("Apagar esta saída? Os pedidos voltam a ficar por planear.") && executar(() => chamarApi("DELETE", `/api/saidas/${s.id}`))}
              className="px-1 text-gray-400 hover:text-red-600"
            >
              Apagar
            </button>
          </>
        )}
        {s.carregamentoId != null && (
          <Link href={`/escritorio/cargas/${s.carregamentoId}`} className="font-medium text-brand hover:underline">Abrir carga e planta →</Link>
        )}
      </div>
    </div>
  );
}

function Modal({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="my-8 w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">{titulo}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700" aria-label="Fechar">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function NovaSaidaModal({ dados, diaInicial, onClose, onSaved }: { dados: Planeamento; diaInicial: string; onClose: () => void; onSaved: (dia: string) => void }) {
  const [dia, setDia] = useState(diaInicial);
  const [config, setConfig] = useState(dados.configs[0] ? `${dados.configs[0].veiculoId}:${dados.configs[0].reboqueId ?? ""}` : "");
  const [voltaId, setVoltaId] = useState<number | "">("");
  const [erro, setErro] = useState("");
  const [aGravar, setAGravar] = useState(false);

  async function criar() {
    setErro("");
    if (!config) return setErro("Escolha o veículo.");
    const [v, r] = config.split(":");
    setAGravar(true);
    const res = await chamarApi("POST", "/api/saidas", { dia, veiculoId: Number(v), reboqueId: r ? Number(r) : null, voltaModeloId: voltaId === "" ? null : voltaId, pedidoIds: [] });
    setAGravar(false);
    if (!res.ok) return setErro(res.erro ?? "Erro.");
    onSaved(dia);
  }

  return (
    <Modal titulo="Nova saída" onClose={onClose}>
      {erro && <p className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{erro}</p>}
      {dados.configs.length === 0 ? (
        <p className="text-sm text-gray-500">Não há veículos com a caixa de carga configurada. Preencha o comprimento e a largura em <strong>Veículos</strong>.</p>
      ) : (
        <div className="space-y-3">
          <div>
            <label className="label">Dia</label>
            <input type="date" className="input" value={dia} onChange={(e) => setDia(e.target.value)} />
          </div>
          <div>
            <label className="label">Veículo</label>
            <select className="input" value={config} onChange={(e) => setConfig(e.target.value)}>
              {dados.configs.map((c) => (
                <option key={`${c.veiculoId}:${c.reboqueId ?? ""}`} value={`${c.veiculoId}:${c.reboqueId ?? ""}`}>{c.nome}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Volta-modelo (opcional)</label>
            <select className="input" value={voltaId} onChange={(e) => setVoltaId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">— sem volta —</option>
              {dados.voltas.map((v) => (
                <option key={v.id} value={v.id}>{v.nome}</option>
              ))}
            </select>
          </div>
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="btn-secondary">Cancelar</button>
        <button onClick={criar} disabled={aGravar || dados.configs.length === 0} className="btn">{aGravar ? "A criar…" : "Criar"}</button>
      </div>
    </Modal>
  );
}

function IndisponibilidadeModal({ dados, dia, onClose, onSaved }: { dados: Planeamento; dia: string; onClose: () => void; onSaved: () => void }) {
  const [veiculoId, setVeiculoId] = useState<number | "">(dados.veiculos[0]?.id ?? "");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [aGravar, setAGravar] = useState(false);

  async function marcar() {
    setErro("");
    if (!veiculoId) return setErro("Escolha o veículo.");
    setAGravar(true);
    const res = await chamarApi("POST", "/api/indisponibilidades", { veiculoId, dia, motivo: motivo.trim() || null });
    setAGravar(false);
    if (!res.ok) return setErro(res.erro ?? "Erro.");
    onSaved();
  }

  return (
    <Modal titulo={`Veículo indisponível — ${diaCurto(dia)}`} onClose={onClose}>
      {erro && <p className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{erro}</p>}
      <div className="space-y-3">
        <div>
          <label className="label">Veículo</label>
          <select className="input" value={veiculoId} onChange={(e) => setVeiculoId(e.target.value ? Number(e.target.value) : "")}>
            {dados.veiculos.map((v) => (
              <option key={v.id} value={v.id}>{v.nome}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Motivo (opcional)</label>
          <input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="ex.: revisão, folga" />
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="btn-secondary">Cancelar</button>
        <button onClick={marcar} disabled={aGravar} className="btn">{aGravar ? "A gravar…" : "Marcar"}</button>
      </div>
    </Modal>
  );
}
