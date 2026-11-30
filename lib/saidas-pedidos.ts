// Pedidos de transporte e voltas-modelo: criar, alterar, apagar (com validação).

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  ErroSaida,
  includePedido,
  transacao,
  validarProposta,
  diaParaDate,
  type PedidoDb,
} from "@/lib/saidas-service";
import { dateParaDia } from "@/lib/calc/saidas";
import type { VoltaModeloForm, PedidoTransporteForm } from "@/lib/validacao";

type Cliente = Prisma.TransactionClient | typeof prisma;

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Encaixe automático: procura um destino de volta-modelo pela morada e, na falta dela, pelo nome.
 * Só devolve se houver exatamente uma correspondência (senão fica "sem volta" para o escritório decidir). */
export async function encontrarDestino(nome: string, morada: string, db: Cliente = prisma): Promise<number | null> {
  const destinos = await db.voltaModeloDestino.findMany({
    where: { voltaModelo: { ativa: true } },
    select: { id: true, nome: true, morada: true },
  });
  const m = norm(morada);
  const n = norm(nome);
  const porMorada = m ? destinos.filter((d) => d.morada && norm(d.morada) === m) : [];
  if (porMorada.length === 1) return porMorada[0].id;
  const porNome = n ? destinos.filter((d) => norm(d.nome) === n) : [];
  return porNome.length === 1 ? porNome[0].id : null;
}

async function verificarLinhas(linhas: { tipoPaleteId: number }[], db: Cliente) {
  const ids = [...new Set(linhas.map((l) => l.tipoPaleteId))];
  const tipos = await db.tipoPalete.findMany({ where: { id: { in: ids }, ativo: true } });
  if (tipos.length !== ids.length) throw new ErroSaida("Tipo de palete inválido ou desativado.", 400);
}

export async function criarPedido(d: PedidoTransporteForm): Promise<number> {
  return transacao(async (tx) => {
    if (!(await tx.cliente.findUnique({ where: { id: d.clienteId } }))) throw new ErroSaida("Cliente não encontrado.", 404);
    await verificarLinhas(d.linhas, tx);

    let destinoId: number | null = d.destinoId ?? null;
    if (destinoId == null) destinoId = await encontrarDestino(d.destinoNome ?? "", d.destinoMorada ?? "", tx);
    const destino = destinoId != null ? await tx.voltaModeloDestino.findUnique({ where: { id: destinoId } }) : null;
    if (destinoId != null && !destino) throw new ErroSaida("Destino não encontrado.", 404);

    const pedido = await tx.pedidoTransporte.create({
      data: {
        clienteId: d.clienteId,
        destinoId,
        destinoNome: destino?.nome ?? (d.destinoNome ?? "").trim(),
        destinoMorada: destino?.morada ?? (d.destinoMorada ?? "").trim(),
        janelaInicio: diaParaDate(d.janelaInicio),
        janelaFim: diaParaDate(d.janelaFim),
        notas: d.notas ?? null,
        estado: "ACEITE", // o escritório regista e aceita (o portal do cliente virá depois)
        linhas: { create: d.linhas.map((l) => ({ tipoPaleteId: l.tipoPaleteId, quantidade: l.quantidade })) },
      },
    });
    return pedido.id;
  });
}

export interface AtualizacaoPedido {
  clienteId?: number;
  destinoId?: number | null;
  destinoNome?: string;
  destinoMorada?: string;
  janelaInicio?: string;
  janelaFim?: string;
  notas?: string | null;
  linhas?: { tipoPaleteId: number; quantidade: number }[];
  estado?: "ACEITE" | "CANCELADO";
}

/** Revalida a saída (se o pedido estiver numa) depois de uma alteração; lança se deixar de caber. */
async function revalidarSaidaDoPedido(pedidoId: number, tx: Prisma.TransactionClient) {
  const sp = await tx.saidaPedido.findUnique({ where: { pedidoId } });
  if (!sp) return;
  const saida = await tx.saida.findUnique({
    where: { id: sp.saidaId },
    include: { pedidos: { orderBy: { ordem: "asc" }, include: { pedido: { include: includePedido } } } },
  });
  if (!saida) return;
  const pedidos: PedidoDb[] = saida.pedidos.map((x) => x.pedido);
  await validarProposta({ saidaId: saida.id, dia: dateParaDia(saida.dia), veiculoId: saida.veiculoId, reboqueId: saida.reboqueId, pedidos }, tx);
}

export async function atualizarPedido(id: number, d: AtualizacaoPedido): Promise<void> {
  await transacao(async (tx) => {
    const atual = await tx.pedidoTransporte.findUnique({ where: { id }, include: { saidaPedido: { include: { saida: true } } } });
    if (!atual) throw new ErroSaida("Pedido não encontrado.", 404);
    const saida = atual.saidaPedido?.saida ?? null;
    if (saida && saida.estado === "CONFIRMADA") throw new ErroSaida("Este pedido está numa saída já confirmada (gerou uma carga).");

    if (d.estado === "CANCELADO") {
      if (atual.saidaPedido) await tx.saidaPedido.delete({ where: { id: atual.saidaPedido.id } });
      await tx.pedidoTransporte.update({ where: { id }, data: { estado: "CANCELADO" } });
      return;
    }

    if (d.clienteId != null && !(await tx.cliente.findUnique({ where: { id: d.clienteId } }))) throw new ErroSaida("Cliente não encontrado.", 404);
    if (d.linhas) await verificarLinhas(d.linhas, tx);

    let destinoId = d.destinoId;
    let destinoNome = d.destinoNome;
    let destinoMorada = d.destinoMorada;
    if (destinoId === undefined && (destinoNome !== undefined || destinoMorada !== undefined)) {
      destinoId = await encontrarDestino(destinoNome ?? atual.destinoNome, destinoMorada ?? atual.destinoMorada, tx);
    }
    if (destinoId != null) {
      const dest = await tx.voltaModeloDestino.findUnique({ where: { id: destinoId } });
      if (!dest) throw new ErroSaida("Destino não encontrado.", 404);
      destinoNome = dest.nome;
      destinoMorada = dest.morada;
    }

    const inicio = d.janelaInicio ?? dateParaDia(atual.janelaInicio);
    const fim = d.janelaFim ?? dateParaDia(atual.janelaFim);
    if (inicio > fim) throw new ErroSaida("A janela termina antes de começar.", 400);

    await tx.pedidoTransporte.update({
      where: { id },
      data: {
        ...(d.clienteId != null ? { clienteId: d.clienteId } : {}),
        ...(destinoId !== undefined ? { destinoId } : {}),
        ...(destinoNome !== undefined ? { destinoNome: destinoNome.trim() } : {}),
        ...(destinoMorada !== undefined ? { destinoMorada: destinoMorada.trim() } : {}),
        janelaInicio: diaParaDate(inicio),
        janelaFim: diaParaDate(fim),
        ...(d.notas !== undefined ? { notas: d.notas } : {}),
        ...(d.estado === "ACEITE" && !atual.saidaPedido ? { estado: "ACEITE" } : {}),
      },
    });
    if (d.linhas) {
      await tx.pedidoTransporteLinha.deleteMany({ where: { pedidoId: id } });
      await tx.pedidoTransporteLinha.createMany({ data: d.linhas.map((l) => ({ pedidoId: id, tipoPaleteId: l.tipoPaleteId, quantidade: l.quantidade })) });
    }
    await revalidarSaidaDoPedido(id, tx);
  });
}

export async function apagarPedido(id: number): Promise<void> {
  const p = await prisma.pedidoTransporte.findUnique({ where: { id }, include: { saidaPedido: true } });
  if (!p) throw new ErroSaida("Pedido não encontrado.", 404);
  if (p.saidaPedido) throw new ErroSaida("Este pedido está numa saída. Retire-o da saída (ou cancele-o) antes de apagar.");
  await prisma.pedidoTransporte.delete({ where: { id } });
}

// --- Voltas-modelo -----------------------------------------------------------

export async function criarVolta(d: VoltaModeloForm): Promise<number> {
  try {
    const v = await prisma.voltaModelo.create({
      data: {
        nome: d.nome,
        etiqueta: d.etiqueta ?? null,
        ativa: d.ativa ?? true,
        destinos: { create: d.destinos.map((x, i) => ({ nome: x.nome, morada: x.morada, lat: x.lat ?? null, lng: x.lng ?? null, ordem: i + 1 })) },
      },
    });
    return v.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new ErroSaida("Já existe uma volta com esse nome.");
    throw e;
  }
}

/** Atualiza a volta; os destinos com `id` são mantidos (e os pedidos continuam ligados), os sem `id` são
 * criados, e os que faltam são apagados (os pedidos ficam "sem volta"). */
export async function atualizarVolta(id: number, d: VoltaModeloForm): Promise<void> {
  try {
    await transacao(async (tx) => {
      if (!(await tx.voltaModelo.findUnique({ where: { id } }))) throw new ErroSaida("Volta não encontrada.", 404);
      await tx.voltaModelo.update({ where: { id }, data: { nome: d.nome, etiqueta: d.etiqueta ?? null, ...(d.ativa !== undefined ? { ativa: d.ativa } : {}) } });
      const existentes = await tx.voltaModeloDestino.findMany({ where: { voltaModeloId: id }, select: { id: true } });
      const idsExistentes = new Set(existentes.map((x) => x.id));
      const manter = new Set(d.destinos.filter((x) => x.id != null && idsExistentes.has(x.id)).map((x) => x.id as number));
      const apagar = existentes.filter((x) => !manter.has(x.id)).map((x) => x.id);
      if (apagar.length > 0) await tx.voltaModeloDestino.deleteMany({ where: { id: { in: apagar } } });
      for (const [i, x] of d.destinos.entries()) {
        const dados = { nome: x.nome, morada: x.morada, lat: x.lat ?? null, lng: x.lng ?? null, ordem: i + 1 };
        if (x.id != null && idsExistentes.has(x.id)) await tx.voltaModeloDestino.update({ where: { id: x.id }, data: dados });
        else await tx.voltaModeloDestino.create({ data: { ...dados, voltaModeloId: id } });
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new ErroSaida("Já existe uma volta com esse nome.");
    throw e;
  }
}
