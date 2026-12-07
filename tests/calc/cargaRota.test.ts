import { describe, it, expect } from "vitest";
import {
  verificarEspacoCarga,
  ocupacaoPorParagem,
  gerarPlantaCargaRota,
  gerarPlantaCargaPorTroco,
  linhasCargaParagem,
  type LinhaCarga,
  type ParagemCarga,
} from "@/lib/calc/cargaRota";
import type { CaixaInput } from "@/lib/calc/paletePacking";

const CAMIAO: CaixaInput = { id: "veiculo", label: "AO-33-PJ", comprimentoMm: 7500, larguraMm: 2480 };
const REBOQUE: CaixaInput = { id: "reboque", label: "Reboque", comprimentoMm: 8150, larguraMm: 2480 };
// 1300×1100: cabem 10 no camião sozinho, 12 no reboque.
const P1300: Omit<LinhaCarga, "nPaletes"> = { tipoPaleteId: 1, comprimentoMm: 1300, larguraMm: 1100 };

/** Atalho: paragem de entrega pura (tudo a bordo desde o início do segmento). */
function entrega(nPaletes: number, kmInicial: number, tipoVeiculo = "CAMIAO"): ParagemCarga {
  return {
    entregues: nPaletes > 0 ? [{ ...P1300, nPaletes, clienteNome: "E" }] : [],
    recolhidas: [],
    tipoVeiculo,
    kmInicial,
  };
}

/** Atalho: paragem de recolha pura (entra aqui, fica a bordo). */
function recolha(nPaletes: number, kmInicial: number, tipoVeiculo = "CAMIAO"): ParagemCarga {
  return {
    entregues: [],
    recolhidas: nPaletes > 0 ? [{ ...P1300, nPaletes, clienteNome: "R" }] : [],
    tipoVeiculo,
    kmInicial,
  };
}

/** Atalho: paragem mista (descarrega umas, carrega outras). */
function mista(nEntregues: number, nRecolhidas: number, kmInicial: number, tipoVeiculo = "CAMIAO"): ParagemCarga {
  return {
    entregues: nEntregues > 0 ? [{ ...P1300, nPaletes: nEntregues, clienteNome: "M" }] : [],
    recolhidas: nRecolhidas > 0 ? [{ ...P1300, nPaletes: nRecolhidas, clienteNome: "M" }] : [],
    tipoVeiculo,
    kmInicial,
  };
}

/** Atalho: troço VAZIO (fronteira de segmento). */
function vazio(kmInicial: number): ParagemCarga {
  return { entregues: [], recolhidas: [], tipoVeiculo: "VAZIO", kmInicial };
}

describe("verificarEspacoCarga — simulação da ocupação ao longo da rota", () => {
  it("entrega única que cabe → cabemTodas", () => {
    const r = verificarEspacoCarga([CAMIAO], null, [entrega(6, 0)]);
    expect(r.cabemTodas).toBe(true);
    expect(r.verificavel).toBe(true);
    expect(r.totalPaletes).toBe(6);
  });

  it("entregas puras que não cabem → avisa (comportamento de sempre)", () => {
    const r = verificarEspacoCarga([CAMIAO], null, [entrega(8, 0), entrega(8, 50)]);
    expect(r.cabemTodas).toBe(false);
    expect(r.totalPaletes).toBe(16); // as 16 estão a bordo desde o início
    expect(r.colocadas + r.semEspaco).toBe(16);
  });

  it("reboque anexado absorve o overflow de entregas", () => {
    const r = verificarEspacoCarga(
      [CAMIAO],
      REBOQUE,
      [entrega(8, 0, "CAMIAO+REBOQUE"), entrega(8, 50, "CAMIAO+REBOQUE")],
    );
    expect(r.cabemTodas).toBe(true);
  });

  it("entregar 10 (enche) e SÓ DEPOIS recolher 10 → pico 10, cabe", () => {
    const r = verificarEspacoCarga([CAMIAO], null, [entrega(10, 0), recolha(10, 100)]);
    expect(r.cabemTodas).toBe(true);
    expect(r.totalPaletes).toBe(10); // nunca houve 20 a bordo
  });

  it("entrega + recolha sobrepostas: pico misto quando a descarga seguinte é de OUTRO tipo de palete", () => {
    // ordem por km: entrega7@0 (1300×1100), recolha7@50 (1300×1100), entrega de 7 de 1200×800 @100
    const outroTipo: ParagemCarga = {
      entregues: [{ tipoPaleteId: 2, comprimentoMm: 1200, larguraMm: 800, nPaletes: 7, clienteNome: "E2" }],
      recolhidas: [],
      tipoVeiculo: "CAMIAO",
      kmInicial: 100,
    };
    const r = verificarEspacoCarga([CAMIAO], null, [entrega(7, 0), recolha(7, 50), outroTipo]);
    // Depois da recolha: as 7 de 1200×800 (ainda por descarregar) + as 7 recolhidas = 14 a bordo.
    expect(r.totalPaletes).toBe(14);
  });

  it("conta corrente: a descarga seguinte do MESMO tipo gasta o que foi recolhido (não conta a dobra)", () => {
    // entrega7@0, recolha7@50, entrega7@100: as 7 do fim são as que se recolheram em @50.
    const r = verificarEspacoCarga([CAMIAO], null, [entrega(7, 0), recolha(7, 50), entrega(7, 100)]);
    expect(r.totalPaletes).toBe(7);
    expect(r.cabemTodas).toBe(true);
  });

  it("A → B → C sem faturarCliente: descarrega e recolhe em A e B, o fim em C (conta corrente)", () => {
    const L = (n: number) => [{ tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: n }];
    const grande = { id: "v", label: "v", comprimentoMm: 100000, larguraMm: 2480 };
    const rota: ParagemCarga[] = [
      { id: 1, cliente: "A", entregues: L(10), recolhidas: L(12), tipoVeiculo: "CAMIAO", kmInicial: 0 },
      { id: 2, cliente: "B", entregues: L(12), recolhidas: L(8), tipoVeiculo: "CAMIAO", kmInicial: 100 },
      { id: 3, cliente: "C", entregues: L(8), recolhidas: [], tipoVeiculo: "CAMIAO", kmInicial: 200 },
    ];
    const oc = ocupacaoPorParagem([grande], null, rota);
    const emPaletes = (id: number) => Math.round((((oc.get(id) ?? 0) / 100) * (100000 * 2480)) / (1200 * 800));
    // A bordo ao CHEGAR a cada paragem: 10, 12 e 8 (antes: 30, 32 e 28).
    expect([1, 2, 3].map(emPaletes)).toEqual([10, 12, 8]);
  });

  it("conta corrente: uma paragem não gasta a sua própria recolha (descarrega primeiro, recolhe depois)", () => {
    // A mista descarrega 6 que já vinham; as 6 que recolhe saem na paragem seguinte (não a dobrar).
    expect(verificarEspacoCarga([CAMIAO], null, [mista(6, 6, 0), mista(6, 0, 50)]).totalPaletes).toBe(6);
  });

  it("VAZIO corta em segmentos que nunca coexistem", () => {
    const r = verificarEspacoCarga([CAMIAO], null, [entrega(10, 0), vazio(50), recolha(10, 100)]);
    expect(r.cabemTodas).toBe(true); // 10 num segmento, 10 no outro
  });

  it("segmento só de recolhas que não cabe → avisa", () => {
    const r = verificarEspacoCarga([CAMIAO], null, [recolha(13, 0)]);
    expect(r.cabemTodas).toBe(false);
    expect(r.totalPaletes).toBe(13);
  });

  it("sem caixas → não verificável, não avisa", () => {
    const r = verificarEspacoCarga([], null, [entrega(999, 0)]);
    expect(r.verificavel).toBe(false);
    expect(r.cabemTodas).toBe(true);
  });

  it("rota sem paletes → verificável, cabe (nada)", () => {
    const r = verificarEspacoCarga([CAMIAO], null, [entrega(0, 0)]);
    expect(r.verificavel).toBe(true);
    expect(r.cabemTodas).toBe(true);
    expect(r.totalPaletes).toBe(0);
  });

  it("tamanhos diferentes entre entrega e recolha", () => {
    const r = verificarEspacoCarga(
      [CAMIAO],
      null,
      [
        { entregues: [{ tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 4 }], recolhidas: [], tipoVeiculo: "CAMIAO", kmInicial: 0 },
        { entregues: [], recolhidas: [{ tipoPaleteId: 2, comprimentoMm: 1150, larguraMm: 1150, nPaletes: 3 }], tipoVeiculo: "CAMIAO", kmInicial: 100 },
      ],
    );
    expect(r.cabemTodas).toBe(true);
  });

  it("paragem mista: descarrega 6 + carrega 4 no mesmo stop → pico não é a soma", () => {
    // Antes de mais nada a bordo: 6 (entregues aqui). Depois: 4 (recolhidas aqui).
    const r = verificarEspacoCarga([CAMIAO], null, [mista(6, 4, 0)]);
    expect(r.cabemTodas).toBe(true);
    expect(r.totalPaletes).toBe(6); // pico = max(6, 4), nunca 10
  });

  it("paragem mista no meio de uma rota: pico é o estado antes/depois do sítio misto", () => {
    // entrega3@0, mista(descarrega 2, carrega 8)@50
    const r = verificarEspacoCarga([CAMIAO], null, [entrega(3, 0), mista(2, 8, 50)]);
    // Início do segmento: 3 (entrega0) + 2 (entregues da mista) = 5 a bordo.
    // Entre as 2 paragens: só os 2 da mista (a de 3 já saiu) = 2.
    // Fim: as 8 carregadas na mista ficam a bordo = 8. Pico = 8, nunca 3+2+8=13.
    expect(r.totalPaletes).toBe(8);
    expect(r.cabemTodas).toBe(true);
  });

  describe("recolha entregue mais tarde (faturarCliente) — não conta a dobra", () => {
    /** Recolha para outro cliente: fica a bordo até à entrega desse cliente. */
    function recolhaPara(nPaletes: number, kmInicial: number, faturarCliente: string): ParagemCarga {
      return {
        entregues: [],
        recolhidas: nPaletes > 0 ? [{ ...P1300, nPaletes, clienteNome: "Fornecedor" }] : [],
        tipoVeiculo: "CAMIAO+REBOQUE",
        kmInicial,
        cliente: "Fornecedor",
        faturarCliente,
      };
    }
    function entregaCliente(nPaletes: number, kmInicial: number, cliente: string): ParagemCarga {
      return {
        entregues: nPaletes > 0 ? [{ ...P1300, nPaletes, clienteNome: cliente }] : [],
        recolhidas: [],
        tipoVeiculo: "CAMIAO+REBOQUE",
        kmInicial,
        cliente,
      };
    }
    const CAMIAO_REBOQUE = { id: "veiculo", label: "V", comprimentoMm: 7300, larguraMm: 2480 };
    const REBOQUE2 = { id: "reboque", label: "R", comprimentoMm: 7500, larguraMm: 2480 };

    it("cenário real (Ida entrega 16, recolhe 4 p/ Cliente A; Volta recolhe 10 p/ Cliente B, entrega tudo) → pico 16, não 30", () => {
      const ida = [1, 2, 3, 4, 5, 6, 7, 8].map((n, i) => entregaCliente(2, i * 50, `Cliente ${n}`));
      const paragens: ParagemCarga[] = [
        ...ida,
        recolhaPara(2, 400, "Cliente A"),
        recolhaPara(2, 430, "Cliente A"),
        recolhaPara(4, 650, "Cliente B"),
        recolhaPara(3, 700, "Cliente B"),
        recolhaPara(3, 750, "Cliente B"),
        entregaCliente(4, 800, "Cliente A"),
        entregaCliente(10, 800, "Cliente B"),
      ];
      const r = verificarEspacoCarga([CAMIAO_REBOQUE], REBOQUE2, paragens);
      expect(r.totalPaletes).toBe(16); // pico real: as 8 entregas da ida, todas a bordo
    });

    it("sem faturarCliente (recolha comum): a descarga final do mesmo tipo gasta o que se recolheu (conta corrente)", () => {
      // Mesmo cenário, mas a recolha da ida NÃO tem faturarCliente -> não é uma "linha". Antes
      // contava a dobra; agora a entrega final de 2 gasta as 2 recolhidas e só resta a carga inicial.
      const semLinha: ParagemCarga = {
        entregues: [],
        recolhidas: [{ ...P1300, nPaletes: 2, clienteNome: "Fornecedor" }],
        tipoVeiculo: "CAMIAO",
        kmInicial: 400,
      };
      const r = verificarEspacoCarga(
        [CAMIAO_REBOQUE],
        REBOQUE2,
        [entrega(10, 0), semLinha, entregaCliente(2, 800, "Cliente X")],
      );
      // 10 desde o início; as 2 recolhidas entram e as 2 da entrega final são essas mesmas.
      expect(r.totalPaletes).toBe(10);
    });

    it("VAZIO entre a recolha e a entrega: a carga da linha atravessa, o resto continua a cortar", () => {
      const paragens: ParagemCarga[] = [
        entrega(6, 0),
        recolhaPara(4, 50, "Cliente A"),
        { entregues: [], recolhidas: [], tipoVeiculo: "VAZIO", kmInicial: 100 },
        entrega(5, 150, "CAMIAO+REBOQUE"), // novo segmento, sem relação com a linha
        entregaCliente(4, 200, "Cliente A"),
      ];
      const r = verificarEspacoCarga([CAMIAO_REBOQUE], REBOQUE2, paragens);
      // 1º segmento: pico 6 (entrega) — a recolha (4, linha) não se soma aqui.
      // 2º segmento isolado: pico 5 (entrega) + 4 (linha ainda a bordo) = 9,
      // depois cai para 4 (só a linha) até à entrega final.
      expect(r.totalPaletes).toBe(9);
    });

    it("recolha PURA e entrega do MESMO cliente, sem faturarCliente (reposicionamento, caso real RIC-Tec-A24) -> pico não é a soma", () => {
      const paragens: ParagemCarga[] = [
        { entregues: [], recolhidas: [{ ...P1300, nPaletes: 8, clienteNome: "Ges-thc" }], tipoVeiculo: "CAMIAO", kmInicial: 0, cliente: "Ges-thc" },
        { entregues: [{ ...P1300, nPaletes: 8, clienteNome: "Ges-thc" }], recolhidas: [], tipoVeiculo: "CAMIAO", kmInicial: 100, cliente: "Ges-thc" },
      ];
      const r = verificarEspacoCarga([CAMIAO], null, paragens);
      // Sem a ligação, o pico seria 16 (recolhidas em 0 + "entregues desde o
      // início" em 1) — mais do que cabe no camião (10). Com a ligação, o
      // pico é 8 (nunca há 16 a bordo ao mesmo tempo) — cabe.
      expect(r.totalPaletes).toBe(8);
      expect(r.cabemTodas).toBe(true);
    });

    it("paragem MISTA (entrega ≠ recolha) não liga pelo próprio cliente — comportamento normal de mista", () => {
      const paragens: ParagemCarga[] = [mista(6, 4, 0)];
      const r = verificarEspacoCarga([CAMIAO], null, paragens);
      expect(r.totalPaletes).toBe(6); // pico = max(6, 4), como qualquer mista
    });

    it("paragem MISTA que é ORIGEM de uma linha (faturarCliente) mantém a sua PRÓPRIA entrega (caso real RIC-Percam/RIC-Tec-A23)", () => {
      // Tec-A2 descarrega 25 (entrega própria, nada a ver com a recolha) E
      // recolhe 2 para faturar ao Tecfil, que entrega essas 2 mais à frente.
      // A entrega própria não pode desaparecer só por a recolha ter entrado
      // numa linha — bug real encontrado: a paragem inteira era excluída do
      // "resto", perdendo a sua entrega (pico caía de 25 para 2).
      const paragens: ParagemCarga[] = [
        {
          entregues: [{ ...P1300, nPaletes: 25, clienteNome: "Tec-A2" }],
          recolhidas: [{ ...P1300, nPaletes: 2, clienteNome: "Tec-A2" }],
          tipoVeiculo: "CAMIAO+REBOQUE",
          kmInicial: 0,
          cliente: "Tec-A2",
          faturarCliente: "Tecfil",
        },
        entregaCliente(2, 100, "Tecfil"),
      ];
      const r = verificarEspacoCarga([CAMIAO_REBOQUE], REBOQUE2, paragens);
      expect(r.totalPaletes).toBe(25);
    });

    it("2 entregas para o mesmo alvo: só a 1ª fecha a linha (limitação assumida)", () => {
      const paragens: ParagemCarga[] = [
        recolhaPara(5, 0, "Cliente A"),
        entregaCliente(3, 50, "Cliente A"),
        entregaCliente(2, 100, "Cliente A"),
      ];
      const r = verificarEspacoCarga([CAMIAO_REBOQUE], REBOQUE2, paragens);
      // Fecha na 1ª entrega (índice1): a 2ª entrega (índice2) já não tem
      // nenhuma carga de linha "aberta" para si -> conta como entrega normal,
      // fora de qualquer linha (segmento próprio, a bordo desde o início dele).
      // Pico: os 5 da linha (recolhidos em 0, entregues em 1) coexistem com
      // os 2 da 2ª entrega (a bordo desde antes dela) = 7.
      expect(r.totalPaletes).toBe(7);
      expect(r.cabemTodas).toBe(true);
    });
  });
});

describe("reboque largado a meio da rota (sem VAZIO a separar) — caso real RIC-Tec-A25", () => {
  // Camião+reboque no 1º cliente (larga o reboque ali), depois só camião —
  // exatamente como a rota real, registada em 2026-09-23: paragem 1 com
  // CAMIAO+REBOQUE, paragens seguintes com CAMIAO, sem nenhum VAZIO entre elas.
  const rota = [
    entrega(4, 0, "CAMIAO+REBOQUE"),
    entrega(7, 50, "CAMIAO"),
    entrega(7, 100, "CAMIAO"),
  ];
  // Mesmos números, mas o reboque nunca é largado — serve de contraprova.
  const rotaComReboqueSempre = [
    entrega(4, 0, "CAMIAO+REBOQUE"),
    entrega(7, 50, "CAMIAO+REBOQUE"),
    entrega(7, 100, "CAMIAO+REBOQUE"),
  ];

  it("avisa de sobrecarga depois de largar o reboque (14 > 12, capacidade só do camião)", () => {
    const r = verificarEspacoCarga([CAMIAO], REBOQUE, rota);
    expect(r.cabemTodas).toBe(false);
    expect(r.totalPaletes).toBe(14); // pico: as 2 entregas depois de largar o reboque
    expect(r.semEspaco).toBeGreaterThan(0);
  });

  it("regressão: com reboque do início ao fim, os mesmos números continuam a caber", () => {
    const r = verificarEspacoCarga([CAMIAO], REBOQUE, rotaComReboqueSempre);
    expect(r.cabemTodas).toBe(true);
  });

  it("a planta do pior momento já não desenha a caixa do reboque, quando esse momento é só de camião", () => {
    const p = gerarPlantaCargaRota([CAMIAO], REBOQUE, rota);
    expect(p).not.toBeNull();
    expect(p!.caixas.map((c) => c.caixa.id)).toEqual(["veiculo"]);
    expect(p!.naoColocados.length).toBeGreaterThan(0);
  });

  it("a planta do pior momento continua a incluir o reboque quando é esse o momento pior", () => {
    const p = gerarPlantaCargaRota([CAMIAO], REBOQUE, rotaComReboqueSempre);
    expect(p).not.toBeNull();
    expect(p!.caixas.map((c) => c.caixa.id)).toContain("reboque");
  });

  it("gerarPlantaCargaPorTroco: o troço Ida também deixa de contar com o reboque depois de o largar", () => {
    const paragensIda: ParagemCarga[] = rota.map((p) => ({ ...p, tipoViagem: "Ida" }));
    const r = gerarPlantaCargaPorTroco([CAMIAO], REBOQUE, paragensIda);
    expect(r.ida).not.toBeNull();
    expect(r.ida!.naoColocados.length).toBeGreaterThan(0);
    expect(r.ida!.caixas.map((c) => c.caixa.id)).not.toContain("reboque");
  });
});

describe("linhasCargaParagem", () => {
  it("mesma paragem com 2 tamanhos → 2 linhas de entregues", () => {
    const { entregues, recolhidas } = linhasCargaParagem({
      paletes: [
        { tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 4 },
        { tipoPaleteId: 2, comprimentoMm: 1200, larguraMm: 1000, nPaletes: 2 },
      ],
      paleteComprimentoMm: 1200,
      paleteLarguraMm: 800,
      tipoPalete: null,
      nPaletes: 6,
      cliente: "Cli",
    });
    expect(entregues).toHaveLength(2);
    expect(recolhidas).toHaveLength(0);
    expect(entregues.reduce((s, l) => s + l.nPaletes, 0)).toBe(6);
  });

  it("linhas com sentido RECOLHA vão para `recolhidas`", () => {
    const { entregues, recolhidas } = linhasCargaParagem({
      paletes: [
        { tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 4, sentido: "ENTREGA" },
        { tipoPaleteId: 2, comprimentoMm: 1200, larguraMm: 1000, nPaletes: 3, sentido: "RECOLHA" },
      ],
      paleteComprimentoMm: 1200,
      paleteLarguraMm: 800,
      tipoPalete: null,
      nPaletes: 7,
      recolha: true,
      cliente: "Cli",
    });
    expect(entregues.reduce((s, l) => s + l.nPaletes, 0)).toBe(4);
    expect(recolhidas.reduce((s, l) => s + l.nPaletes, 0)).toBe(3);
  });

  it("paragem de linha única (só escalares) → 1 linha em entregues", () => {
    const { entregues, recolhidas } = linhasCargaParagem({
      paletes: null,
      paleteComprimentoMm: 1200,
      paleteLarguraMm: 800,
      tipoPalete: null,
      tipoPaleteId: 5,
      nPaletes: 12,
      cliente: "Cli",
    });
    expect(recolhidas).toHaveLength(0);
    expect(entregues).toEqual([
      { tipoPaleteId: 5, comprimentoMm: 1200, larguraMm: 800, nPaletes: 12, clienteNome: "Cli" },
    ]);
  });

  it("paragem de linha única com `recolha: true` (sem sentido explícito) → vai para recolhidas", () => {
    const { entregues, recolhidas } = linhasCargaParagem({
      paletes: null,
      paleteComprimentoMm: 1200,
      paleteLarguraMm: 800,
      tipoPalete: null,
      tipoPaleteId: 5,
      nPaletes: 12,
      recolha: true,
      cliente: "Cli",
    });
    expect(entregues).toHaveLength(0);
    expect(recolhidas).toEqual([
      { tipoPaleteId: 5, comprimentoMm: 1200, larguraMm: 800, nPaletes: 12, clienteNome: "Cli" },
    ]);
  });

  const escalar = (nPaletes: number, nMeiasPaletes: number) =>
    linhasCargaParagem({
      paletes: null,
      paleteComprimentoMm: 1200,
      paleteLarguraMm: 800,
      tipoPalete: null,
      tipoPaleteId: 5,
      nPaletes,
      nMeiasPaletes,
      cliente: "Cli",
    }).entregues;

  it("só 1 meia-palete (0 inteiras) → 1 lugar", () => {
    expect(escalar(0, 1).reduce((s, l) => s + l.nPaletes, 0)).toBe(1);
  });

  it("4 meias soltas → 2 lugares (2 por lugar)", () => {
    expect(escalar(0, 4).reduce((s, l) => s + l.nPaletes, 0)).toBe(2);
  });

  it("meias que cabem em cima das bases não ocupam chão", () => {
    expect(escalar(5, 3)).toEqual([
      { tipoPaleteId: 5, comprimentoMm: 1200, larguraMm: 800, nPaletes: 5, clienteNome: "Cli" },
    ]);
  });

  it("bases 5 + 9 meias → 5 + ceil((9-5)/2)=2 = linha extra de 2", () => {
    const r = escalar(5, 9);
    expect(r).toHaveLength(2);
    expect(r.reduce((s, l) => s + l.nPaletes, 0)).toBe(7);
  });

  describe("MISTA — meias separadas por sentido (nMeiasPaletesCarregadas)", () => {
    it("3 meias descarregadas + 3 meias recolhidas, cada lado com só 1 base → 1 slot de chão em cada lado", () => {
      const { entregues, recolhidas } = linhasCargaParagem({
        paletes: [
          { tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 1, sentido: "ENTREGA" },
          { tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 1, sentido: "RECOLHA" },
        ],
        paleteComprimentoMm: 1200,
        paleteLarguraMm: 800,
        tipoPalete: null,
        nPaletes: 1,
        nMeiasPaletes: 3,
        nMeiasPaletesCarregadas: 3,
        recolha: true,
        cliente: "Cli",
      });
      // cada lado: 1 base + ceil((3-1)/2)=1 slot => 2
      expect(entregues.reduce((s, l) => s + l.nPaletes, 0)).toBe(2);
      expect(recolhidas.reduce((s, l) => s + l.nPaletes, 0)).toBe(2);
    });

    it("RECOLHA pura antiga (sem linha ENTREGA, nMeiasPaletesCarregadas nulo) → meias vão para recolhidas (fallback)", () => {
      const { entregues, recolhidas } = linhasCargaParagem({
        paletes: null,
        paleteComprimentoMm: 1200,
        paleteLarguraMm: 800,
        tipoPalete: null,
        tipoPaleteId: 5,
        nPaletes: 2,
        nMeiasPaletes: 3, // valor antigo, guardado no único campo que existia
        nMeiasPaletesCarregadas: null,
        recolha: true,
        cliente: "Cli",
      });
      expect(entregues).toHaveLength(0);
      // bases 2 + ceil((3-2)/2)=1 => 3
      expect(recolhidas.reduce((s, l) => s + l.nPaletes, 0)).toBe(3);
    });

    it("MISTA nova com nMeiasPaletesCarregadas explicitamente 0 → não cai no fallback antigo (fica só do lado entrega)", () => {
      // Sem linha ENTREGA própria (só RECOLHA) — se caísse no fallback
      // antigo (legadoRecolhaPura), a meia iria para recolhidas; um 0
      // explícito tem de impedir isso e manter a meia do lado entrega.
      const { entregues, recolhidas } = linhasCargaParagem({
        paletes: [{ tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 1, sentido: "RECOLHA" }],
        paleteComprimentoMm: 1200,
        paleteLarguraMm: 800,
        tipoPalete: null,
        nPaletes: 0,
        nMeiasPaletes: 1,
        nMeiasPaletesCarregadas: 0,
        recolha: true,
        cliente: "Cli",
      });
      // 0 bases próprias + ceil((1-0)/2)=1 slot, dimensão do fallback (1.ª linha encontrada)
      expect(entregues.reduce((s, l) => s + l.nPaletes, 0)).toBe(1);
      expect(recolhidas.reduce((s, l) => s + l.nPaletes, 0)).toBe(1); // só a base própria, sem meia
    });

    it("lado recolhido só com meias (sem linha própria) → usa o fallback escalar da paragem", () => {
      const { entregues, recolhidas } = linhasCargaParagem({
        paletes: [{ tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 2, sentido: "ENTREGA" }],
        paleteComprimentoMm: 1200,
        paleteLarguraMm: 800,
        tipoPaleteId: 1,
        tipoPalete: null,
        nPaletes: 2,
        nMeiasPaletes: 0,
        nMeiasPaletesCarregadas: 1,
        recolha: true,
        cliente: "Cli",
      });
      expect(entregues.reduce((s, l) => s + l.nPaletes, 0)).toBe(2);
      expect(recolhidas).toEqual([
        { tipoPaleteId: 1, comprimentoMm: 1200, larguraMm: 800, nPaletes: 1, clienteNome: "Cli" },
      ]);
    });
  });
});

describe("gerarPlantaCargaRota — planta (geometria) do pior momento da rota", () => {
  it("sem caixa configurada → null", () => {
    expect(gerarPlantaCargaRota([], null, [entrega(6, 0)])).toBeNull();
  });

  it("nada a bordo em rota nenhuma → null", () => {
    expect(gerarPlantaCargaRota([CAMIAO], null, [entrega(0, 0)])).toBeNull();
  });

  it("entrega única que cabe → devolve a geometria com todas colocadas", () => {
    const p = gerarPlantaCargaRota([CAMIAO], null, [entrega(6, 0)]);
    expect(p).not.toBeNull();
    expect(p!.colocados).toHaveLength(6);
    expect(p!.naoColocados).toHaveLength(0);
    expect(p!.caixas[0].itens).toHaveLength(6);
  });

  it("mesmo pior momento que verificarEspacoCarga (recolha fica a bordo, entrega depois)", () => {
    const paragens = [recolha(4, 0), entrega(4, 50)];
    const espaco = verificarEspacoCarga([CAMIAO], null, paragens);
    const p = gerarPlantaCargaRota([CAMIAO], null, paragens);
    expect(p).not.toBeNull();
    expect(p!.colocados.length + p!.naoColocados.length).toBe(espaco.totalPaletes);
    expect(p!.naoColocados).toHaveLength(espaco.semEspaco);
  });

  it("pior momento com paletes a mais → naoColocados reflete o mesmo semEspaco", () => {
    const paragens = [entrega(8, 0), entrega(8, 50)];
    const espaco = verificarEspacoCarga([CAMIAO], null, paragens);
    const p = gerarPlantaCargaRota([CAMIAO], null, paragens);
    expect(espaco.cabemTodas).toBe(false);
    expect(p!.naoColocados).toHaveLength(espaco.semEspaco);
  });

  it("ordem inversa: a última paragem fica encostada à frente (y=0), a primeira junto às portas", () => {
    const stop = (cliente: string, km: number): ParagemCarga => ({
      entregues: [{ ...P1300, nPaletes: 2, clienteNome: cliente }],
      recolhidas: [],
      tipoVeiculo: "CAMIAO",
      kmInicial: km,
    });
    // Ordem das paragens: A (km 0) → B (km 50) → C (km 100).
    const p = gerarPlantaCargaRota([CAMIAO], null, [stop("A", 0), stop("B", 50), stop("C", 100)]);
    expect(p!.colocados).toHaveLength(6);
    const frente = p!.colocados.reduce((m, it) => (it.y < m.y ? it : m));
    const portas = p!.colocados.reduce((m, it) => (it.y > m.y ? it : m));
    expect(frente.clienteNome).toBe("C"); // última entrega, carregada primeiro
    expect(portas.clienteNome).toBe("A"); // primeira entrega, sai sem mexer no resto
  });
});

describe("gerarPlantaCargaPorTroco — planta separada por Ida/Volta", () => {
  it("sem caixa configurada → { ida: null, volta: null }", () => {
    expect(gerarPlantaCargaPorTroco([], null, [{ ...entrega(6, 0), tipoViagem: "Ida" }])).toEqual({
      ida: null,
      volta: null,
    });
  });

  it("paragens sem tipoViagem preenchido → { ida: null, volta: null } (nunca um erro)", () => {
    expect(gerarPlantaCargaPorTroco([CAMIAO], null, [entrega(6, 0)])).toEqual({ ida: null, volta: null });
  });

  it("só há Ida → volta fica null", () => {
    const r = gerarPlantaCargaPorTroco([CAMIAO], null, [{ ...entrega(6, 0), tipoViagem: "Ida" }]);
    expect(r.ida).not.toBeNull();
    expect(r.ida!.colocados).toHaveLength(6);
    expect(r.volta).toBeNull();
  });

  it("separa o pior momento de cada troço, não o da rota inteira", () => {
    const paragens: ParagemCarga[] = [
      { ...entrega(6, 0), tipoViagem: "Ida" },
      { ...entrega(3, 50), tipoViagem: "Ida" },
      { ...vazio(100), tipoViagem: "Ida" },
      { ...entrega(4, 150), tipoViagem: "Volta" },
    ];
    // Pico da rota inteira (sem separar) seria 9 (as 2 entregas da Ida, ambas
    // pré-carregadas desde o início do segmento) — a Volta sozinha nunca
    // atinge esse pico.
    const rota = gerarPlantaCargaRota([CAMIAO], null, paragens);
    expect(rota!.colocados).toHaveLength(9);

    const porTroco = gerarPlantaCargaPorTroco([CAMIAO], null, paragens);
    expect(porTroco.ida!.colocados).toHaveLength(9);
    expect(porTroco.volta!.colocados).toHaveLength(4);
  });

  it("recolha na Ida entregue na Volta (faturarCliente): aparece a bordo nos 2 troços, não a dobra", () => {
    const recolhaParaVolta: ParagemCarga = {
      entregues: [],
      recolhidas: [{ ...P1300, nPaletes: 4, clienteNome: "Fornecedor" }],
      tipoVeiculo: "CAMIAO",
      kmInicial: 0,
      cliente: "Fornecedor",
      faturarCliente: "Cliente A",
      tipoViagem: "Ida",
    };
    const entregaNaVolta: ParagemCarga = {
      entregues: [{ ...P1300, nPaletes: 4, clienteNome: "Cliente A" }],
      recolhidas: [],
      tipoVeiculo: "CAMIAO",
      kmInicial: 100,
      cliente: "Cliente A",
      tipoViagem: "Volta",
    };
    const paragens = [recolhaParaVolta, { ...vazio(50), tipoViagem: "Ida" }, entregaNaVolta];
    const r = gerarPlantaCargaPorTroco([CAMIAO], null, paragens);
    // As mesmas 4 paletes estiveram fisicamente a bordo em ambos os troços
    // (recolhidas na Ida, só descarregadas na Volta) — não é dupla contagem,
    // é o comportamento correto.
    expect(r.ida!.colocados).toHaveLength(4);
    expect(r.volta!.colocados).toHaveLength(4);
  });
});

describe("conta corrente — emparelha pela dimensão", () => {
  it("paragens já gravadas sem tipoPaleteId (registo ao vivo) abatem na mesma", () => {
    const L = (id: number) => [{ tipoPaleteId: id, comprimentoMm: 1300, larguraMm: 1100, nPaletes: 7 }];
    const r = verificarEspacoCarga([CAMIAO], null, [
      { entregues: [], recolhidas: L(0), tipoVeiculo: "CAMIAO", kmInicial: 0 },
      { entregues: L(1), recolhidas: [], tipoVeiculo: "CAMIAO", kmInicial: 50 },
    ]);
    expect(r.totalPaletes).toBe(7);
  });
});
