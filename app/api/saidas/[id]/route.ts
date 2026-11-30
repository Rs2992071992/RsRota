import { NextResponse } from "next/server";
import { getSessao } from "@/lib/session";
import { saidaUpdateSchema } from "@/lib/validacao";
import { apagarSaida, atualizarSaida, respostaDeErro } from "@/lib/saidas-service";

// PATCH /api/saidas/[id] — muda dia/veículo/reboque, junta/retira pedidos, reordena a descarga.
// Só uma saída ainda PLANEADA; tudo é revalidado (janelas, disponibilidade, encaixe).
export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = Number((await props.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  const parsed = saidaUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos.", detalhes: parsed.error.flatten() }, { status: 400 });
  }
  try {
    await atualizarSaida(id, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e);
  }
}

// DELETE /api/saidas/[id] — apaga uma saída ainda não confirmada; os pedidos voltam a "por planear".
export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = Number((await props.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  try {
    await apagarSaida(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e);
  }
}
