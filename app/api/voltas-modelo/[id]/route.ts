import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessao } from "@/lib/session";
import { voltaModeloSchema } from "@/lib/validacao";
import { atualizarVolta } from "@/lib/saidas-pedidos";
import { respostaDeErro } from "@/lib/saidas-service";

// PATCH /api/voltas-modelo/[id] — atualiza nome/etiqueta/destinos (só escritório).
export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = Number((await props.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  const parsed = voltaModeloSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos.", detalhes: parsed.error.flatten() }, { status: 400 });
  }
  try {
    await atualizarVolta(id, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e);
  }
}

// DELETE /api/voltas-modelo/[id] — apaga a volta. Os pedidos ficam "sem volta" e as
// saídas já criadas ficam sem volta associada (SetNull no schema).
export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = Number((await props.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  const r = await prisma.voltaModelo.deleteMany({ where: { id } });
  if (r.count === 0) return NextResponse.json({ erro: "Volta não encontrada." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
