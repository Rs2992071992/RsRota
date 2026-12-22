import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FICHEIROS_PARTILHADOS, paraAndroid } from "@/lib/android-calc-sync";

const origem = path.resolve(__dirname, "../../lib/calc");
const destino = path.resolve(__dirname, "../../../app-motorista-android/src/lib/calc");
// Na Vercel/CI a pasta da app Android não existe — aí não há nada a comparar.
const haAndroid = fs.existsSync(destino);

describe("paraAndroid", () => {
  it("troca o import com alias e normaliza fins de linha", () => {
    expect(paraAndroid('import x from "@/lib/calc/paletePacking";\r\n')).toBe('import x from "./paletePacking";\n');
  });
});

describe.skipIf(!haAndroid)("motor de carga do Android = site", () => {
  for (const f of FICHEIROS_PARTILHADOS) {
    it(`${f} está em sincronia (correr: npm run sync:android)`, () => {
      const esperado = paraAndroid(fs.readFileSync(path.join(origem, f), "utf8"));
      const atual = fs.readFileSync(path.join(destino, f), "utf8").replace(/\r\n/g, "\n");
      expect(atual).toBe(esperado);
    });
  }
});
