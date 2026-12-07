import React from "react";
import { Document, Page, View, Text, Svg, Rect, Circle, Path, Line, G, StyleSheet } from "@react-pdf/renderer";
import { CABINE, FRENTE_REBOQUE, ehCaixaReboque, transformFrente } from "@/lib/cabine-desenho";
import { EMPRESA } from "@/lib/pdf/empresa";
import { corDaLinhaDe, corTexto, dimensao } from "@/lib/planta-cores";
import type { CarregamentoDetalhe } from "@/lib/carregamento-service";

const fmtData = (d: Date | string) => new Date(d).toLocaleDateString("pt-PT");

// Largura disponível numa página A4 paisagem (842pt) menos as margens da
// página (36pt de cada lado) — as caixas (Svg) escalam a este limite mantendo
// a proporção real do comprimento/largura da caixa (mm), como no ecrã.
const LARGURA_DISPONIVEL_PT = 842 - 36 * 2;
const ALTURA_MAX_CAIXA_PT = 220;

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 9, color: "#1a202c", fontFamily: "Helvetica" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  empresa: { fontSize: 16, fontWeight: "bold" },
  empresaSub: { fontSize: 8, color: "#666", maxWidth: 240, marginTop: 2 },
  tituloBox: { alignItems: "flex-end" },
  titulo: { fontSize: 18, fontWeight: "bold", color: "#2b6cb0" },
  meta: { fontSize: 9, marginTop: 2 },
  sep: { borderBottomWidth: 1, borderBottomColor: "#e2e8f0", marginVertical: 12 },
  caixaBloco: { marginBottom: 16 },
  caixaHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  caixaLabel: { fontSize: 11, fontWeight: "bold" },
  caixaMeta: { fontSize: 8, color: "#666" },
  legenda: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  legendaItem: { flexDirection: "row", alignItems: "center", gap: 4, marginRight: 10 },
  legendaSwatch: { width: 7, height: 7, borderRadius: 2 },
  legendaTexto: { fontSize: 8 },
  aviso: {
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 4,
    padding: 8,
    marginBottom: 12,
  },
  avisoTitulo: { fontSize: 9, fontWeight: "bold", color: "#b91c1c" },
  avisoLinha: { fontSize: 8, color: "#7f1d1d", marginTop: 2 },
  th: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    paddingVertical: 5,
    paddingHorizontal: 4,
    fontWeight: "bold",
    fontSize: 8,
  },
  td: {
    flexDirection: "row",
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#edf2f7",
  },
  cOrdem: { width: "8%" },
  cCliente: { width: "45%" },
  cTipo: { width: "30%" },
  cQtd: { width: "25%", textAlign: "right" },
  rodape: {
    position: "absolute",
    bottom: 20,
    left: 36,
    right: 36,
    fontSize: 7,
    color: "#999",
    textAlign: "center",
  },
});

/** Raio dos cantos dos retângulos — mesma fórmula do ecrã, proporcional ao tamanho. */
function raioCanto(comprimento: number, largura: number): number {
  return Math.min(Math.min(comprimento, largura) * 0.12, 60);
}

/** Espaço (mm) reservado à esquerda do x=0 da caixa para o desenho da frente —
 * mesmos valores/critério do ecrã (components/CarregamentoFloorPlan.tsx). */
function espacoFrenteMm(souReboque: boolean): number {
  return souReboque ? 1350 : 1500;
}

/** Desenho esquemático (vista de cima) da frente da caixa — mesmo desenho do
 * ecrã (components/CarregamentoFloorPlan.tsx::DesenhoFrente), em primitivas do
 * react-pdf. Formas partilhadas em lib/cabine-desenho.ts. */
function DesenhoFrentePdf({ larguraMm, souReboque }: { larguraMm: number; souReboque: boolean }) {
  // Cabine: de x=-1450 a x=-100 (1350 mm). Reboque: parede frontal encostada à
  // caixa (x=0), barra de tração e olhal até ao limite da zona da frente.
  const desenho = souReboque ? FRENTE_REBOQUE : CABINE;
  const { escala, tx, ty } = transformFrente(desenho, larguraMm, 1350, souReboque ? 0 : -100);
  return (
    <G transform={`translate(${tx} ${ty}) scale(${escala})`}>
      {desenho.formas.map((f, i) => {
        switch (f.t) {
          case "rect":
            return <Rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} rx={f.rx} fill={f.fill} />;
          case "circle":
            return (
              <Circle key={i} cx={f.cx} cy={f.cy} r={f.r} fill={f.fill ?? "none"} stroke={f.stroke} strokeWidth={f.sw} />
            );
          case "path":
            return (
              <Path
                key={i}
                d={f.d}
                fill={f.fill ?? "none"}
                stroke={f.stroke}
                strokeWidth={f.sw}
                strokeLinecap="round"
              />
            );
          case "line":
            return (
              <Line
                key={i}
                x1={f.x1}
                y1={f.y1}
                x2={f.x2}
                y2={f.y2}
                stroke={f.stroke}
                strokeWidth={f.sw}
                strokeLinecap="round"
              />
            );
        }
      })}
    </G>
  );
}

/** Parte um nome em até 2 linhas equilibradas (o SVG do react-pdf não faz quebra de linha); cada
 * linha é cortada com "…" só se ainda assim não couber em `maxChars`. */
function partirNome(nome: string, maxChars: number): string[] {
  const cortar = (t: string) => (t.length > maxChars ? `${t.slice(0, Math.max(maxChars - 1, 1))}…` : t);
  if (nome.length <= maxChars) return [nome];
  const palavras = nome.split(" ");
  let melhor: [string, string] | null = null;
  for (let i = 1; i < palavras.length; i++) {
    const a = palavras.slice(0, i).join(" ");
    const b = palavras.slice(i).join(" ");
    if (!melhor || Math.max(a.length, b.length) < Math.max(melhor[0].length, melhor[1].length)) melhor = [a, b];
  }
  return melhor ? [cortar(melhor[0]), cortar(melhor[1])] : [cortar(nome)];
}

/** Documento PDF da planta de carga de um Carregamento — para dar ao motorista
 * e a quem carrega o camião. Mesma leitura visual do ecrã
 * (components/CarregamentoFloorPlan.tsx), em papel. */
export function PlantaCargaDocument({ detalhe }: { detalhe: CarregamentoDetalhe }) {
  const clientes: { id: number; nome: string }[] = [];
  const vistos = new Set<number>();
  for (const cx of detalhe.packing.caixas) {
    for (const item of cx.itens) {
      if (!vistos.has(item.clienteId)) {
        vistos.add(item.clienteId);
        clientes.push({ id: item.clienteId, nome: item.clienteNome });
      }
    }
  }
  // Mesma lógica do ecrã (components/CarregamentoFloorPlan.tsx): cor do cliente, com um tom por
  // tipo de palete e o nº de carga de cada palete (1 = a 1.ª a entrar).
  const linhasPorCliente = new Map<number, number[]>();
  const tipoDaLinha = new Map<number, string>();
  for (const cx of detalhe.packing.caixas) {
    for (const item of cx.itens) {
      const ls = linhasPorCliente.get(item.clienteId) ?? [];
      if (!ls.includes(item.tipoPaleteId)) ls.push(item.tipoPaleteId);
      linhasPorCliente.set(item.clienteId, ls);
      tipoDaLinha.set(item.tipoPaleteId, item.tipoPaleteNome);
    }
  }
  const corDaLinha = (clienteId: number, tipoPaleteId: number) =>
    corDaLinhaDe(
      clientes.findIndex((c) => c.id === clienteId),
      linhasPorCliente.get(clienteId)?.indexOf(tipoPaleteId) ?? 0,
    );
  const resumoLinhas: { cliente: string; tipo: string; quantidade: number }[] = [];
  for (const p of detalhe.pedidos) {
    const r = resumoLinhas.find((x) => x.cliente === p.clienteNome && x.tipo === p.tipoPaleteNome);
    if (r) r.quantidade += p.quantidade;
    else resumoLinhas.push({ cliente: p.clienteNome, tipo: p.tipoPaleteNome, quantidade: p.quantidade });
  }
  const numeroDe = new Map<object, number>();
  let contador = 0;
  for (const cx of detalhe.packing.caixas) for (const item of cx.itens) numeroDe.set(item, ++contador);

  return (
    <Document title={`Planta de carga — ${detalhe.veiculo.nome}`}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.between}>
          <View>
            <Text style={styles.empresa}>{EMPRESA.nome}</Text>
            <Text style={styles.empresaSub}>{EMPRESA.detalhe}</Text>
          </View>
          <View style={styles.tituloBox}>
            <Text style={styles.titulo}>PLANTA DE CARGA</Text>
            <Text style={styles.meta}>
              {detalhe.veiculo.nome}
              {detalhe.veiculo.matricula ? ` (${detalhe.veiculo.matricula})` : ""}
              {detalhe.reboque ? ` + ${detalhe.reboque.nome}` : ""}
            </Text>
            <Text style={styles.meta}>Data: {fmtData(detalhe.data)}</Text>
          </View>
        </View>

        <View style={styles.sep} />

        {detalhe.packing.naoColocados.length > 0 && (
          <View style={styles.aviso}>
            <Text style={styles.avisoTitulo}>
              ⚠ {detalhe.packing.naoColocados.length} palete(s) não coube/couberam nesta configuração
            </Text>
            {detalhe.packing.naoColocados.map((n, i) => (
              <Text key={i} style={styles.avisoLinha}>
                {n.unidade.clienteNome} — {n.unidade.tipoPaleteNome}
                {n.motivo === "NAO_CABE_ORIENTACAO" ? " (não cabe em nenhuma orientação)" : " (sem espaço)"}
              </Text>
            ))}
          </View>
        )}

        {detalhe.packing.caixas.map((cx) => {
          const souReboque = ehCaixaReboque(cx.caixa.id);
          const frenteMm = espacoFrenteMm(souReboque);
          const comprimentoTotalMm = cx.caixa.comprimentoMm + frenteMm;
          const larguraPt = Math.min(
            LARGURA_DISPONIVEL_PT,
            ALTURA_MAX_CAIXA_PT * (comprimentoTotalMm / cx.caixa.larguraMm),
          );
          const alturaPt = larguraPt * (cx.caixa.larguraMm / comprimentoTotalMm);
          const pct = cx.areaTotalMm2 > 0 ? Math.round((cx.areaUsadaMm2 / cx.areaTotalMm2) * 100) : 0;
          return (
            <View key={cx.caixa.id} style={styles.caixaBloco} wrap={false}>
              <View style={styles.caixaHeader}>
                <Text style={styles.caixaLabel}>{cx.caixa.label}</Text>
                <Text style={styles.caixaMeta}>
                  Frente ({souReboque ? "engate" : "cabine"}) — {Math.round(cx.comprimentoUsadoMm)} /{" "}
                  {cx.caixa.comprimentoMm} mm — {pct}% ocupado — Portas
                </Text>
              </View>
              <Svg
                width={larguraPt}
                height={alturaPt}
                viewBox={`${-frenteMm} 0 ${comprimentoTotalMm} ${cx.caixa.larguraMm}`}
              >
                <DesenhoFrentePdf larguraMm={cx.caixa.larguraMm} souReboque={souReboque} />
                <Rect
                  x={4}
                  y={4}
                  width={cx.caixa.comprimentoMm - 8}
                  height={cx.caixa.larguraMm - 8}
                  rx={16}
                  fill="none"
                  stroke="#d8d6cc"
                  strokeWidth={8}
                />
                {cx.itens.map((item) => {
                    const rx = raioCanto(item.comprimentoOcupado, item.larguraOcupada);
                    const fontSize = Math.max(Math.min(item.larguraOcupada, item.comprimentoOcupado) / 7, 20);
                    // Sem suporte a truncar com elipse/overflow no SVG do react-pdf —
                    // corta o nome à mão quando manifestamente não cabe na largura.
                    const maxChars = Math.max(Math.floor(item.comprimentoOcupado / (fontSize * 0.55)), 3);
                    const linhasDoNome = partirNome(item.clienteNome, maxChars);
                    const alturaLinha = fontSize * 1.2;
                    const alturaBloco = linhasDoNome.length * alturaLinha + fontSize * 0.7 * 1.2;
                    const topoBloco = item.x + item.larguraOcupada / 2 - alturaBloco / 2;
                    const corDoTexto = corTexto(corDaLinha(item.clienteId, item.tipoPaleteId));
                    return (
                      <React.Fragment key={`${item.pedidoId}-${item.x}-${item.y}`}>
                        <Rect
                          x={item.y}
                          y={item.x}
                          width={item.comprimentoOcupado}
                          height={item.larguraOcupada}
                          rx={rx}
                          fill={corDaLinha(item.clienteId, item.tipoPaleteId)}
                          stroke="#fff"
                          strokeWidth={6}
                        />
                        {linhasDoNome.map((linha, k) => (
                          <Text
                            key={k}
                            x={item.y + item.comprimentoOcupado / 2}
                            y={topoBloco + (k + 0.8) * alturaLinha}
                            style={{ fontSize, fill: corDoTexto, fontWeight: 700, textAnchor: "middle" }}
                          >
                            {linha}
                          </Text>
                        ))}
                        <Text
                          x={item.y + item.comprimentoOcupado / 2}
                          y={topoBloco + linhasDoNome.length * alturaLinha + fontSize * 0.7}
                          style={{ fontSize: fontSize * 0.7, fill: corDoTexto, textAnchor: "middle" }}
                        >
                          {dimensao(item.tipoPaleteNome)}
                        </Text>
                        <Circle
                          cx={item.y + Math.min(item.larguraOcupada, item.comprimentoOcupado) * 0.13 + 18}
                          cy={item.x + Math.min(item.larguraOcupada, item.comprimentoOcupado) * 0.13 + 18}
                          r={Math.min(item.larguraOcupada, item.comprimentoOcupado) * 0.11}
                          fill="#ffffff"
                          stroke="#1a202c"
                          strokeWidth={3}
                        />
                        <Text
                          x={item.y + Math.min(item.larguraOcupada, item.comprimentoOcupado) * 0.13 + 18}
                          y={
                            item.x +
                            Math.min(item.larguraOcupada, item.comprimentoOcupado) * 0.13 +
                            18 +
                            Math.min(item.larguraOcupada, item.comprimentoOcupado) * 0.04
                          }
                          style={{
                            fontSize: Math.min(item.larguraOcupada, item.comprimentoOcupado) * 0.12,
                            fill: "#1a202c",
                            fontWeight: 700,
                            textAnchor: "middle",
                          }}
                        >
                          {numeroDe.get(item)}
                        </Text>
                      </React.Fragment>
                    );
                  })}
              </Svg>
              <View style={styles.legenda}>
                {clientes.map((c) => (
                  <View key={c.id} style={styles.legendaItem}>
                    <Text style={[styles.legendaTexto, { fontWeight: 700 }]}>{c.nome}</Text>
                    {(linhasPorCliente.get(c.id) ?? []).map((pid) => (
                      <View key={pid} style={styles.legendaItem}>
                        <View style={[styles.legendaSwatch, { backgroundColor: corDaLinha(c.id, pid) }]} />
                        <Text style={styles.legendaTexto}>{dimensao(tipoDaLinha.get(pid) ?? "")}</Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
              <Text style={[styles.legendaTexto, { color: "#6b7280", marginTop: 3 }]}>
                O número no canto de cada palete é a ordem de carga (1 = a primeira a entrar, junto à cabine).
              </Text>
            </View>
          );
        })}

        <View style={styles.th}>
          <Text style={styles.cCliente}>Cliente</Text>
          <Text style={styles.cTipo}>Tipo de palete</Text>
          <Text style={styles.cQtd}>Quantidade</Text>
        </View>
        {/* Uma linha por cliente e tipo (somando as linhas de pedido): rodar paletes na planta divide
            as linhas e a lista completa ficaria enorme. */}
        {resumoLinhas.map((r) => (
          <View style={styles.td} key={`${r.cliente}|${r.tipo}`} wrap={false}>
            <Text style={styles.cCliente}>{r.cliente}</Text>
            <Text style={styles.cTipo}>{dimensao(r.tipo)}</Text>
            <Text style={styles.cQtd}>{r.quantidade}</Text>
          </View>
        ))}

        <Text style={styles.rodape} fixed>
          Planta de carga — documento operacional, gerado a partir do carregamento registado.
        </Text>
      </Page>
    </Document>
  );
}
