# Plano — Portal de pedidos de transporte + planeamento automático de voltas

Proposto em 2026-11-18. Estado: **PLANO, nada implementado**. Respostas parciais registadas na secção 10 (2026-11-30); faltam as perguntas em aberto da 10 e os casos reais da F0.

**DECIDIDO (2026-11-18):** é só para a transportadora do Ricardo (mono-empresa) → **módulo da RsRota** (opção A),
com perfil `CLIENTE` e secção "Planeamento" no escritório. A app nova multi-transportadora (opção B) e a fase F5
ficam de fora. Próximo passo: **F0 — Descoberta** (casos reais de planeamento).

## 1. A ideia

Hoje a transportadora recebe pedidos por telefone e arruma-os à mão numa carga (Cargas → pedidos → planta).
A ideia: o **cliente** coloca na plataforma o pedido (quantidade de paletes, local, dia). A **transportadora** vê
tudo organizado por zona e dia, o sistema propõe **voltas** (rotas) e vai **enchendo os veículos disponíveis**
usando o motor de ocupação que já existe na RsRota.

## 2. O que a RsRota já tem (a reutilizar, não reinventar)

| Peça | Onde | Serve para |
|---|---|---|
| Motor de arrumação de paletes (grelha, rotações, orientações) | `lib/calc/paletePacking.ts` (`empacotar`, `empacotarComRotacoes`, `estimarQuantosCabem`, `otimizarOrdem`) | Saber se um conjunto de pedidos **cabe** num camião (+ reboque) |
| Ocupação ao longo de uma rota (entrega/recolha, ordem inversa de carga) | `lib/calc/cargaRota.ts` (`estadosDaRota`, `verificarEspacoCarga`, `ocupacaoPorParagem`) | Validar uma volta com várias paragens |
| Carga manual com pedidos | `Carregamento` + `PedidoPalete` + página Cargas (planta arrastável, otimizar ordem, PDF) | É já a versão manual deste fluxo |
| Frota | `Veiculo` (caixa em mm, reboque habitual), `Reboque`, `TipoPalete` | Capacidade real por veículo |
| Clientes e empresas-mãe | `Cliente`, `Empresa` | Quem pede |
| Moradas e distâncias | `lib/distancia.ts` (autocomplete de moradas, km por estrada via OpenRouteService) | Geocodificar e medir |
| Custos e preço | motor de custos (`calcularParagem`, orçamentos `estimarLinha`) | Custo e margem sugerida por volta |
| Utilizadores, sessões, apps | perfis ESCRITORIO/MOTORISTA, tarefas, app Android | Entregar a volta ao motorista |

**O que NÃO existe:** perfil de cliente; pedido com data e morada de entrega; zonas; agrupamento automático;
disponibilidade de veículos por dia; estados do pedido; notificações.

## 3. Decisão principal: módulo da RsRota ou app nova?

- **A) Módulo dentro da RsRota (recomendado para começar).** Novo perfil `CLIENTE` e nova secção
  "Planeamento" no escritório. Reutiliza a base de dados, o motor, a frota, o login e as apps. É a forma mais
  barata de validar o fluxo e o algoritmo **na tua transportadora**. Fica mono-empresa.
- **B) App nova separada, multi-transportadora.** Só compensa se houver várias transportadoras a usá-la.
  Exige `empresaId` em quase todas as tabelas (a RsRota é mono-empresa: `Parametros` é um registo único),
  e o motor passaria a ser uma segunda cópia (ou um pacote partilhado).

**Recomendação:** A primeiro. Manter o algoritmo de planeamento em `lib/` sem depender do Prisma (como o motor
atual), para se poder extrair para uma app nova se, e só se, aparecer uma segunda transportadora.
O portal do cliente tem rota e layout próprios (`/cliente`), mas é o mesmo backend.

## 4. Fluxo

**Cliente:** entra com ID + PIN (criado pela transportadora) → "Novo pedido": local de recolha e de entrega
(autocomplete de moradas), paletes por tipo, dia pretendido (e janela), notas → acompanha o estado:
Recebido → Planeado → Em rota → Entregue; confirma ou recusa se a transportadora propuser outro dia.

**Transportadora:** caixa de entrada de pedidos por dia → **Planear o dia**: o sistema agrupa por zona e
propõe voltas (veículo, ordem das paragens, % de ocupação, km, custo) → o escritório ajusta (arrasta um
pedido de uma volta para outra) com a ocupação a recalcular em tempo real → confirma → a volta vira
Carregamento/rota para o motorista e o cliente é avisado.

## 5. O algoritmo de planeamento (o coração)

Heurística simples e explicável no MVP, sem solver pesado:

1. **Normalizar:** geocodificar as moradas (guardar lat/lng em cache) e atribuir cada pedido a uma **zona**.
2. **Por dia:** juntar pedidos do mesmo dia (e da janela aceitável).
3. **Zonas:** começar por zonas definidas por ti (por concelho ou código postal): fácil de explicar e de corrigir.
   Clustering por distância fica para a fase 3.
4. **Montar voltas por zona:** ordenar as paragens (vizinho mais próximo + melhoria 2-opt; distâncias em linha reta
   no MVP, por estrada depois).
5. **Encher veículos:** para cada volta, testar o veículo disponível com o motor (entregas em ordem inversa de
   carga). Se não cabe, partir a volta ou passar o pedido a outro veículo/dia; se sobra espaço, sugerir pedidos
   da mesma zona de dias próximos (consolidação).
6. **Pontuar** (km totais, nº de veículos, ocupação média, pedidos adiados) e mostrar 1–2 alternativas.
7. **Preço:** custo estimado e margem por volta, com o motor de custos que já existe.

Cuidado conhecido: `empacotarComRotacoes` tem limites (60 unidades) — no planeamento usar o `empacotar` rápido
para testar e a versão completa só na verificação final.

## 6. Modelo de dados (proposta)

- `PedidoTransporte`: cliente, morada de recolha/entrega (+ lat/lng), data pretendida, janela, estado, notas, origem (CLIENTE|ESCRITORIO).
- `PedidoLinha`: tipo de palete, quantidade (e, se necessário, peso/empilhável).
- `Zona`: nome + regra (concelhos / códigos postais).
- `Volta`: data, veículo, reboque, motorista, estado. `VoltaParagem`: pedido, ordem, RECOLHA|ENTREGA, hora estimada.
- Disponibilidade de veículos por dia (derivada de manutenções/avarias e de folgas marcadas).
- `Utilizador` com perfil `CLIENTE` ligado a `Cliente`.
- Decisão a tomar: a volta confirmada **gera** um `Carregamento` (reaproveita planta e PDF) ou o `Carregamento` passa a ser a volta.

## 7. Fases

| Fase | O quê | Fica pronto quando |
|---|---|---|
| F0 — Descoberta (com o Ricardo) | 5–10 dias reais: pedidos → voltas como as fazes à mão; zonas; armazém de partida; janelas; paletes empilháveis; quem aprova | Existem casos de teste reais |
| F1 — Portal do cliente | Perfil CLIENTE, criar e ver pedidos, estados; caixa de entrada no escritório. **Sem algoritmo** | Um cliente faz um pedido e a transportadora vê-o |
| F2 — Planeamento assistido | Pedidos do dia por zona; criar volta à mão com validação de ocupação ao vivo; confirmar → Carregamento + tarefa ao motorista | Planeias um dia inteiro na plataforma |
| F3 — Auto-planeamento | Agrupar por zona, montar voltas, encher veículos, alternativas | Em casos reais, igual ou melhor que o teu planeamento (km, nº de camiões, ocupação) |
| F4 — Fechar o ciclo | Estado "entregue" vindo da app do motorista; avisos ao cliente (email); histórico; ligação a Cobranças | Do pedido à cobrança sem papel |
| F5 — Escalar | Mais de uma transportadora; otimização avançada; janelas horárias e tempos de serviço | Só se houver procura |

## 8. Riscos

- **O algoritmo contra a realidade** (ordem de descarga, paletes não empilháveis, tamanhos mistos, reboque acoplado):
  mitiga-se com casos reais e comparando sempre com o que tu farias.
- **Moradas e paletes mal preenchidos pelos clientes:** autocomplete, validação e confirmação da transportadora.
- **Distâncias e geocodificação:** o OpenRouteService gratuito tem limites; guardar em cache.
- **Segurança e RGPD:** um perfil externo é uma superfície nova. Cada cliente só vê os seus pedidos (testar
  explicitamente), mantém-se o limite de tentativas de login, e há contactos e moradas pessoais a proteger.
- **Âmbito:** a tentação de fazer um marketplace. Manter mono-empresa até haver prova de valor.

## 9. Perguntas em aberto (para o Ricardo)

1. Isto é para a **tua** transportadora, ou queres uma plataforma para **várias** transportadoras?
2. Os clientes pedem **só entregas**, ou também recolhas (o que já tratamos como recolha/entrega)?
3. Quais são as **zonas** com que trabalhas hoje (por concelho, por rota habitual)? De onde saem os camiões?
4. O cliente escolhe o **dia exato** ou uma janela? A transportadora pode propor outro dia?
5. Paletes: só os tamanhos do catálogo? Peso e empilhamento contam?
6. Quem **aprova** o pedido: automático dentro de certas regras, ou sempre o escritório?
7. Quantos clientes e pedidos por dia, para dimensionar o algoritmo?
8. Aviso ao cliente: email chega, ou precisas de SMS / notificação na app?

## 10. Respostas do Ricardo (2026-11-30) e o que mudam

**Respostas**
1. Zonas: **Norte, Centro e Sul** (3 macro-zonas).
2. Data: o cliente indica uma **janela** (ex.: de 20 a 25 de janeiro), não um dia exato.
3. Aprovação: **sempre pelo escritório**.
4. Volume: sem limite definido; vê-se consoante as encomendas.

**Consequências para o desenho**

1. **Zonas.** `Zona` passa a ser uma tabela com 3 linhas, e cada morada é atribuída a uma por uma regra editável
   (por distrito/concelho, em Parâmetros). Dentro da zona, as paragens ordenam-se por proximidade.
2. **A janela muda o problema: o sistema escolhe o dia.** O pedido tem `janelaInicio` e `janelaFim` (obrigatórias)
   e um `diaPlaneado` preenchido pelo escritório ou pelo algoritmo. Política proposta: *uma volta sai quando está
   suficientemente cheia (X %) ou quando algum pedido chega ao último dia da sua janela*. Algoritmo:
   ordenar por fim de janela (os mais urgentes primeiro) → tentar encaixar numa volta já planeada da mesma zona
   cujo dia caia dentro da janela → se não houver, abrir volta nova → consolidar o máximo possível sem passar o
   último dia. Configurável: "encher ao máximo" contra "entregar cedo". É o que torna a ideia valiosa: a
   flexibilidade da janela é o que permite encher os camiões.
3. **Aprovação.** O pedido nasce `PENDENTE` e só entra no planeamento depois de `ACEITE` pelo escritório (que pode
   recusar ou pedir alteração). Não há regras de aprovação automática, o que simplifica a F1.
4. **Volume.** Sem limite definido: planear por zona + janela (subconjuntos pequenos), guardar geocodificação em
   cache, paginar listas. O planeamento assistido (F2) serve a qualquer escala; o automático (F3) valida-se com
   casos reais e mede-se quando houver volume.

**Impacto nas fases:** a F1 inclui a janela e os estados PENDENTE/ACEITE; a F3 inclui a escolha do dia dentro da janela.

**Ainda em aberto**
- a) Fronteiras: que distritos são Norte, Centro e Sul (Lisboa é Centro ou Sul?) e se uma volta pode atravessar zonas.
- b) Dias de trabalho: só dias úteis? Sábados? Há limites por dia?
- c) Ocupação mínima para um camião sair (ex.: 80 %) e se pode sair mais vazio quando um pedido chega ao último dia.
- d) De onde saem os camiões: uma única base?
- e) Os 3 a 5 casos reais (F0): pedidos, o que fizeste e o que correu mal.

## 11. Exemplo do Ricardo (2026-11-30) — caso real nº 1 e o ecrã central

**O exemplo.** Na semana seguinte: a Blowtec pede 5 paletes para Lisboa, a Tecfil mais 2 e a Plasgal 8, também para Lisboa.
Em vez de três camiões (ou um carro quase vazio por cada pedido), o sistema deve **juntar tudo numa só volta**:
5 + 2 + 8 = **15 paletes** num camião, no dia de saída certo. O objetivo é ir enchendo o carro para ser o mais
eficiente possível. Os camiões saem **sempre do mesmo sítio** (base única — responde à pergunta d).

**O ecrã central: o calendário de saídas.** Um calendário (vista semanal) onde cada dia mostra as **saídas
planeadas**: cada saída é um cartão com o camião, o destino, os clientes e uma barra de **% de ocupação** (calculada
com o motor de paletes). Ao lado, a lista de **pedidos por planear**. O escritório arrasta um pedido para uma saída
(ou o sistema sugere onde encaixa) e a barra enche. Para a Blowtec + Tecfil + Plasgal → Lisboa: um cartão a 15 paletes.

**Sugestão de consolidação (a funcionalidade que mais valor dá).** Ao entrar um pedido, o sistema diz:
"Há uma saída para Lisboa a 22/01 com 10 paletes e espaço para mais 8: encaixa este pedido?". Junta pedidos com o
mesmo destino/zona e janelas que se sobrepõem, e avisa quando uma saída está cheia ou quando um pedido está a chegar
ao último dia sem saída marcada.

**Para validar com o motor:** confirmar que 15 paletes (tipos reais do exemplo) cabem num camião ou camião + reboque,
e que a ordem de descarga em Lisboa é válida (entregas em ordem inversa de carga).

**Em aberto, a confirmar com o Ricardo:**
1. A janela de datas (ex.: 20–25 de janeiro) é o intervalo em que o cliente tem as paletes **prontas para sair**
   (recolha) ou o prazo para **chegar ao destino**?
2. O que se recolhe é no sítio de cada cliente (Blowtec, Tecfil, Plasgal) e a entrega é em Lisboa, ou o contrário?
   As zonas Norte/Centro/Sul referem-se à origem ou ao destino?

## 12. Simplificações decididas (2026-11-30) — voltas pré-feitas em vez de zonas

**Respostas**
1. A janela de datas é o **prazo para chegar ao destino** (janela de entrega).
2. As recolhas são nos clientes, mas ficam perto da base → **a origem é sempre a base** (carrega-se tudo na base).
3. As zonas Norte/Centro/Sul podem confundir. A ideia: a empresa escreve o nome dos clientes/moradas de destino e isso
   alimenta uma espécie de **volta pré-feita**.

**O que isto muda (para melhor)**

- **Desaparecem as zonas geográficas.** Passam a existir **voltas-modelo**: a empresa define "Volta Lisboa", "Volta Algarve",
  etc., com uma lista **ordenada** de destinos (nome + morada). Norte/Centro/Sul, se quiserem, são só uma etiqueta de agrupamento.
- **Origem única.** Tudo carrega na base e entrega-se em paragens ao longo da volta. Para o motor é o caso mais simples:
  só **entregas**, carregadas na base, descarregadas pela ordem da volta (a ordem de carga é a inversa). O camião volta vazio.
- **Encaixe automático por morada.** Um pedido traz o destino (morada). Se essa morada já está numa volta-modelo, o pedido
  entra nessa volta; se não está, fica "sem volta" e o escritório escolhe uma (e a morada passa a fazer parte dela:
  o sistema aprende).
- **Distinguir dois "clientes".** Quem **pede e paga** (ex.: Blowtec) e o **destino da entrega** (ex.: uma morada em Lisboa).

**Modelo de dados atualizado**
- `VoltaModelo` (nome, etiqueta opcional, dias de saída, camião habitual) e `VoltaModeloParagem` (ordem, nome do destino, morada, lat/lng).
- `PedidoTransporte`: cliente que pede, destino (ligado a uma paragem de volta-modelo ou "sem volta"), paletes por tipo,
  `janelaInicio`/`janelaFim` de **entrega**, estado PENDENTE → ACEITE → PLANEADO → EM ROTA → ENTREGUE.
- `Saida` (a viagem concreta de uma volta-modelo num dia): data, camião/reboque, e os pedidos que leva (com ordem de descarga).
  É a que alimenta o calendário e, depois de confirmada, gera o Carregamento (planta + PDF).

**Algoritmo simplificado.** Para cada volta-modelo: ordenar os pedidos por fim de janela; para cada pedido, tentar a próxima
saída (ou uma saída nova) cujo dia caia dentro da janela e onde o motor confirma que cabe; nova saída só quando nenhuma
serve. Sem geografia, sem distâncias: a ordem das paragens vem da volta-modelo.

**Ainda em aberto**
1. Cada volta-modelo tem **dias fixos de saída** (ex.: Lisboa às terças e quintas) ou sai quando está cheia?
2. A ordem das paragens na volta é **sempre a definida** pela empresa, ou o sistema pode reordenar?
3. Quais os camiões disponíveis por volta (a frota atual) e como se marcam indisponibilidades?
4. Um segundo caso real, de preferência difícil (pedido que não coube ou mudou de dia).

## 13. Desenho fechado (2026-11-30)

**Respostas finais:** (1) as voltas **não têm dias fixos**; (2) o **sistema pode reordenar** as paragens; (3) **não há camião habitual**:
escolhe-se por saída, a partir da frota configurada.

**Consequências**
- **Volta-modelo = grupo de destinos**, sem dias nem camião associados. A ordem guardada é só o ponto de partida.
- **A saída é criada à medida.** Cada `Saida` tem dia, camião (e reboque) e pedidos; o escritório cria-a ou aceita a sugestão.
- **Escolha do dia.** Uma saída no dia D só pode levar pedidos cuja janela de entrega contenha D. Para um grupo de pedidos,
  os dias possíveis são a interseção das janelas. Política por omissão: **o último dia possível** (espera por mais pedidos
  para encher) — mas pode sair antes se o camião já estiver cheio. Configurável: "encher ao máximo" contra "entregar cedo".
- **Escolha do camião.** O mais pequeno em que cabe tudo (camião, ou camião + reboque), entre os **disponíveis nesse dia**.
  Um veículo conta como ocupado se já tiver outra saída nesse dia (regra configurável) ou se estiver marcado
  indisponível (nova tabela `IndisponibilidadeVeiculo`: veículo, dia, motivo; avarias abertas e manutenções contam também).
- **Ordem das paragens (o sistema reordena).** Dois critérios, nesta ordem: (a) **caber** — a ordem de descarga é o inverso
  da carga, e o motor (`otimizarOrdem`) já sabe procurar a ordem que faz caber tudo; (b) **menos km** — vizinho mais
  próximo a partir da base, com as coordenadas de cada destino. As coordenadas vêm do autocomplete de moradas
  (`lib/distancia.ts`), que **precisa de uma chave OpenRouteService** (`ORS_API_KEY`). Sem chave, fica a ordem da volta-modelo
  e a otimização só por caber. Confirmar se a produção já tem a chave.

**Modelo de dados final (resumo)**
`VoltaModelo` → `VoltaModeloDestino` (nome, morada, lat/lng, ordem inicial) · `PedidoTransporte` (quem pede, destino,
paletes por tipo, `janelaInicio/Fim` de entrega, estado PENDENTE → ACEITE → PLANEADO → EM ROTA → ENTREGUE) ·
`Saida` (dia, veículo, reboque, estado) → `SaidaPedido` (pedido, ordem de descarga) · `IndisponibilidadeVeiculo`.
Saída confirmada → gera `Carregamento` (planta, PDF) e tarefa/rota para o motorista.

## 14. Primeira versão a construir (proposta) — só o lado do escritório

Ordem alterada: **o escritório primeiro, o portal do cliente depois.** Como todos os pedidos passam pelo escritório
(decisão do Ricardo), o maior ganho está no calendário e no encher camiões; o perfil de cliente é a parte de maior risco
(superfície nova de segurança) e pode vir depois, já com o fluxo provado.

**V1 — "Calendário de saídas" (branch `feat/saidas`, reversível, tabelas novas só aditivas):**
1. Voltas-modelo: criar/editar (nome + destinos com morada).
2. Pedidos: o escritório regista (quem pede, destino, paletes por tipo, janela de entrega). Destino encaixa numa volta
   por morada; "sem volta" fica numa lista para decidir.
3. Calendário semanal de saídas: cartões com camião, destinos e **barra de % de ocupação** (motor existente); lista de
   pedidos por planear; arrastar/atribuir; aviso de pedido a chegar ao último dia sem saída.
4. Sugestão: "este pedido encaixa na saída de 22/01 (espaço para mais 8 paletes)".
5. Confirmar saída → Carregamento com planta e PDF (reaproveita o que existe).
**Critério de pronto:** reproduz o exemplo da Blowtec + Tecfil + Plasgal → Lisboa (15 paletes numa saída), com testes do
encaixe por janela e da escolha de camião; tsc + vitest + build; teste do Ricardo com um caso real antes do V2.

**V2** — auto-planeamento (propor saídas sozinho); **V3** — portal do cliente (perfil CLIENTE); **V4** — estados vindos da
app do motorista, avisos por email e ligação a Cobranças.
