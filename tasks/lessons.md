# Lições aprendidas

Formato: [data] | o que correu mal | regra para evitar

- [2026-11-30] | Ao criar as tabelas do calendário de saídas (`PedidoTransporte` →
  `Cliente`, `PedidoTransporteLinha` → `TipoPalete`, `Saida` → `Veiculo`, todas
  `onDelete: Restrict`) o código que JÁ existia a fundir/apagar essas entidades
  (`/api/clientes/agrupar`, `/api/clientes/[nome]` DELETE, `/api/veiculos/[id]`,
  `/api/tipos-palete/[id]`) não conhecia as FKs novas e passaria a dar 500/erro
  de FK. Apanhado ANTES de publicar, por pesquisa (`grep` a `cliente.delete`,
  `veiculo.delete`…), e confirmado a testar os DELETE contra a BD real. | Mesma
  regra de 2026-08-04, agora com precedente: sempre que uma feature acrescenta
  uma FK real a uma tabela que já tem código a apagar/fundir linhas dela, fazer
  `grep` desse código ANTES de escrever a feature e corrigir (repontar no
  agrupar, contar no DELETE, mensagem 409). Testar cada DELETE contra a BD.
- [2026-11-30] | `prisma.$transaction(async (tx) => …)` com validação pesada
  (veículo, janelas, motor de paletes, ~15 consultas seguidas) rebentava com
  "Transaction already closed… timeout 5000 ms" → 500 em PATCH/confirmar. Só
  apareceu ao testar contra a Neon real (cada consulta custa ~100–400 ms de
  rede); `tsc`/vitest nunca o veriam. | Em transações interativas com várias
  consultas usar `{ maxWait: 10_000, timeout: 30_000 }` (helper `transacao()` em
  `lib/saidas-service.ts`), preferir `createMany` a um `create` por linha, e
  testar SEMPRE o fluxo completo contra a BD remota (não só unitário).
- [2026-11-30] | Depois de editar `NavLinks.tsx` com o `next dev` já a correr, a
  página das Saídas deu "Hydration failed" (o servidor desenhou "Cargas" onde o
  cliente tinha "Saídas"). Não era um bug do código: o servidor de
  desenvolvimento ficou com o módulo antigo em memória. | Perante um erro de
  hidratação logo a seguir a editar um componente partilhado (menu/layout),
  reiniciar o `next dev` e repetir ANTES de procurar a causa no código.
- [2026-11-30] | Em scripts `node -e "…"` dentro de bash, `$` e backticks dentro
  de aspas duplas são expandidos pelo shell (regex com `\$transaction` partiu,
  `` `caminho` `` foi executado como comando e apagou o texto). | Escrever
  qualquer script de edição não trivial para um ficheiro (Write) e correr
  `node ficheiro.js`; nunca passar regex/templates com `$` ou backticks por `-e`.
- [2026-11-30] | Na demo de venda (repo novo `frota-demo`), 5 deploys seguidos
  ficaram "Blocked" no Vercel Hobby: o autor dos commits tinha um email não
  ligado à conta GitHub (`ricardosilva2992@…` e depois `gocris78@…` também
  falharam no repo novo). Resolveu-se com o email privado do GitHub
  (`<id>+<utilizador>@users.noreply.github.com`) + um commit vazio. | Em repos
  novos ligados ao Vercel Hobby, definir logo `git config user.email` para o
  noreply da conta e confirmar o 1.º deploy "Ready" antes de continuar.
- [2026-11-30] | O sistema bloqueou um `git push` que levava para o GitHub um
  relatório com nomes de clientes e valores reais. | Dados reais de negócio ficam
  só locais (não comitar relatórios de análise); pedir autorização antes de
  publicar qualquer ficheiro com dados reais.

- [2026-12-05] | Eu tinha dado tons por LINHA de pedido (e uma tabela com todas as linhas) à
  planta de carga. O Ricardo mostrou a carga real: rodar uma palete na planta divide a
  linha (qtd 1), por isso um cliente com 10 paletes passa a ter 10 linhas — a lista ficava
  enorme e os tons variavam de palete para palete. | Qualquer vista que dependa de "linhas
  de pedido" tem de agregar por (cliente, tipo de palete): resumo curto por cliente, tons
  por tipo, tabela do PDF com totais; a lista completa fica escondida ("Editar linhas").
  Antes de desenhar uma vista nova sobre estas linhas, testar com 10 linhas de qtd 1.
- [2026-12-05] | Não havia como VER os PDFs gerados (sem pdftoppm; o visor do Edge em modo
  sem janela sai em branco), por isso só se conferia o texto. Resolveu-se com um
  visualizador de bolso: `pdfjs-dist@4` + `@napi-rs/canvas` numa pasta temporária (definir
  `globalThis.Path2D/DOMMatrix/ImageData` do canvas e `standardFontDataUrl` para
  `node_modules/pdfjs-dist/standard_fonts/`, senão o texto não aparece). Assim apanharam-se
  2 defeitos antigos do PDF (setas ◄ ► que o Helvetica não tem; "Ordem" a começar em 2). |
  Para validar um PDF novo, desenhá-lo em PNG e olhar; nunca dar um PDF por bom só pelo texto.

- [2026-12-05] | Planta de carga com buraco à frente (carga real AO-33-PJ, bolsa livre
  de 1380×900 junto à cabine, 6400 mm gastos). Causa: `empacotar` corria 2 algoritmos
  (faixas e MaxRects) e, em EMPATE no nº de paletes, ficava sempre com o das faixas,
  mesmo gastando mais comprimento; a palete que cabia na bolsa foi parar ao fundo. Só
  se percebeu reproduzindo a carga com os dados reais (só leitura) e vendo o mapa
  ASCII da arrumação. | Ao mexer no motor de arrumação: (1) reproduzir primeiro o caso
  do utilizador com os dados reais; (2) comparar motor ANTIGO e NOVO sobre TODAS as rotas
  e cargas reais (guardar o módulo antigo num ficheiro temporário e correr a mesma
  análise 2×; métricas: paletes colocadas, "cabe tudo?", comprimento gasto, área livre)
  — exigir 0 pioras antes de publicar; (3) o critério de escolha entre candidatos é:
  mais paletes > preferência por defeito > menos comprimento > ordem fixa.
- [2026-12-05] | A regra nova "1200×800 a 2 por fila por defeito" partiu o teste de
  estabilidade (acrescentar um cliente no fim não mexia nas paletes já arrumadas). Em
  vez de o apagar ou de abdicar da salvaguarda "nunca perder uma palete por
  preferência", li o teste, reproduzi o cenário (com o cliente C a carga aperta e o
  motor tem de passar de 2 para 3 por fila) e reescrevi-o em dois: a garantia
  append-only continua a valer quando o cliente novo cabe sem reorientar; quando aperta,
  nunca se perde uma palete mas as já colocadas podem reorientar-se. | Um teste de
  invariante que falha depois de uma mudança intencional não se apaga nem se
  "ajusta até passar": perceber a razão, decidir o que continua verdadeiro, escrever
  isso (um teste que ainda discrimina) e dizer ao utilizador o que mudou.
- [2026-12-05] | Escrevi um teste com premissa aritmética errada ("20 paletes
  1200×800 cabem numa caixa 7500×2480": precisam de 19,2 m² e a caixa tem 18,6 m²; o
  máximo é 18). Apanhado porque o teste falhava com o motor ANTIGO e com o NOVO. | Antes
  de escrever um teste de capacidade, fazer a conta da área/filas; e confirmar que o
  teste novo FALHA com o código antigo (troca temporária do ficheiro) — se falha nos dois,
  o erro é do teste.
- [2026-12-05] | O motor de paletes existe em 2 cópias (site e app Motorista) que têm de
  ficar idênticas. | Ao alterar `lib/calc/paletePacking.ts`: backup da cópia Android
  (`_backup_pre_<assunto>/`), copiar o ficheiro, `npm run build` na app Android e avisar
  que só o próximo APK traz o motor novo (até lá os avisos "sem espaço" da app e do site
  podem divergir).

- [2026-10-01] | Pedi uma auditoria completa (agente Explore) comparando a
  app Android com o site, depois das correções pontuais de hoje
  (calculadora, preço combustível, editor completo, ícone de portagens).
  Resultado: `app-motorista-android/src/lib/calc/cargaRota.ts` (motor que
  decide o aviso "sem espaço" mostrado ao motorista) estava CONGELADO numa
  versão antiga — faltavam a ordem inversa de empacotamento, a heurística
  de maior-área-primeiro, e sobretudo a lógica de ligação recolha→entrega
  que corrige 2 bugs reais já resolvidos no site (rotas RIC-Tec-A24,
  RIC-Percam: recolha ligada à entrega do mesmo cliente, paragem MISTA que
  é origem de uma linha mas também tem entrega local própria). Também
  faltava todo o modo "kg"/palete legado no editor de correção
  (`ParagemEditorModal.tsx`) — paragens anteriores a 2026-08-28 não
  conseguiam ser corrigidas no telemóvel sem forçar conversão para
  paletes. Sincronizei os dois ficheiros com a versão atual do site. |
  Depois de uma sessão de correções pontuais numa app "porte do site",
  vale sempre a pena pedir uma auditoria exaustiva de paridade no fim, em
  vez de só corrigir o que foi reportado — o motor de cálculo divergente
  não tinha sido reportado por ninguém (só um aviso "sem espaço"
  eventualmente errado, difícil de notar sem comparar lado a lado) e podia
  ter ficado por detetar indefinidamente.

- [2026-10-01] | `app-motorista-android/src/components/DespesasIcones.tsx`
  (porte do `components/DespesasIcones.tsx` do site) ficou desatualizado
  face ao original: só acendia o ícone de portagens quando havia
  `portagensExtra` (valor manual, raro) — faltava a condição por
  `zonaPortagem` (lookup automático, presente em quase todas as paragens)
  que o site já tinha. Resultado: o ícone de portagens praticamente nunca
  aparecia na app do telemóvel, dando a impressão de que "os ícones não
  aparecem" em geral. | Componentes "porte do site" na app Android (já vi
  isto acontecer com validações de meias-paletes também, lição de
  2026-09-29 acima) tendem a divergir silenciosamente do original quando o
  site evolui sem um porte correspondente na mesma sessão — ao corrigir
  algo no site que tenha equivalente na app Android, verificar sempre se o
  ficheiro espelho precisa da mesma correção, mesmo que ninguém tenha
  reportado lá ainda.

- [2026-09-29] | O modelo de dados de `nMeiasPaletes` (campo único) já tinha
  DUAS heurísticas divergentes no código para decidir a que sentido as
  meias pertenciam numa paragem MISTA: `cargaRota.ts::linhasCargaParagem`
  seguia `p.recolha` (sempre "recolhidas"), `perRoute.ts::
  contribuicoesDaParagem` assumia sempre "entrega" (0 hardcoded do lado
  recolha). Nenhuma das duas deixava o Ricardo escolher, e nenhuma das duas
  fora notada antes — só apareceu ao investigar a fundo o pedido de meias
  separadas por lado. Corrigido com um 2.º campo
  (`nMeiasPaletesCarregadas`), replicando o padrão já existente de
  `pesoAproximado`/`pesoAproximadoCarregado`. Um agente de revisão do plano
  (antes de implementar) apanhou 3 problemas bloqueantes que eu tinha
  deixado passar: (1) o campo novo tinha de ser `Float?` nullable, não
  `Float @default(0)` — com default, "paragem antiga" e "MISTA nova sem
  meias recolhidas" colapsavam ambas para `0`, fazendo o fallback
  reinterpretar dados NOVOS como antigos (bug ao contrário do que estava a
  corrigir); (2) esqueci-me de somar o campo novo em
  `perRoute.ts::calcularRota` (`totalPaletes`, linha 648) — só corrigi o
  cálculo análogo em `veiculos-service.ts`, no mesmo tipo de descuido; (3)
  esqueci o `superRefine` de `lib/validacao.ts` (só corrigi a validação
  client-side dos formulários) — o servidor continuava a rejeitar
  exatamente o caso que motivou a correção. | (1) Quando um campo novo
  "substitui" um valor que já existia e podia legitimamente ser `0`, usar
  sempre `Float?`/nullable — nunca `@default(0)` — e a heurística de
  fallback tem de comparar `== null`, não `<= 0`, senão "nunca preenchido"
  e "preenchido a zero" ficam indistinguíveis. (2) Antes de mexer num campo
  usado em vários motores de cálculo (espaço, rateio por cliente, métricas
  agregadas), fazer grep exaustivo a TODAS as ocorrências — a mesma
  informação (sentido das meias) pode já ter regras divergentes escritas
  por mim ou por outra sessão, sem nenhuma delas estar "certa" por
  omissão. (3) Depois de escrever um plano sozinho, vale a pena passá-lo
  por um segundo agente antes de implementar — apanhou bugs bloqueantes
  reais que a primeira leitura não viu, mesmo com investigação prévia
  extensa. (4) Ao adicionar um campo a um formulário de validação
  client+server, mudar as DUAS pontas na mesma sessão — corrigir só o
  cliente dá uma falsa sensação de resolvido até alguém bater no `POST`.
  Auditoria a dados reais antes de publicar (lição de 2026-09-02) também se
  aplicou aqui: 2 paragens MISTA antigas tinham `nMeiasPaletes>0` e foram
  migradas manualmente para preservar o rateio já faturado.

- [2026-09-28] | No modo "Descarga + Recolha" (MISTA), registar uma paragem
  **só com meias-paletes** (0 inteiras) ficava bloqueado — mesmo já tendo
  corrigido este caso para os modos simples (Descarga só / Recolha só) em
  2026-09-02. Causa: a validação do modo MISTA tinha uma regra à parte,
  esquecida na correção anterior — em `RegistoForm.tsx::validar()`, `if
  (f.tipoPaleteId && num(f.nPaletes) <= 0) e.nPaletes = "Indique o nº de
  paletes"` disparava sempre que se escolhia um tipo de palete e se deixava
  "Nº de paletes inteiras" a 0, ignorando que `nMeiasPaletes` estava
  preenchido; em `ParagemEditor.tsx::guardar()` não havia sequer validação a
  exigir o tipo de palete quando só havia meias, o que deixava passar no
  cliente e rebentava com um erro genérico do servidor ("Escolha o tipo de
  palete", `lib/validacao.ts`) sem indicar o campo. Depois desta 1ª correção
  o Ricardo continuou a ver o MESMO tipo de bloqueio numa paragem já
  existente ("Cada linha de palete carregada precisa de tipo e nº de
  paletes"): a "linha carregada" (`linhasCarregadas[0]`) tinha
  `tipoPaleteId: ""` e `nPaletes: "0"` (placeholder por preencher, valor
  vindo de dados antigos), e a deteção de "linha tocada" era
  `l.tipoPaleteId || l.nPaletes` — em JS a STRING `"0"` é truthy (só `""` é
  falsy), por isso uma linha visualmente vazia contava como "começada a
  preencher" e disparava o erro. Mesmo padrão em
  `RegistoForm.tsx::validar()` (`!l.tipoPaleteId && !l.nPaletes`). | (1) Ao
  corrigir uma regra de validação que existe em modos/variantes irmãs (aqui:
  Descarga só / Recolha só / MISTA), replicar a correção em TODAS as
  variantes na mesma alteração — não assumir que uma validação "óbvia" já
  está espelhada nos outros ramos só porque parecem semelhantes. (2) Quando
  um campo numérico é guardado como STRING no estado do formulário (ex.:
  `nPaletes: string` nas linhas de `linhasExtra`/`linhasCarregadas`), nunca
  testar "tem valor?" com `!campo` ou `campo ||` — `"0"` é truthy como
  string. Comparar sempre `Number(campo) > 0` (ou `campo !== ""` quando o
  que importa é só "foi escrito algo").

- [2026-09-16] | Ao migrar o projeto para a conta Vercel própria do Ricardo,
  `APP_ORIGINS_PERMITIDAS` (CORS de `proxy.ts` para a app Motorista) ficou
  vazia (`""`) no ambiente novo — assumi, sem confirmar, que o assistente de
  import da Vercel pré-preenchia os valores de `.env.example` junto com os
  nomes das 6 variáveis "detetadas"; só copia os nomes. Resultado:
  `process.env.APP_ORIGINS_PERMITIDAS ?? default` nunca caía no fallback,
  porque `""` não é `null`/`undefined` — só `??` trata isso como "falta".
  `origensPermitidas()` ficava `[]`, bloqueando TODAS as origens. Sintoma no
  telemóvel: "Failed to fetch" sem mais nenhuma pista; no browser funcionava
  na mesma (mesma origem, nunca passa por CORS) — só apareceu ao testar a
  app nativa a sério. Confirmado com `curl -X OPTIONS ... -H "Origin: ..."`
  direto ao servidor (sem depender do telemóvel): sem cabeçalhos CORS antes,
  `Access-Control-Allow-Origin` certo depois de preencher o valor a sério. |
  (1) Uma env var vazia e uma em falta NÃO são a mesma coisa para `??` — ao
  escrever `env ?? default`, se o valor puder legitimamente vir como string
  vazia (formulário/import que só cria o campo, não o valor), trocar por
  `env || default` ou validar explicitamente `env && env.length > 0`. (2) Ao
  migrar variáveis de ambiente entre contas, nunca assumir que uma
  ferramenta de import preenche VALORES a partir de `.env.example` — só
  detecta NOMES; confirmar sempre o valor real de cada uma antes de dar como
  certo. (3) Um bug de CORS nunca aparece testando no browser (mesma
  origem) — só testando a app nativa a sério, ou simulando com `curl -X
  OPTIONS` + cabeçalho `Origin`, que é mais rápido e não depende de
  telemóvel nenhum.

- [2026-09-16] | Mesma migração: o site novo (`rs-rota.vercel.app`) abria
  bem no browser mas dava "Failed to fetch" na app do telemóvel — causa
  DIFERENTE do CORS acima, apanhada primeiro: a Vercel tinha "Vercel
  Authentication" (Deployment Protection → Require Log In) LIGADA por
  defeito numa conta pessoal nova, exigindo sessão Vercel + acesso à equipa
  para qualquer visitante. Funcionava no browser só porque o Ricardo já
  tinha sessão Vercel aberta nesse separador — mascarava completamente o
  problema, teria bloqueado qualquer utilizador real do site (não só a
  app). | Ao criar um projeto novo numa conta Vercel (sobretudo pessoal/
  Hobby), verificar sempre Settings → Deployment Protection ANTES de dar o
  deploy como "pronto" — testar só no browser onde já se está autenticado
  não deteta esta proteção, porque o próprio teste está "por dentro" dela.

- [2026-09-15] | Guiei o Ricardo a mudar `connection_limit=1→3` na
  `DATABASE_URL` de produção (Vercel, sem CLI autenticado nesta máquina para
  fazer um ambiente de teste separado) diretamente via prints partilhados a
  cada passo. Apanhados 2 erros reais ANTES de guardar, só porque pedi print
  antes de cada "Save": (1) editou a variável errada — `DIRECT_URL` em vez de
  `DATABASE_URL`, tinha feito scroll e não reparou na mudança de "Key"; (2)
  colou a linha toda do `.env` (`DATABASE_URL="postgresql://...`, prefixo +
  aspas) em vez de só o valor entre aspas — teria ficado uma connection
  string inválida, partindo o site em todos os pedidos (ao contrário do
  `DIRECT_URL`, que só é usado em migrações). Depois de corrigido e feito
  redeploy, o Ricardo confirmou em produção: "acho que ficou melhor". | Ao
  guiar alguém a editar um valor sensível numa consola de terceiros (Vercel/
  Neon/etc.) que a IA não consegue ver diretamente, pedir sempre um print
  ANTES de cada clique em "Save"/"Guardar" — nunca assumir que a instrução
  foi seguida à letra só porque foi clara. Aqui os 2 erros eram invisíveis
  para quem os cometeu (a diferença entre `DATABASE_URL` e `DIRECT_URL` no
  topo do ecrã, ou o prefixo escondido no início de um campo de texto longo)
  e só a verificação visual, passo a passo, os apanhou antes de causarem
  dano.

- [2026-09-14] | O `xlsx` (`/api/importar`/`/api/exportar`) andava documentado
  há um mês como "risco aceite: prototype pollution/ReDoS sem fix" (auditoria
  2026-08-16, repetido em vários sítios do `todo.md`) — mas a troca para o
  build oficial do CDN da SheetJS, 0.20.3 (feita NESSE MESMO dia, commit
  `eb73407`), já resolvia os dois CVEs: CVE-2023-30533 (prototype pollution,
  corrigido em 0.19.3+) e CVE-2024-22363 (ReDoS, corrigido em 0.20.2+) — ambos
  antes da 0.20.3. Confirmado agora via as advisories oficiais da SheetJS e do
  GitHub. O aviso "sem fix"/"Patched versions: None" que scanners como o Snyk
  continuam a mostrar é sobre o pacote `xlsx` do REGISTO NPM (abandonado em
  0.18.5) — não sobre o build do CDN oficial (`cdn.sheetjs.com`) que este
  projeto usa; a própria equipa da SheetJS confirma que é um falso positivo do
  Snyk e recomenda ignorar o aviso nesse caso. | Uma dependência trocada para
  mitigar um CVE fica facilmente marcada como "risco aceite" para sempre sem
  se voltar a confirmar se a versão nova já contém mesmo a correção — ao
  reavaliar um risco de segurança antigo, verificar a advisory oficial da
  versão EXATA instalada (não só repetir a nota de quando foi escrito),
  sobretudo quando a fonte do pacote foge do registo padrão (aqui: CDN em vez
  de npm) e os scanners automáticos não sabem distinguir as duas.

- [2026-09-12] | O Ricardo reportou RIC-Percam ("numa volta com entrega e
  recolha, o sistema está a juntar tudo... a subir a média e a juntar as
  paletes"). Causa 1: a recolha do Tec-Percam (22 PL/3000kg) estava sem
  `faturarCliente` ("por atribuir"), embora fosse a mesma carga entregue a
  seguir no Tecfil — sem o campo, o motor assume (corretamente) que a carga
  fica a bordo até ao fim da rota, somando-se à entrega ainda pendente do
  Tecfil (22+22=44). Preenchido o campo, o número desceu para 22 — mas por
  uma razão ERRADA: `estadosDaRota` (`lib/calc/cargaRota.ts`) excluía a
  paragem MISTA inteira do "resto" assim que a sua recolha entrava numa
  linha, apagando também a sua entrega própria (lote sem nada a ver com a
  recolha). Só ficou visível a sério no diff contra as 31 rotas reais:
  RIC-Tec-A23 (Tec-A2 entrega 25 + recolhe 2 p/ Tecfil) dava
  `totalPaletes: 2` — as 25 tinham desaparecido, mascarado durante meses
  porque nenhuma rota real tinha entrega-própria ≠ recolha-da-linha na MESMA
  paragem grande o suficiente para dar pelo desvio (em RIC-Percam os dois
  valores eram ambos 22, escondendo o bug por coincidência numérica). |
  (1) Quando um valor "bate certo" só depois de mudar um dado (aqui:
  preencher `faturarCliente`), não parar aí — rastrear a lógica à mão para
  confirmar que bate certo pela razão CERTA, não por coincidência (aqui:
  22 recolhidos == 22 entregues escondia a entrega a ser apagada). (2) Ao
  excluir uma paragem "já contada numa linha" (`faturarCliente`), a exclusão
  tem de ser por PAPEL (é origem? exclui só as recolhidas; é destino? exclui
  só as entregues) — nunca a paragem inteira, mesmo depois de já se ter
  corrigido este exato padrão em `perRoute.ts::totalPaletes` (lição
  2026-09-08 abaixo) e não em `cargaRota.ts::estadosDaRota`, que partilha o
  mesmo tipo de dado e sofria do mesmo problema. Fix:
  `origensLinha`/`destinosLinha` como conjuntos separados em vez de um
  `numaLinha` só. Ver [[cargaRota.ts::alvoRecolha]].

- [2026-09-12] | Investigação de lentidão ("porque é que sempre que alteramos
  algum dado a app demora?") mostrou, com queries a sério contra a Neon de
  produção: 1ª query depois de estar inativa = 1.625ms (acordar o compute
  Neon + handshake), queries seguintes = ~300ms CADA, e — crucial —
  `Promise.all` de 4 queries deu o MESMO tempo (1.269ms) do que as mesmas 4
  a sério sequenciais (1.248ms). Causa: `DATABASE_URL` tem
  `connection_limit=1` (necessário para o pooler pgbouncer em modo
  transaction, ver entrada 2026-08-13 abaixo) — só pode correr 1 query de
  cada vez, por isso `Promise.all` no código não dá paralelismo NENHUM a
  nível da BD, mesmo escrito certo. `carregarContexto()` (4 queries) e
  `carregarBaseSnapshot()` (3 queries) buscavam as MESMAS `Parametros`/
  `Pneu` global/`TabelaConsumo` global cada uma por si — todas as páginas de
  rota chamam as duas, ~3 queries a dobrar por carregamento de página. Fix:
  `lib/dados-base.ts` — uma única função `carregarDadosBase()` cacheada com
  `unstable_cache` (tag `dados-base`, sem `revalidate` = cache indefinido até
  `revalidateTag`), reaproveitada pelas duas. Invalidada em `PUT
  /api/parametros` (único caminho de escrita das 4 tabelas) com
  `revalidateTag(TAG, { expire: 0 })` — sem janela "stale", porque esta app
  não pode mostrar valores desatualizados mesmo por 1 pedido (cálculo de
  custos/faturação). Verificado num `next start` a sério (não dá para testar
  `unstable_cache` com um script `tsx` solto — dá `Invariant: incrementalCache
  missing`, precisa do runtime do Next a correr) contra a rota de
  produção: 1ª chamada 2.523ms, chamadas seguintes 0-1ms (cache), dados
  byte-a-byte iguais; depois de `revalidateTag`, a chamada seguinte volta a
  ir à BD (1.176ms) e depois volta a cachear. | (1) `Promise.all` só dá
  paralelismo real se a BD por trás tiver ligações suficientes — com
  `connection_limit=1` é decoração, todas as queries ficam em fila na mesma
  ligação. (2) Antes de otimizar uma função que lê dados de configuração
  quase-imutáveis (só mudam por 1 rota de escrita conhecida), verificar se
  já não está a ser buscada 2× por sítios diferentes do código — aqui o
  cache resolveu as 2 coisas de uma vez (menos queries + reutilização entre
  pedidos). (3) Scripts `tsx` soltos não conseguem testar `unstable_cache`
  (falta o runtime do Next) — para verificar isto correu-se `next build` +
  `next start` a sério com uma rota de diagnóstico temporária (apagada no
  fim), nunca contra a BD de produção com escrita real (só leituras + 1
  `revalidateTag` de teste, sem mudar nenhum dado).

- [2026-09-12] | Auditoria de segurança/bugs pedida pelo Ricardo (`verifica a
  segurança e se existem bugs`) confirmou que as correções de 2026-08-16
  continuam intactas (HMAC constant-time, sem fallback de segredo em
  produção, bloqueio de PIN por força bruta, autorização por dono em
  `paragens/[id]`) e não encontrou vulnerabilidades novas nas 44 rotas API
  (ownership/IDOR, CORS por allowlist, PDFs sem path traversal, geocode sem
  SSRF, zero `$queryRaw`/`eval`/`dangerouslySetInnerHTML` fora de um script
  de migração local). Encontrou, sim, um BUG real de perda de dados:
  `POST /api/importar` faz `prisma.paragem.deleteMany({})` (apaga TODAS as
  paragens) antes de inserir as do ficheiro — só com um aviso de texto na UI,
  sem `confirm()` nem qualquer travão contra um clique enganado. Mesmo
  restrito a ESCRITORIO, é exatamente o tipo de acidente que preocupava o
  Ricardo (dados reais a serem inseridos ao mesmo tempo desta auditoria). |
  Qualquer ação que faça `deleteMany({})`/substituição total de uma tabela
  a partir de um upload de ficheiro merece SEMPRE uma confirmação explícita
  (`window.confirm` no mínimo) antes do pedido à API — um aviso de texto ao
  lado do botão não trava um clique automático/apressado. Fix aplicado:
  `window.confirm` em `ImportarCliente.tsx` antes do `fetch`. Não mexi no
  comportamento destrutivo da API em si (pode ser intencional para o fluxo
  de resync a partir do Excel mestre) — só a fricção do lado do cliente.

- [2026-09-12] | Pedido do Ricardo de auditoria de "peso" do projeto encontrou
  `app/escritorio/layout.tsx` a servir `public/logo-manager.png` (600×537px,
  604 KB) num `<img>` cru para um logo de 56px de altura, em todas as páginas
  do escritório — com um `// eslint-disable-next-line @next/next/no-img-element`
  a calar o aviso do linter em vez de aplicar a correção que o próprio aviso
  sugere. | Um `eslint-disable` num ficheiro de produção (não teste/script)
  vale a pena revisitar de vez em quando — nem sempre é "falso positivo
  aceite conscientemente", às vezes é só a correção mais chata a ter sido
  adiada. Fix: `next/image` em vez de `<img>` (deixa o Next/Vercel gerar
  WebP/AVIF no tamanho realmente exibido). Feito também em
  `app/login/page.tsx` (logo-icon.png, mesmo padrão, achado secundário).

- [2026-09-11] | Continuação da lição anterior (mesmo padrão, sítio
  diferente): depois de corrigir `totalPaletes`/ocupação para o
  reposicionamento Ges-thc, o Ricardo reparou pela FÍSICA ("repara, agora
  aumenta a média de consumo" — uma entrega devia aliviar peso, não
  aumentá-lo) que faltava aplicar a mesma correção a
  `pesosEmTransitoGenerico` (consumo/custo combustível — dinheiro real). Ao
  estender essa função com a mesma ideia (ligar recolha→entrega pelo próprio
  `cliente`, não só `faturarCliente`), 2 bugs reais, ambos só apanhados pelo
  diff `git stash` contra as 29 rotas reais (nunca pelos testes do cenário
  novo — teria passado ao lado dos dois sem essa disciplina): (a) o passo
  "junta a própria entrega" continuava a excluir origens já processadas
  filtrando por `p.faturarCliente?.trim()` — como a nova origem (ligada pelo
  próprio cliente) não tem `faturarCliente`, essa paragem era reprocessada e
  entrava DUPLICADA no array `linhas`, com um índice a mais na conta; (b) a
  condição usava `descarregado(p) === 0` sozinha como proxy de "é uma
  recolha pura" — mas uma ENTREGA NORMAL sem peso aproximado registado
  (`pesoAproximado` null, comum em dados reais) também dá `descarregado === 0`
  sem ser recolha nenhuma; em RIC-Plas-Sonae (2 entregas ao mesmo cliente, a
  2ª sem peso registado) isto ligava as duas como reposicionamento, dando
  peso em trânsito NEGATIVO à 2ª. | (1) Uma condição "exclui X se já
  processado" tem de usar o mesmo conjunto (`numaLinha`, não um proxy como
  `faturarCliente`) que o passo anterior usa para MARCAR X como processado —
  se o critério de entrada mudar (aqui: já não exige `faturarCliente`), o
  critério de saída tem de acompanhar, senão duplica. (2) Nunca usar "um
  valor numérico dá zero" como proxy de "isto é do tipo Y" quando existe um
  campo booleano explícito (`p.recolha`) para essa distinção — um valor
  zero/null é ambíguo (pode ser "não há nada" tanto para o tipo Y como para
  qualquer outro), o booleano não é. Ver [[cargaRota.ts::alvoRecolha]] e
  `perRoute.ts::totalPaletes` (fix irmão do mesmo dia) — ambos já usavam o
  campo estrutural certo (`entregues.length`/`p.recolha`), só
  `pesosEmTransitoGenerico` escorregou para o proxy numérico. Diff final:
  só RIC-Tec-A24 muda (consumo Ges-thc 35/41→24/35 L/100km, custo
  1221,04→1198,56€), as outras 28 rotas reais ficam iguais.

- [2026-09-11] | O Ricardo reportou (rota real RIC-Tec-A24): recolhe 22
  paletes em Ges-thc na Volta e entrega essas MESMAS 22 no fim, ao próprio
  Ges-thc (reposicionamento) — sem `faturarCliente` (esse campo só liga uma
  recolha à entrega de OUTRO cliente). A simulação de ocupação
  (`cargaRota.ts::estadosDaRota`) e `totalPaletes` (`perRoute.ts`) só sabiam
  ligar recolha→entrega via `faturarCliente`; sem ele, as 22 recolhidas e as
  22 entregues contavam-se as DUAS (44 fantasma) — banner de sobreocupação
  falso + "Paletes transportadas" a 66 em vez de 44. 1ª tentativa: ligar
  SEMPRE que uma recolha e uma entrega partilham `cliente`. Teve 2 bugs
  reais, só apanhados pelo diff `git stash` contra as 29 rotas reais (nunca
  pelos testes, que só cobriam o cenário novo): (a) o set "clientes com
  entrega" usado para o `faturarCliente` (`clientesComEntregaTotal`) é na
  verdade "todos os clientes da rota" (não só os com entrega) — uma recolha
  PURA sem entrega nenhuma na rota (ex. RIC-Blo-greenopinion, Blo-casimper
  recolhe 22, nunca entregue) excluía-se A SI PRÓPRIA, porque o seu próprio
  cliente está sempre nesse set "solto"; (b) uma paragem MISTA (descarrega E
  recolhe, ex. RIC-A2/Tecfence: entrega 6 + recolhe 4, lotes DIFERENTES) era
  puxada para a "linha" pelo lado da recolha e perdia a sua própria entrega
  da simulação de ocupação (nunca mais contada nem no "resto" nem na linha,
  que só transporta recolhidas). | (1) Ao decidir se um cliente "tem
  entrega" para fins de dedução, nunca reutilizar um set que só lista
  "clientes que aparecem na rota" — construir um set estrito (teve mesmo uma
  linha ENTREGA, não só uma paragem qualquer), senão uma recolha solta
  exclui-se a si própria. (2) Uma recolha só pode ligar-se pelo PRÓPRIO
  cliente (sem `faturarCliente`) quando é PURA — sem nenhuma entrega
  própria — nunca uma mista: a entrega de uma mista não tem nada a ver com a
  sua recolha, são lotes distintos por definição da funcionalidade "Descarga
  + Recolha" (ver 2026-09-02 abaixo). Fix idêntico e isolado em
  `cargaRota.ts::estadosDaRota` (`alvoRecolha`, só usa o próprio `cliente`
  quando `entregues.length === 0`) e `perRoute.ts::calcularRota`
  (`clientesComEntregaReal`, calculado à parte do set solto de sempre, +
  guarda `p.recolha && !temEntrega(p)`). Diff final: só a rota do Ricardo
  muda (66→44, banner desaparece), as outras 28 rotas reais ficam
  byte-a-byte iguais.

- [2026-09-10] | A planta de carga das Rotas arrumava as paletes pela ordem das
  paragens (1.ª entrega encostada à cabine, `y=0`). O Ricardo (com print):
  "as primeiras paletes da frente no camião são as últimas" — carrega-se ao
  CONTRÁRIO da descarga (quem sai primeiro entra por último, à mão nas portas),
  por isso a 1.ª entrega devia estar junto às portas e a última encostada à
  cabine. 1.ª tentativa: inverter a ordem só na geração da planta
  (`gerarPlantaCargaRota`/`PorTroco`), deixando `verificarEspacoCarga`
  intocado. Errado: o packing é sensível à ordem (lição 2026-08-30), por isso
  em 4 rotas reais (maravedis2, A2, maravedis, A22) a planta passava a colocar
  um nº de paletes diferente do que o aviso "cabem X de Y" reportava — a mesma
  inconsistência geometria-vs-contagens que a lição de 2026-09-08 tinha
  garantido estar a zero. | Quando `verificarEspacoCarga` e as plantas
  (`gerarPlantaCargaRota`, `gerarPlantaCargaPorTroco`) partilham o mesmo motor
  (`empacotarEstado`), qualquer mudança de ORDEM de arrumação tem de ir no
  ponto partilhado, nunca só num dos ramos — senão o desenho e o aviso
  divergem. Fix: `empacotarEstado` arruma sempre com `.reverse()` (ordem
  física de carga), usado pelos 3. Diff `git stash` contra as 30 rotas reais:
  26 byte-a-byte iguais; 4 mudam o nº do aviso (todas já em aviso vermelho,
  nenhuma entra/sai do aviso) — 3 ficam menos alarmistas (o packer encaixa
  mais nessa ordem: A22 51→39, maravedis2 16→12, A2 8→7), maravedis 1→2.
  `totalPaletes` e qualquer valor de dinheiro/rateio inalterados (esta função
  não toca em custos). Rótulos "◄ Frente (cabine)" / "Portas ►" no
  `CarregamentoFloorPlan` para o eixo deixar de ser ambíguo (vale também para
  as Cargas manuais).

- [2026-09-09] | O porte das 5 funcionalidades de paletes para a app Motorista
  Android (2026-09-08) copiou `pesoAproximado` do `RegistoForm.tsx` do site mas
  esqueceu o campo irmão `pesoAproximadoCarregado` ("peso recolhido") — a app
  Android ficou sem forma de registar o peso do que foi recolhido numa paragem
  Recolha/Mista. Regra: ao portar um formulário do site (`app/motorista/**`)
  para `app-motorista-android/src/`, comparar campo a campo os dois estados
  React (`estadoBase`/`f`) lado a lado, não só os que "parecem" o par
  visual — campos assimétricos por tipoParagem (um só aparece em Descarga,
  o outro só em Recolha/Mista) são fáceis de portar apenas um dos dois.

- [2026-09-08] | No mesmo dia em que `pesosAproximadosEmTransito`/`totalPesoAproximado`
  foram lançados (ver entrada anterior), o Ricardo reportou uma rota real
  (RIC-Percam) com um caso que nenhum teste cobria: uma paragem MISTA
  (`Tec-Percam`, descarrega 28.365 kg localmente E recolhe 3.000 kg para
  faturar a `Tecfil`, que tem entrega mais tarde na mesma rota). Dois bugs
  ligados, ambos por assumir que uma paragem com `faturarCliente` é sempre
  100% recolha (nunca mista): (1) `totalPaletes`/`totalPesoAproximado`/
  `totalPesoAproximadoCarregado` excluíam a paragem INTEIRA via
  `jaContadaNaEntrega` (índice), não só a parte recolhida — a entrega local de
  22 paletes/28.365 kg desaparecia dos totais junto com a recolha (22→44
  paletes reais viravam 22); (2) o mecanismo de "linha" `faturarCliente` em
  `pesosEmTransitoGenerico` juntava a paragem à linha e subtraía o seu
  descarregado LOCAL (28.365) da conta da linha (que só devia somar/subtrair o
  que é da própria recolha) — dava peso 0/negativo à linha, e o consumo saía
  como se fosse vazio (25 L/100km em vez de refletir a carga real). | (1)
  Qualquer exclusão "já contado noutro sítio" baseada em `faturarCliente` tem
  de ser ao nível da LINHA de palete (`sentido`), nunca ao nível da paragem
  inteira — uma paragem pode ser mista. Corrigido: `totalPaletes` agora exclui
  só as linhas `RECOLHA`; `totalPesoAproximado`/`Carregado` deixaram de
  precisar de exclusão nenhuma (são 2 totais SEPARADOS — o mesmo lote pode
  aparecer uma vez em cada, isso não é dobra). (2) Uma paragem só pode entrar
  na "linha" de `pesosEmTransitoGenerico` se o seu próprio `descarregado` for
  0 — senão fica de fora (cai no mecanismo 2, grupo normal) para não
  contaminar a linha com peso que não lhe pertence. Esta 2ª regra vive no
  núcleo genérico partilhado com o modo kg — mesmo sem nenhum teste kg a
  cobrir esta combinação exata (mista + faturarCliente), o bug já lá estava
  latente, só nunca tinha sido exercitado. Verificado com diff `git stash`
  contra as 31 rotas reais: 8 mudam (todas a corrigir valores escondidos a
  mais, nunca a menos — nenhuma regressão), 23 ficam iguais.

- [2026-09-08] | O fix acima (regra "só entra na linha se descarregado=0")
  resolveu o negativo/zero mas deixou a paragem MISTA cair no mecanismo 2
  (grupo normal), que soma TODO o descarregado do segmento como "já a bordo
  desde o início" — em RIC-Percam isso dava 31.365 kg (28.365 próprios +
  3.000 do Tecfil, que só é apanhado ALI, não vinha pré-carregado) a Tec-Percam,
  sobrestimado. O Ricardo apanhou pela lógica ("levo 28000kg para o cliente...
  depois é que carrego os 3000kg... não deveria juntar os pesos, mas
  colocá-los em sítios separados") sem eu ter sequer apontado o problema. |
  Uma paragem com `faturarCliente` (origem) nunca deve entrar no mecanismo 2
  também — não só na linha. Fix: `numaLinha` (o conjunto que o mecanismo 2
  ignora) passa a incluir a origem SEMPRE que tem um alvo válido (com ou sem
  qualificar para a linha) — e o destino correspondente também, mesmo que a
  linha não se tenha formado (todas as origens desqualificadas). Sem
  `resultado[i]`, cada uma cai isolada no próprio `pesoAproximadoTransportado`
  (o maior dos dois valores PRÓPRIOS, nunca misturado com o de outra paragem)
  — Percam passa a 28.365 (não 0, não 31.365), Tecfil a 3.000. Confirmado com
  a MESMA disciplina de diff `git stash`: só mais 1 rota mudou (RIC-Tec-eurored,
  que tinha 2 paragens antigas com o mesmo padrão — peso ligado a
  `faturarCliente` mas `recolha=false`/registado como descarregado — a
  contaminar o mesmo tipo de segmento numa escala menor). Regra geral: quando
  o utilizador reage a um fix dizendo "mas isto também não faz sentido", não
  assumir que é só desconforto com o número novo — verificar a física do
  cenário primeiro, muitas vezes tem razão.

- [2026-09-08] | O Ricardo pediu para dividir "Peso aproximado" em
  descarregado/carregado numa paragem MISTA — a 1ª ideia (só dividir o campo e
  voltar a juntar com máximo/soma, sem mais efeito nenhum) foi corretamente
  recusada por ele ("com estas duas opções se calhar nem vale a pena mexer") —
  dividir um valor só para o voltar a juntar não resolve nada. O pedido real,
  só descoberto ao perguntar, era mais fundo: quer que o peso carregado numa
  recolha alimente um "peso em trânsito" real ao longo da rota (o mesmo
  mecanismo que `pesosEmTransito` já faz para o modo kg desde 2026-08-22),
  para o consumo deixar de depender de um palpite fixo por paragem. Isto
  reverte parcialmente a decisão de 2026-08-28 ("peso aproximado passou a
  alimentar a tabela de consumos... campo explícito, opcional") — só o
  "opcional/campo único" fica revisto, o "explícito, pedido conscientemente"
  mantém-se. | Quando um pedido de UI simples ("dois campos lado a lado")
  parece resolver-se com uma escolha arbitrária (máximo? soma?) sem nenhum
  efeito a jusante, isso é sinal de que falta perguntar o "para quê" — o valor
  real estava no efeito a jusante (peso em trânsito), não no formulário.
  Implementação: generalizar o algoritmo existente (`pesosEmTransito` →
  `pesosEmTransitoGenerico` parametrizado por carregado/descarregado) em vez
  de duplicá-lo para o novo par de campos — ver `pesosAproximadosEmTransito`
  em `lib/calc/perRoute.ts`. Verificado com diff `git stash` contra as 31
  rotas reais: 9 mudam de consumo/custo combustível (todas por precisão maior,
  usando dados já recolhidos — nenhuma regressão), 22 ficam byte-a-byte iguais.

- [2026-09-08] | O arrasto de paletes na planta de carga (shipped 2026-09-07)
  reordenava por `pedidoId` — mas `PedidoPalete.quantidade` pode ser > 1 (uma
  "linha de pedido" representa um lote de paletes físicas iguais, não 1 só).
  Arrastar o quadrado de 1 palete movia as `quantidade` juntas para a nova
  posição — o Ricardo queria mover só a que agarrou. Só apanhado quando ele
  testou e perguntou. | Sempre que um elemento visual (1 quadrado na planta)
  representa uma unidade dentro de um agregado com quantidade (`PedidoPalete`),
  qualquer interação "individual" (arrastar, sobretudo) tem de operar na
  unidade, não no agregado — separar num registo de quantidade 1 primeiro (já
  existia esse padrão para o ↻ de rotação, `dividir` com `quantidade:1`) antes
  de aplicar a ação, e só reaproveitar o agregado diretamente quando já só
  tem 1 unidade.

- [2026-09-08] | O plano de agosto para a sincronização offline da app
  Motorista especificava `@capacitor-community/sqlite`. Ao chegar à hora de
  implementar, a fila real nunca passa de uma dúzia de paragens pendentes e
  a cache é um blob só — SQL não traz nada, só um plugin nativo pesado + um
  web-shim (`jeep-sqlite`) só para eu conseguir testar no browser sem
  telemóvel. | Um plano antigo nomear uma tecnologia específica não obriga a
  segui-la ao pé da letra meses depois — perguntar antes de implementar se a
  escala real ainda justifica a escolha (aqui: `@capacitor/preferences` +
  JSON, mesmo padrão já usado para o token de sessão, resolveu tudo com uma
  dependência a menos).

- [2026-09-08] | O `tasks/todo.md` listava só 5 funcionalidades "por portar"
  para a app Android Motorista (28/08–02/09). Ao ler o código real
  (`app-motorista-android/src/screens/Registar.tsx`), o gap era maior: o
  modelo de dados de paletes ainda era o pré-catálogo
  (`tipoVeiculo="PALETE_120X80/100"` + `kgCarregados`/`kgDescarregados`),
  mais antigo do que qualquer um dos 5 itens — as 4 features de paletes
  dependiam todas dessa base primeiro. O endpoint dedicado
  `GET /api/motorista/dados-registo` (só a app Android usa, o site resolve
  tudo server-side) também estava parado, sem `tiposPalete`/dimensões de
  caixa. | Quando um checklist em `todo.md` diz "porte pendente" para um
  projeto irmão sem git (app Android/Capacitor com bundle próprio), ler o
  código do projeto irmão antes de planear — o checklist regista o que foi
  pedido, não necessariamente todo o drift acumulado desde a última
  sincronização.

- [2026-09-08] | Depois do fix da escala (ver entrada abaixo), o arrasto de
  paletes ainda "só selecionava os nomes" — o `onPointerDown` no `<rect>`
  nunca chamava `e.preventDefault()`, pelo que o browser entrava em modo de
  seleção de texto (realçava os `<span>` dos nomes dos clientes) durante o
  movimento do rato, em vez de só disparar o arrasto custom. | Em qualquer
  handler `onPointerDown` que inicia um drag manual (sem `draggable`
  nativo), chamar sempre `e.preventDefault()` logo no início — e, se houver
  texto visível por cima (labels, foreignObject), reforçar com
  `user-select: none` no contentor enquanto o arrasto estiver ativo.

- [2026-09-08] | O arrasto de paletes na planta de carga (`CarregamentoFloorPlan.tsx`,
  shipped 2026-09-07) não seguia o rato — o Ricardo reportou "o rato vai
  deslizando e a palete não se mexe". Causa: `style={{ transform:
  translate(dxpx, dypx) }}` num `<g>` dentro de um `<svg viewBox="0 0
  <comprimentoMm> <larguraMm>">` — o CSS `transform` em elementos SVG
  interpreta `px` como unidades locais do viewBox (mm), não px reais do
  ecrã. Como o camião tem milhares de mm mas só ocupa umas centenas de px no
  ecrã, o delta real do rato produzia um deslocamento visual minúsculo. |
  Ao animar/arrastar um elemento SVG filho de um `<svg>` com `viewBox`
  diferente do tamanho renderizado, nunca meter o delta de `clientX/clientY`
  diretamente num `transform: translate(...px)` — converter primeiro para
  unidades do viewBox via `svg.getScreenCTM()` (escala = `1/ctm.a`,
  `1/ctm.d`) no início do arrasto.

- [2026-09-07] | Ao adicionar `TabelaConsumo.veiculoId` (consumo por veículo,
  commit db89000) só se atualizou `carregarBaseSnapshot` e o seed para
  filtrar `where: { veiculoId: null }` — ficaram 3 sítios a ler/escrever a
  tabela SEM filtro: `lib/contexto.ts` (`ctx.tabelaConsumo` juntava global +
  todos os veículos → colunas L/100km/Comb./Custo erradas nas rotas),
  `app/api/parametros/route.ts` (`deleteMany({})` apagava as tabelas de
  todos os veículos ao Guardar Parâmetros) e `app/escritorio/parametros/
  page.tsx`. | Ao dar a uma tabela "global" uma coluna opcional de FK
  (`veiculoId?`), fazer `grep -rn "<model>\.(findMany|deleteMany|createMany)"`
  e rever TODAS as ocorrências — o padrão dos pneus (`veiculoId: null` para o
  template global) já existia no projeto e era o modelo a seguir em todas
  elas, não só nas óbvias.
- [2026-09-05] | `components/DespesasIcones.tsx` (ícones 🌙🍽️⏱️🛣️ junto ao
  cliente, em `HistoricoMotorista.tsx`/`rotas/[idRota]/page.tsx`) só acendia
  o 🛣️ com `portagensExtra > 0` (valor manual) — uma paragem com
  `zonaPortagem` preenchida (lookup automático na tabela de Parâmetros, via
  `valorPortagem()`) mas sem extra manual não mostrava símbolo nenhum,
  apesar de ter dados de portagem reais. O Ricardo reparou porque tinha
  paragens só com zona. | Duas fontes de custo do mesmo tipo (aqui:
  portagem por zona vs. portagem manual) — um indicador visual que só olha
  para uma delas vai parecer "não gravou" quando na verdade só usaram a
  outra fonte. Ao adicionar um ícone/aviso para "há dados de X", verificar
  TODOS os campos que alimentam X, não só o mais recente/óbvio.
- [2026-09-05] | `components/ParagemEditor.tsx` (escritório corrige uma
  paragem já registada) não preenchia `cliente: "Vazio"` automaticamente ao
  mudar `tipoVeiculo` para VAZIO — só `RegistoForm.tsx` (registo do
  motorista) tinha essa lógica. Resultado: `cliente` (obrigatório no schema)
  ficava vazio e a gravação falhava, obrigando a escritório a escrever
  "Vazio" à mão. | `RegistoForm.tsx` e `ParagemEditor.tsx` duplicam várias
  regras de UI sobre o mesmo `ParagemInput`/`Paragem` (aqui: o que VAZIO
  limpa/preenche) sem partilhar código — ao mudar uma regra num, verificar
  se o outro precisa do mesmo ajuste. Candidato a extrair um helper puro
  partilhado (`aplicarTipoVeiculo(prev, v)`) se voltar a divergir.
- [2026-09-05] | Mesmo depois de corrigir o bug da data de inspeção (ver
  lição abaixo), o Ricardo bateu no MESMO padrão com outro campo: pôs
  "Vida útil (anos) = 0" ao criar um Ligeiro e só viu "Dados inválidos.",
  sem saber qual campo. A API já devolvia `detalhes: parsed.error.flatten()`
  desde sempre — só nunca era mostrado na UI, só `data.erro` (a mensagem
  genérica). | Sempre que uma API zod devolve `detalhes`/`fieldErrors` num
  400, mostrar essa informação na UI (mapeada para o label do campo, ver
  `lib/veiculo-form.ts::formatarErrosVeiculo`) em vez de só `data.erro` —
  qualquer formulário com vários campos obrigatórios vai eventualmente ter
  este problema, não é específico de veículos.
- [2026-09-05] | "A data de inspeção não fica guardada" (Ricardo) não era um
  bug na data em si — era `lib/validacao.ts::veiculoSchema` a exigir
  `capacidadeCamiao`/paletes `> 0` para TODOS os veículos. Ao tentar registar
  um ligeiro (carrinha) e zerar campos de capacidade irrelevantes para ele, o
  `PATCH`/`POST` inteiro falhava a validação (400) e nada gravava, incluindo a
  data — mas o sintoma reportado só falava da data porque foi o último campo
  mexido antes de gravar. | Quando um formulário com vários campos "não grava
  X", suspeitar primeiro de uma validação a rejeitar o payload INTEIRO por
  causa de outro campo, antes de investigar a lógica específica de X — o erro
  de rede (400 silencioso se a UI não mostrar `data.erro` de forma óbvia) mata
  qualquer campo do mesmo submit, não só o que a pessoa notou.
- [2026-09-05] | Ao adicionar consumo (L/100km) por veículo (antes só havia
  uma tabela global `TabelaConsumo`), a tentação óbvia era enfiar `veiculoId`
  dentro de `ContextoCalculo`/`ParagemInput` e resolver a tabela certa em
  tempo de cálculo — mas tudo o que já é específico de um veículo
  (custo/km, capacidades, caixa) segue um padrão diferente no motor: é
  resolvido UMA VEZ em `calcularSnapshot`/`snapshot-service.ts` e congelado em
  `Paragem.snapshot`, com `efetivos()` (`perStop.ts`) a fazer merge
  `{...defaults-do-ctx, ...snapshot}`. Segui esse padrão para o consumo
  (`ParagemSnapshot.tabelaConsumo?`, opcional — snapshots antigos sem a chave
  caem no fallback global do ctx) e ganhei de graça o suporte em orçamentos
  (`devis/estimar` já chama `snapshotParaRegisto`) sem tocar em
  `lib/calc/orcamento.ts`. | Antes de fazer uma propriedade nova "viajar" por
  `ContextoCalculo`/`veiculoId`, verificar se já existe o mesmo tipo de dado
  por-veículo resolvido via `calcularSnapshot`/`snapshot-service.ts` — nesse
  caso é quase sempre mais barato (e mais consistente com o resto do motor)
  seguir esse caminho em vez de inventar um novo.

- [2026-09-04] | Depois de corrigir `verificarEspacoCarga` (recolha entregue
  mais tarde contava a dobra na ocupação — lição abaixo), o Ricardo suspeitou
  que `totalPaletes`/`totalPesoAproximado` (cartões "Paletes transportadas"/
  "Peso aproximado") tinham o MESMO tipo de bug — e tinha razão: eram somados
  ingenuamente por todas as paragens, sem excluir a recolha quando o
  `faturarCliente` também tinha entrega na mesma rota (ex. RIC-A22: 77→52
  depois de corrigido). | Um bug de "conta a dobra por causa de
  recolha+entrega do mesmo lote" raramente vive só num sítio — `cargaRota.ts`
  (ocupação), `perRoute.ts::totalPaletes` (totais) e, ia a caminho, o próprio
  rateio (`coefReal`, que soma a recolha E a entrega ao mesmo cliente) são
  todos candidatos ao mesmo problema, porque todos iteram "todas as paragens"
  sem saber que duas delas são o mesmo lote físico. Regra: sempre que se conserta
  um destes, verificar os outros dois com o mesmo padrão de dados reais
  (`faturarCliente` a apontar para um cliente que também tem `cliente` igual
  nessa rota) antes de assumir que só havia um sítio para corrigir. Ver
  `Paragem.faturarCliente`/[[backhaul-registo-motorista]] (memória) para o
  fluxo de registo que gera este padrão.

- [2026-09-04] | `verificarEspacoCarga` (aviso de sobreocupação) assumia que
  cada "entregues"/"recolhidas" de uma paragem era independente das outras —
  correto quando a carga vem sempre pré-carregada no início do segmento
  (ida normal) ou fica a bordo até ao fim dele (recolha de reposicionamento).
  O Ricardo descreveu um caso onde isso é falso: paletes recolhidas na Ida
  (ex. em 2 clientes) só são entregues mais tarde, na Volta, na MESMA rota,
  sem trajeto VAZIO a separar. Testado empiricamente (script descartável) com
  o cenário exato: o motor dava 30 paletes no pico (devia ser 16) — contava a
  recolha (fica a bordo até ao fim) E a entrega final (assumida a bordo desde
  o início do segmento, mesmo antes de ter sido recolhida) ao mesmo tempo. Um
  "separador Volta" novo NÃO chegava para resolver isto (testado: mesmo
  cortando à força um segmento ali, o erro persistia dentro da própria
  volta) — a causa é mais funda do que a fronteira Ida/Volta. | A app já tinha
  o mecanismo certo para este problema, só que só para o peso:
  `pesosEmTransito` (`lib/calc/perRoute.ts`) liga uma recolha à sua entrega
  via `faturarCliente`/`cliente`, ao longo de toda a rota, sem olhar a
  segmentos. Apliquei a mesma ideia a `verificarEspacoCarga`
  (`lib/calc/cargaRota.ts`): uma recolha com `faturarCliente` para um cliente
  que também tem entrega nesta rota fica a bordo desde a recolha até essa
  entrega, atravessando VAZIOs/Ida-Volta — sem tocar no "resto" (comportamento
  de sempre quando não há `faturarCliente`). Diff contra as 28 rotas reais:
  **zero diferenças** (as rotas reais com backhaul são todas por peso, não por
  paletes — o código antigo nunca passava por ali). Regra: antes de inventar
  um marcador/separador novo para um problema de "carga que atravessa a
  rota", verificar se já existe um mecanismo de ligação recolha→entrega
  (`faturarCliente`) a reaproveitar — evita duplicar lógica e um separador que
  não resolveria a causa raiz.

- [2026-09-02] | O Ricardo converteu **todas** as rotas de kg → paletes (botão
  "Converter para paletes" no `ParagemEditor`). Resultado: 21 das 25 rotas com o
  rateio partido — cada cliente a receber uma fatia igual (1/n) em vez de
  proporcional às paletes. Causa: `PATCH /api/paragens` só recongela o
  `snapshot` **quando o veículo muda**; converter para paletes não muda o
  veículo, por isso os 98 snapshots (congelados em 2026-07-09, antes de os
  campos `caixaComprimentoMm`/`fatorOcupacaoPalete` existirem) continuaram sem a
  caixa de carga. `capacidadePaleteDimensoes` sem caixa → 0 →
  `coeficienteCarga` = 0 → `somaCoef` = 0 → cai no ramo de emergência
  "reparte igualmente". Não apanhado por `tsc`/testes — só a correr
  `carregarRotas({})` sobre os dados reais e a verificar `coeficienteCarga`
  paragem a paragem. | A caixa de carga e o `fatorOcupacaoPalete` são **factos
  físicos do veículo, não custos** — não devem depender de estar no snapshot.
  `paragemToInput` (`lib/rotas-service.ts`) passa a preencher esses 5 campos a
  partir do `p.veiculo` atual sempre que faltam no snapshot congelado (mesmo
  princípio da lição de 2026-08-22 para `capacidadePaleteA/B`: fallback no
  motor, não um script de migração). Auto-corrige os 98 registos sem tocar em
  dados. Regra geral: sempre que um campo do snapshot passa a alimentar um
  cálculo novo, verificar se os snapshots antigos o têm — e se não for um
  custo, preencher no `paragemToInput` a partir da entidade viva.

- [2026-09-02] | A decisão de 2026-08-28 ("meia-palete cabe sempre em cima de
  outra, nunca ocupa base própria, nunca entra no aviso de espaço") assumia que
  há sempre bases suficientes por baixo. O Ricardo pediu para registar uma
  paragem **só com meia palete** (0 inteiras) — impossível (`nPaletes > 0` era
  obrigatório) — e confirmou que uma meia solta ocupa chão, 2 por lugar. |
  Reversão parcial registada, não apagada: `linhasCargaParagem`
  (`lib/calc/cargaRota.ts`) passa a contar `ceil(max(0, meias − Σ bases) / 2)`
  lugares de chão; a validação aceita paletes **ou** meias. O rateio ficou
  intocado (as meias já contavam `0,5` cada no coeficiente). Ao aplicar a regra
  nova aos dados reais apareceu **RIC-Plas-Sonae / Plas-Sonae com
  `nMeiasPaletes = 50`** — provavelmente um engano de registo, mas a regra nova
  fá-lo contar como 25 lugares e a rota volta a assinalar falta de espaço.
  Lição: ao mudar como um campo entra no cálculo, correr sempre a regra nova
  sobre TODOS os valores reais desse campo — um outlier (50 meias) muda o
  resultado de uma rota e só se vê a fazer o diff, não nos testes.

- [2026-08-30] | Ao planear uma alteração ao motor de cálculo (rateio por
  segmento Ida/Volta) escrevi que seria um "no-op" para as rotas atuais,
  baseado em que **nenhum teste** (`perRoute.test.ts`) tinha entregas/recolhas
  marcadas `tipoViagem="Volta"` — só paragens VAZIO. O diff contra a BD real
  mostrou **10 das 28 rotas reais** com entregas/recolhas "Volta" (backhauls
  p/ Tecfil) que mudavam de rateio, algumas muito (RIC-Percam: 162→692 €). |
  As fixtures de teste NÃO são amostra representativa de produção, sobretudo
  para campos "de fluxo" que o motorista preenche (tipoViagem, recolha,
  faturarCliente). Antes de afirmar "não afeta nada" / "é retro-compatível",
  correr o cálculo novo vs o antigo sobre **todos os registos reais**
  (`carregarRotas({})` + `git stash` + diff), não só os testes. (Esta feature
  acabou revertida a pedido do Ricardo — mas o diff foi o que evitou a
  surpresa.)

- [2026-08-30] | O motor de empacotamento da planta de carga arrumava só por
  "prateleiras" (filas ao longo da largura, cursor único no comprimento). O
  Ricardo mostrou o carreg. real #9: 11 paletes 1300×1100 num camião 7500×2480
  cabem (faixa de 6 "ao través" 1300mm + faixa de 5 "ao comprido" 1100mm =
  2400≤2480), mas o motor só metia 10 — o modelo de cursor único não exprime
  duas faixas a avançarem a ritmos diferentes. Ao trocar para MaxRects
  (empacotamento 2D verdadeiro) o #9 passou a 11, MAS o #7 (38× 1200×800)
  REGREDIU de 38 para 36: a heurística gulosa do MaxRects quebra a grelha
  uniforme, enquanto as prateleiras (com o fallback de abrir uma fila rasa no
  fim) já a resolviam na perfeição. | Ao substituir um algoritmo heurístico
  central, NUNCA assumir que o novo domina o antigo em todos os casos —
  heurísticas de bin-packing 2D trocam de "melhor" conforme a instância. A
  solução robusta foi `empacotar` correr OS DOIS (prateleiras + MaxRects) e
  devolver o que coloca mais paletes (empate → prateleiras, mais regular e
  estável): "nunca pior do que antes" por construção. Validado com diff
  antes/depois de TODOS os carregamentos reais (#5–#9), não só o caso novo —
  foi o único sítio onde a regressão do #7 apareceu (nem `tsc` nem os testes a
  apanhariam sem o diff contra dados reais).

- [2026-08-30] | A 1ª versão da rotação de paletes na planta de carga
  (`PedidoPalete.orientacao`, commit `13e40ea`) implementou "Ao través"/"Ao
  comprido" como restrição **rígida** em `orientacoesQueCabem` (filtrava a
  orientação não-escolhida). O Ricardo forçou "Ao través" a 10 paletes 1300×1100
  reais (carreg. #9, caixa 7500×2480): como `2×1300 > 2480`, o motor metia 1 por
  fila e deixava 4 sem espaço — quando `1300 + 1100 (rodada) = 2400` cabe na
  largura. Só apanhado quando ele testou com dados reais, não pelos testes (que
  só verificavam "todas rotacionadas"). | Uma preferência de orientação/layout
  imposta pelo utilizador deve ser **preferência com fallback**, nunca uma
  exclusão rígida no passo que decide o que cabe: manter as 2 orientações
  candidatas e só usar a preferência na ordenação (qual tentar primeiro) + numa
  regra de "reservar profundidade da fila para encostar a palete seguinte
  rodada" quando a orientação preferida sozinha não mete 2 lado a lado. Testar
  sempre um caso onde a orientação forçada é geometricamente pior do que a
  automática, não só o caso feliz.

- [2026-08-30] | No upgrade Next.js 14→16, `npx @next/codemod@canary` (a
  ferramenta oficial da Vercel) resolveu-se a si própria para
  `16.4.0-canary.11` — uma versão mais recente/canary do que o `16.3.3`
  (estável) que instalou no projeto. Aplicou 2 transforms de uma feature
  que só existe nessa versão canary, não na 16.3.3 real: `lib/session.ts`
  ganhou um cast para `UnsafeUnwrappedCookies`/`UnsafeUnwrappedHeaders`
  (tipo que não existe no `next/headers` da 16.3.3 — erro de compilação
  imediato), e 30 páginas ganharam `export const instant = false` (opção
  "Cache Components", também inexistente na 16.3.3 — erro de tipos nos
  `.next/types` gerados). Só se detetou porque `tsc --noEmit` correu logo
  a seguir a cada lote de alterações, antes de continuar. | Depois de
  correr um codemod de upgrade (desta ou de outra ferramenta), correr
  sempre `tsc --noEmit` **imediatamente**, antes de aplicar o codemod
  seguinte ou de considerar o lote "aplicado" — a ferramenta pode estar
  numa versão diferente (mais nova) do pacote-alvo real instalado, e
  aplicar transforms para funcionalidades que esse pacote ainda não tem.
  Nunca confiar cegamente no "0 errors" que o próprio codemod reporta —
  isso só significa que o *parsing/transform* não falhou, não que o
  código resultante compila contra a versão instalada.
- [2026-08-30] | O mesmo upgrade só ficou a compilar depois de descobrir que
  o atalho "unsafe" acima nem sequer era válido — a solução correta
  (`cookies()`/`headers()` verdadeiramente assíncronos) tocou ~60
  call-sites de `getSessao()`/`getSessaoInfo()`/`getMotoristaId()`/
  `exigirPerfil()` espalhados por rotas API e páginas. Como todos já
  estavam dentro de funções `async` (convenção já seguida no projeto),
  bastou um script (`grep -rl` + `String.replace` com lookbehind
  `(?<!await )` para ser idempotente) a prefixar cada chamada com
  `await` — 1 função não-async (`app/page.tsx`) foi o único caso a
  corrigir à mão. | Uma alteração de assinatura numa função central
  chamada de dezenas de sítios (aqui: tornar `getSessao()` assíncrona)
  não obriga a editar ficheiro a ficheiro se o padrão de chamada for
  uniforme — um script de substituição com lookbehind negativo (evita
  duplicar `await` em chamadas já corrigidas) trata o grosso em segundos,
  com `tsc` a apanhar os poucos casos que precisam de atenção manual.
- [2026-08-30] | Bug real encontrado ao testar o upgrade (não causado por
  ele): em `app/login/page.tsx`, o `finally` da função `entrar()` repunha
  `aLigar=false` logo a seguir a `router.push(destino)`, sem esperar a
  navegação terminar — o botão ficava clicável de novo enquanto o
  dashboard ainda estava a carregar. Um 2º clique disparava um 2º
  carregamento completo do dashboard em simultâneo (~8 queries cada), e
  dois a competir pela única ligação à BD (`connection_limit=1`,
  serverless) esgotavam-na (P2024), obrigando a recarregar a página à
  mão para conseguir entrar — só reproduzido a testar localmente com BD
  real, nunca em `vitest`. | Um botão que dispara `router.push()` para uma
  página cara (várias queries) só deve voltar a ficar clicável nos
  caminhos de erro — no caminho de sucesso, deixar o estado "a carregar"
  até o componente desmontar com a troca de página. Resolver isto em
  paralelo a otimizar o destino (menos queries) é mais frágil do que
  simplesmente impedir o duplo-clique na origem.

- [2026-08-28] | Ao adicionar a atribuição manual de km de um troço VAZIO
  (`rateioManual`), a forma óbvia de encaixar no rateio existente seria só
  subtrair o valor manual do `custoTotalRota` antes do loop de coeficientes
  e somá-lo depois — mas isso deixava `quota` (campo usado para o mostrar
  na UI) a mentir: continuava a refletir só a fatia proporcional
  (`coefReal/denom`), não a fração REAL do custo total que o cliente
  passava a pagar depois de somar a parte manual. | Sempre que um valor
  "quota"/"%" é mostrado ao lado de um total que pode ter componentes
  manuais + proporcionais, recalcular a quota NO FIM a partir do resultado
  final (`quota = custoAtribuido / custoTotalRota`), nunca a partir da
  fórmula proporcional isolada — garante Σquota=1 sempre, e é
  matematicamente idêntico ao valor antigo quando não há override nenhum
  (confirmado: os 161 testes, incl. os 46 já existentes sobre rateio, não
  mudaram de resultado). Verificado também contra a rota real
  `RIC-Blowtec`: atribuir 100% de um vazio de 69 km a um cliente moveu
  138,28€→149,06€ / 31,61€→20,82€ sem alterar o custoTotalRota (169,88€).

- [2026-08-28] | Ao implementar `nMeiasPaletes` encontrei um bug lateral em
  `totalPaletes` (`lib/calc/perRoute.ts`, métrica agregada da rota): a
  condição só somava `nPaletes` quando `p.volume` ou `tipoVeiculo` literal
  antigo `PALETE_120X80/100` — não cobria o estilo novo por dimensão
  (`paleteComprimentoMm`/`LarguraMm`), introduzido no commit `e27ce00` no
  mesmo dia, onde `p.volume` fica `false`/vestigial de propósito. Rotas 100%
  "estilo novo" mostravam `totalPaletes: 0`, errado — nenhum teste cobria
  isto. Também faltavam `tipoPaleteId`/`paleteComprimentoMm`/`paleteLarguraMm`/
  `pesoAproximado` em `linhaDevisSchema` (`lib/validacao.ts`) — o Zod
  descartava-os silenciosamente ao GUARDAR um orçamento (só estavam no schema
  de ESTIMAR, `estimarDevisSchema`), perdendo o registo desses campos na BD
  sem erro nenhum. | Sempre que um campo/condição passa a ter 2 (ou mais)
  "estilos" válidos (aqui: legado vs. dimensão), fazer uma busca por TODOS os
  outros sítios que já verificavam o estilo antigo isoladamente (`grep` pelo
  campo/condição no repo todo) — não basta atualizar o motor de cálculo
  principal, métricas agregadas e schemas de escrita secundários (ex.:
  guardar vs. estimar um orçamento) ficam facilmente esquecidos e falham em
  silêncio (sem exceção, sem teste a apanhar, só dados a menos).

- [2026-08-28] | Paletes passaram a ser o único modo de rateio (capacidade por
  dimensão em vez de nº fixo por tipo, catálogo `TipoPalete` de 8 tamanhos) e o
  peso aproximado passou a alimentar a tabela de consumos — isto **reverte
  parcialmente** a decisão de 2026-07-17 abaixo ("o peso nem devia entrar no
  registo deste tipo de carga"). Não é uma contradição: em 07-17 o peso era uma
  *sugestão automática* (nº × peso médio) sem o utilizador saber que alimentava
  o consumo — agora é um campo explícito, opcional, pedido conscientemente pelo
  Ricardo para ter uma ideia real do consumo do veículo. Ambas as decisões
  ficam registadas para não se perder o porquê de nenhuma. | Quando uma decisão
  anterior é revertida, não apagar a lição antiga nem fingir que nunca existiu
  — acrescentar uma nova entrada a explicar o que mudou e porquê (aqui: de
  "sugestão automática implícita" para "campo explícito opcional").
- [2026-08-28] | Ao substituir a capacidade de paletes por uma fórmula de área
  (`floor(caixaLargura/paleteLargura) × floor(caixaComprimento/paleteComprimento)`,
  testando as 2 orientações), testei-a à mão contra os 4 pares reais de
  produção (AO-33-PJ/08-SC-33 × paletes 1200×800/1200×1000, somando veículo +
  reboque habitual). 3 em 4 bateram exatamente com os `capacidadePaleteA/B`
  atuais (38/30/36) — mas 08-SC-33 + palete 1200×1000 deu 28 pela fórmula
  contra 24 configurado (+17%), sugerindo que o Frenauf (reboque deste
  veículo) tem alguma perda física real (estrutura, acesso) que a área pura
  não capta. | Nunca confiar cegamente numa fórmula geométrica nova só porque
  bate certo na maioria dos casos — testá-la contra TODOS os casos reais
  disponíveis antes de a considerar validada, e prever uma via de correção
  manual (aqui: `Veiculo.fatorOcupacaoPalete`, default 1) para quando a
  geometria e a realidade física discordam. Ação pendente do Ricardo: decidir
  se ajusta o fator do 08-SC-33 (~0,86 reproduziria os 24 atuais).

- [2026-08-27] | "Application error: a server-side exception has occurred" sempre
  que o Ricardo entrava no escritório (login OK, crash logo a seguir, a
  carregar `/escritorio/dashboard`). Causa: a página do dashboard chamava
  `carregarDashboard()` e `carregarPoupancaEspanha()` em paralelo, e CADA UMA
  chamava internamente `carregarBase()` (7 queries Prisma) — o dashboard
  disparava a mesma carga pesada (paragens + contexto + snapshot) DUAS VEZES,
  mais a `contarVencidos()` do layout, ~15 queries concorrentes. Com
  `DATABASE_URL` em `connection_limit=1` (obrigatório em serverless/Neon
  pooled, ver entrada de 2026-08-12 abaixo), todas essas queries têm de se
  enfileirar por UMA única ligação — o total ultrapassava os 10s do timeout
  do pool e rebentava com `PrismaClientKnownRequestError P2024`, não
  apanhado por try/catch nenhum → crash da Server Component. Só apanhado a
  correr `next build && next start` local ligado à BD de produção (`npm run
  dev` não reproduz bem problemas de connection pool) e a ler os logs do
  servidor — o browser só mostra o "digest", nunca a causa. | Sempre que uma
  página faz `Promise.all` de duas funções de serviço que podem partilhar a
  mesma base de dados cara, verificar se não estão a duplicar o fetch —
  carregar a base UMA vez (`carregarBase()`, agora exportada) e passá-la
  explicitamente às funções (`carregarDashboard(base)`,
  `carregarPoupancaEspanha(base)`) em vez de cada uma ir buscar a sua
  própria cópia. Para depurar "server-side exception" em produção sem acesso
  aos logs do Vercel: `next build && next start` local com o `DATABASE_URL`
  de produção reproduz o mesmo `connection_limit=1` e mostra o stack trace
  completo no terminal.

- [2026-08-22] | Ao analisar a rota real `RIC-Francisco Lince Blowtec`
  (pedido do Ricardo) encontrei `coeficienteCarga: NaN` em 3 paragens de
  paletes — e isso propagava-se ao rateio da rota **inteira**: como
  `somaCoef` ficava `NaN`, a guarda contra divisão por zero
  (`somaCoef > 0 ? ... : clientes.length`) caía sempre no ramo de
  emergência, e os 8 clientes desta rota pagavam todos 12,5% cada,
  ignorando peso/paletes reais (ex.: Blo-sega, 15 paletes, devia pagar
  32,25% e só pagava 12,5%; Blowtec, coeficiente 0,03, devia pagar 1,9% e
  pagava 12,5% às custas dos outros). Causa: `Paragem.snapshot` destas 3
  paragens foi congelado em 2026-07-06 — **antes** de `capacidadePaleteA/B`
  sequer existirem no sistema (só chegou a 14/07, ver entrada de
  2026-07-14 abaixo) — por isso o snapshot não tinha esses campos, e
  `efetivos()` devolvia o snapshot congelado tal e qual, sem preencher os
  campos em falta: `nPaletes / undefined` = `NaN`. | Sempre que se
  acrescenta um campo novo a `ParagemSnapshot` (histórico congelado por
  paragem), lembrar que snapshots antigos, gravados antes desse campo
  existir, **nunca o vão ter** — não é hipotético, aconteceu na prática 5
  semanas depois. `efetivos()` (`lib/calc/perStop.ts`) passou a fazer
  sempre `{ ...defaultsDoContextoAtual, ...snapshotCongelado }` em vez de
  devolver o snapshot isolado — os valores congelados continuam a
  prevalecer onde existirem (histórico estável, inalterado), só os campos
  em falta é que caem no contexto atual. Verificado: só esta 1 rota tinha
  impacto real (paragens de paletes com snapshot incompleto); outras 44
  paragens tinham o mesmo snapshot incompleto mas, por serem de peso (não
  paletes), nunca tocavam nos campos em falta — ficaram protegidas pela
  mesma correção, sem precisar de nenhum backfill de dados.

- [2026-08-22] | `pesosEmTransito()` (peso em trânsito) agrupava só por
  `tipoVeiculo+dia`, com dois efeitos indesejados encontrados ao analisar
  a rota real `RIC-Tec-eurored` (2 dias, sem `VAZIO` entre eles): (1)
  `VAZIO` era só excluído do grupo em que caía, não separava o que estava
  antes/depois — duas entregas reais no mesmo dia/direção, com um `VAZIO`
  a meio (camião esvaziou), ficavam incorretamente somadas no mesmo
  cálculo de peso; (2) uma recolha feita num dia (ex.: Tec-junqueira, 40kg
  faturados à Tecfil) só entregue no dia seguinte, já noutra direção
  (Volta), ficava com o peso subestimado num troço e sobrestimado noutro,
  porque o corte por dia/direção nunca sabe que o material continua a ser
  da mesma remessa. Tentei corrigir (2) juntando dias/direções
  consecutivas sem `VAZIO` entre elas — **não funciona**: infla paragens
  de um dia com entregas de outro dia que nada têm a ver (testado à mão:
  o peso da 1ª paragem do dia 1 subia de 13215kg certos para 18001kg
  errados). | Tornar `VAZIO` uma fronteira real (corta o grupo em
  segmentos, já não é só excluído) resolve (1) sem qualquer efeito
  colateral. Para (2), a chave estava em usar um sinal que o sistema já
  trata como verdade para a faturação — `Paragem.faturarCliente` — para
  ligar a(s) recolha(s) à entrega correspondente numa "linha" à parte,
  calculada ao longo de **toda a rota** (ignora dia/direção), começando
  sempre vazia (0 kg, só o que for apanhado dentro da própria linha).
  Nunca tentar "resolver" isto achatando `Paragem.data` para a mesma data
  em toda a rota — a data também alimenta o prazo de pagamento (90 dias,
  Cobranças) e os relatórios por dia, e desalinhar isso para contornar um
  problema de estimativa de combustível troca um problema pequeno por um
  maior. Verificado com números reais (não só os testes): a linha
  Tec-junqueira→Tec-Viveres-ferry→Tec-masterferro→Tec-A2→Tecfil passou a
  dar 0/40/1840/2772/3772 kg (fisicamente correto), e o resto da rota
  ficou praticamente inalterado (diferença de 0,05 € no total, dentro do
  mesmo escalão de consumo).

- [2026-08-22] | `capacidadePaleteA`/`B` (ocupação de paletes) só tinham UM
  valor por veículo, calibrado a pensar em camião+reboque — ao contrário
  do peso, que já distingue `capacidadeCamiao` vs `capacidadeReboque`
  consoante o Tipo Veículo escolhido. Um motorista a ir só de camião (sem
  reboque) carregado de paletes tinha a ocupação sistematicamente
  subestimada (18 paletes num camião sozinho, a 100% da capacidade real,
  calculava 18/38≈47%). Só foi apanhado porque o Ricardo deu um exemplo
  concreto ("fui só com o camião... 18 e 14 pl") e se perguntou se a
  percentagem batia certo — não havia teste nenhum a cobrir esta
  combinação porque `PALETE_120X80`/`PALETE_120X100` eram valores do
  próprio `tipoVeiculo`, sem forma de o cruzar com "tem ou não reboque". |
  Sempre que um par capacidade-A/capacidade-B (ou equivalente) for
  introduzido para um tipo de carga alternativo (paletes, volume, etc.),
  perguntar explicitamente se essa capacidade muda consoante outra
  dimensão já existente no modelo (aqui: se leva reboque) — não assumir
  que um único número chega só porque "funcionou até agora". A correção
  ficou mais simples por já existir o precedente exato a copiar
  (`capacidadeCamiao`/`capacidadeReboque`): tornar o novo atributo
  ortogonal ao existente (`Paragem.volume`+`tipoPalete`, em vez de
  `tipoVeiculo=PALETE_*` a substituir o tipo de veículo real) em vez de
  inventar mais um valor de enum, e migrar dados antigos com um fallback
  de compatibilidade no motor (não só um script) para o deploy do código
  e o backfill poderem correr em qualquer ordem sem janela de cálculo
  errado. Verificado com snapshot antes/depois via `carregarRota()` nas 7
  rotas reais afetadas — zero diferenças, antes de sequer tocar em dados
  de produção com o `updateMany`.

- [2026-08-16] | Auditoria de segurança pedida pelo Ricardo (a pensar em vender a
  app a mais empresas) encontrou 4 falhas reais, todas corrigidas no mesmo
  commit: (1) `PATCH /api/paragens/:id` só validava **de quem** era a
  paragem, não **que campos** podiam ser alterados — um motorista
  autenticado conseguia mudar `pago`/`receitaPaga`/`faturarCliente` por API
  direta, campos que a UI só esconde do motorista por cosmética
  (`ParagemEditor.tsx`/`PagoToggle.tsx`); (2) `/api/auth/login` sem limite de
  tentativas, com PINs de 4 dígitos (10 000 combinações) brute-forçáveis;
  (3) `lib/auth.ts` comparava a assinatura HMAC com `!==` (não constant-time)
  e caía silenciosamente no segredo de dev (público no GitHub) se
  `AUTH_SECRET` faltasse em produção; (4) `next@14.2.15` tinha o CVE-2025-29927
  (bypass de autorização em middleware) por corrigir. | Sempre que um campo só
  é escondido na UI por perfil (não por regra de negócio genuína), assumir
  que a API tem de repetir essa restrição — a UI nunca é a fronteira de
  autorização. Em qualquer login por PIN/password curto, bloqueio de conta
  por tentativas falhadas é não-negociável, não "boa prática opcional".
  **Trade-off aceite conscientemente**: o bloqueio de conta é por `codigo`
  (5 falhas → 15 min), não por IP — como o escritório é uma conta única de
  `codigo` fixo ("ESCRITORIO"), alguém que saiba isso pode manter essa conta
  perpetuamente bloqueada só a errar o PIN de propósito a cada 15 min (nega
  acesso ao dono, não expõe dados). Fora de âmbito nesta ronda, por
  precisarem de teste dedicado antes de ir para produção: upgrade major do
  Next.js (14→16, corrige as restantes CVEs mas exige React 19 + testar
  Server Actions) e troca do pacote `xlsx` (prototype pollution/ReDoS sem
  fix, usado em `/api/importar` — só o escritório o usa hoje, mas o risco
  cresce se houver mais admins de mais empresas).

- [2026-08-13] | `DATABASE_URL` em produção (Vercel) apontava desde sempre para a
  ligação **direta** da Neon (hostname sem `-pooler`), nunca para a "Pooled
  connection". Sintoma real reportado pelo Ricardo: erro 500 ao registar uma
  paragem pela app Motorista — e ao tentar de novo, a paragem **já estava
  gravada** (a escrita chegou a completar-se na BD, mas a função serverless da
  Vercel não conseguiu devolver a resposta a tempo/de forma fiável). Não
  reproduzido por `tsc`/testes/build — só visível em produção, sob a
  ligação direta, que esgota/atrasa em serverless porque cada invocação da
  Vercel abre a sua própria ligação à Neon. | Em qualquer stack
  Next.js/Prisma + Vercel (serverless) + Neon, `DATABASE_URL` (runtime) TEM de
  ser a connection string com **pooling** (pgbouncer, hostname `-pooler`,
  com `pgbouncer=true&connection_limit=1`); a ligação direta só deve ser usada
  em `directUrl` no `datasource` do `schema.prisma`, exclusiva para
  `prisma db push`/`migrate` (DDL não passa de forma fiável pelo pooler em
  modo transaction). Validado com 3 pedidos reais seguidos contra a produção
  (todos 201) depois da troca — dados de teste apagados a seguir.

- [2026-08-12] | 2ª vez que um cabeçalho com nome+separadores+"Sair" numa
  única linha (`flex justify-between`, sem quebra) corta o botão Sair em
  ecrãs estreitos — a 1ª foi o menu do escritório (corrigido com
  hambúrguer), agora o do motorista a 320px (só 3 separadores + nome já
  chegava para cortar). Desta vez apanhado ANTES de o Ricardo reportar,
  testando a 320/360px com Playwright antes de dar a feature como
  pronta. | Sempre que um cabeçalho `max-w-md`/mobile-first ganha mais um
  separador (nav link, botão), testar a 320px explicitamente — é a
  largura mínima realista (não assumir que "cabe" só porque cabe no
  ecrã de desenvolvimento). Layout de 2 linhas (identidade+ação numa,
  navegação na outra) resolve de forma duradoura, sem precisar de
  hambúrguer para só 3-4 itens.

- [2026-08-12] | Ao gerar o keystore novo do projeto `app-motorista-android`
  (`keytool -genkeypair`), (1) um `-dname` com campos vazios
  (`L=,, S=,,`) rebenta com `IOException: empty AVA in RDN`; (2) o
  formato PKCS12 (default do keytool moderno) não aceita `storePassword`
  diferente de `keyPassword` — ignora silenciosamente o `-keypass` e usa
  sempre o `-storepass` para os dois, com um aviso fácil de perder no
  meio do output. | No `-dname`, omitir por completo os campos que não
  se querem preencher (não deixar `X=,`); gerar sempre UMA password só e
  usá-la para `storePassword` e `keyPassword` em `keystore.properties`,
  não duas diferentes.
- [2026-08-12] | Testar uma app Vite (`app-motorista-android`) contra a
  API real em `npm run dev` (porta 5173) batia direto num 403 de CORS —
  a allowlist da API (`APP_ORIGINS_PERMITIDAS`) cobre as origens do
  Capacitor empacotado (`capacitor://localhost`, etc.), não
  `http://localhost:5173` (porta incluída no `Origin`). | Configurar um
  proxy no `vite.config.ts` (`server.proxy: { '/api': { target: '<API
  real>', changeOrigin: true } }`) e chamar sempre caminhos relativos
  (`/api/...`) em dev — o browser deixa de ver um pedido cross-origin, o
  Vite é que reencaminha server-side. Em produção (`.env.production`
  com `VITE_API_BASE` absoluto) a app fala direto com a API, já dentro
  da allowlist real.
- [2026-08-12] | O template atual do `npm create vite -- --template
  react-ts` vem com TypeScript 6 e a flag `erasableSyntaxOnly` ativa —
  rejeita sintaxe só-TypeScript que não é "apagável" 1:1 para JS, como
  parameter properties (`constructor(public status: number)`), mesmo
  sendo válida em todos os `tsconfig` anteriores. | Em projetos Vite
  novos, evitar parameter properties nos construtores — declarar o campo
  à parte (`status: number;` + `this.status = status` no construtor).
- [2026-08-12] | Sem `chromium-cli` nem Playwright com browsers próprios
  instalados, testar a UI de uma app nova (login, formulário, submissão
  real) parecia exigir uma instalação pesada. | O Chrome/Edge do próprio
  Windows já servem: `npm install -D playwright` (só a lib, sem baixar
  browsers) e `chromium.launch({ executablePath: "C:/Program
  Files/Google/Chrome/Application/chrome.exe" })` — controla o Chrome
  já instalado, sem download nenhum. Combinado com injetar a sessão
  diretamente no `localStorage` (mesma chave que o
  `@capacitor/preferences` usa no browser: `CapacitorStorage.<chave>`),
  dá para testar ecrãs autenticados sem saber o PIN real.

- [2026-08-12] | A diagnosticar um 403 da API da TollGuru, o 1º pedido direto
  (fora da app) teve sucesso; pedidos seguintes passaram todos a dar 403.
  Concluí (errado) que era o `User-Agent` do fetch do Node — troquei o UA
  num 2º pedido, voltou a dar 403, "confirmei" a teoria com só 2 pontos de
  dados, sem controlar a variável tempo. Só ao fazer mais um pedido limpo é
  que a TollGuru devolveu a mensagem real: `"exceeded daily quota of 15
  transactions"` — plano trial (email pessoal) esgotado pelos meus próprios
  testes em sequência. | Ao diagnosticar erros intermitentes de uma API
  externa (sobretudo em contas trial/gratuitas), verificar sempre quota/rate
  limit ANTES de mudar variáveis e "confirmar" teorias — 2 pedidos em
  minutos não isolam nada se a causa real for o número de pedidos em si.
  Ler a mensagem de erro completa do corpo da resposta (não só o código
  HTTP) antes de teorizar — a TollGuru já dizia a causa exata na 1ª vez que
  o corpo da resposta foi mesmo lido.
- [2026-08-12] | `lib/portagens.ts` (`calcularPortagem`) já tinha sido
  desenhada em 2026-06-11 para nunca bloquear o orçamento se a TollGuru
  falhar (chave em falta/expirada, erro de rede, HTTP não-200 — tudo
  devolve `{km:null, tollEur:null, erro}` e `estimar/route.ts` usa isso só
  como aviso, nunca como bloqueio). Isto pagou-se sozinho quando o Ricardo
  pediu para garantir que a app sobrevive ao fim do trial gratuito (14
  dias, sem orçamento para plano pago) — a resposta foi "já está garantido,
  zero alterações". | Ao integrar uma API paga/com quota como accessório
  (não essencial), desenhar a resiliência ANTES de a chave existir sequer
  (fallback sempre testável sem a chave) poupa exatamente este tipo de
  pergunta depois — a integração deve poder ser desligada a qualquer
  momento (quota esgotada, trial a expirar, conta cancelada) sem tocar em
  código nenhum.

- [2026-08-11] | `lib/portagens.ts` (integração TollGuru, escrita em 2026-06-11
  sem chave disponível para testar) enviava o tipo de veículo como campo solto
  `vehicleType` no corpo do pedido. O Ricardo partilhou o schema OpenAPI oficial
  (`toll-api-openapi-schema.json`) antes de configurar a chave na Vercel — o
  schema real do endpoint `origin-destination-waypoints` (truck) exige
  `vehicle: { type }` **aninhado**, e o corpo tem `additionalProperties:
  false`. Sem isto ter sido apanhado agora, a chave ficaria configurada e a
  app pareceria "a funcionar" (200 OK, sem erro), mas calculava portagens
  para o veículo por defeito (carro), não para o camião real — um bug
  silencioso, só visível comparando valores manualmente. | Ao escrever
  integração contra uma API externa sem chave/sandbox disponível para testar
  de verdade, documentar isso explicitamente (aqui devia ter ficado um aviso
  "nunca testado contra a API real") e, assim que uma chave ou schema oficial
  aparecer, validar campo a campo ANTES de dar a integração como pronta — não
  basta o código compilar e "parecer razoável" com base em memória da API.

- [2026-08-11] | A app tinha login por PIN desde o início (2026-06), mas
  nunca ganhou forma de o **mudar** depois de criado — só `POST
  /api/motoristas` definia um PIN, na criação. Resultado: confirmado por
  leitura direta da BD que, meses depois, o escritório e o único motorista
  ainda usavam os PINs por defeito (1234/0000) em produção, sem ninguém dar
  por isso porque nada na app avisava. | Qualquer credencial com valor por
  defeito conhecido (PIN, password inicial, chave de API de exemplo) precisa
  de um caminho explícito para ser trocada, não só um caminho para ser
  criada — decidir isso no momento em que o login é implementado, não depois
  de alguém perguntar "isto já está seguro?". Testado o fluxo todo (alterar
  → login com o novo → repor o original → login de novo) por `curl` com uma
  cookie de sessão forjada por HMAC (mesmo `AUTH_SECRET` do `.env`) contra o
  servidor local — permite validar mutações reais em produção (mesma BD)
  sem depender do PIN real, desde que se restaure o valor original a seguir.

- [2026-08-11] | `Pneu` tem `veiculoId` opcional (`null` = template global
  em Parâmetros; preenchido = pertence a um veículo, editado em Veículos).
  `app/escritorio/parametros/page.tsx` fazia `prisma.pneu.findMany({
  orderBy... })` **sem** `where: { veiculoId: null }` — carregava os pneus
  de TODOS os veículos e mostrava-os juntos com o template, parecendo
  "duplicados" (cada eixo com 2+ valores, um por camião). Pior: como
  `PUT /api/parametros` grava sempre com `veiculoId: null` o que estiver
  no array enviado, gravar a partir desta página com a lista poluída
  visível escrevia os valores dos veículos para dentro do template global
  (nunca apagava os originais por veículo, só ia acumulando cópias no
  template) — encontrado porque o template tinha exatamente `nVeiculo1 +
  nVeiculo2 - interseção` linhas, a assinatura clássica de uma UNION
  acidental. | Sempre que um modelo tem uma FK opcional a servir de
  "âmbito" (global vs por-dono), toda a query de listagem **tem de
  filtrar esse âmbito explicitamente** — nunca confiar que "não há
  veículos a mais no ecrã" só porque a UI não mostra uma coluna de
  dono. Convém também um teste/smoke-check simples (contagem de linhas
  por `veiculoId`) sempre que o utilizador reportar "demasiadas linhas
  repetidas" numa tabela editável ligada a uma FK opcional.

- [2026-08-11] | A app Android "RsRota — Administração" (`capacitor.config.json`,
  `server.url`) abre diretamente em `/escritorio`, um caminho sem `page.tsx`
  próprio (só existem sub-páginas: `/escritorio/dashboard`, `/escritorio/rotas`,
  etc.). O `middleware.ts` só redirecionava quem **não** tinha sessão (para
  `/login`) — quem já estava autenticado (cookie de sessão persistida entre
  aberturas da app, o comportamento que se queria) caía num 404 puro do
  Next.js, sem nenhum `catch-all`/`not-found` a apanhar. Reportado pelo
  Ricardo como "ao ligar dá erro 404" depois de já ter feito login uma vez.
  | Sempre que um `server.url`/deep-link externo aponta para um caminho
  "pasta" (`/escritorio`, `/motorista`) que só tem `layout.tsx` e nenhum
  `page.tsx` seu, o middleware tem de redirecionar esse caminho exato para
  o home do perfil **também no caso autenticado**, não só no caso
  sem-sessão — testado forçando uma cookie assinada localmente (HMAC com
  `AUTH_SECRET`) contra `curl`, sem precisar de saber o PIN real.

- [2026-08-11] | Setup do toolchain Android (projeto irmão
  `app-administracao-android`) neste Windows: (1) `local.properties` com
  `sdk.dir=C:\Android\sdk` (barra invertida) corrompe o caminho — ficheiros
  `.properties` tratam `\` como carácter de escape, e `\A`/`\s` não são
  sequências válidas. Erro resultante ("sintaxe do nome do ficheiro...
  incorreta") só aparece a meio do build (`compileDebugJavaWithJavac`), não
  na leitura do ficheiro. (2) Capacitor 8.x/AGP atual exige **JDK 21**, não
  chega o 17 (erro "invalid source release: 21"). | Em `local.properties`
  do Android, usar sempre `/` no `sdk.dir` (funciona igual no Windows,
  evita todo o problema de escape). Instalar JDK 21 (Temurin) antes de
  qualquer build Capacitor/Android novo — `winget install --id
  EclipseAdoptium.Temurin.21.JDK`. `capacitor.config.ts` também falhou
  neste ambiente (Node a tentar carregar como ESM/CJS incorretamente,
  "Unexpected token 'export'") — usar `capacitor.config.json` evita o
  problema todo, sem perda de funcionalidade para configs simples (sem
  lógica dinâmica).

- [2026-08-06] | O dropdown de Cliente do orçamento (feature do mesmo dia,
  cliente por dropdown) usava `prisma.cliente.findMany()` — a tabela
  `Cliente` só tem uma linha quando alguém preenche a ficha de contacto
  (`ContatoCliente`/`EditarNomeCliente`). A maioria dos clientes reais só
  existe como string em `Paragem.cliente`/`Devis.cliente` (nunca ganharam
  ficha), por isso não apareciam na lista — o Ricardo reportou "deveria
  aparecer a lista dos nossos clientes" comparando com o separador Clientes,
  que usa uma fonte diferente. | Para "todos os clientes conhecidos pela
  app" (não só quem tem ficha), usar `listarNomesClientes()` (união
  Paragem+Devis+Cliente, já existia em `lib/clientes-service.ts` para
  `/escritorio/clientes/agrupar`) ou o `carregarClientes()` usado no
  separador Clientes — nunca assumir que `prisma.cliente.findMany()` sozinho
  é "a lista de clientes" da app. Criado `listarClientesParaOrcamento()`
  (mesma união + contactos da ficha para autofill) e usado nas 2 páginas de
  orçamento em vez da query direta à tabela `Cliente`.
- [2026-08-06] | `npm run build` (`prisma generate && next build`) falhava
  sempre com `EPERM: operation not permitted, rename
  ...query_engine-windows.dll.node.tmpNNNN -> ...query_engine-windows.dll.node`
  neste ambiente Windows, mesmo sem nenhum `next dev`/processo a escutar
  portas 3000/3001 (havia vários `node.exe` residuais a segurar o handle). |
  Quando a alteração **não toca no `prisma/schema.prisma`**, `prisma
  generate` é desnecessário — correr `npx next build` diretamente (salta o
  generate) para validar a build sem depender de destrancar o `.dll`. Só
  investigar/matar processos node residuais se o schema tiver mesmo mudado
  (nesse caso o client tem de ser regenerado).

- [2026-08-06] | `EditarNomeCliente` (`components/EditarNomeCliente.tsx`)
  guardava o nome editável em `useState(nome)`. Como o componente não
  desmonta ao trocar de cliente selecionado (só o prop `nome` muda), o
  React reaproveitava a instância e `novoNome`/`aEditar` ficavam presos ao
  valor do cliente anterior — abrir "editar" noutro cliente mostrava o
  nome que tinha ficado da edição anterior. | Sempre que um componente
  client-side guarda em `useState` um valor inicializado a partir de um
  prop que pode mudar sem desmontar (troca de seleção numa lista/detalhe),
  passar `key={prop}` no pai para forçar remount e reset limpo do estado,
  em vez de `useEffect` a sincronizar manualmente. Aplicado em
  `app/escritorio/clientes/page.tsx:104` (`key={detalhe.nome}`).

- [2026-08-06] | O motor de custo calculava o consumo de combustível de
  cada paragem só a partir do peso próprio dessa paragem
  (`pesoTransportado = max(kgCarregados, kgDescarregados)`), ignorando que
  numa rota com vários clientes o camião vai fisicamente mais pesado nos
  primeiros troços (ainda leva a carga dos clientes seguintes) e mais leve
  nos últimos. Confirmado com dados reais (`RIC-A22`): os `kgDescarregados`
  por troço não formam nenhuma progressão, são só o valor próprio de cada
  cliente — o consumo de cada troço estava a ser calculado com o peso
  errado sempre que uma rota tinha mais do que 1 paragem na mesma
  direção/dia. | Acrescentado `pesoEmTransito` opcional a `ParagemInput`
  (`lib/calc/types.ts`) + `pesosEmTransito()` em `lib/calc/perRoute.ts`,
  que agrupa paragens por `idRota`+`tipoViagem`+dia (multi-dia reutiliza o
  mesmo `idRota`), ordena por `kmInicial` (sequência física real) e
  acumula: começa na soma do que vai ser descarregado no grupo e vai
  subtraindo/somando a cada troço. Só entra no cálculo do consumo — o
  rateio entre clientes (`coeficienteReal`) e `coeficienteCarga` continuam
  a usar o peso próprio de cada paragem (confirmado com o Ricardo:
  "cada cliente paga pelo que é dele, só o custo total da rota fica mais
  exato"). Grupos de 1 paragem (a esmagadora maioria, incl. o caso de
  referência HILP01) ficam matematicamente inalterados — parâmetro
  opcional com fallback, mesma técnica já usada para `nPaletes` em
  `coeficienteReal`. Sem peso "congelado" em `Paragem.snapshot`, por isso
  a correção aplica-se também a rotas antigas (confirmado com o Ricardo,
  mesmo princípio já usado nas tabelas de portagem). Validado à mão contra
  a RIC-A22 real via script `tsx` (consumo passou de valores sem padrão
  para uma descida limpa 35→28→28→28→25→25→25→25 L/100km ao longo do dia),
  e com testes novos que fixam os números exatos (não só invariantes do
  rateio, que passavam mesmo sem a correção estar a funcionar).

- [2026-08-04] | No modelo `Carregamento`/`PedidoPalete`/`TipoPalete` (feature
  Cargas), o catch `e instanceof Prisma.PrismaClientKnownRequestError &&
  e.code === "P2003"` para apagar um registo com `onDelete: Restrict` **não
  disparava em Postgres** — a violação `RESTRICT` nativa do Postgres lança
  SQLSTATE `23001` (restrict_violation), que o Prisma embrulha como
  `PrismaClientUnknownRequestError` genérico, não como o P2003 "conhecido"
  (isso só acontece quando é o próprio motor do Prisma a emular a
  restrição). Resultado: 500 em vez do erro amigável 409, só detetado ao
  testar a apagar contra a BD real (não pelos testes unitários/tsc/build). |
  Criado `lib/prisma-errors.ts::ehErroFkRestricao()` que aceita tanto P2003
  como `PrismaClientUnknownRequestError` com `23001`/`23503`/`restrict_violation`
  na mensagem — usar este helper (não `e.code === "P2003"` sozinho) em
  qualquer `catch` à volta de um `delete()` que dependa de `onDelete:
  Restrict` no schema. Testar sempre um `DELETE` destes contra a BD real
  (curl/browser), não só `tsc`/`vitest` — o bug só aparece em runtime com
  Postgres.
- [2026-08-04] | Ao adicionar a primeira FK real para `Cliente.id`
  (`PedidoPalete.clienteId`), o endpoint já existente `POST
  /api/clientes/agrupar` (que funde variantes de nome e depois faz
  `tx.cliente.deleteMany(...)`) passou a poder rebentar com P2003 se alguma
  variante tivesse pedidos de paletes associados — até então todas as
  ligações a `Cliente` eram por string (`Paragem.cliente`/`Devis.cliente`),
  nunca por FK, por isso o delete nunca tinha este risco. | Sempre que uma
  feature nova acrescenta a PRIMEIRA foreign key real a uma tabela que já
  tinha código a apagar linhas dela livremente, procurar esse código
  existente e repontar as referências (aqui:
  `tx.pedidoPalete.updateMany({clienteId: idsVariantes} -> canonico.id)`)
  antes do delete, dentro da mesma transação. Validado com teste manual
  real: fundir um cliente com pedido associado continuou a funcionar depois
  do fix.

- [2026-07-17] | A 1ª versão da tarifação por paletes (2026-07-14) fazia o
  consumo de combustível continuar a usar `consumoPorCarga(peso, tabela)`
  para paletes, apenas assumindo que o peso sugerido (nº × peso médio)
  calhava sempre no 1º escalão da tabela (0-10000kg = 25 L/100km, igual ao
  vazio). Funcionava por coincidência, não por garantia — e o cliente
  esclareceu depois que o peso nem devia entrar no registo deste tipo de
  carga (só a base/ocupação importa). | Quando um requisito diz "trata X
  como se fosse Y", implementar isso como um branch explícito no código
  (`ehPalete ? 0 : peso`), nunca confiar em que os valores configurados
  hoje calham por acaso no mesmo resultado — isso quebra silenciosamente se
  alguém editar uma tabela/parâmetro no futuro. Também vale a pena
  perguntar explicitamente "este campo ainda é preciso?" quando um
  requisito novo torna um cálculo (peso médio/sugestão automática)
  redundante, em vez de manter código morto "por via das dúvidas".
- [2026-07-14] | Adicionar tarifação por paletes exigiu um novo parâmetro em
  `coeficienteReal(tipoVeiculo, peso, cap)`, mas `tests/calc/perStop.test.ts`
  já a chamava com exatamente 3 argumentos posicionais em 6 sítios — tornar o
  parâmetro obrigatório seria um erro de compilação TypeScript, não só um
  teste a falhar. | Ao estender a assinatura de uma função pura do motor de
  cálculo já testada, acrescentar o novo parâmetro como **opcional com
  default** (`nPaletes = 0`) em vez de obrigatório — mantém todas as chamadas
  antigas válidas e evita ter de tocar em testes que não são sobre a
  funcionalidade nova.
- [2026-07-14] | `ParametrosCusto`/`VeiculoParams` são usados em vários
  objetos-literais "fake" espalhados pelo código para pré-visualizações de
  custo (`VeiculosManager.tsx`, `MotoristaParamsForm.tsx`) e em fixtures de
  teste (`tests/calc/fixtures.ts`) — todos deixam de compilar assim que se
  acrescenta um campo obrigatório ao tipo. | Ao adicionar campos a
  `ParametrosCusto`, correr `tsc --noEmit` cedo (antes dos testes) para
  apanhar todos os literais incompletos de uma vez; não confiar só na busca
  por "quem usa este tipo", os objetos `fake`/dummy para pré-visualização são
  fáceis de esquecer numa pesquisa semântica.

- [2026-07-14] | `vitest` falhava no Windows com `Cannot find module
  '@rollup/rollup-win32-x64-msvc'` (bug conhecido do npm com optionalDependencies
  em plataformas diferentes de onde o lockfile foi gerado — mesma classe do
  problema do esbuild já registado em 2026-06-10, mas para o binário nativo do
  Rollup usado pelo Vite/Vitest). | `npm install @rollup/rollup-win32-x64-msvc
  --no-save` resolve sem tocar em `package.json`/`package-lock.json`. Problema
  de ambiente (Windows), não do código.
- [2026-07-14] | `npx prisma`/`npm run db:push` falhavam com "'prisma' is not
  recognized" neste ambiente Windows (git-bash e PowerShell), porque
  `node_modules/.bin/prisma.cmd` não existia apesar de `node_modules/prisma`
  estar instalado. | Invocar diretamente `node node_modules/prisma/build/index.js
  db push` como alternativa quando o `.bin` falhar.
- [2026-07-14] | Deploy bloqueado na Vercel: "The deployment was blocked
  because the commit author did not have contributing access... Hobby Plan
  does not support collaboration for private repositories." O commit tinha
  `user.email` = conta pessoal do Ricardo (ricardosilva2992@gmail.com /
  GitHub `ricardosilva2992-a11y`), que não é colaboradora do projeto Vercel —
  só `gocris78-cmyk` (dona do repo/projeto) é. | Neste repo, os commits têm de
  ser assinados com `git config user.email "gocris78@gmail.com"` (conta
  `gocris78-cmyk`) para a Vercel aceitar o deploy. Se o autor errado já foi
  empurrado, não é preciso reescrever histórico: basta um novo commit
  (`git commit --allow-empty` chega) com o autor correto e `git push` normal —
  a Vercel builda o commit HEAD mais recente.

- [2026-06-11] | `@react-pdf/renderer` em rota API do Next 14: o webpack do servidor
  tenta empacotar a lib (pesada) e o TS reclama da assinatura de `renderToBuffer`
  (espera `ReactElement<DocumentProps>`) e do `Buffer` vs `BodyInit`. | (1) Adicionar
  `experimental.serverComponentsExternalPackages: ["@react-pdf/renderer"]` ao
  next.config; (2) `export const runtime = "nodejs"` na rota; (3) `createElement(...)
  as unknown as ReactElement<DocumentProps>`; (4) responder com `new Uint8Array(buffer)`
  (não o Buffer cru). Smoke test isolado (`renderToBuffer` → header `%PDF-`) antes de
  confiar no runtime serverless.

- [2026-06-11] | O "Rateio do custo por cliente" (perRoute.ts) atribuía a cada cliente
  `coefReal × custoTotalRota` sem normalizar o coeficiente (peso/capacidade). Como os
  coefs não somam 1, as partes somavam > 100 % (rota 1767 € com coefs 1,09+1,00 →
  3697 € atribuídos), e as margens por cliente não batiam com o lucro da rota. | Num
  rateio, as quotas TÊM de somar 1: `quota = coefReal / Σcoef`,
  `custoAtribuido = quota × custoTotalRota`. Invariantes a testar sempre:
  `Σ custoAtribuido = custoTotalRota` e `Σ margens = lucro`. Manter o coefReal bruto
  só como indicador de sobrecarga. Trajetos a vazio: excluir SÓ por `tipoVeiculo==="VAZIO"`
  (não por `peso>0`), senão perde-se um cliente real faturado com peso 0 mal registado.

- [2026-06-10] | O botão "Sair" (form POST → /api/auth/logout) dava HTTP 405 em /login:
  `NextResponse.redirect()` usa por defeito 307, que **preserva o método POST**, e o
  browser fazia POST a /login (que só aceita GET). | Em redirects após POST (logout,
  submits), usar status **303** (`NextResponse.redirect(url, 303)`) para forçar GET.

- [2026-06-10] | Multi-motorista/multi-veículo: mover salário/veículo dos `Parametros`
  globais para `Utilizador`/`Veiculo` poderia ter quebrado os totais validados
  (HILP01 = 1487,73 €). | Não migrar de forma destrutiva: manter as colunas em
  `Parametros` como defaults/template e congelar um `snapshot` (Json) por paragem no
  registo; o motor (`efetivos` em perStop.ts) usa o snapshot se existir, senão cai no
  contexto atual. Paragens importadas (snapshot null) reproduzem os valores atuais →
  totais preservados ao cêntimo. Os 36 testes existentes passaram sem alteração.
- [2026-06-10] | `kmAnuais` entra TANTO no custo do motorista como no custo fixo do
  veículo (em `derivarCustos`). Ao separar parâmetros por motorista vs veículo surge a
  dúvida de a quem pertence. | Decisão: `kmAnuais` fica no motorista e amortiza também
  os custos fixos do veículo no snapshot (merge {global ⊕ motorista ⊕ veículo}). Modelo
  de km anual único, igual ao Excel. Na pré-visualização de Veículos usa-se um km de
  referência (95 000), rotulado como tal, porque o valor real depende do motorista.

- [2026-06-10] | `vitest`/`vite` falhavam com `Host version "0.21.5" does not match
  binary version "0.28.0"`: o esbuild aninhado do vite (0.21.5) resolvia o binário de
  plataforma `@esbuild/darwin-arm64` hasteado em 0.28.0. | Fix não destrutivo: instalar o
  binário correspondente aninhado —
  `npm install @esbuild/darwin-arm64@0.21.5 --no-save --prefix node_modules/vite/node_modules/esbuild`.
  Não mexer no esbuild de topo (0.28.0). Problema de ambiente, não do código.

- [2026-06-07] | O Excel tinha um bug no "Coef Real" (col P): referenciava a coluna `I`
  (Portagens, um número) em vez do tipo de veículo, pelo que os testes `="VAZIO"`/`="CAMIAO"`
  nunca davam match. | Ao replicar lógica de Excel, validar cada fórmula contra os valores
  calculados e não assumir que a fórmula está correta — confirmar a intenção com o utilizador
  antes de copiar bugs.
- [2026-06-07] | O fator "×14" no custo do motorista parecia arbitrário. | São os 14 salários
  anuais em Portugal (12 + subsídio de Natal + subsídio de férias). Manter editável como
  `fator_anualizacao` e documentar.
- [2026-06-07] | Na importação, `XLSX.read(..., {cellDates:true})` converteu a coluna "Peso
  Transportado" (28000) numa Data, porque a célula tinha formato de data no Excel. Resultou
  em peso 0 e custos 0 na rota HILP01. | Não usar `cellDates` global ao importar folhas com
  formatos mistos; ler números crus e converter datas à mão só para colunas de data
  plausíveis (série > 40000).
- [2026-06-07] | Diferenças de custo de ~1-2 € por rota na importação. | A coluna S "Preço ref
  combustível" varia por linha no Excel (1,83 vs 1,834). Importar como
  `precoCombRefOverride` por paragem (não assumir o preço global para tudo).
- [2026-06-07] | Algumas rotas do Excel tinham "Km feitos" (col G) preenchido mas KM IN/FIM
  vazios. | No importador, usar a coluna "Km feitos" como fallback quando KM IN/FIM estão
  ausentes (kmInicial=0, kmFinal=kmFeitos).
- [2026-06-07] | O campo "Noites" guardava euros mas estava rotulado como contagem (latente).
  Ao introduzir `valorNoite` (custo = nºnoites × valorNoite), os dados antigos (euros)
  ficariam errados. | Antes de mudar a semântica de um campo, inspecionar os valores reais na
  BD; migrar com `round(euros / valorNoite)` e aplicar a MESMA conversão no importador, para
  o recálculo preservar os totais validados (HILP01 = 1487,73 € manteve-se ao cêntimo).
- [2026-06-07] | Adicionar `codigo @unique` a Utilizador com linhas existentes sem valor faz
  o `prisma db push` falhar. | Limpar/migrar as linhas afetadas antes do push; fazer sempre
  backup da BD (`dev.db.bak-*`) antes de alterações de schema com dados reais.
- [2026-06-07] | A cookie de sessão só guardava o perfil; multi-motorista precisa da
  identidade. | Assinar `perfil:id` por HMAC e manter `getSessao()` a devolver o perfil
  (compatibilidade) + novo `getSessaoInfo()`/`getMotoristaId()`; o middleware Edge faz só
  parsing leve (`split(".")[0].split(":")[0]`), a validação forte fica server-side.

- [2026-10-11] | O Ricardo reparou que "faltam símbolos de portagens ou
  alimentação" na app Android do motorista. Auditoria ficheiro a ficheiro
  (componentes, motor de carga, textos de Registar/Histórico/Avarias/Perfil,
  menu): tudo igual ao site, exceto o Histórico da app — as paragens ainda
  "por sincronizar" (fila offline) não renderizavam `<DespesasIcones>`,
  só as já sincronizadas. Ou seja, o símbolo desaparecia justamente nas
  paragens acabadas de registar. | Quando um ecrã mostra o mesmo item em
  2 estados (já sincronizado vs. em fila local), conferir que AMBOS os
  ramos de render têm os mesmos ícones/badges; o `payload` da fila tem os
  mesmos campos que `Paragem`, por isso `DespesasIcones raw={item.payload}`
  serve nos dois.

- [2026-10-11] | Ao dar validade às sessões (formato novo do token), só testei
  a API com tokens Bearer. Em produção, quem tinha o cookie ANTIGO ficou com
  `ERR_TOO_MANY_REDIRECTS` em /login: `proxy.ts` redirecionava /login →
  painel só porque existia um cookie com "forma" de sessão; o painel
  (`exigirPerfil`) recusava-o e voltava a mandar para /login. | Ao mudar o
  formato/validação da sessão, testar também a NAVEGAÇÃO de páginas com
  (a) cookie antigo, (b) cookie revogado/expirado, (c) cookie válido, e
  nunca deixar o proxy (que só vê a forma do cookie) redirecionar para
  longe de /login — quem valida a sessão a sério (layout/servidor) é que
  decide. O mesmo vale para qualquer par de redirects que dependa de duas
  verificações diferentes da mesma sessão.

- [2026-10-28] | O Ricardo reparou que na planta da Ida da rota RIC-Tec-A210
  faltavam as 4 paletes do Tec-A2. Auditoria às 51 rotas (planta de cada
  rota + avisos "sem espaço") encontrou 2 erros de simulação em
  `lib/calc/cargaRota.ts::estadosDaRota`: (1) a recolha era ligada à PRIMEIRA
  entrega do cliente-alvo na rota, mesmo que fosse ANTERIOR à recolha (Tec-A2
  entrega na Ida, recolhe e volta a entregar) — tirava essas paletes da Ida e
  nunca punha a recolha a bordo; (2) no corte numa paragem VAZIO contava a
  carga do segmento seguinte como já a bordo, e sem o reboque (só entra nas
  paragens CAMIAO+REBOQUE) → "sem espaço" falsos (RIC-A23, Plas-Sonae,
  Valpaços). | Numa simulação por "cortes" no tempo, qualquer ligação entre
  eventos (recolha → entrega) tem de respeitar a ORDEM (o fecho é o 1º evento
  DEPOIS da origem, nunca antes), e um trecho marcado VAZIO tem de ser
  tratado como camião sem carga. Antes de dar uma planta por boa, correr a
  simulação sobre TODAS as rotas reais e comparar antes/depois (aqui: 13
  rotas mudaram, 3 avisos falsos desapareceram). Cada correção neste motor
  tem de ser copiada também para `app-motorista-android/src/lib/calc/cargaRota.ts`.

- [2026-10-30] | Rota RIC-Tec-absorvalor (recolhe 22, descarrega e volta a
  carregar 22 no mesmo sítio, entrega no destino final): a app dava "44
  paletes, 20 sem espaço". Mesmo com a recolha da paragem do meio marcada
  "faturar a <destino>", continuava 44, porque o motor não deixava uma
  paragem MISTA ser ao mesmo tempo o FECHO de uma linha (recebe a 1ª recolha)
  e a ORIGEM de outra (a sua própria recolha). | As paragens MISTAS podem
  encadear linhas recolha→entrega (A→B→C); origem e destino são papéis
  independentes na mesma paragem. E o motor só liga uma recolha a uma entrega
  se a recolha tiver "faturar esta recolha a" — sem isso conta as paletes a
  dobra (entrega a bordo desde o início + recolha a bordo depois).

- [2026-10-30] | RIC-Tec-maravedis dava "1 palete sem espaço", mas o Ricardo viu
  que rodando uma palete já colocada a última cabia. Pesquisa exaustiva
  (2^15 orientações): 832 combinações colocam as 15 — o `empacotar` decide cada
  palete por uma regra fixa e nunca volta atrás, por isso é conservador. Os
  testes antigos tinham "capacidade do camião = 10" (de 1300×1100) por causa
  dessa regra; arrumando em colunas intercaladas cabem 12. | O limite do motor
  heurístico NÃO é o limite físico: antes de dar um aviso "não cabe" por bom,
  tentar uma pesquisa de orientações. Nova `empacotarComRotacoes` (só usada
  nas Rotas, via `empacotarEstado`; as Cargas continuam com `empacotar`, que é
  estável a anexar). Ao mudar um motor, testes que codificam números do motor
  antigo (aqui "12 > 10") têm de ser revistos para a intenção, não só passados.

- [2026-10-30] | Análise de segurança periódica: o `npm audit` voltou a dar
  críticos NOVOS (Next 16.0–16.4.0: RCE sem autenticação no otimizador de
  imagens/`use cache`; Capacitor Android 8.5.0: conteúdo remoto na origem da
  app) — as versões fixadas (`next` 16.3.8, `@capacitor/* ^8.5.0`) ficaram
  vulneráveis só por o tempo passar. | Correr `npm audit --omit=dev` nos 3
  projetos (site + 2 apps) de tempos a tempos e ao fim de cada sessão grande;
  versões fixadas = atualizações de segurança manuais. Também: o POST
  /api/paragens aceitava `receitaPaga`/`faturarCliente`/`precoCombRefOverride`
  de um MOTORISTA (o PATCH já os ignorava) — qualquer regra "só escritório"
  tem de existir em TODOS os métodos que gravam o mesmo campo. `allowBackup`
  nas apps passou a false (o token de 90 dias não deve ir para backups).

- [2026-11-10] | Ao ligar uma CSP (e ao testar páginas num browser real via CDP)
  apareceu um erro de hidratação antigo na planta: `<title>` com 2 filhos
  (React 19 só aceita texto único). | Testar uma CSP com TODAS as páginas
  principais (escritório e motorista) num browser real a recolher
  violações/exceções, em modo produção; e em elementos SVG `<title>` usar
  sempre UMA string (template literal), nunca vários filhos.
- [2026-12-05] | O Ricardo temia que descarregar numa paragem o que se recolheu antes não fosse
  abatido (A descarrega e recolhe p/ B; B descarrega e recolhe p/ C; C descarrega o fim). Reproduzido: sem
  `faturarCliente` o motor dava 30/32/28 paletes a bordo em vez de 10/12/8 (a recolha contava como carga
  inicial E a descarga seguinte contava outra vez). O formulário do motorista nem tem "Faturar a" (é o
  escritório que o põe). | Em `estadosDaRota` há agora uma conta corrente por tipo de palete, dentro de cada
  segmento (VAZIO corta): cada paragem DESCARREGA primeiro (gasta recolhas anteriores, mais antigas
  primeiro) e só depois recolhe; só o que sobra é carga inicial. O `faturarCliente` continua a mandar.
  Pressuposto assumido: carga inicial mínima (se for do mesmo tipo que uma recolha posterior, subestima).
  Validado em 70 rotas reais: 8 mudam, todas para baixo e todas coerentes com o que se passou. Peso em
  trânsito (perRoute) NÃO foi alterado — mexe em consumo/custo, precisa de decisão e comparação própria.
  Copiar `cargaRota.ts` para a app Motorista Android quando se gerar o próximo APK.
