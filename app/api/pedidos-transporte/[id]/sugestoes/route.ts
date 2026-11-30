import { NextResponse } from "next/server";
import { getSessao } from "@/lib/session";
import { sugestoesParaPedido } from "@/lib/saidas-service";

// GET /api/pedidos-transporte/[id]/sugestoes?politica=ENCHER|CEDO — onde pode ir o pedido:
// saídas existentes da mesma volta com espaço, e/ou uma saída nova (só escritório).
export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = Number((await props.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  const politica = new URL(req.url).searchParams.get("politica") === "CEDO" ? "CEDO" : "ENCHER";
  const sugestoes = await sugestoesParaPedido(id, politica);
  if (!sugestoes) return NextResponse.json({ erro: "Pedido não encontrado." }, { status: 404 });
  return NextResponse.json({ sugestoes });
}
