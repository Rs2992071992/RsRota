// Calendário de saídas: lógica pura (sem BD) para decidir em que dia sai cada
// pedido, em que veículo vai e onde encaixa. Reutiliza o motor de paletes
// (`paletePacking`) para saber se um conjunto de pedidos CABE.
//
// Conceitos (ver tasks/plano-pedidos-transporte.md):
// - Pedido: quem pede, destino, paletes e uma JANELA de entrega [inicio, fim].
// - Saída: viagem de um dia, com um veículo (+ reboque) e os pedidos que leva.
// - Um pedido só pode ir numa saída cujo dia caia dentro da sua janela.
//
// Os dias são strings "AAAA-MM-DD" (sem hora/fuso) — comparam-se como texto.

import {
  empacotar,
  expandirPedidosEmUnidades,
  otimizarOrdem,
  type CaixaInput,
  type PedidoParaExpandir,
  type ResultadoPacking,
} from "@/lib/calc/paletePacking";

export type Dia = string;

export interface LinhaPedido {
  tipoPaleteId: number;
  tipoPaleteNome: string;
  comprimentoMm: number;
  larguraMm: number;
  quantidade: number;
}

export interface PedidoPlaneavel {
  id: number;
  clienteId: number;
  clienteNome: string;
  destinoId: number | null;
  destinoNome: string;
  /** Volta-modelo a que o destino pertence (null = "sem volta"). */
  voltaModeloId: number | null;
  janelaInicio: Dia;
  janelaFim: Dia;
  linhas: LinhaPedido[];
  destinoLat?: number | null;
  destinoLng?: number | null;
}

/** Veículo (+ reboque opcional) como conjunto de caixas de carga. */
export interface ConfigVeiculo {
  veiculoId: number;
  veiculoNome: string;
  reboqueId: number | null;
  reboqueNome: string | null;
  caixas: CaixaInput[];
  /** Soma das áreas das caixas (mm²) — usada para ordenar do mais pequeno ao maior. */
  capacidadeMm2: number;
}

export interface SaidaPlaneada {
  id: number;
  voltaModeloId: number | null;
  dia: Dia;
  veiculoId: number;
  reboqueId: number | null;
  /** Pedidos da saída, na ordem em que foram juntando-se. */
  pedidos: PedidoPlaneavel[];
}

// --- Datas -----------------------------------------------------------------

function diaParaDate(dia: Dia): Date {
  return new Date(`${dia}T00:00:00Z`);
}

export function dateParaDia(d: Date): Dia {
  return d.toISOString().slice(0, 10);
}

export function somarDias(dia: Dia, n: number): Dia {
  const d = diaParaDate(dia);
  d.setUTCDate(d.getUTCDate() + n);
  return dateParaDia(d);
}

/** 0 = domingo … 6 = sábado. */
function diaDaSemana(dia: Dia): number {
  return diaParaDate(dia).getUTCDay();
}

const ehFimDeSemana = (dia: Dia) => {
  const s = diaDaSemana(dia);
  return s === 0 || s === 6;
};

/** Interseção das janelas de entrega de vários pedidos; null se não houver dia comum. */
export function intersecaoJanelas(pedidos: Pick<PedidoPlaneavel, "janelaInicio" | "janelaFim">[]): { inicio: Dia; fim: Dia } | null {
  if (pedidos.length === 0) return null;
  const inicio = pedidos.reduce((m, p) => (p.janelaInicio > m ? p.janelaInicio : m), pedidos[0].janelaInicio);
  const fim = pedidos.reduce((m, p) => (p.janelaFim < m ? p.janelaFim : m), pedidos[0].janelaFim);
  return inicio <= fim ? { inicio, fim } : null;
}

export type PoliticaDia = "ENCHER" | "CEDO";

/** Dias candidatos de uma janela, por ordem de preferência. Nunca antes de `hoje`.
 * ENCHER = do último para o primeiro (espera por mais pedidos); CEDO = do primeiro para o último.
 * Dias úteis primeiro; fins de semana só se a janela não tiver nenhum dia útil. */
export function diasCandidatos(
  janela: { inicio: Dia; fim: Dia },
  hoje: Dia,
  politica: PoliticaDia,
  evitarFimDeSemana = true,
  limite = 62,
): Dia[] {
  const inicio = janela.inicio > hoje ? janela.inicio : hoje;
  if (inicio > janela.fim) return [];
  const todos: Dia[] = [];
  for (let d = inicio, i = 0; d <= janela.fim && i < limite; d = somarDias(d, 1), i++) todos.push(d);
  const ordenados = politica === "ENCHER" ? [...todos].reverse() : todos;
  if (!evitarFimDeSemana) return ordenados;
  const uteis = ordenados.filter((d) => !ehFimDeSemana(d));
  return uteis.length > 0 ? [...uteis, ...ordenados.filter((d) => ehFimDeSemana(d))] : ordenados;
}

/** Dia sugerido para uma saída dentro da janela (ou null se a janela já passou). */
export function diaParaSaida(
  janela: { inicio: Dia; fim: Dia },
  hoje: Dia,
  politica: PoliticaDia,
  evitarFimDeSemana = true,
): Dia | null {
  return diasCandidatos(janela, hoje, politica, evitarFimDeSemana)[0] ?? null;
}

// --- Encaixe (motor de paletes) --------------------------------------------

export interface TesteEncaixe {
  cabe: boolean;
  naoColocados: number;
  /** Comprimento de carga usado / comprimento total das caixas, em %. */
  ocupacaoPct: number;
  /** Ids dos pedidos na ordem de carga que melhor resultou. */
  ordemPedidoIds: number[];
  packing: ResultadoPacking | null;
}

function paraExpandir(pedidosEmOrdemDeCarga: PedidoPlaneavel[]): PedidoParaExpandir[] {
  const lista: PedidoParaExpandir[] = [];
  pedidosEmOrdemDeCarga.forEach((p, i) => {
    for (const l of p.linhas) {
      if (l.quantidade <= 0) continue;
      lista.push({
        pedidoId: p.id,
        clienteId: p.clienteId,
        clienteNome: p.clienteNome,
        tipoPaleteId: l.tipoPaleteId,
        tipoPaleteNome: l.tipoPaleteNome,
        comprimentoMm: l.comprimentoMm,
        larguraMm: l.larguraMm,
        ordem: i + 1,
        quantidade: l.quantidade,
      });
    }
  });
  return lista;
}

function ocupacaoDe(packing: ResultadoPacking): number {
  const total = packing.caixas.reduce((s, c) => s + c.caixa.comprimentoMm, 0);
  if (total <= 0) return 0;
  const usado = packing.caixas.reduce((s, c) => s + c.comprimentoUsadoMm, 0);
  return Math.min(100, Math.round((usado / total) * 100));
}

/** Testa se os pedidos (na ordem de carga dada) cabem nas caixas. Se não couberem, procura
 * uma ordem melhor com `otimizarOrdem` antes de dar a resposta. */
export function testarEncaixe(caixas: CaixaInput[], pedidosEmOrdemDeCarga: PedidoPlaneavel[]): TesteEncaixe {
  const lista = paraExpandir(pedidosEmOrdemDeCarga);
  if (lista.length === 0) {
    return { cabe: true, naoColocados: 0, ocupacaoPct: 0, ordemPedidoIds: pedidosEmOrdemDeCarga.map((p) => p.id), packing: null };
  }
  if (caixas.length === 0) {
    return { cabe: false, naoColocados: lista.reduce((s, p) => s + p.quantidade, 0), ocupacaoPct: 0, ordemPedidoIds: [], packing: null };
  }
  let packing = empacotar(caixas, expandirPedidosEmUnidades(lista));
  let ordem = pedidosEmOrdemDeCarga.map((p) => p.id);
  if (packing.naoColocados.length > 0 && pedidosEmOrdemDeCarga.length > 1) {
    const otim = otimizarOrdem(caixas, lista);
    if (otim.packing.naoColocados.length < packing.naoColocados.length) {
      packing = otim.packing;
      ordem = [...new Set(otim.pedidoIdsOrdenados)];
    }
  }
  return {
    cabe: packing.naoColocados.length === 0,
    naoColocados: packing.naoColocados.length,
    ocupacaoPct: ocupacaoDe(packing),
    ordemPedidoIds: ordem,
    packing,
  };
}

// --- Veículos --------------------------------------------------------------

export interface VeiculoParaConfig {
  veiculoId: number;
  nome: string;
  caixa: CaixaInput;
  /** Reboque habitual (opcional): gera também a configuração camião + reboque. */
  reboque: { id: number; nome?: string; caixa: CaixaInput } | null;
}

/** Configurações possíveis (camião só, camião + reboque), da mais pequena à maior. */
export function configuracoesDeVeiculos(veiculos: VeiculoParaConfig[]): ConfigVeiculo[] {
  const area = (cs: CaixaInput[]) => cs.reduce((s, c) => s + c.comprimentoMm * c.larguraMm, 0);
  const out: ConfigVeiculo[] = [];
  for (const v of veiculos) {
    out.push({ veiculoId: v.veiculoId, veiculoNome: v.nome, reboqueId: null, reboqueNome: null, caixas: [v.caixa], capacidadeMm2: area([v.caixa]) });
    if (v.reboque) {
      const caixas = [v.caixa, v.reboque.caixa];
      out.push({
        veiculoId: v.veiculoId,
        veiculoNome: v.nome,
        reboqueId: v.reboque.id,
        reboqueNome: v.reboque.nome ?? v.reboque.caixa.label,
        caixas,
        capacidadeMm2: area(caixas),
      });
    }
  }
  return out.sort((a, b) => a.capacidadeMm2 - b.capacidadeMm2 || a.veiculoId - b.veiculoId || (a.reboqueId ?? 0) - (b.reboqueId ?? 0));
}

export interface ContextoEscolha {
  configs: ConfigVeiculo[];
  /** Veículos que já têm outra saída nesse dia. */
  ocupados: Set<number>;
  /** Veículos marcados indisponíveis (ou com avaria aberta) nesse dia. */
  indisponiveis: Set<number>;
}

/** Configuração mais pequena, livre nesse dia, em que os pedidos cabem. */
export function escolherConfiguracao(
  pedidos: PedidoPlaneavel[],
  ctx: ContextoEscolha,
): { config: ConfigVeiculo; teste: TesteEncaixe } | null {
  for (const config of ctx.configs) {
    if (ctx.ocupados.has(config.veiculoId) || ctx.indisponiveis.has(config.veiculoId)) continue;
    const teste = testarEncaixe(config.caixas, pedidos);
    if (teste.cabe) return { config, teste };
  }
  return null;
}

// --- Sugestões -------------------------------------------------------------

export type Sugestao =
  | { tipo: "SAIDA_EXISTENTE"; saidaId: number; dia: Dia; ocupacaoAntes: number; ocupacaoDepois: number }
  | { tipo: "NOVA_SAIDA"; dia: Dia; veiculoId: number; reboqueId: number | null; ocupacaoDepois: number }
  | { tipo: "SEM_OPCAO"; motivo: "NAO_CABE" | "JANELA_EXPIRADA" | "SEM_VEICULO" };

export interface ContextoSugestao {
  saidas: SaidaPlaneada[];
  configs: ConfigVeiculo[];
  /** Veículos indisponíveis por dia (marcações + avarias abertas). */
  indisponiveisPorDia: Map<Dia, Set<number>>;
  hoje: Dia;
  politica: PoliticaDia;
}

function configDaSaida(s: SaidaPlaneada, configs: ConfigVeiculo[]): ConfigVeiculo | undefined {
  return configs.find((c) => c.veiculoId === s.veiculoId && c.reboqueId === s.reboqueId);
}

/** Onde pode ir um pedido: saídas existentes da mesma volta (dentro da janela e com espaço),
 * por ordem de "mais cheia depois de juntar", e/ou uma saída nova. */
export function sugerirParaPedido(pedido: PedidoPlaneavel, ctx: ContextoSugestao): Sugestao[] {
  const janela = { inicio: pedido.janelaInicio, fim: pedido.janelaFim };
  const dias = diasCandidatos(janela, ctx.hoje, ctx.politica);
  if (dias.length === 0) return [{ tipo: "SEM_OPCAO", motivo: "JANELA_EXPIRADA" }];

  const existentes: Extract<Sugestao, { tipo: "SAIDA_EXISTENTE" }>[] = [];
  if (pedido.voltaModeloId !== null) {
    for (const s of ctx.saidas) {
      if (s.voltaModeloId !== pedido.voltaModeloId) continue;
      if (s.dia < janela.inicio || s.dia > janela.fim || s.dia < ctx.hoje) continue;
      if (s.pedidos.some((p) => p.id === pedido.id)) continue;
      const config = configDaSaida(s, ctx.configs);
      if (!config) continue;
      const depois = testarEncaixe(config.caixas, [...s.pedidos, pedido]);
      if (!depois.cabe) continue;
      const antes = testarEncaixe(config.caixas, s.pedidos);
      existentes.push({ tipo: "SAIDA_EXISTENTE", saidaId: s.id, dia: s.dia, ocupacaoAntes: antes.ocupacaoPct, ocupacaoDepois: depois.ocupacaoPct });
    }
    existentes.sort((a, b) => b.ocupacaoDepois - a.ocupacaoDepois || (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  }

  // Nova saída: 1.º dia candidato com algum veículo livre onde o pedido caiba.
  let nova: Extract<Sugestao, { tipo: "NOVA_SAIDA" }> | null = null;
  let cabeAlgures = false;
  for (const dia of dias) {
    const ocupados = new Set(ctx.saidas.filter((s) => s.dia === dia).map((s) => s.veiculoId));
    const indisponiveis = ctx.indisponiveisPorDia.get(dia) ?? new Set<number>();
    const escolha = escolherConfiguracao([pedido], { configs: ctx.configs, ocupados, indisponiveis });
    if (escolha) {
      nova = { tipo: "NOVA_SAIDA", dia, veiculoId: escolha.config.veiculoId, reboqueId: escolha.config.reboqueId, ocupacaoDepois: escolha.teste.ocupacaoPct };
      break;
    }
  }
  if (!nova) {
    cabeAlgures = escolherConfiguracao([pedido], { configs: ctx.configs, ocupados: new Set(), indisponiveis: new Set() }) !== null;
  }

  const out: Sugestao[] = [...existentes];
  if (nova) out.push(nova);
  if (out.length === 0) out.push({ tipo: "SEM_OPCAO", motivo: cabeAlgures ? "SEM_VEICULO" : "NAO_CABE" });
  return out;
}

// --- Alertas ---------------------------------------------------------------

export type NivelAlerta = "ATRASADO" | "URGENTE" | "NORMAL";

/** Classifica pedidos ainda sem saída pela proximidade do fim da janela de entrega. */
export function alertasPedidos(
  pedidos: Pick<PedidoPlaneavel, "id" | "janelaFim">[],
  hoje: Dia,
  diasAviso = 2,
): Map<number, NivelAlerta> {
  const limite = somarDias(hoje, diasAviso);
  const r = new Map<number, NivelAlerta>();
  for (const p of pedidos) {
    r.set(p.id, p.janelaFim < hoje ? "ATRASADO" : p.janelaFim <= limite ? "URGENTE" : "NORMAL");
  }
  return r;
}

// --- Ordem das paragens ----------------------------------------------------

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Ordem de descarga pelo vizinho mais próximo a partir da base. Devolve null se algum
 * destino não tiver coordenadas (o chamador mantém então a ordem da volta-modelo). */
export function ordenarPorProximidade(
  pedidos: PedidoPlaneavel[],
  base: { lat: number; lng: number },
): PedidoPlaneavel[] | null {
  const pontos = pedidos.map((p) => (typeof p.destinoLat === "number" && typeof p.destinoLng === "number" ? { p, lat: p.destinoLat, lng: p.destinoLng } : null));
  if (pontos.some((x) => x === null)) return null;
  const restantes = pontos as { p: PedidoPlaneavel; lat: number; lng: number }[];
  const ordem: PedidoPlaneavel[] = [];
  let atual = base;
  while (restantes.length > 0) {
    let melhor = 0;
    let dmin = Infinity;
    restantes.forEach((r, i) => {
      const d = haversineKm(atual, r);
      if (d < dmin) {
        dmin = d;
        melhor = i;
      }
    });
    const [esc] = restantes.splice(melhor, 1);
    ordem.push(esc.p);
    atual = { lat: esc.lat, lng: esc.lng };
  }
  return ordem;
}
