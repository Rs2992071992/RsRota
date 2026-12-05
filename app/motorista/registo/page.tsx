import { prisma } from "@/lib/db";
import { getSessaoInfo } from "@/lib/session";
import { linhasCargaParagem } from "@/lib/calc/cargaRota";
import { recolhidoDaParagem } from "@/lib/calc/recolhidoParagem";
import RegistoForm from "./RegistoForm";

export const dynamic = "force-dynamic";

export default async function RegistoPage(
  props: {
    searchParams: Promise<{ idRota?: string; tipoVeiculo?: string; kmInicial?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  // O motorista só vê para continuar as SUAS próprias rotas; o escritório vê todas.
  const sessao = await getSessaoInfo();
  const filtroRotas = sessao?.perfil === "MOTORISTA" ? { motoristaId: sessao.id } : {};

  const [portagens, params, campoVisivel, tiposPalete, rotasRecentes, veiculos, clientesParagens, clientesFicha, paragensRotaAtiva] =
    await Promise.all([
      prisma.tabelaPortagem.findMany({ orderBy: { zona: "asc" } }),
      prisma.parametros.findUnique({ where: { id: 1 } }),
      // Campos opcionais do registo (noites fora/alimentação/horas extra) —
      // desligáveis por motorista em /escritorio/motoristas/[id]. O
      // escritório (motoristaId sempre null nas paragens que regista) vê
      // sempre tudo, por isso só se consulta para sessões de motorista.
      sessao?.perfil === "MOTORISTA"
        ? prisma.utilizador.findUnique({
            where: { id: sessao.id },
            select: { mostraNoitesFora: true, mostraAlimentacao: true, mostraHorasExtra: true },
          })
        : Promise.resolve(null),
      prisma.tipoPalete.findMany({ where: { ativo: true }, orderBy: { ordem: "asc" } }),
      // distinct + orderBy devolve, por idRota, a paragem mais recente — dá
      // para pré-preencher "continuar rota" sem outra query (kmFinal/
      // tipoVeiculo de onde esta rota ficou).
      prisma.paragem.findMany({
        where: filtroRotas,
        select: { idRota: true, tipoVeiculo: true, kmFinal: true },
        distinct: ["idRota"],
        orderBy: [{ data: "desc" }, { id: "desc" }],
        take: 15,
      }),
      prisma.veiculo.findMany({
        where: { ativo: true, categoria: "PESADO" },
        orderBy: { nome: "asc" },
        select: {
          id: true,
          nome: true,
          matricula: true,
          caixaComprimentoMm: true,
          caixaLarguraMm: true,
          fatorOcupacaoPalete: true,
          reboqueHabitual: { select: { comprimentoMm: true, larguraMm: true } },
          dataLimiteInspecao: true,
          inspecaoVerificada: true,
        },
      }),
      // Clientes já usados (sugestões da lista predefinida) + fichas de contacto.
      prisma.paragem.findMany({ select: { cliente: true }, distinct: ["cliente"] }),
      prisma.cliente.findMany({ select: { nome: true } }),
      // Rota vinda de "Continuar rota" (histórico): pré-carrega o que já foi
      // introduzido para o resumo de noites/alimentação nascer preenchido.
      searchParams.idRota
        ? prisma.paragem.findMany({
            where: { ...filtroRotas, idRota: searchParams.idRota },
            select: {
              cliente: true,
              faturarCliente: true,
              zonaPortagem: true,
              portagensExtra: true,
              noitesFora: true,
              alimentacao: true,
              nPaletes: true,
              nMeiasPaletes: true,
              nMeiasPaletesCarregadas: true,
              paleteComprimentoMm: true,
              paleteLarguraMm: true,
              tipoPalete: true,
              paletes: true,
              pesoAproximado: true,
              pesoAproximadoCarregado: true,
              recolha: true,
              tipoVeiculo: true,
              kmInicial: true,
            },
            orderBy: { id: "asc" },
          })
        : Promise.resolve([]),
    ]);

  const clientes = Array.from(
    new Set([...clientesParagens.map((p) => p.cliente), ...clientesFicha.map((c) => c.nome)]),
  )
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "pt"));

  // Pré-preenchimento vindo do "Continuar rota" (histórico).
  const inicial = {
    idRota: searchParams.idRota ?? "",
    tipoVeiculo: searchParams.tipoVeiculo ?? "",
    kmInicial: searchParams.kmInicial ?? "",
  };

  return (
    <RegistoForm
      // Força remount ao navegar para outra rota (ou para "rota nova") a
      // partir do próprio formulário — sem isto o React reaproveitava a
      // instância e o useState ficava preso aos valores da rota anterior
      // (mesmo padrão da lição de 2026-08-06 sobre EditarNomeCliente).
      key={`${inicial.idRota}-${inicial.tipoVeiculo}-${inicial.kmInicial}`}
      zonas={portagens.map((p) => p.zona)}
      veiculos={veiculos.map((v) => ({
        id: v.id,
        nome: v.nome,
        matricula: v.matricula,
        caixaComprimentoMm: v.caixaComprimentoMm,
        caixaLarguraMm: v.caixaLarguraMm,
        caixaReboqueComprimentoMm: v.reboqueHabitual?.comprimentoMm ?? null,
        caixaReboqueLarguraMm: v.reboqueHabitual?.larguraMm ?? null,
        fatorOcupacaoPalete: v.fatorOcupacaoPalete,
        dataLimiteInspecao: v.dataLimiteInspecao ? v.dataLimiteInspecao.toISOString() : null,
        inspecaoVerificada: v.inspecaoVerificada,
      }))}
      tiposPalete={tiposPalete}
      mostraNoitesFora={campoVisivel?.mostraNoitesFora ?? true}
      mostraAlimentacao={campoVisivel?.mostraAlimentacao ?? true}
      mostraHorasExtra={campoVisivel?.mostraHorasExtra ?? true}
      valorNoite={params?.valorNoite ?? 70}
      rotasRecentes={rotasRecentes.map((r) => ({
        idRota: r.idRota,
        tipoVeiculo: r.tipoVeiculo,
        kmFinal: r.kmFinal,
      }))}
      clientes={clientes}
      inicial={inicial}
      paragensRotaIniciais={paragensRotaAtiva.map((p) => ({
        cliente: p.cliente,
        faturarCliente: p.faturarCliente,
        zonaPortagem: p.zonaPortagem,
        portagensExtra: p.portagensExtra,
        noitesFora: p.noitesFora,
        alimentacao: p.alimentacao,
        ...(() => {
          const { entregues, recolhidas } = linhasCargaParagem(p);
          const semTipo = (ls: typeof entregues) => ls.map((l) => ({ comprimentoMm: l.comprimentoMm, larguraMm: l.larguraMm, nPaletes: l.nPaletes }));
          return { entregues: semTipo(entregues), recolhidas: semTipo(recolhidas) };
        })(),
        recolhido: recolhidoDaParagem(p),
        tipoVeiculo: p.tipoVeiculo,
        kmInicial: p.kmInicial,
      }))}
    />
  );
}
