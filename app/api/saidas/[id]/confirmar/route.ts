import { NextResponse } from "next/server";
import { getSessao } from "@/lib/session";
import { confirmarSaida, respostaDeErro } from "@/lib/saidas-service";

// POST /api/saidas/[id]/confirmar — confirma a saída e cria o Carregamento (com a planta e o PDF).
export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = Number((await props.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  try {
    const { carregamentoId } = await confirmarSaida(id);
    return NextResponse.json({ ok: true, carregamentoId });
  } catch (e) {
    return respostaDeErro(e);
  }
}
