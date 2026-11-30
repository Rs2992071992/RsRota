// Calendário de saídas: acesso à BD + validação. A lógica de decisão (dia, veículo,
// encaixe, sugestões) vive em lib/calc/saidas.ts e não depende da BD.

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { construirCaixas } from "@/lib/carregamento-service";
import {
  alertasPedidos,
  configuracoesDeVeiculos,
  dateParaDia,
  intersecaoJanelas,
  sugerirParaPedido,
  testarEncaixe,
  type ConfigVeiculo,
  type Dia,
  type NivelAlerta,
  type PedidoPlaneavel,
  type PoliticaDia,
  type SaidaPlaneada,
  type Sugestao,
} from "@/lib/calc/saidas";

/** Dia de hoje em Lisboa ("AAAA-MM-DD"), independente do fuso do servidor. */
export function hojeLisboa(): Dia {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Lisbon" }).format(new Date());
}

export const diaParaDate = (dia: Dia) => new Date(`${dia}T00:00:00Z`);

export const includePedido = {
  cliente: { select: { id: true, nome: true } },
  destino: {
    select: { id: true, nome: true, morada: true, lat: true, lng: true, voltaModeloId: true, voltaModelo: { select: { id: true, nome: true } } },
  },
  linhas: { include: { tipoPalete: true } },
  saidaPedido: { select: { saidaId: true, ordem: true } },
} satisfies Prisma.PedidoTransporteInclude;

export type PedidoDb = Prisma.PedidoTransporteGetPayload<{ include: typeof includePedido }>;

export function pedidoParaPlaneavel(p: PedidoDb): PedidoPlaneavel {
  return {
    id: p.id,
    clienteId: p.clienteId,
    clienteNome: p.cliente.nome,
    destinoId: p.destinoId,
    destinoNome: p.destino?.nome ?? p.destinoNome,
    voltaModeloId: p.destino?.voltaModeloId ?? null,
    janelaInicio: dateParaDia(p.janelaInicio),
    janelaFim: dateParaDia(p.janelaFim),
    linhas: p.linhas.map((l) => ({
      tipoPaleteId: l.tipoPaleteId,
      tipoPaleteNome: l.tipoPalete.nome,
      comprimentoMm: l.tipoPalete.comprimentoMm,
      larguraMm: l.tipoPalete.larguraMm,
      quantidade: l.quantidade,
    })),
    destinoLat: p.destino?.lat ?? null,
    destinoLng: p.destino?.lng ?? null,
  };
}

const totalPaletes = (p: PedidoPlaneavel) => p.linhas.reduce((s, l) => s + l.quantidade, 0);

// --- Veículos e disponibilidade ----------------------------------------------

type VeiculoComReboque = Prisma.VeiculoGetPayload<{ include: { reboqueHabitual: true } }>;

export async function carregarConfigs(): Promise<{ configs: ConfigVeiculo[]; veiculos: VeiculoComReboque[] }> {
  const veiculos = await prisma.veiculo.findMany({
    where: { ativo: true, categoria: "PESADO" },
    include: { reboqueHabitual: true },
    orderBy: { nome: "asc" },
  });
  const configs = configuracoesDeVeiculos(
    veiculos
      .filter((v) => v.caixaComprimentoMm != null && v.caixaLarguraMm != null)
      .map((v) => ({
        veiculoId: v.id,
        nome: v.nome,
        caixa: { id: "veiculo", label: v.nome, comprimentoMm: v.caixaComprimentoMm as number, larguraMm: v.caixaLarguraMm as number },
        reboque:
          v.reboqueHabitual && v.reboqueHabitual.ativo
            ? {
                id: v.reboqueHabitual.id,
                nome: v.reboqueHabitual.nome,
                caixa: {
                  id: `reboque-${v.reboqueHabitual.id}`,
                  label: v.reboqueHabitual.nome,
                  comprimentoMm: v.reboqueHabitual.comprimentoMm,
                  larguraMm: v.reboqueHabitual.larguraMm,
                },
              }
            : null,
      })),
  );
  return { configs, veiculos };
}

async function indisponiveisPorDia(de: Dia, ate: Dia): Promise<Map<Dia, Set<number>>> {
  const linhas = await prisma.indisponibilidadeVeiculo.findMany({ where: { dia: { gte: diaParaDate(de), lte: diaParaDate(ate) } } });
  const m = new Map<Dia, Set<number>>();
  for (const l of linhas) {
    const d = dateParaDia(l.dia);
    m.set(d, (m.get(d) ?? new Set()).add(l.veiculoId));
  }
  return m;
}

// --- Saídas ------------------------------------------------------------------

const includeSaida = {
  veiculo: true,
  reboque: true,
  voltaModelo: { select: { id: true, nome: true } },
  pedidos: { orderBy: { ordem: "asc" }, include: { pedido: { include: includePedido } } },
} satisfies Prisma.SaidaInclude;

type SaidaDb = Prisma.SaidaGetPayload<{ include: typeof includeSaida }>;

function saidaParaPlaneada(s: SaidaDb): SaidaPlaneada {
  return {
    id: s.id,
    voltaModeloId: s.voltaModeloId,
    dia: dateParaDia(s.dia),
    veiculoId: s.veiculoId,
    reboqueId: s.reboqueId,
    pedidos: s.pedidos.map((sp) => pedidoParaPlaneavel(sp.pedido)),
  };
}

export interface SaidaVista {
  id: number;
  dia: Dia;
  estado: string;
  notas: string | null;
  veiculo: { id: number; nome: string; matricula: string | null };
  reboque: { id: number; nome: string } | null;
  voltaModelo: { id: number; nome: string } | null;
  carregamentoId: number | null;
  ocupacaoPct: number;
  cabe: boolean;
  naoColocados: number;
  totalPaletes: number;
  pedidos: { id: number; clienteNome: string; destinoNome: string; paletes: number; janelaInicio: Dia; janelaFim: Dia; ordem: number }[];
}

function saidaParaVista(s: SaidaDb): SaidaVista {
  const pl = saidaParaPlaneada(s);
  const caixas = construirCaixas(s.veiculo, s.reboque);
  const teste = testarEncaixe(caixas, [...pl.pedidos].reverse()); // carga = inverso da descarga
  return {
    id: s.id,
    dia: pl.dia,
    estado: s.estado,
    notas: s.notas,
    veiculo: { id: s.veiculo.id, nome: s.veiculo.nome, matricula: s.veiculo.matricula },
    reboque: s.reboque ? { id: s.reboque.id, nome: s.reboque.nome } : null,
    voltaModelo: s.voltaModelo,
    carregamentoId: s.carregamentoId,
    ocupacaoPct: teste.ocupacaoPct,
    cabe: teste.cabe,
    naoColocados: teste.naoColocados,
    totalPaletes: pl.pedidos.reduce((a, p) => a + totalPaletes(p), 0),
    pedidos: pl.pedidos.map((p, i) => ({
      id: p.id,
      clienteNome: p.clienteNome,
      destinoNome: p.destinoNome,
      paletes: totalPaletes(p),
      janelaInicio: p.janelaInicio,
      janelaFim: p.janelaFim,
      ordem: i + 1,
    })),
  };
}

export interface PedidoVista {
  id: number;
  clienteId: number;
  clienteNome: string;
  destinoId: number | null;
  destinoNome: string;
  destinoMorada: string;
  voltaModelo: { id: number; nome: string } | null;
  janelaInicio: Dia;
  janelaFim: Dia;
  estado: string;
  notas: string | null;
  paletes: number;
  linhas: { tipoPaleteId: number; tipoPaleteNome: string; quantidade: number }[];
  alerta: NivelAlerta;
  saidaId: number | null;
}

function pedidoParaVista(p: PedidoDb, alerta: NivelAlerta): PedidoVista {
  const pl = pedidoParaPlaneavel(p);
  return {
    id: p.id,
    clienteId: p.clienteId,
    clienteNome: p.cliente.nome,
    destinoId: p.destinoId,
    destinoNome: p.destino?.nome ?? p.destinoNome,
    destinoMorada: p.destino?.morada ?? p.destinoMorada,
    voltaModelo: p.destino?.voltaModelo ?? null,
    janelaInicio: pl.janelaInicio,
    janelaFim: pl.janelaFim,
    estado: p.estado,
    notas: p.notas,
    paletes: totalPaletes(pl),
    linhas: pl.linhas.map((l) => ({ tipoPaleteId: l.tipoPaleteId, tipoPaleteNome: l.tipoPaleteNome, quantidade: l.quantidade })),
    alerta,
    saidaId: p.saidaPedido?.saidaId ?? null,
  };
}

/** Tudo o que o ecrã "Saídas" precisa para o intervalo [de, ate] (inclusive). */
export async function carregarPlaneamento(de: Dia, ate: Dia) {
  const hoje = hojeLisboa();
  const [saidasDb, porPlanearDb, voltas, { configs, veiculos }, indisp, clientes, tiposPalete, reboques] = await Promise.all([
    prisma.saida.findMany({
      where: { estado: { not: "CANCELADA" }, dia: { gte: diaParaDate(de), lte: diaParaDate(ate) } },
      include: includeSaida,
      orderBy: [{ dia: "asc" }, { id: "asc" }],
    }),
    prisma.pedidoTransporte.findMany({
      where: { estado: { in: ["ACEITE", "PENDENTE"] }, saidaPedido: null },
      include: includePedido,
      orderBy: [{ janelaFim: "asc" }, { id: "asc" }],
    }),
    prisma.voltaModelo.findMany({ include: { destinos: { orderBy: { ordem: "asc" } } }, orderBy: { nome: "asc" } }),
    carregarConfigs(),
    prisma.indisponibilidadeVeiculo.findMany({ where: { dia: { gte: diaParaDate(de), lte: diaParaDate(ate) } }, orderBy: { dia: "asc" } }),
    prisma.cliente.findMany({ select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
    prisma.tipoPalete.findMany({ where: { ativo: true }, orderBy: [{ ordem: "asc" }, { nome: "asc" }] }),
    prisma.reboque.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } }),
  ]);

  const alertas = alertasPedidos(porPlanearDb.map((p) => ({ id: p.id, janelaFim: dateParaDia(p.janelaFim) })), hoje);

  return {
    hoje,
    de,
    ate,
    saidas: saidasDb.map(saidaParaVista),
    pedidosPorPlanear: porPlanearDb.map((p) => pedidoParaVista(p, alertas.get(p.id) ?? "NORMAL")),
    voltas: voltas.map((v) => ({
      id: v.id,
      nome: v.nome,
      etiqueta: v.etiqueta,
      ativa: v.ativa,
      destinos: v.destinos.map((d) => ({ id: d.id, nome: d.nome, morada: d.morada, lat: d.lat, lng: d.lng, ordem: d.ordem })),
    })),
    veiculos: veiculos.map((v) => ({
      id: v.id,
      nome: v.nome,
      matricula: v.matricula,
      reboqueHabitual: v.reboqueHabitual ? { id: v.reboqueHabitual.id, nome: v.reboqueHabitual.nome } : null,
      configurado: v.caixaComprimentoMm != null && v.caixaLarguraMm != null,
    })),
    reboques: reboques.map((r) => ({ id: r.id, nome: r.nome })),
    configs: configs.map((c) => ({ veiculoId: c.veiculoId, reboqueId: c.reboqueId, nome: c.veiculoNome + (c.reboqueNome ? ` + ${c.reboqueNome}` : "") })),
    indisponibilidades: indisp.map((i) => ({ id: i.id, veiculoId: i.veiculoId, dia: dateParaDia(i.dia), motivo: i.motivo })),
    clientes,
    tiposPalete: tiposPalete.map((t) => ({ id: t.id, nome: t.nome })),
  };
}

export async function carregarPedidosVista(): Promise<PedidoVista[]> {
  const hoje = hojeLisboa();
  const lista = await prisma.pedidoTransporte.findMany({ include: includePedido, orderBy: [{ janelaFim: "desc" }, { id: "desc" }], take: 500 });
  const alertas = alertasPedidos(lista.map((p) => ({ id: p.id, janelaFim: dateParaDia(p.janelaFim) })), hoje);
  return lista.map((p) => pedidoParaVista(p, alertas.get(p.id) ?? "NORMAL"));
}

// --- Sugestões ---------------------------------------------------------------

export interface SugestaoVista {
  sugestao: Sugestao;
  saida?: { id: number; veiculoNome: string } | null;
  veiculoNome?: string;
  reboqueNome?: string | null;
}

export async function sugestoesParaPedido(pedidoId: number, politica: PoliticaDia = "ENCHER"): Promise<SugestaoVista[] | null> {
  const pedidoDb = await prisma.pedidoTransporte.findUnique({ where: { id: pedidoId }, include: includePedido });
  if (!pedidoDb) return null;
  const hoje = hojeLisboa();
  const [saidasDb, { configs }, indisp] = await Promise.all([
    prisma.saida.findMany({ where: { estado: "PLANEADA", dia: { gte: diaParaDate(hoje) } }, include: includeSaida }),
    carregarConfigs(),
    indisponiveisPorDia(hoje, "2100-01-01"),
  ]);
  const sugestoes = sugerirParaPedido(pedidoParaPlaneavel(pedidoDb), {
    saidas: saidasDb.map(saidaParaPlaneada),
    configs,
    indisponiveisPorDia: indisp,
    hoje,
    politica,
  });
  return sugestoes.map((s) => {
    if (s.tipo === "SAIDA_EXISTENTE") {
      const sd = saidasDb.find((x) => x.id === s.saidaId);
      return { sugestao: s, saida: sd ? { id: sd.id, veiculoNome: sd.veiculo.nome } : null };
    }
    if (s.tipo === "NOVA_SAIDA") {
      const c = configs.find((x) => x.veiculoId === s.veiculoId && x.reboqueId === s.reboqueId);
      return { sugestao: s, veiculoNome: c?.veiculoNome, reboqueNome: c?.reboqueNome ?? null };
    }
    return { sugestao: s };
  });
}

// --- Validação e mutações de saídas -----------------------------------------

/** Transações interativas com limite folgado: cada consulta à Neon demora (rede) e estas validam muita coisa.
 * O padrão do Prisma (5 s) expirava a meio da validação e devolvia 500. */
export function transacao<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn, { maxWait: 10_000, timeout: 30_000 });
}

export class ErroSaida extends Error {
  status: number;
  constructor(mensagem: string, status = 409) {
    super(mensagem);
    this.status = status;
  }
}

export interface PropostaSaida {
  saidaId: number | null; // null = nova
  dia: Dia;
  veiculoId: number;
  reboqueId: number | null;
  pedidos: PedidoDb[]; // por ordem de descarga
}

/** Valida uma saída proposta: veículo livre e disponível, janelas, e se tudo cabe. Lança ErroSaida. */
export async function validarProposta(p: PropostaSaida, tx: Prisma.TransactionClient | typeof prisma = prisma) {
  const veiculo = await tx.veiculo.findUnique({ where: { id: p.veiculoId } });
  if (!veiculo) throw new ErroSaida("Veículo não encontrado.", 404);
  if (!veiculo.ativo || veiculo.categoria !== "PESADO") throw new ErroSaida("Esse veículo não está disponível para saídas.");
  if (veiculo.caixaComprimentoMm == null || veiculo.caixaLarguraMm == null) {
    throw new ErroSaida("O veículo não tem a caixa de carga configurada (comprimento e largura).");
  }
  let reboque: { id: number; nome: string; comprimentoMm: number; larguraMm: number } | null = null;
  if (p.reboqueId != null) {
    const r = await tx.reboque.findUnique({ where: { id: p.reboqueId } });
    if (!r || !r.ativo) throw new ErroSaida("Reboque não encontrado.", 404);
    reboque = { id: r.id, nome: r.nome, comprimentoMm: r.comprimentoMm, larguraMm: r.larguraMm };
  }

  const diaDate = diaParaDate(p.dia);
  const [outra, indisp] = await Promise.all([
    tx.saida.findFirst({
      where: { dia: diaDate, veiculoId: p.veiculoId, estado: { not: "CANCELADA" }, ...(p.saidaId ? { id: { not: p.saidaId } } : {}) },
    }),
    tx.indisponibilidadeVeiculo.findUnique({ where: { veiculoId_dia: { veiculoId: p.veiculoId, dia: diaDate } } }),
  ]);
  if (outra) throw new ErroSaida(`${veiculo.nome} já tem outra saída nesse dia.`);
  if (indisp) throw new ErroSaida(`${veiculo.nome} está marcado como indisponível nesse dia${indisp.motivo ? ` (${indisp.motivo})` : ""}.`);

  const planeaveis = p.pedidos.map(pedidoParaPlaneavel);
  for (const pl of planeaveis) {
    if (p.dia < pl.janelaInicio || p.dia > pl.janelaFim) {
      throw new ErroSaida(`O pedido de ${pl.clienteNome} (${pl.destinoNome}) só pode ser entregue entre ${pl.janelaInicio} e ${pl.janelaFim}.`);
    }
  }
  if (planeaveis.length > 1 && !intersecaoJanelas(planeaveis)) {
    throw new ErroSaida("As janelas de entrega destes pedidos não têm nenhum dia em comum.");
  }
  const teste = testarEncaixe(construirCaixas(veiculo, reboque), [...planeaveis].reverse());
  if (!teste.cabe) {
    throw new ErroSaida(`Não cabe: ${teste.naoColocados} palete(s) ficariam sem espaço neste veículo${reboque ? "" : " (experimente com reboque)"}.`);
  }
  return { teste, veiculo };
}

export async function pedidosParaSaida(ids: number[], tx: Prisma.TransactionClient | typeof prisma, saidaId: number | null): Promise<PedidoDb[]> {
  if (new Set(ids).size !== ids.length) throw new ErroSaida("Pedido repetido.", 400);
  const pedidos = await tx.pedidoTransporte.findMany({ where: { id: { in: ids } }, include: includePedido });
  if (pedidos.length !== ids.length) throw new ErroSaida("Algum pedido não foi encontrado.", 404);
  for (const p of pedidos) {
    if (p.estado === "CANCELADO") throw new ErroSaida(`O pedido #${p.id} está cancelado.`);
    if (p.saidaPedido && p.saidaPedido.saidaId !== saidaId) throw new ErroSaida(`O pedido #${p.id} já está noutra saída.`);
  }
  return ids.map((id) => pedidos.find((p) => p.id === id) as PedidoDb);
}

export async function criarSaida(d: {
  dia: Dia;
  veiculoId: number;
  reboqueId: number | null;
  voltaModeloId: number | null;
  pedidoIds: number[];
  notas: string | null;
}): Promise<number> {
  return transacao(async (tx) => {
    if (d.voltaModeloId != null && !(await tx.voltaModelo.findUnique({ where: { id: d.voltaModeloId } }))) {
      throw new ErroSaida("Volta-modelo não encontrada.", 404);
    }
    const pedidos = await pedidosParaSaida(d.pedidoIds, tx, null);
    await validarProposta({ saidaId: null, dia: d.dia, veiculoId: d.veiculoId, reboqueId: d.reboqueId, pedidos }, tx);
    const saida = await tx.saida.create({
      data: {
        dia: diaParaDate(d.dia),
        veiculoId: d.veiculoId,
        reboqueId: d.reboqueId,
        voltaModeloId: d.voltaModeloId,
        notas: d.notas,
        pedidos: { create: pedidos.map((p, i) => ({ pedidoId: p.id, ordem: i + 1 })) },
      },
    });
    if (pedidos.length > 0) {
      await tx.pedidoTransporte.updateMany({ where: { id: { in: pedidos.map((p) => p.id) } }, data: { estado: "PLANEADO" } });
    }
    return saida.id;
  });
}

export async function atualizarSaida(
  id: number,
  d: {
    dia?: Dia;
    veiculoId?: number;
    reboqueId?: number | null;
    notas?: string | null;
    adicionarPedidoIds?: number[];
    removerPedidoIds?: number[];
    ordemPedidoIds?: number[];
  },
): Promise<void> {
  await transacao(async (tx) => {
    const atual = await tx.saida.findUnique({ where: { id }, include: { pedidos: { orderBy: { ordem: "asc" } } } });
    if (!atual) throw new ErroSaida("Saída não encontrada.", 404);
    if (atual.estado !== "PLANEADA") throw new ErroSaida("Só se pode alterar uma saída ainda planeada.");

    let ids = atual.pedidos.map((p) => p.pedidoId);
    const remover = new Set(d.removerPedidoIds ?? []);
    ids = ids.filter((x) => !remover.has(x));
    for (const x of d.adicionarPedidoIds ?? []) if (!ids.includes(x)) ids.push(x);
    if (d.ordemPedidoIds) {
      const novo = d.ordemPedidoIds;
      if (novo.length !== ids.length || novo.some((x) => !ids.includes(x))) throw new ErroSaida("A ordem indicada não corresponde aos pedidos da saída.", 400);
      ids = novo;
    }

    const pedidos = await pedidosParaSaida(ids, tx, id);
    const dia = d.dia ?? dateParaDia(atual.dia);
    const veiculoId = d.veiculoId ?? atual.veiculoId;
    const reboqueId = d.reboqueId !== undefined ? d.reboqueId : atual.reboqueId;
    await validarProposta({ saidaId: id, dia, veiculoId, reboqueId, pedidos }, tx);

    await tx.saida.update({
      where: { id },
      data: { dia: diaParaDate(dia), veiculoId, reboqueId, ...(d.notas !== undefined ? { notas: d.notas } : {}) },
    });
    await tx.saidaPedido.deleteMany({ where: { saidaId: id } });
    if (pedidos.length > 0) {
      await tx.saidaPedido.createMany({ data: pedidos.map((p, i) => ({ saidaId: id, pedidoId: p.id, ordem: i + 1 })) });
      await tx.pedidoTransporte.updateMany({ where: { id: { in: pedidos.map((p) => p.id) } }, data: { estado: "PLANEADO" } });
    }
    const retirados = atual.pedidos.map((p) => p.pedidoId).filter((x) => !ids.includes(x));
    if (retirados.length > 0) {
      await tx.pedidoTransporte.updateMany({ where: { id: { in: retirados }, estado: "PLANEADO" }, data: { estado: "ACEITE" } });
    }
  });
}

export async function apagarSaida(id: number): Promise<void> {
  await transacao(async (tx) => {
    const s = await tx.saida.findUnique({ where: { id }, include: { pedidos: true } });
    if (!s) throw new ErroSaida("Saída não encontrada.", 404);
    // Confirmada com carga viva: apagar primeiro a carga (se a carga já foi apagada, a saída fica órfã e pode ir embora).
    if (s.estado === "CONFIRMADA" && s.carregamentoId != null) {
      throw new ErroSaida("Esta saída já foi confirmada (gerou uma carga). Apague primeiro a carga.");
    }
    await tx.pedidoTransporte.updateMany({ where: { id: { in: s.pedidos.map((p) => p.pedidoId) }, estado: "PLANEADO" }, data: { estado: "ACEITE" } });
    await tx.saida.delete({ where: { id } });
  });
}

/** Confirma a saída: cria o Carregamento (com os pedidos de paletes) para a planta e o PDF. */
export async function confirmarSaida(id: number): Promise<{ carregamentoId: number }> {
  return transacao(async (tx) => {
    const s = await tx.saida.findUnique({ where: { id }, include: includeSaida });
    if (!s) throw new ErroSaida("Saída não encontrada.", 404);
    if (s.estado !== "PLANEADA") throw new ErroSaida("Esta saída já foi confirmada ou cancelada.");
    if (s.pedidos.length === 0) throw new ErroSaida("A saída não tem pedidos.", 400);

    const pedidos = s.pedidos.map((sp) => sp.pedido);
    const { teste } = await validarProposta({ saidaId: id, dia: dateParaDia(s.dia), veiculoId: s.veiculoId, reboqueId: s.reboqueId, pedidos }, tx);

    // Ordem de carga: a que o motor achou melhor (ou o inverso da descarga).
    const ordemCarga = teste.ordemPedidoIds.length === pedidos.length ? teste.ordemPedidoIds : [...pedidos].reverse().map((p) => p.id);
    const carregamento = await tx.carregamento.create({
      data: {
        data: s.dia,
        veiculoId: s.veiculoId,
        reboqueId: s.reboqueId,
        notas: `Saída #${s.id}${s.voltaModelo ? ` — ${s.voltaModelo.nome}` : ""}`,
      },
    });
    let ordem = 0;
    const linhas: { carregamentoId: number; clienteId: number; tipoPaleteId: number; quantidade: number; ordem: number }[] = [];
    for (const pedidoId of ordemCarga) {
      const p = pedidos.find((x) => x.id === pedidoId);
      if (!p) continue;
      for (const l of p.linhas) {
        linhas.push({ carregamentoId: carregamento.id, clienteId: p.clienteId, tipoPaleteId: l.tipoPaleteId, quantidade: l.quantidade, ordem: ++ordem });
      }
    }
    await tx.pedidoPalete.createMany({ data: linhas });
    await tx.saida.update({ where: { id }, data: { estado: "CONFIRMADA", carregamentoId: carregamento.id } });
    return { carregamentoId: carregamento.id };
  });
}

/** Converte um ErroSaida em resposta HTTP; qualquer outro erro continua a subir. */
export function respostaDeErro(e: unknown): NextResponse {
  if (e instanceof ErroSaida) return NextResponse.json({ erro: e.message }, { status: e.status });
  throw e;
}
