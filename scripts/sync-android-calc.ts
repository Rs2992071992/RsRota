// Copia o motor de carga (lib/calc) para a app Android do motorista. Uso: npm run sync:android
import fs from "node:fs";
import path from "node:path";
import { FICHEIROS_PARTILHADOS, paraAndroid } from "../lib/android-calc-sync";

const origem = path.resolve(__dirname, "../lib/calc");
const destino = path.resolve(__dirname, "../../app-motorista-android/src/lib/calc");
if (!fs.existsSync(destino)) {
  console.error("Pasta da app Android não encontrada:", destino);
  process.exit(1);
}
for (const f of FICHEIROS_PARTILHADOS) {
  const novo = paraAndroid(fs.readFileSync(path.join(origem, f), "utf8"));
  const alvo = path.join(destino, f);
  const atual = fs.existsSync(alvo) ? fs.readFileSync(alvo, "utf8").replace(/\r\n/g, "\n") : null;
  if (atual === novo) { console.log("igual     ", f); continue; }
  fs.writeFileSync(alvo, novo);
  console.log("atualizado", f);
}
