import { estadoPrazo, textoPrazo } from "@/lib/calc/prazosControlo";

/** Selo "Vencido há N dias" / "Faltam N dias" — nada se o prazo está longe ou sem data. */
export default function SeloPrazo({ rotulo, prazo }: { rotulo: string; prazo: Date | string | null | undefined }) {
  const r = estadoPrazo(prazo);
  const texto = textoPrazo(r);
  if (!texto) return null;
  const cor = r.estado === "VENCIDO" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800";
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${cor}`}>
      {rotulo}: {texto.toLowerCase()}
    </span>
  );
}
