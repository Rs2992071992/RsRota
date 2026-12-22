import { describe, expect, it } from "vitest";
import { parcial, paragemBaseSchema, devisSchema, reboqueUpdateSchema } from "@/lib/validacao";

describe("parcial (PATCH sem repor valores por defeito)", () => {
  it("não preenche receitaPaga/pago quando faltam", () => {
    const r = parcial(paragemBaseSchema).parse({ notas: "x" });
    expect(r).not.toHaveProperty("receitaPaga");
    expect(r).not.toHaveProperty("pago");
  });
  it("mantém o valor enviado", () => {
    const r = parcial(paragemBaseSchema).parse({ receitaPaga: 12, pago: true });
    expect(r.receitaPaga).toBe(12);
    expect(r.pago).toBe(true);
  });
  it("continua a validar o que é enviado", () => {
    expect(parcial(paragemBaseSchema).safeParse({ receitaPaga: -1 }).success).toBe(false);
  });
  it("devis parcial vazio não inventa campos", () => {
    expect(Object.keys(parcial(devisSchema).parse({}))).toEqual([]);
  });
  it("update de reboque vazio não inventa campos", () => {
    expect(Object.keys(reboqueUpdateSchema.parse({}))).toEqual([]);
  });
});
