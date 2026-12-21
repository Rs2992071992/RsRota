// Resumo legível dos erros do formulário de registo de paragem, para mostrar junto ao botão
// "Registar" (os erros por campo ficam fora do ecrã num formulário comprido, no telemóvel).
// Puro (sem React). Cópia idêntica em app-motorista-android/src/lib/calc/resumoErros.ts.

const ROTULOS: Record<string, string> = {
  veiculoId: "Veículo",
  cliente: "Cliente",
  data: "Data",
  kmInicial: "KM inicial",
  kmFinal: "KM final",
  tipoPaleteId: "Tipo de palete",
  nPaletes: "Nº de paletes",
  nMeiasPaletes: "Meias-paletes",
  nMeiasPaletesCarregadas: "Meias-paletes recolhidas",
  pesoAproximado: "Peso descarregado",
  pesoAproximadoCarregado: "Peso recolhido",
  portagensExtra: "Portagens extra",
  alimentacao: "Alimentação",
};

function rotuloDe(chave: string): string {
  if (ROTULOS[chave]) return ROTULOS[chave];
  const extra = /^linhaExtra(\d+)(Tipo|N)$/.exec(chave);
  if (extra) return `Palete adicional ${Number(extra[1]) + 1} — ${extra[2] === "Tipo" ? "tipo" : "quantidade"}`;
  const carregada = /^linhaCarregada(\d+)(Tipo|N)$/.exec(chave);
  if (carregada) return `Palete recolhida ${Number(carregada[1]) + 1} — ${carregada[2] === "Tipo" ? "tipo" : "quantidade"}`;
  return chave;
}

/** Uma linha por campo com problema: "Cliente: Obrigatório". Vazio se não há erros. */
export function resumoErros(erros: Record<string, string>): string[] {
  return Object.entries(erros).map(([k, msg]) => `${rotuloDe(k)}: ${msg}`);
}
