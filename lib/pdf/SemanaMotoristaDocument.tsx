import React from "react";
import { Document, Page, View, Text, StyleSheet } from "@react-pdf/renderer";
import type { DiaSemana, SemanaCamiao } from "@/lib/saidas-semana";

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const nomeDia = (dia: string) => DIAS[new Date(`${dia}T00:00:00Z`).getUTCDay()];

const s = StyleSheet.create({
  page: { padding: 30, paddingBottom: 40, fontSize: 9.5, color: "#111", fontFamily: "Helvetica" },
  titulo: { fontSize: 15, fontFamily: "Helvetica-Bold" },
  sub: { fontSize: 10, color: "#444", marginTop: 3 },
  motorista: { marginTop: 8, marginBottom: 10, fontSize: 10 },
  dia: { borderWidth: 1, borderColor: "#999", marginBottom: 8 },
  cabDia: { backgroundColor: "#e8eef5", paddingVertical: 4, paddingHorizontal: 6, flexDirection: "row", justifyContent: "space-between" },
  nomeDia: { fontFamily: "Helvetica-Bold", fontSize: 11 },
  cabInfo: { fontSize: 9, color: "#333" },
  vazio: { padding: 6, color: "#777" },
  paragem: { flexDirection: "row", borderTopWidth: 0.5, borderColor: "#bbb", paddingVertical: 4, paddingHorizontal: 6 },
  ordem: { width: 16, fontFamily: "Helvetica-Bold" },
  local: { flex: 1, paddingRight: 6 },
  destino: { fontFamily: "Helvetica-Bold", fontSize: 10.5 },
  cinza: { color: "#555", marginTop: 1 },
  carga: { width: 130 },
  feito: { width: 46, alignItems: "center" },
  caixa: { width: 12, height: 12, borderWidth: 1, borderColor: "#333" },
  rodape: { position: "absolute", bottom: 18, left: 30, right: 30, fontSize: 8, color: "#888", flexDirection: "row", justifyContent: "space-between" },
});

function Dia({ d }: { d: DiaSemana }) {
  const total = d.saida?.paragens.reduce((a, p) => a + p.paletes, 0) ?? 0;
  return (
    <View style={s.dia} wrap={false}>
      <View style={s.cabDia}>
        <Text style={s.nomeDia}>
          {nomeDia(d.dia)} {ddmm(d.dia)}
        </Text>
        {d.saida && (
          <Text style={s.cabInfo}>
            {[d.saida.volta, d.saida.reboque ? `Reboque: ${d.saida.reboque}` : "Sem reboque", `${total} paletes`, d.saida.porConfirmar ? "POR CONFIRMAR" : null]
              .filter(Boolean)
              .join("  ·  ")}
          </Text>
        )}
      </View>
      {d.indisponivel && <Text style={s.vazio}>Veículo indisponível: {d.indisponivel}</Text>}
      {!d.saida && !d.indisponivel && <Text style={s.vazio}>Sem saída marcada.</Text>}
      {d.saida?.paragens.length === 0 && <Text style={s.vazio}>Saída sem pedidos.</Text>}
      {d.saida?.paragens.map((p, i) => (
        <View key={i} style={s.paragem}>
          <Text style={s.ordem}>{i + 1}.</Text>
          <View style={s.local}>
            <Text style={s.destino}>{p.destino}</Text>
            {p.morada ? <Text style={s.cinza}>{p.morada}</Text> : null}
            <Text style={s.cinza}>Cliente: {p.cliente}</Text>
            {p.notas ? <Text style={s.cinza}>Nota: {p.notas}</Text> : null}
          </View>
          <View style={s.carga}>
            <Text style={s.destino}>{p.paletes} PL</Text>
            <Text style={s.cinza}>{p.detalhePaletes}</Text>
          </View>
          <View style={s.feito}>
            <View style={s.caixa} />
            <Text style={s.cinza}>Feito</Text>
          </View>
        </View>
      ))}
      {d.saida?.notas ? <Text style={s.vazio}>Nota da saída: {d.saida.notas}</Text> : null}
    </View>
  );
}

/** Uma folha por camião, com os dias da semana e as descargas pela ordem de entrega. */
export function SemanaMotoristaDocument({ camioes, de, ate }: { camioes: SemanaCamiao[]; de: string; ate: string }) {
  return (
    <Document title={`Semana ${ddmm(de)} a ${ddmm(ate)}`}>
      {camioes.map((c) => (
        <Page key={c.veiculo} size="A4" style={s.page}>
          <Text style={s.titulo}>
            {c.veiculo}
            {c.matricula ? `  (${c.matricula})` : ""}
          </Text>
          <Text style={s.sub}>
            Semana de trabalho: {ddmm(de)} a {ddmm(ate)}/{ate.slice(0, 4)}
          </Text>
          <Text style={s.motorista}>Motorista: ______________________________</Text>
          {c.dias.map((d) => (
            <Dia key={d.dia} d={d} />
          ))}
          <View style={s.rodape} fixed>
            <Text>As descargas estão pela ordem de entrega.</Text>
            <Text render={({ pageNumber, totalPages }) => `Pág. ${pageNumber}/${totalPages}`} />
          </View>
        </Page>
      ))}
    </Document>
  );
}
