import { prisma } from "@/lib/db";
import VoltasManager from "./VoltasManager";

export const dynamic = "force-dynamic";

export default async function VoltasPage() {
  const voltas = await prisma.voltaModelo.findMany({
    include: { destinos: { orderBy: { ordem: "asc" } }, _count: { select: { saidas: true } } },
    orderBy: { nome: "asc" },
  });
  return (
    <VoltasManager
      voltas={voltas.map((v) => ({
        id: v.id,
        nome: v.nome,
        etiqueta: v.etiqueta,
        ativa: v.ativa,
        nSaidas: v._count.saidas,
        destinos: v.destinos.map((d) => ({ id: d.id, nome: d.nome, morada: d.morada, lat: d.lat, lng: d.lng, ordem: d.ordem })),
      }))}
    />
  );
}
