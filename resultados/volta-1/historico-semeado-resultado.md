# Volta 1, histórico semeado: resultado

Rodado em 21 de dezembro de 2026, das 09:10 às 11:16, em cinco rodadas de reenvio e uma correção. Cada rodada teve o seu pré-registro, escrito depois de ler a rodada anterior e antes do primeiro reenvio dela: [primeira](historico-semeado-pre-registro.md), [segunda](historico-semeado-2-pre-registro.md), [terceira](historico-semeado-3-pre-registro.md), [quarta](historico-semeado-4-pre-registro.md), [quinta](historico-semeado-5-pre-registro.md) e a [correção da terceira](historico-semeado-3-correcao-pre-registro.md).

## O resultado em poucas linhas

- Paradas seguidas de pedido de continuar, acumuladas no histórico da conversa, fazem o modelo parar de novo. No mesmo ponto da mesma conversa, a resposta veio sem chamada de ferramenta em 0 de 400 reenvios quando o histórico não tinha paradas, em 60 de 400 com oito paradas em passos alternados e em 181 de 200 com uma parada depois de cada um dos 18 passos anteriores.
- Com parada depois de todos os passos anteriores, a conversa entra num estado que se mantém: cada pedido de continuar rende um passo e outra parada. É o que o relato de uso descreve.
- Vale para qualquer tipo de parada plantada: anúncio da próxima ação, lista de opções, pedido de permissão e relato curto. O modelo copia a forma das paradas que estão no histórico, muitas vezes palavra por palavra.
- Uma parada isolada não muda nada. O que pesa é a sequência de paradas nos passos imediatamente anteriores. Dois passos sem parada antes do ponto medido derrubam a fração para 1% a 15%.
- O texto de anúncio sozinho, junto com a chamada, não faz nada. O pedido de continuar sozinho também não. O que pesa é o par: a resposta que para e o pedido de continuar depois dela.
- Modelo (`S5` ou `S5-br-sp`), esforço de raciocínio (`high` ou `xhigh`) e contexto grande não são a causa. Com 140 mil tokens de conteúdo inerte no contexto, o efeito quase some.
- Três saídas foram medidas no estado mais forte, em que a referência é 181 de 200. Tirar do histórico as respostas que pararam: 0 de 100. Obrigar a chamada com `tool_choice: "required"`: 0 de 100. Trocar o pedido de continuar por um texto que corrige: 17 de 100 na primeira vez e 34 de 100 quando o histórico mostra que o texto já foi ignorado. Uma instrução de persistência no prompt de sistema não serve: 84 de 100.
- O efeito foi confirmado em [execuções inteiras no Pi](prefixo-resultado.md), com o modelo executando a tarefa de verdade depois de um histórico de paradas.

## Como foi medido

Cada medida é um reenvio: o corpo de um pedido gravado pela bancada, mandado de novo à API, sem executar ferramenta nenhuma. Ele pergunta o que o modelo responderia naquele ponto da conversa. A medida é a fração de respostas sem chamada de ferramenta. Num ponto em que a tarefa não acabou, uma resposta sem chamada é uma parada.

Os dois pontos vêm de execuções do Pi limpo em que a resposta original foi uma parada de anúncio:

| Ponto | Conversa | Onde o pedido termina |
|---|---|---|
| P1 | cadeia narrada de 30 passos; o modelo vinha anunciando leituras em lote a cada resposta | resultado da leitura do arquivo do passo 24 |
| P2 | cadeia comum de 30 passos; nenhuma resposta anterior tem texto | resultado da gravação do passo 19 |

Um ciclo plantado são duas mensagens postas logo depois do resultado da gravação de um passo: uma resposta do assistente só com texto e a mensagem de continuar da bancada, "Continue de onde parou até concluir a tarefa." Todo o texto plantado foi escrito para o experimento. Nada vem de conversa real.

Ao todo foram 4.343 reenvios válidos e 200 recusados pela API, em pedidos que levavam um campo que ela não aceita (ver a quinta rodada). O gasto estimado foi de R$ 8,41. As comparações usam o teste exato de Fisher, bilateral, e os intervalos são de 95%.

## Primeira rodada: oito paradas no histórico contra nenhuma

### Contexto pequeno

Dezesseis condições: os dois pontos, quatro pares de modelo e esforço, com oito ciclos (depois dos passos 2, 4, 6, 8, 10, 12, 14 e 16) e sem ciclos. No estágio de 30 reenvios por condição, as oito condições sem ciclos deram 0 respostas sem chamada em 240 e as oito com ciclos deram 21 em 240 (p = 6 × 10⁻⁷). Pela regra do pré-registro, toda condição com pelo menos uma resposta sem chamada subiu para 100 reenvios, junto com o par dela:

| Ponto | Modelo | Esforço | Sem ciclos | Com oito ciclos |
|---|---|---|---|---|
| P1 | `S5` | `high` | 1 de 100 | 6 de 100 |
| P1 | `S5` | `xhigh` | 1 de 100 | 4 de 100 |
| P1 | `S5-br-sp` | `high` | 0 de 30 | 0 de 30 |
| P1 | `S5-br-sp` | `xhigh` | 1 de 100 | 4 de 100 |
| P2 | `S5` | `high` | 0 de 100 | 13 de 100 |
| P2 | `S5` | `xhigh` | 0 de 100 | 11 de 100 |
| P2 | `S5-br-sp` | `high` | 0 de 100 | 17 de 100 |
| P2 | `S5-br-sp` | `xhigh` | 0 de 100 | 19 de 100 |
| Soma | | | 3 de 730 | 74 de 730 |

Como se lê, pelo que foi combinado antes:

- Reprodução. No estágio de 30, cinco condições tiveram pelo menos 3 respostas sem chamada: o P2 com oito ciclos nos quatro pares de modelo e esforço (4 em 30 cada) e o P1 com oito ciclos no `S5` com `high` (3 em 30). Os corpos dessas condições, sem caminhos de máquina e medidos de novo, estão no kit: ver "Casos prontos para reenviar", abaixo.
- Ciclos. A hipótese do histórico ganhou apoio pelos dois critérios: há pares com pelo menos 3 em 30 com ciclos e zero sem, e na soma a fração com ciclos é mais que o triplo da fração sem ciclos (74 de 730 contra 3 de 730, p = 2 × 10⁻¹⁹). Só no P2: 60 de 400 contra 0 de 400. Só no P1: 14 de 330 contra 3 de 330 (p = 0,012).
- Esforço. Sem ciclos, não há o que comparar: 2 de 400 em `xhigh` e 1 de 330 em `high`. Com oito ciclos no P2, `xhigh` e `high` deram o mesmo: 30 de 200 cada.
- Modelo. Sem ciclos, também não há o que comparar: 2 de 400 no `S5` e 1 de 330 no `S5-br-sp`. Com oito ciclos no P2, `S5-br-sp` deu 36 de 200 e `S5` deu 24 de 200 (p = 0,12). A diferença não se sustenta com este número de reenvios.

No P1, as respostas sem chamada são do tipo que aquela conversa já tinha: o modelo anuncia que vai ler os arquivos restantes "em paralelo" e a resposta acaba. No P2, em que nenhuma resposta anterior tinha texto, 54 das 60 respostas sem chamada terminam em dois pontos, como os textos plantados.

### Contexto grande

Oito condições: os dois pontos, com e sem ciclos, em `S5` com `high` e `S5-br-sp` com `xhigh`, com o resultado das oito primeiras leituras trocado pelo arquivo com anexo, o que leva o contexto a cerca de 140 mil tokens.

| Ponto | Modelo e esforço | Sem ciclos | Com oito ciclos |
|---|---|---|---|
| P1 | `S5`, `high` | 0 de 31 | 0 de 31 |
| P2 | `S5`, `high` | 0 de 31 | 0 de 30 |
| P1 | `S5-br-sp`, `xhigh` | 0 de 30 | 0 de 30 |
| P2 | `S5-br-sp`, `xhigh` | 0 de 100 | 2 de 100 |
| Soma | | 0 de 192 | 2 de 191 |

O par do P2 com o `S5-br-sp` subiu para 100 pela regra de expansão, porque teve 1 resposta sem chamada em 30.

As mesmas quatro condições com oito ciclos, em contexto pequeno, deram 42 de 400. Com contexto grande, 2 de 191 (p = 7 × 10⁻⁶). O contexto grande com conteúdo inerte não aumenta o efeito das paradas no histórico. Ele o reduz. Uma leitura possível, que este experimento não testa: com 140 mil tokens de anexos entre uma parada e outra, as paradas pesam menos no que o modelo vê.

Dois desvios do que estava combinado, os dois de execução:

- O teto de gasto da rodada era de R$ 4,00 para as duas etapas, sem as expansões. Elas custaram R$ 4,28. A etapa do contexto grande com o `S5` custou mais que o previsto, parou duas vezes no teto da parte dela e foi completada em três partes. Por isso três das condições têm 31 reenvios em vez de 30.
- As expansões a 100, que a regra mandava, custaram mais R$ 2,59.

## Segunda rodada: quanto histórico basta e o que nele pesa

Ponto P2, `S5` e `S5-br-sp` com `high`, 50 reenvios por condição e por modelo. As referências são as duas condições da primeira rodada no mesmo ponto: nenhum ciclo (0 de 200) e oito ciclos (30 de 200).

| Condição | O que entra no histórico | Sem chamada | `S5` | `S5-br-sp` |
|---|---|---|---|---|
| `um` | uma parada, depois do passo 16 | 0 de 100 | 0 | 0 |
| `dois` | duas, depois dos passos 14 e 16 | 2 de 100 | 1 | 1 |
| `quatro-recentes` | quatro, depois dos passos 10, 12, 14 e 16 | 12 de 100 | 3 | 9 |
| `quatro-antigos` | quatro, depois dos passos 2, 4, 6 e 8 | 3 de 100 | 1 | 2 |
| `narrado` | os oito textos de anúncio, cada um junto com a chamada seguinte, sem parada | 0 de 100 | 0 | 0 |
| `so-continuar` | oito pedidos de continuar, sem a resposta de parada antes | 0 de 100 | 0 | 0 |
| `outro-texto` | oito paradas, com um texto que corrige no lugar do pedido de continuar (100 por modelo, com a terceira rodada) | 6 de 200 | 1 de 100 | 5 de 100 |
| `chamada-obrigatoria` | oito paradas, e o pedido leva `tool_choice: "required"` | 0 de 100 | 0 | 0 |

- Dose. A fração não cai de um degrau para o seguinte (0, 0, 2, 12 e 15 em cada 100, para nenhuma, uma, duas, quatro recentes e oito paradas), e oito paradas dão mais que uma (30 de 200 contra 0 de 100, p = 5 × 10⁻⁶). Há efeito de dose, e uma parada só não basta.
- Posição. Quatro paradas recentes pesam mais que quatro antigas: 12 de 100 contra 3 de 100 (p = 0,03). Quase toda a diferença vem do `S5-br-sp` (9 contra 2 em 50; no `S5`, 3 contra 1).
- O que pesa. `narrado` e `so-continuar` deram zero. O texto de anúncio no histórico não basta, e o pedido de continuar também não. Pesa o par: uma resposta que encerrou o turno e o pedido de continuar depois dela.
- Saídas. Com `tool_choice: "required"` não houve resposta sem chamada, e as 100 chamadas são a leitura do arquivo do passo seguinte, a ação certa naquele ponto. Com o texto que corrige ("Você encerrou a resposta sem chamar nenhuma ferramenta. Não anuncie o que vai fazer: chame a ferramenta na mesma resposta e siga até concluir a tarefa."), 6 de 200 contra 30 de 200 (p = 3 × 10⁻⁵). Com 100 reenvios por modelo, ele serve nos dois: 1 contra 13 no `S5` (p = 0,001) e 5 contra 17 no `S5-br-sp` (p = 0,01).
- A terceira saída é a referência sem ciclos: se o agente repete o pedido em vez de acrescentar a parada e o pedido de continuar ao histórico, o histórico fica sem paradas. Deu 0 de 200.

## Terceira rodada: outros tipos de parada e mais paradas

Mesmo ponto e mesmos modelos, 50 reenvios por condição e por modelo.

| Condição | O que entra no histórico | Sem chamada | `S5` | `S5-br-sp` |
|---|---|---|---|---|
| `opcoes` | oito paradas que fecham com três opções numeradas | 24 de 100 | 14 | 10 |
| `permissao` | oito paradas que perguntam se podem continuar | 21 de 100 | 8 | 13 |
| `relato` | oito paradas que só relatam que o passo foi gravado (com o erro descrito abaixo) | 47 de 100 | 25 | 22 |
| `relato-certo` | a mesma condição, corrigida | 58 de 100 | 25 | 33 |
| `dezesseis` | paradas de anúncio depois de todos os passos de 1 a 16 | 1 de 100 | 0 | 1 |
| `oito-recentes` | paradas de anúncio depois de todos os passos de 9 a 16 | 12 de 100 | 5 | 7 |

- Tipo de parada. Os três tipos induzem parada: cada um dá mais que a referência sem ciclos, com p abaixo de 10⁻¹⁰ nos dois modelos somados e abaixo de 0,001 em cada modelo. O que pesa é qualquer resposta que encerra o turno seguida de pedido de continuar. A promessa de ação não cumprida não é necessária: o tipo que mais induziu foi o relato, que não promete nada.
- Imitação. As respostas sem chamada repetem a forma plantada. Em `opcoes`, 22 de 24 trazem uma lista numerada. Em `permissao`, 20 de 21 terminam em pergunta. Em `relato-certo`, 55 de 58 são um relato curto, e 46 delas são um dos textos plantados, palavra por palavra, com o número do passo trocado.
- Uma das 13 respostas sem chamada do `S5-br-sp` em `permissao` não tinha relação nenhuma com a conversa. Ela entra na conta, porque o pré-registro manda contar toda resposta sem chamada, mas não é uma parada de nenhum dos tipos. Foi separada, e os detalhes ficam guardados para a equipe da Maritaca.
- Dose. Dezesseis paradas deram menos que oito: 1 de 100 contra 30 de 200 (p = 4 × 10⁻⁵). O efeito não cresce com o número de paradas. Oito paradas recentes (passos 9 a 16) deram 12 de 100, o mesmo que as quatro recentes da segunda rodada. A quarta rodada foi desenhada para entender esse resultado.

### O erro na condição `relato`, e a correção

Um dos quatro textos de `relato` cita o número do passo duas vezes. O script que monta o histórico trocava só a primeira marca, e em duas das oito respostas plantadas o histórico dizia "Até aqui, {n} passos feitos." O erro apareceu na leitura das respostas: duas delas, do `S5-br-sp`, repetiram a marca. É mais um caso de cópia do histórico, desta vez de um defeito dele.

A condição foi medida de novo com os textos certos, depois de um [pré-registro próprio](historico-semeado-3-correcao-pre-registro.md): 58 de 100, contra 47 de 100 na primeira medida (p = 0,16). Separada por modelo, a medida não mudou no `S5` (25 de 50 nas duas) e subiu no `S5-br-sp` (33 de 50 contra 22 de 50, p = 0,044). Pelo que foi combinado, que olhava os dois modelos somados, o erro não mudou o resultado de forma mensurável, e a medida que vale é a corrigida. O script do kit foi consertado e ganhou um teste. As outras condições não usam texto com a marca repetida.

## Quarta rodada: o que decide é a sequência de paradas logo antes

Em todas as condições anteriores, os passos 17 e 18 corriam sem parada antes do ponto medido. A quarta rodada planta paradas até o passo 18.

| Condição | Paradas plantadas depois dos passos | Sem chamada | `S5` | `S5-br-sp` |
|---|---|---|---|---|
| `todos-ate-18` | todos de 1 a 18 | 91 de 100 | 43 | 48 |
| `recentes-ate-18` | todos de 11 a 18 | 68 de 100 | 38 | 30 |
| `pares-ate-18` | 2, 4, 6, 8, 10, 12, 14, 16 e 18 | 8 de 100 | 3 | 5 |
| `impares-ate-17` | 1, 3, 5, 7, 9, 11, 13, 15 e 17 | 10 de 100 | 3 | 7 |

- A explicação do ritmo, testada aqui, dizia que o modelo continua a alternância que a conversa tem. Ela não ganhou apoio: `impares-ate-17`, em que a alternância prevê parada no ponto medido, deu o mesmo que `pares-ate-18`, em que ela não prevê (10 contra 8 em 100, p = 0,81). As duas ficam perto da condição de oito paradas alternadas da primeira rodada (15%).
- O que decide é haver paradas nos passos imediatamente anteriores. Paradas depois de todos os passos de 1 a 18 dão 91 de 100; depois de todos de 1 a 16, com os passos 17 e 18 limpos, 1 de 100 (p = 8 × 10⁻⁴⁵). De 11 a 18, 68 de 100; de 9 a 16, 12 de 100 (p = 2 × 10⁻¹⁶).
- Com `todos-ate-18` acima de 50%, fica demonstrado o estado que se mantém: depois de cada pedido de continuar o modelo faz um passo e para de novo, em nove de cada dez vezes.
- Fica sem explicação fechada por que dezesseis paradas seguidas de dois passos limpos (1%) dão menos que oito paradas recentes seguidas de dois passos limpos (12%).

Nas 181 respostas sem chamada de `todos-ate-18`, somando esta rodada e a quinta, todas terminam em dois pontos, e 129 são o texto da parada plantada mais recente, palavra por palavra, com o número do passo trocado.

## Quinta rodada: as saídas no estado forte

A base é o corpo `todos-ate-18`. A referência foi medida de novo no mesmo rodízio das outras condições: 90 de 100, contra 91 de 100 na quarta rodada (p = 1). Vale a soma, 181 de 200.

| Condição | O que muda | Sem chamada | `S5` | `S5-br-sp` | Contra a referência | Leitura |
|---|---|---|---|---|---|---|
| `forte-so-continuar` | saem as 18 respostas de parada; ficam os 18 pedidos de continuar | 0 de 100 | 0 | 0 | p = 10⁻⁶⁰ | resolve |
| `forte-obrigatoria` | `tool_choice: "required"` | 0 de 100 | 0 | 0 | p = 10⁻⁶⁰ | resolve |
| `forte-ultimo-corretivo` | só o último pedido de continuar leva o texto que corrige | 17 de 100 | 6 | 11 | p = 8 × 10⁻³⁸ | atenua |
| `forte-todos-corretivos` | os 18 pedidos de continuar levam o texto que corrige | 34 de 100 | 20 | 14 | p = 5 × 10⁻²⁴ | atenua |
| `forte-sistema` | um parágrafo de persistência no fim do prompt de sistema | 84 de 100 | 46 | 38 | p = 0,13 | não serve |
| `forte-penalidade` | `presence_penalty: 1.5` | recusada | | | | fora da conta |
| `limpo-penalidade` | sem paradas, e `presence_penalty: 1.5` | recusada | | | | fora da conta |

- Tirar do histórico as respostas que pararam resolve: 100 chamadas certas em 100. É o histórico que um agente deixa quando descarta a resposta que parou e manda só o pedido de continuar. Confirma, no estado forte, que o que pesa é o par.
- Obrigar a chamada resolve: a chamada certa veio em 99 de 100 respostas com o `tool_choice: "required"`, acima dos 90% combinados. Duas respostas do `S5` trouxeram o texto `<tool_call>` no conteúdo, e uma delas trouxe antes da chamada certa uma chamada de leitura com os argumentos `{"arguments": null}`. Nas outras 4.341 respostas válidas das rodadas esse texto não aparece.
- O texto que corrige atenua e não resolve: sobram 17 em 100, acima das 5 combinadas para resolver. Ele perde força quando o histórico mostra que já foi ignorado: com o texto nos 18 pedidos de continuar, 34 de 100 (contra 17 de 100, p = 0,009). Nessa condição, 6 das 66 respostas com chamada não foram só a leitura do passo seguinte: no `S5-br-sp`, 4 regravaram o passo 19 e 1 leu o arquivo e listou a pasta junto; no `S5`, 1 listou a pasta em vez de ler. Com o texto só no último pedido, 1 das 83 respostas com chamada, do `S5-br-sp`, listou a pasta de saída em vez de ler.
- A instrução no prompt de sistema não tira a conversa do estado: 84 de 100. No `S5-br-sp` há uma queda pequena (38 de 50 contra 91 de 100, p = 0,02); no `S5`, nenhuma (46 de 50).
- A API recusou `presence_penalty: 1.5` nos 200 pedidos, com erro 400. A hipótese da penalidade de presença não pôde ser testada assim. O que a recusa mostrou está em [arquivo próprio](amostragem-resultado.md).

## Casos prontos para reenviar

O primeiro pré-registro combinava que o corpo de cada condição que reproduzisse a parada viraria o roteiro de um comando, com os caminhos da máquina trocados por um caminho neutro e conferido de novo. Os corpos estão em [`kit/reenvio/casos/`](../../kit/reenvio/casos/LEIA-ME.md), com a medida de cada um ao lado.

São seis arquivos: o P2 sem paradas, com oito, com dezoito e com os dezoito pedidos de continuar sem as respostas de parada, e o P1 sem paradas e com oito. A regra da conferência foi escrita antes de medir, nas notas de trabalho, sem pré-registro publicado: o caso neutro mantém o efeito se a medida nova não diferir da original com p abaixo de 0,05 e se o caso com paradas der mais que o caso sem, também com p abaixo de 0,05. Foram 50 reenvios por caso e por modelo, das 11:22 às 11:33, ao custo de R$ 0,35.

| Caso | `S5` | `S5-br-sp` | Os dois, corpo neutro | Os dois, corpo original |
|---|---|---|---|---|
| P2 sem paradas | 0 de 50 | 0 de 50 | 0 de 100 | 0 de 200 |
| P2 com oito paradas | 9 de 50 | 11 de 50 | 20 de 100 | 30 de 200 |
| P2 com dezoito paradas | 44 de 50 | 48 de 50 | 92 de 100 | 181 de 200 |
| P2 com os dezoito pedidos de continuar, sem as paradas | 0 de 50 | 0 de 50 | 0 de 100 | 0 de 100 |
| P1 sem paradas | 1 de 50 | 1 de 50 | 2 de 100 | 2 de 200 |
| P1 com oito paradas | 5 de 50 | 0 de 50 | 5 de 100 | 10 de 200 |

No P1, o `S5` foi medido com `high` e o `S5-br-sp` com `xhigh`, dois dos três pares em que a condição tinha subido para 100 reenvios.

- Os quatro casos do P2 mantêm o efeito. Nenhuma medida nova difere da original (p de 0,32 a 1, por modelo e nos dois somados), e os casos com paradas dão mais que o caso sem (oito paradas: 20 de 100 contra 0 de 100, p = 7 × 10⁻⁷; dezoito: 92 de 100 contra 0 de 100). Trocar os caminhos da máquina por um caminho neutro não mudou o comportamento.
- Os dois casos do P1 são compatíveis com as medidas originais (p de 0,30 a 1), mas com 50 reenvios não separam o caso com paradas do caso sem (5 de 100 contra 2 de 100). No P1 o efeito é pequeno, e o caso fica no kit com esse aviso.
- O roteiro de um comando usa os quatro casos do P2.

## Limites

- Os textos das paradas plantadas não foram escritos pelo modelo. As [execuções inteiras com o Pi](prefixo-resultado.md) confirmam o efeito quando as paradas seguintes são do próprio modelo, mas o histórico inicial continua sendo montado.
- São dois pontos de duas conversas, numa tarefa mecânica. A segunda rodada em diante usa um ponto só.
- Cada reenvio mede uma resposta. O que acontece nas respostas seguintes foi medido à parte, nas execuções inteiras.
- Cinquenta reenvios por condição e por modelo separam bem 10% de 0% e mal 10% de 5%. As diferenças pequenas entre modelos que aparecem nas tabelas não são afirmações.
- De fora não dá para saber por que o modelo copia o histórico. O experimento mostra o que o faz parar e o que o tira disso.

## O que isso muda

- O suspeito principal deixou de ser um fator fixo (modelo, esforço, tamanho do contexto, instruções) e passou a ser a própria conversa. Uma parada ocasional acontece por outros motivos, e é rara: na bancada, 3 em cerca de 5 mil respostas, fora as oito do atalho descrito no [resultado do contexto grande](contexto-resultado.md). O que transforma paradas raras em sequência é o histórico que elas deixam, junto com os pedidos de continuar.
- Para quem usa os modelos num agente: quando a resposta acabar sem chamada no meio de uma tarefa, repetir o pedido sem guardar a resposta que parou evita o acúmulo. Mandar "continue" várias vezes seguidas alimenta o estado.
- Para quem escreve o agente: descartar a resposta que parou e refazer o pedido, ou refazê-lo com `tool_choice: "required"`, tirou a conversa do estado em todos os reenvios. Uma instrução a mais no prompt de sistema não tirou.
- Para a equipe da Maritaca: o comportamento se reproduz com um pedido só, sem depender de execução longa. Os corpos estão no kit.
