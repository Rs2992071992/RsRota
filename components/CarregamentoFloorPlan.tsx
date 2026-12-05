"use client";

import { useEffect, useRef, useState } from "react";
import type { CaixaResultado, PaleteColocada } from "@/lib/calc/paletePacking";
import { CABINE, FRENTE_REBOQUE, ehCaixaReboque, transformFrente } from "@/lib/cabine-desenho";

// Paleta categórica fixa (8 cores) — atribuída por ordem de 1ª aparição do
// cliente no carregamento (nunca reordenada por tamanho/frequência). Nunca
// depende só da cor: cada retângulo tem texto + legenda, para acessibilidade
// e para não ambiguar quando há mais de 8 clientes na mesma carga.
const CORES_CATEGORICAS = [
  "#2a78d6",
  "#008300",
  "#e87ba4",
  "#eda100",
  "#1baf7a",
  "#eb6834",
  "#4a3aa7",
  "#e34948",
];

/** Mistura a cor com branco (k > 0) ou preto (k < 0); k em [-1, 1]. */
function variar(hex: string, k: number): string {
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
function corTexto(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.62 ? "#1a202c" : "#ffffff";
}

/** Variação de tom por LINHA de pedido do mesmo cliente (tipos de palete diferentes ficam
 * com tons diferentes da cor do cliente; a 1.ª linha fica com a cor base). */
const VARIACOES_LINHA = [0, 0.32, -0.28, 0.52, -0.45];

/** Cantos arredondados dos paletes — proporcional ao tamanho, com limite para não
 * distorcer paletes pequenas/estreitas. */
function raioCanto(comprimento: number, largura: number): number {
  return Math.min(Math.min(comprimento, largura) * 0.12, 60);
}

/** Espaço (mm) reservado à esquerda do x=0 da caixa para o desenho decorativo
 * da frente — cabine (veículo) ou barra de tração + olhal (reboque). Só
 * cosmético, não entra em nenhum cálculo de espaço/packing. */
function espacoFrenteMm(souReboque: boolean): number {
  return souReboque ? 1350 : 1500;
}

/** Desenho esquemático (vista de cima) da frente da caixa, à esquerda de x=0.
 * Cabine para o veículo trator, frente com barra de tração para o reboque
 * (formas em lib/cabine-desenho.ts, partilhadas com o PDF). */
function DesenhoFrente({ larguraMm, souReboque }: { larguraMm: number; souReboque: boolean }) {
  // Cabine: de x=-1450 a x=-100 (1350 mm). Reboque: parede frontal encostada à
  // caixa (x=0), barra de tração e olhal até ao limite da zona da frente.
  const desenho = souReboque ? FRENTE_REBOQUE : CABINE;
  const { escala, tx, ty } = transformFrente(desenho, larguraMm, 1350, souReboque ? 0 : -100);
  return (
    <g transform={`translate(${tx} ${ty}) scale(${escala})`}>
      {desenho.formas.map((f, i) => {
        switch (f.t) {
          case "rect":
            return <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} rx={f.rx} fill={f.fill} />;
          case "circle":
            return (
              <circle key={i} cx={f.cx} cy={f.cy} r={f.r} fill={f.fill ?? "none"} stroke={f.stroke} strokeWidth={f.sw} />
            );
          case "path":
            return (
              <path
                key={i}
                d={f.d}
                fill={f.fill ?? "none"}
                stroke={f.stroke}
                strokeWidth={f.sw}
                strokeLinecap="round"
              />
            );
          case "line":
            return (
              <line
                key={i}
                x1={f.x1}
                y1={f.y1}
                x2={f.x2}
                y2={f.y2}
                stroke={f.stroke}
                strokeWidth={f.sw}
                strokeLinecap="round"
              />
            );
        }
      })}
    </g>
  );
}

interface Arrasto {
  pedidoId: number;
  pointerId: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  /** Unidades do viewBox (mm) por px de ecrã — o CSS `transform: translate(...px)`
   * num elemento SVG usa unidades locais do viewBox, não px reais do ecrã, por
   * isso o delta do rato tem de ser convertido antes de entrar no `dx`/`dy`. */
  escalaX: number;
  escalaY: number;
}

export default function CarregamentoFloorPlan({
  caixas,
  ordemPedidoIds,
  onReordenar,
  onRodarPalete,
  bloqueado = false,
}: {
  caixas: CaixaResultado[];
  /** Sequência de carga atual (pedidoId por ordem) — só para saber se o arrasto
   * está disponível; a nova ordem é calculada pelo pai (pode implicar separar
   * a palete arrastada da sua linha, se a linha tiver mais do que 1). */
  ordemPedidoIds?: number[];
  /** Uma palete (`pedidoId`) foi largada em cima de outra (`alvoPedidoId`),
   * antes/depois dela. Se a linha de `pedidoId` tiver mais do que 1 palete, só
   * a unidade arrastada se deve mover — cabe ao pai decidir como. */
  onReordenar?: (pedidoId: number, alvoPedidoId: number, posicao: "antes" | "depois") => void;
  /** Clicar em ↻ numa palete: separa essa palete numa linha própria e roda-a.
   * `rotacionadoAtual` = orientação com que está desenhada agora. */
  onRodarPalete?: (pedidoId: number, rotacionadoAtual: boolean) => void;
  bloqueado?: boolean;
}) {
  const arrastavel = !!onReordenar && !!ordemPedidoIds && !bloqueado;
  const [arrasto, setArrasto] = useState<Arrasto | null>(null);
  const [alvoRealce, setAlvoRealce] = useState<number | null>(null);
  const arrastoRef = useRef<Arrasto | null>(null);
  arrastoRef.current = arrasto;

  // Enquanto se arrasta, ouve o ponteiro na janela (robusto a sair do bloco).
  useEffect(() => {
    if (!arrasto || !ordemPedidoIds || !onReordenar) return;

    function alvoSob(x: number, y: number): number | null {
      const el = document.elementFromPoint(x, y)?.closest("[data-pedido-id]");
      if (!el) return null;
      const pid = Number(el.getAttribute("data-pedido-id"));
      return Number.isInteger(pid) && pid !== arrastoRef.current?.pedidoId ? pid : null;
    }

    function mover(e: PointerEvent) {
      const a = arrastoRef.current;
      if (!a || e.pointerId !== a.pointerId) return;
      setArrasto({
        ...a,
        dx: (e.clientX - a.startX) * a.escalaX,
        dy: (e.clientY - a.startY) * a.escalaY,
      });
      setAlvoRealce(alvoSob(e.clientX, e.clientY));
    }

    function largar(e: PointerEvent) {
      const a = arrastoRef.current;
      if (!a || e.pointerId !== a.pointerId) return;
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-pedido-id]");
      const alvo = alvoSob(e.clientX, e.clientY);
      if (alvo !== null && el) {
        const r = el.getBoundingClientRect();
        // Metade esquerda do alvo = antes; direita = depois (eixo do comprimento
        // é X no desenho). Largar na direita da última palete = mover para o fim.
        const posicao = e.clientX < r.left + r.width / 2 ? "antes" : "depois";
        onReordenar!(a.pedidoId, alvo, posicao);
      }
      setArrasto(null);
      setAlvoRealce(null);
    }

    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", largar);
    window.addEventListener("pointercancel", largar);
    return () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", largar);
      window.removeEventListener("pointercancel", largar);
    };
  }, [arrasto, ordemPedidoIds, onReordenar]);

  const clientes: { id: number; nome: string }[] = [];
  const vistos = new Set<number>();
  for (const cx of caixas) {
    for (const item of cx.itens) {
      if (!vistos.has(item.clienteId)) {
        vistos.add(item.clienteId);
        clientes.push({ id: item.clienteId, nome: item.clienteNome });
      }
    }
  }
  const corDoCliente = (clienteId: number) => {
    const i = clientes.findIndex((c) => c.id === clienteId);
    return CORES_CATEGORICAS[i % CORES_CATEGORICAS.length];
  };
  // Linhas (pedidos) de cada cliente, por ordem de 1.ª aparição — dão o tom de cada tipo de palete.
  const linhasPorCliente = new Map<number, number[]>();
  const tipoDaLinha = new Map<number, string>();
  for (const cx of caixas) {
    for (const item of cx.itens) {
      const ls = linhasPorCliente.get(item.clienteId) ?? [];
      if (!ls.includes(item.pedidoId)) ls.push(item.pedidoId);
      linhasPorCliente.set(item.clienteId, ls);
      tipoDaLinha.set(item.pedidoId, item.tipoPaleteNome);
    }
  }
  const corDaLinha = (clienteId: number, pedidoId: number) => {
    const i = linhasPorCliente.get(clienteId)?.indexOf(pedidoId) ?? 0;
    return variar(corDoCliente(clienteId), VARIACOES_LINHA[Math.max(i, 0) % VARIACOES_LINHA.length]);
  };
  // Nº de carga de cada palete (1 = a primeira a entrar, junto à cabine), seguido entre caixas.
  const numeroDe = new Map<PaleteColocada, number>();
  let contador = 0;
  for (const cx of caixas) for (const item of cx.itens) numeroDe.set(item, ++contador);
  const dimensao = (nome: string) => nome.replace(/x/gi, "×");

  if (caixas.length === 0) {
    return (
      <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-500">
        Este veículo não tem caixa configurada — defina o comprimento e a largura em Veículos para
        ver a planta de carga.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {caixas.map((cx) => {
        const pct = cx.areaTotalMm2 > 0 ? Math.round((cx.areaUsadaMm2 / cx.areaTotalMm2) * 100) : 0;
        const souReboque = ehCaixaReboque(cx.caixa.id);
        const frenteMm = espacoFrenteMm(souReboque);
        return (
          <div key={cx.caixa.id}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-gray-700">{cx.caixa.label}</span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400">
                  {Math.round(cx.comprimentoUsadoMm)} / {cx.caixa.comprimentoMm} mm
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand">
                  <span className="h-1.5 w-10 overflow-hidden rounded-full bg-brand/15">
                    <span
                      className="block h-full rounded-full bg-brand"
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </span>
                  {pct}%
                </span>
              </div>
            </div>
            {/* Desenhado na horizontal: o eixo do comprimento (o mais comprido)
                fica em X, a largura em Y — mais natural para ler um camião
                visto de cima do que a orientação vertical (comprimento em Y). */}
            <div className="mb-1 flex items-center justify-between text-[10px] font-medium uppercase tracking-wide text-gray-400">
              <span>◄ Frente ({souReboque ? "engate" : "cabine"})</span>
              <span>Portas ►</span>
            </div>
            <svg
              viewBox={`${-frenteMm} 0 ${cx.caixa.comprimentoMm + frenteMm} ${cx.caixa.larguraMm}`}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 shadow-sm"
              style={{
                maxHeight: 260,
                userSelect: arrastavel ? "none" : undefined,
                WebkitUserSelect: arrastavel ? "none" : undefined,
              }}
              preserveAspectRatio="xMinYMin meet"
            >
              <DesenhoFrente larguraMm={cx.caixa.larguraMm} souReboque={souReboque} />
              <rect
                x={4}
                y={4}
                width={cx.caixa.comprimentoMm - 8}
                height={cx.caixa.larguraMm - 8}
                rx={16}
                fill="none"
                stroke="#d8d6cc"
                strokeWidth={8}
              />
              {cx.itens.map((item) => {
                const rx = raioCanto(item.comprimentoOcupado, item.larguraOcupada);
                const aArrastar = arrasto?.pedidoId === item.pedidoId;
                const realce = alvoRealce === item.pedidoId;
                const btn = Math.min(item.larguraOcupada, item.comprimentoOcupado) * 0.42;
                return (
                  <g
                    key={`${item.pedidoId}-${item.x}-${item.y}`}
                    data-pedido-id={item.pedidoId}
                    style={{
                      transform: aArrastar ? `translate(${arrasto!.dx}px, ${arrasto!.dy}px)` : undefined,
                      opacity: aArrastar ? 0.5 : 1,
                      pointerEvents: aArrastar ? "none" : undefined,
                    }}
                  >
                    <rect
                      x={item.y}
                      y={item.x}
                      width={item.comprimentoOcupado}
                      height={item.larguraOcupada}
                      rx={rx}
                      fill={corDaLinha(item.clienteId, item.pedidoId)}
                      stroke={realce ? "#111" : "#fff"}
                      strokeWidth={realce ? 14 : 6}
                      style={{
                        touchAction: arrastavel ? "none" : undefined,
                        cursor: arrastavel ? "grab" : undefined,
                      }}
                      onPointerDown={
                        arrastavel
                          ? (e) => {
                              // Sem isto, o browser entra em modo de seleção de texto ao
                              // arrastar (realça os nomes) em vez de só mover a palete.
                              e.preventDefault();
                              const svg = e.currentTarget.ownerSVGElement;
                              const ctm = svg?.getScreenCTM();
                              setArrasto({
                                pedidoId: item.pedidoId,
                                pointerId: e.pointerId,
                                startX: e.clientX,
                                startY: e.clientY,
                                dx: 0,
                                dy: 0,
                                escalaX: ctm && ctm.a ? 1 / ctm.a : 1,
                                escalaY: ctm && ctm.d ? 1 / ctm.d : 1,
                              });
                            }
                          : undefined
                      }
                    >
                      {/* Um só texto: o React 19 não aceita vários filhos em <title> (dava erro de hidratação #418). */}
                      <title>{`${numeroDe.get(item)}.º a entrar — ${item.clienteNome} — ${item.tipoPaleteNome}${item.rotacionado ? " (atravessada)" : " (ao comprido)"}${arrastavel ? " — arrasta para reposicionar" : ""}`}</title>
                    </rect>
                    <foreignObject
                      x={item.y}
                      y={item.x}
                      width={item.comprimentoOcupado}
                      height={item.larguraOcupada}
                      style={{ pointerEvents: "none" }}
                    >
                      <div
                        // @ts-expect-error -- xmlns só é necessário para serialização estática
                        xmlns="http://www.w3.org/1999/xhtml"
                        style={{
                          width: "100%",
                          height: "100%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "0 8px",
                          boxSizing: "border-box",
                        }}
                      >
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", maxWidth: "100%" }}>
                          <span
                            style={{
                              color: corTexto(corDaLinha(item.clienteId, item.pedidoId)),
                              fontWeight: 700,
                              fontFamily: "inherit",
                              fontSize: Math.max(Math.min(item.larguraOcupada, item.comprimentoOcupado) / 8, 20),
                              lineHeight: 1.1,
                              textAlign: "center",
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                              overflowWrap: "anywhere",
                              textShadow:
                                corTexto(corDaLinha(item.clienteId, item.pedidoId)) === "#ffffff"
                                  ? "0 1px 3px rgba(0,0,0,.35)"
                                  : undefined,
                            }}
                          >
                            {item.clienteNome}
                          </span>
                          <span
                            style={{
                              color: corTexto(corDaLinha(item.clienteId, item.pedidoId)),
                              opacity: 0.85,
                              fontWeight: 500,
                              fontFamily: "inherit",
                              fontSize: Math.max(Math.min(item.larguraOcupada, item.comprimentoOcupado) / 11, 16),
                              marginTop: 6,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {dimensao(item.tipoPaleteNome)}
                          </span>
                        </div>
                      </div>
                    </foreignObject>
                    {(() => {
                      const raio = Math.min(item.larguraOcupada, item.comprimentoOcupado) * 0.1;
                      const cx0 = item.y + raio + 22;
                      const cy0 = item.x + raio + 22;
                      return (
                        <g style={{ pointerEvents: "none" }}>
                          <circle cx={cx0} cy={cy0} r={raio} fill="rgba(255,255,255,.93)" stroke="rgba(0,0,0,.18)" strokeWidth={3} />
                          <text
                            x={cx0}
                            y={cy0}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={raio * 1.05}
                            fontWeight={700}
                            fill="#1a202c"
                            style={{ fontFamily: "inherit" }}
                          >
                            {numeroDe.get(item)}
                          </text>
                        </g>
                      );
                    })()}
                    {onRodarPalete && !aArrastar && (
                      <foreignObject
                        x={item.y + item.comprimentoOcupado - btn - 24}
                        y={item.x + 24}
                        width={btn}
                        height={btn}
                      >
                        <button
                          // @ts-expect-error -- xmlns só é necessário para serialização estática
                          xmlns="http://www.w3.org/1999/xhtml"
                          type="button"
                          title="Rodar esta palete"
                          disabled={bloqueado}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => onRodarPalete(item.pedidoId, item.rotacionado)}
                          style={{
                            width: "100%",
                            height: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            border: "none",
                            borderRadius: "50%",
                            background: "rgba(255,255,255,.9)",
                            color: "#1a202c",
                            fontSize: btn * 0.6,
                            fontFamily: "inherit",
                            lineHeight: 1,
                            cursor: "pointer",
                            padding: 0,
                            boxShadow: "0 1px 3px rgba(0,0,0,.3)",
                          }}
                        >
                          ↻
                        </button>
                      </foreignObject>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })}

      {clientes.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-2">
            {clientes.map((c) => {
              const linhas = linhasPorCliente.get(c.id) ?? [];
              return (
                <span
                  key={c.id}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-600 shadow-sm"
                >
                  <span className="font-medium text-gray-700">{c.nome}</span>
                  {linhas.map((pid) => (
                    <span key={pid} className="flex items-center gap-1">
                      <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: corDaLinha(c.id, pid) }} />
                      {dimensao(tipoDaLinha.get(pid) ?? "")}
                    </span>
                  ))}
                </span>
              );
            })}
          </div>
          <p className="text-xs text-gray-400">
            O número no canto de cada palete é a ordem de carga (1 = a primeira a entrar, junto à cabine). Tons
            diferentes do mesmo cliente = tipos de palete diferentes.
          </p>
        </div>
      )}
    </div>
  );
}
