import { carregarPlaneamento, hojeLisboa } from "@/lib/saidas-service";
import SaidasCalendario from "./SaidasCalendario";
import { ehDia, segundaDaSemana, somarDias } from "./dias";

export const dynamic = "force-dynamic";

export default async function SaidasPage(props: { searchParams: Promise<{ semana?: string }> }) {
  const sp = await props.searchParams;
  const hoje = hojeLisboa();
  const segunda = segundaDaSemana(ehDia(sp.semana) ? sp.semana : hoje);
  const dados = await carregarPlaneamento(segunda, somarDias(segunda, 6));
  return <SaidasCalendario dados={dados} segunda={segunda} />;
}
