import type { carregarPlaneamento, PedidoVista, SaidaVista, SugestaoVista } from "@/lib/saidas-service";

export type Planeamento = Awaited<ReturnType<typeof carregarPlaneamento>>;
export type { PedidoVista, SaidaVista, SugestaoVista };

export interface DestinoVolta {
  id: number;
  nome: string;
  morada: string;
  lat: number | null;
  lng: number | null;
  ordem: number;
}

export interface VoltaVista {
  id: number;
  nome: string;
  etiqueta: string | null;
  ativa: boolean;
  destinos: DestinoVolta[];
}

/** Chamada à API com tratamento de erro uniforme; devolve o erro em texto ou null se correu bem. */
export async function chamarApi(
  metodo: "POST" | "PATCH" | "DELETE",
  url: string,
  corpo?: unknown,
): Promise<{ ok: boolean; erro: string | null; dados: Record<string, unknown> }> {
  try {
    const res = await fetch(url, {
      method: metodo,
      headers: { "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const dados = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) return { ok: false, erro: (dados.erro as string) || `Erro ${res.status}.`, dados };
    return { ok: true, erro: null, dados };
  } catch {
    return { ok: false, erro: "Erro de ligação.", dados: {} };
  }
}
