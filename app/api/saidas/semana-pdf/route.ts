import React from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getSessao } from "@/lib/session";
import { carregarSemanaCamioes } from "@/lib/saidas-semana";
import { SemanaMotoristaDocument } from "@/lib/pdf/SemanaMotoristaDocument";
import { ehDia, segundaDaSemana, somarDias } from "@/app/escritorio/saidas/dias";

// @react-pdf precisa do runtime Node (não Edge).
export const runtime = "nodejs";

// GET /api/saidas/semana-pdf?semana=AAAA-MM-DD — a semana de cada camião, para entregar ao motorista.
export async function GET(req: Request) {
  if (await getSessao() !== "ESCRITORIO") return new Response("Sem permissão.", { status: 403 });
  const semana = new URL(req.url).searchParams.get("semana");
  if (!ehDia(semana)) return new Response("Semana inválida.", { status: 400 });

  const de = segundaDaSemana(semana);
  const camioes = await carregarSemanaCamioes(de);
  if (camioes.length === 0) return new Response("Não há saídas marcadas nesta semana.", { status: 404 });

  const elemento = React.createElement(SemanaMotoristaDocument, { camioes, de, ate: somarDias(de, 6) }) as unknown as React.ReactElement<DocumentProps>;
  const buffer = await renderToBuffer(elemento);
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="semana-${de}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
