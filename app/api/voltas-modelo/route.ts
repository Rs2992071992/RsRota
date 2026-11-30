import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessao } from "@/lib/session";
import { voltaModeloSchema } from "@/lib/validacao";
import { criarVolta } from "@/lib/saidas-pedidos";
import { respostaDeErro } from "@/lib/saidas-service";

// GET /api/voltas-modelo — lista de voltas-modelo com os destinos (só escritório).
export async function GET() {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const voltas = await prisma.voltaModelo.findMany({
    include: { destinos: { orderBy: { ordem: "asc" } } },
    orderBy: { nome: "asc" },
  });
  return NextResponse.json({ voltas });
}

// POST /api/voltas-modelo — cria uma volta-modelo (nome + destinos) (só escritório).
export async function POST(req: Request) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const parsed = voltaModeloSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos.", detalhes: parsed.error.flatten() }, { status: 400 });
  }
  try {
    const id = await criarVolta(parsed.data);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (e) {
    return respostaDeErro(e);
  }
}
