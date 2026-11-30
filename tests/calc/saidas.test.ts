import { describe, it, expect } from "vitest";
import {
  alertasPedidos,
  configuracoesDeVeiculos,
  diaParaSaida,
  escolherConfiguracao,
  intersecaoJanelas,
  ordenarPorProximidade,
  sugerirParaPedido,
  testarEncaixe,
  type ConfigVeiculo,
  type PedidoPlaneavel,
  type SaidaPlaneada,
} from "@/lib/calc/saidas";

// Camião 7300×2480 (+ reboque 7700×2480): 18 paletes 1200×800 só o camião, 36 com reboque.
const CAMIAO = { id: "veiculo", label: "Camião 01", comprimentoMm: 7300, larguraMm: 2480 };
const REBOQUE = { id: "reboque-1", label: "Reboque R1", comprimentoMm: 7700, larguraMm: 2480 };
const P800 = { tipoPaleteId: 1, tipoPaleteNome: "1200x800", comprimentoMm: 1200, larguraMm: 800 };
const P1000 = { tipoPaleteId: 2, tipoPaleteNome: "1200x1000", comprimentoMm: 1200, larguraMm: 1000 };

let seq = 0;
function pedido(
  clienteId: number,
  clienteNome: string,
  n: number,
  janela: [string, string],
  extra: Partial<PedidoPlaneavel> = {},
): PedidoPlaneavel {
  return {
    id: ++seq,
    clienteId,
    clienteNome,
    destinoId: 10,
    destinoNome: "Armazém Lisboa",
    voltaModeloId: 1,
    janelaInicio: janela[0],
    janelaFim: janela[1],
    linhas: [{ ...P800, quantidade: n }],
    ...extra,
  };
}

const CONFIGS: ConfigVeiculo[] = configuracoesDeVeiculos([
  { veiculoId: 1, nome: "Camião 01", caixa: CAMIAO, reboque: { id: 1, caixa: REBOQUE } },
  { veiculoId: 2, nome: "Camião 02", caixa: CAMIAO, reboque: null },
]);

describe("janelas e dias", () => {
  it("interseção das janelas de entrega", () => {
    const a = pedido(1, "A", 1, ["2027-01-20", "2027-01-25"]);
    const b = pedido(2, "B", 1, ["2027-01-22", "2027-01-27"]);
    expect(intersecaoJanelas([a, b])).toEqual({ inicio: "2027-01-22", fim: "2027-01-25" });
  });

  it("janelas que não se tocam → sem interseção", () => {
    const a = pedido(1, "A", 1, ["2027-01-20", "2027-01-21"]);
    const b = pedido(2, "B", 1, ["2027-01-25", "2027-01-27"]);
    expect(intersecaoJanelas([a, b])).toBeNull();
  });

  it("sem pedidos → sem interseção", () => {
    expect(intersecaoJanelas([])).toBeNull();
  });

  it("política ENCHER escolhe o último dia útil possível; CEDO o primeiro", () => {
    // 2027-01-20 é quarta-feira; 2027-01-25 é segunda-feira.
    const j = { inicio: "2027-01-20", fim: "2027-01-25" };
    expect(diaParaSaida(j, "2027-01-01", "ENCHER")).toBe("2027-01-25");
    expect(diaParaSaida(j, "2027-01-01", "CEDO")).toBe("2027-01-20");
  });

  it("evita fim de semana: janela a acabar ao sábado → sexta", () => {
    // 2027-01-23 é sábado.
    expect(diaParaSaida({ inicio: "2027-01-20", fim: "2027-01-23" }, "2027-01-01", "ENCHER")).toBe("2027-01-22");
  });

  it("janela só de fim de semana → aceita o fim de semana (não fica sem dia)", () => {
    expect(diaParaSaida({ inicio: "2027-01-23", fim: "2027-01-24" }, "2027-01-01", "ENCHER")).toBe("2027-01-24");
  });

  it("não sugere dias passados: CEDO com janela já a começar antes de hoje → hoje", () => {
    expect(diaParaSaida({ inicio: "2027-01-10", fim: "2027-01-25" }, "2027-01-20", "CEDO")).toBe("2027-01-20");
  });

  it("janela já expirada → null", () => {
    expect(diaParaSaida({ inicio: "2027-01-10", fim: "2027-01-15" }, "2027-01-20", "ENCHER")).toBeNull();
  });
});

describe("encaixe no veículo (motor de paletes)", () => {
  it("exemplo do Ricardo: Blowtec 5 + Tecfil 2 + Plasgal 8 = 15 paletes cabem num camião", () => {
    const blowtec = pedido(1, "Blowtec", 5, ["2027-01-20", "2027-01-25"]);
    const tecfil = pedido(2, "Tecfil", 2, ["2027-01-20", "2027-01-25"]);
    const plasgal = pedido(3, "Plasgal", 8, ["2027-01-20", "2027-01-25"]);
    const t = testarEncaixe([CAMIAO], [blowtec, tecfil, plasgal]);
    expect(t.cabe).toBe(true);
    expect(t.naoColocados).toBe(0);
    expect(t.ocupacaoPct).toBeGreaterThan(70);
    expect(t.ocupacaoPct).toBeLessThanOrEqual(100);
  });

  it("40 paletes não cabem num camião", () => {
    const t = testarEncaixe([CAMIAO], [pedido(1, "X", 40, ["2027-01-20", "2027-01-25"])]);
    expect(t.cabe).toBe(false);
    expect(t.naoColocados).toBeGreaterThan(0);
  });

  it("sem pedidos → cabe, 0 %", () => {
    expect(testarEncaixe([CAMIAO], [])).toMatchObject({ cabe: true, ocupacaoPct: 0 });
  });
});

describe("escolha do veículo", () => {
  const dia = "2027-01-25";
  const j = ["2027-01-20", "2027-01-25"] as [string, string];

  it("escolhe a configuração mais pequena em que cabe", () => {
    const e = escolherConfiguracao([pedido(1, "A", 15, j)], { configs: CONFIGS, ocupados: new Set(), indisponiveis: new Set() });
    expect(e?.config.reboqueId).toBeNull(); // 15 paletes: basta o camião sem reboque
  });

  it("precisa de reboque quando 30 paletes", () => {
    const e = escolherConfiguracao([pedido(1, "A", 30, j)], { configs: CONFIGS, ocupados: new Set(), indisponiveis: new Set() });
    expect(e?.config.veiculoId).toBe(1);
    expect(e?.config.reboqueId).toBe(1);
  });

  it("salta o veículo ocupado nesse dia", () => {
    const e = escolherConfiguracao([pedido(1, "A", 15, j)], { configs: CONFIGS, ocupados: new Set([2]), indisponiveis: new Set() });
    expect(e?.config.veiculoId).toBe(1);
  });

  it("salta veículos indisponíveis; sem nenhum → null", () => {
    const e = escolherConfiguracao([pedido(1, "A", 15, j)], { configs: CONFIGS, ocupados: new Set(), indisponiveis: new Set([1, 2]) });
    expect(e).toBeNull();
  });

  it("40 paletes não cabem em nenhuma configuração → null", () => {
    expect(escolherConfiguracao([pedido(1, "A", 40, j)], { configs: CONFIGS, ocupados: new Set(), indisponiveis: new Set() })).toBeNull();
    void dia;
  });
});

describe("sugestões para um pedido", () => {
  const j = ["2027-01-20", "2027-01-25"] as [string, string];
  const base = { configs: CONFIGS, indisponiveisPorDia: new Map<string, Set<number>>(), hoje: "2027-01-10", politica: "ENCHER" as const };

  it("encaixa na saída existente da mesma volta, dentro da janela, e preenche-a", () => {
    const blowtec = pedido(1, "Blowtec", 5, j);
    const tecfil = pedido(2, "Tecfil", 2, j);
    const saida: SaidaPlaneada = { id: 100, voltaModeloId: 1, dia: "2027-01-22", veiculoId: 2, reboqueId: null, pedidos: [blowtec, tecfil] };
    const plasgal = pedido(3, "Plasgal", 8, j);
    const s = sugerirParaPedido(plasgal, { ...base, saidas: [saida] });
    expect(s[0]).toMatchObject({ tipo: "SAIDA_EXISTENTE", saidaId: 100, dia: "2027-01-22" });
    if (s[0].tipo === "SAIDA_EXISTENTE") expect(s[0].ocupacaoDepois).toBeGreaterThan(s[0].ocupacaoAntes);
  });

  it("não encaixa numa saída de outra volta nem fora da janela", () => {
    const blowtec = pedido(1, "Blowtec", 5, j);
    const outraVolta: SaidaPlaneada = { id: 1, voltaModeloId: 2, dia: "2027-01-22", veiculoId: 2, reboqueId: null, pedidos: [blowtec] };
    const foraJanela: SaidaPlaneada = { id: 2, voltaModeloId: 1, dia: "2027-02-10", veiculoId: 2, reboqueId: null, pedidos: [blowtec] };
    const s = sugerirParaPedido(pedido(3, "Plasgal", 8, j), { ...base, saidas: [outraVolta, foraJanela] });
    expect(s.every((x) => x.tipo !== "SAIDA_EXISTENTE")).toBe(true);
    expect(s[0].tipo).toBe("NOVA_SAIDA");
  });

  it("nova saída: último dia útil da janela e o camião mais pequeno", () => {
    const s = sugerirParaPedido(pedido(3, "Plasgal", 8, j), { ...base, saidas: [] });
    expect(s[0]).toMatchObject({ tipo: "NOVA_SAIDA", dia: "2027-01-25", reboqueId: null });
  });

  it("saída existente cheia → não cabe → sugere nova saída", () => {
    const cheio = pedido(1, "Blowtec", 18, j);
    const saida: SaidaPlaneada = { id: 100, voltaModeloId: 1, dia: "2027-01-22", veiculoId: 2, reboqueId: null, pedidos: [cheio] };
    const s = sugerirParaPedido(pedido(3, "Plasgal", 8, j), { ...base, saidas: [saida] });
    expect(s.find((x) => x.tipo === "SAIDA_EXISTENTE")).toBeUndefined();
    expect(s.find((x) => x.tipo === "NOVA_SAIDA")).toBeDefined();
  });

  it("pedido enorme → SEM_OPCAO (NAO_CABE)", () => {
    const s = sugerirParaPedido(pedido(3, "Gigante", 80, j), { ...base, saidas: [] });
    expect(s).toEqual([{ tipo: "SEM_OPCAO", motivo: "NAO_CABE" }]);
  });

  it("janela expirada → SEM_OPCAO (JANELA_EXPIRADA)", () => {
    const s = sugerirParaPedido(pedido(3, "Atrasado", 3, ["2027-01-01", "2027-01-05"]), { ...base, saidas: [] });
    expect(s).toEqual([{ tipo: "SEM_OPCAO", motivo: "JANELA_EXPIRADA" }]);
  });

  it("vários candidatos: prefere a saída mais cheia depois de juntar", () => {
    const a: SaidaPlaneada = { id: 1, voltaModeloId: 1, dia: "2027-01-21", veiculoId: 2, reboqueId: null, pedidos: [pedido(1, "A", 3, j)] };
    const b: SaidaPlaneada = { id: 2, voltaModeloId: 1, dia: "2027-01-22", veiculoId: 2, reboqueId: null, pedidos: [pedido(2, "B", 9, j)] };
    const s = sugerirParaPedido(pedido(3, "C", 3, j), { ...base, saidas: [a, b] });
    expect(s[0]).toMatchObject({ tipo: "SAIDA_EXISTENTE", saidaId: 2 });
  });
});

describe("alertas de pedidos por planear", () => {
  it("atrasado, urgente e normal", () => {
    const hoje = "2027-01-20";
    const atrasado = pedido(1, "A", 1, ["2027-01-10", "2027-01-15"]);
    const urgente = pedido(2, "B", 1, ["2027-01-10", "2027-01-21"]);
    const normal = pedido(3, "C", 1, ["2027-01-10", "2027-02-20"]);
    const r = alertasPedidos([atrasado, urgente, normal], hoje, 2);
    expect(r.get(atrasado.id)).toBe("ATRASADO");
    expect(r.get(urgente.id)).toBe("URGENTE");
    expect(r.get(normal.id)).toBe("NORMAL");
  });
});

describe("ordenar paragens por proximidade", () => {
  it("vizinho mais próximo a partir da base", () => {
    const base = { lat: 41.15, lng: -8.61 }; // Porto
    const lisboa = { ...pedido(1, "Lisboa", 1, ["2027-01-20", "2027-01-25"]), destinoLat: 38.72, destinoLng: -9.14 };
    const coimbra = { ...pedido(2, "Coimbra", 1, ["2027-01-20", "2027-01-25"]), destinoLat: 40.21, destinoLng: -8.43 };
    const aveiro = { ...pedido(3, "Aveiro", 1, ["2027-01-20", "2027-01-25"]), destinoLat: 40.64, destinoLng: -8.65 };
    const ordem = ordenarPorProximidade([lisboa, coimbra, aveiro], base);
    expect(ordem?.map((p) => p.clienteNome)).toEqual(["Aveiro", "Coimbra", "Lisboa"]);
  });

  it("sem coordenadas em algum destino → null (mantém a ordem da volta)", () => {
    const a = { ...pedido(1, "A", 1, ["2027-01-20", "2027-01-25"]), destinoLat: 38.7, destinoLng: -9.1 };
    const b = pedido(2, "B", 1, ["2027-01-20", "2027-01-25"]);
    expect(ordenarPorProximidade([a, b], { lat: 41, lng: -8 })).toBeNull();
  });
});
