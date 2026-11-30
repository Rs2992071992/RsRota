import { NextResponse } from "next/server";
import { getSessao } from "@/lib/session";
import { saidaSchema } from "@/lib/validacao";
import { somarDias } from "@/lib/calc/saidas";
import { carregarPlaneamento, criarSaida, respostaDeErro } from "@/lib/saidas-service";

const DIA = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/saidas?de=AAAA-MM-DD&ate=AAAA-MM-DD — tudo o que o ecrã "Saídas" mostra (só escritório).
export async function GET(req: Request) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const url = new URL(req.url);
  const de = url.searchParams.get("de") ?? "";
  const ate = url.searchParams.get("ate") ?? "";
  if (!DIA.test(de) || !DIA.test(ate) || de > ate) {
    return NextResponse.json({ erro: "Intervalo inválido (use de=AAAA-MM-DD&ate=AAAA-MM-DD)." }, { status: 400 });
  }
  if (ate > somarDias(de, 120)) {
    return NextResponse.json({ erro: "Intervalo demasiado grande (máx. 120 dias)." }, { status: 400 });
  }
  return NextResponse.json(await carregarPlaneamento(de, ate));
}

// POST /api/saidas — cria uma saída (dia, veículo, reboque e pedidos). Valida janelas, disponibilidade e encaixe.
export async function POST(req: Request) {
  if ((await getSessao()) !== "ESCRITORIO") {
    return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  }
  const parsed = saidaSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos.", detalhes: parsed.error.flatten() }, { status: 400 });
  }
  const d = parsed.data;
  try {
    const id = await criarSaida({
      dia: d.dia,
      veiculoId: d.veiculoId,
      reboqueId: d.reboqueId ?? null,
      voltaModeloId: d.voltaModeloId ?? null,
      pedidoIds: d.pedidoIds,
      notas: d.notas ?? null,
    });
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (e) {
    return respostaDeErro(e);
  }
}
