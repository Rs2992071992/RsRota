import { NextResponse } from "next/server";
import { getSessao } from "@/lib/session";
import { pedidoTransporteSchema } from "@/lib/validacao";
import { criarPedido } from "@/lib/saidas-pedidos";
import { carregarPedidosVista, respostaDeErro } from "@/lib/saidas-service";

// GET /api/pedidos-transporte — lista (só escritório), os mais recentes primeiro (máx. 500).
export async function GET() {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  return NextResponse.json({ pedidos: await carregarPedidosVista() });
}

// POST /api/pedidos-transporte — regista um pedido (só escritório). Entra como ACEITE.
export async function POST(req: Request) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const parsed = pedidoTransporteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos.", detalhes: parsed.error.flatten() }, { status: 400 });
  }
  try {
    const id = await criarPedido(parsed.data);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (e) {
    return respostaDeErro(e);
  }
}
