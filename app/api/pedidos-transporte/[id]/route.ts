import { NextResponse } from "next/server";
import { getSessao } from "@/lib/session";
import { pedidoTransporteUpdateSchema } from "@/lib/validacao";
import { apagarPedido, atualizarPedido } from "@/lib/saidas-pedidos";
import { respostaDeErro } from "@/lib/saidas-service";

// PATCH /api/pedidos-transporte/[id] — altera o pedido ou cancela-o (só escritório).
// Se o pedido já estiver numa saída, esta é revalidada (tem de continuar a caber).
export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = Number((await props.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  const parsed = pedidoTransporteUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos.", detalhes: parsed.error.flatten() }, { status: 400 });
  }
  try {
    await atualizarPedido(id, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e);
  }
}

// DELETE /api/pedidos-transporte/[id] — só se não estiver em nenhuma saída.
export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = Number((await props.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  try {
    await apagarPedido(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e);
  }
}
