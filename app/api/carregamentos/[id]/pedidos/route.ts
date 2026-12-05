import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessao } from "@/lib/session";
import { pedidoPaleteSchema, pedidosPaleteLoteSchema } from "@/lib/validacao";
import { carregarCarregamento } from "@/lib/carregamento-service";

// POST /api/carregamentos/[id]/pedidos — adiciona linhas de pedido a um carregamento
// (só escritório). Aceita {clienteId, tipoPaleteId, quantidade} (1 linha) OU
// {clienteId, linhas: [{tipoPaleteId, quantidade}, …]} (vários tipos do mesmo cliente de
// uma vez, gravados numa só transação: entram todas ou nenhuma).
// Grava SEMPRE a linha, mesmo que não caiba fisicamente no espaço disponível
// (o compromisso ao telefone já foi feito) — a resposta indica o overflow e
// sugestões de reboque para a UI assinalar, sem bloquear o registo.
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (await getSessao() !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const carregamentoId = Number(params.id);
  if (!Number.isInteger(carregamentoId)) {
    return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const emLote = !!body && typeof body === "object" && Array.isArray((body as { linhas?: unknown }).linhas);
  const parsedLote = emLote ? pedidosPaleteLoteSchema.safeParse(body) : null;
  const parsedUma = emLote ? null : pedidoPaleteSchema.safeParse(body);
  const erroValidacao = (parsedLote ?? parsedUma)!;
  if (!erroValidacao.success) {
    return NextResponse.json(
      { erro: "Dados inválidos.", detalhes: erroValidacao.error.flatten() },
      { status: 400 },
    );
  }
  const clienteIdPedido = parsedLote?.success ? parsedLote.data.clienteId : parsedUma!.success ? parsedUma!.data.clienteId : 0;
  const linhasPedido: { tipoPaleteId: number; quantidade: number }[] = parsedLote?.success
    ? parsedLote.data.linhas
    : parsedUma!.success
      ? [{ tipoPaleteId: parsedUma!.data.tipoPaleteId, quantidade: parsedUma!.data.quantidade }]
      : [];

  const carregamento = await prisma.carregamento.findUnique({ where: { id: carregamentoId } });
  if (!carregamento) {
    return NextResponse.json({ erro: "Carregamento não encontrado." }, { status: 404 });
  }

  const idsTipos = [...new Set(linhasPedido.map((l) => l.tipoPaleteId))];
  const [cliente, tipos] = await Promise.all([
    prisma.cliente.findUnique({ where: { id: clienteIdPedido } }),
    prisma.tipoPalete.findMany({ where: { id: { in: idsTipos } } }),
  ]);
  if (!cliente) return NextResponse.json({ erro: "Cliente não encontrado." }, { status: 404 });
  if (tipos.length !== idsTipos.length) {
    return NextResponse.json({ erro: "Tipo de palete não encontrado." }, { status: 404 });
  }

  // Interativa com limite folgado: a Neon demora por consulta e o padrão (5 s) já expirou noutros fluxos.
  await prisma.$transaction(
    async (tx) => {
      const agregado = await tx.pedidoPalete.aggregate({
        where: { carregamentoId },
        _max: { ordem: true },
      });
      let ordem = agregado._max.ordem ?? 0;
      await tx.pedidoPalete.createMany({
        data: linhasPedido.map((l) => ({
          carregamentoId,
          clienteId: clienteIdPedido,
          tipoPaleteId: l.tipoPaleteId,
          quantidade: l.quantidade,
          ordem: ++ordem,
        })),
      });
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  const detalhe = await carregarCarregamento(carregamentoId);
  const overflow = (detalhe?.packing.naoColocados.length ?? 0) > 0;
  return NextResponse.json(
    { ok: true, overflow, sugestoesReboque: detalhe?.sugestoesReboque ?? null, carregamento: detalhe },
    { status: 201 },
  );
}
