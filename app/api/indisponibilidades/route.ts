import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSessao } from "@/lib/session";
import { indisponibilidadeSchema } from "@/lib/validacao";
import { diaParaDate } from "@/lib/saidas-service";

// POST /api/indisponibilidades — marca um veículo como indisponível num dia (só escritório).
export async function POST(req: Request) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const parsed = indisponibilidadeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos.", detalhes: parsed.error.flatten() }, { status: 400 });
  }
  const { veiculoId, dia, motivo } = parsed.data;
  if (!(await prisma.veiculo.findUnique({ where: { id: veiculoId } }))) {
    return NextResponse.json({ erro: "Veículo não encontrado." }, { status: 404 });
  }
  const jaTemSaida = await prisma.saida.findFirst({ where: { veiculoId, dia: diaParaDate(dia), estado: { not: "CANCELADA" } } });
  if (jaTemSaida) {
    return NextResponse.json({ erro: "Esse veículo já tem uma saída nesse dia. Mude ou apague a saída primeiro." }, { status: 409 });
  }
  try {
    const i = await prisma.indisponibilidadeVeiculo.create({ data: { veiculoId, dia: diaParaDate(dia), motivo: motivo ?? null } });
    return NextResponse.json({ ok: true, id: i.id }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ erro: "Esse veículo já está marcado como indisponível nesse dia." }, { status: 409 });
    }
    throw e;
  }
}

// DELETE /api/indisponibilidades?id=N — remove a marcação.
export async function DELETE(req: Request) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  const r = await prisma.indisponibilidadeVeiculo.deleteMany({ where: { id } });
  if (r.count === 0) return NextResponse.json({ erro: "Marcação não encontrada." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
