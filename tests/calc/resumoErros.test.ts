import { describe, expect, it } from "vitest";
import { resumoErros } from "@/lib/calc/resumoErros";

describe("resumoErros", () => {
  it("sem erros devolve lista vazia", () => {
    expect(resumoErros({})).toEqual([]);
  });
  it("põe o nome do campo antes da mensagem", () => {
    expect(resumoErros({ cliente: "Obrigatório", kmFinal: "Obrigatório" })).toEqual([
      "Cliente: Obrigatório",
      "KM final: Obrigatório",
    ]);
  });
  it("traduz as linhas adicionais de paletes (contadas a partir de 1)", () => {
    expect(resumoErros({ linhaExtra0Tipo: "Escolha o tipo de palete", linhaCarregada1N: "Indique o nº de paletes" })).toEqual([
      "Palete adicional 1 — tipo: Escolha o tipo de palete",
      "Palete recolhida 2 — quantidade: Indique o nº de paletes",
    ]);
  });
});
