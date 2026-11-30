import { prisma } from "@/lib/db";
import { carregarPedidosVista, hojeLisboa } from "@/lib/saidas-service";
import PedidosManager from "./PedidosManager";

export const dynamic = "force-dynamic";

export default async function PedidosPage() {
  const [pedidos, clientes, tiposPalete, voltas] = await Promise.all([
    carregarPedidosVista(),
    prisma.cliente.findMany({ select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
    prisma.tipoPalete.findMany({ where: { ativo: true }, select: { id: true, nome: true }, orderBy: [{ ordem: "asc" }, { nome: "asc" }] }),
    prisma.voltaModelo.findMany({ include: { destinos: { orderBy: { ordem: "asc" } } }, orderBy: { nome: "asc" } }),
  ]);
  const destinos = voltas.flatMap((v) => v.destinos.map((d) => ({ nome: d.nome, morada: d.morada, volta: v.nome })));
  return <PedidosManager pedidos={pedidos} clientes={clientes} tiposPalete={tiposPalete} destinos={destinos} hoje={hojeLisboa()} />;
}
