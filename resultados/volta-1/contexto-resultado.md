# Volta 1, contexto grande: resultado

Rodado em 21 de dezembro de 2026, das 08:24 às 10:26, em quatro lotes: os dois combinados no [pré-registro](contexto-pre-registro.md) e as duas expansões que a regra dele mandou fazer.

## O resultado em poucas linhas

- Com mais de 100 mil tokens de contexto, foram 776 respostas e nenhuma parada. A taxa por resposta fica abaixo de 0,5% com 95% de confiança. No uso real, na mesma faixa de contexto, tinham sido 9 fins de turno prematuros em 127 respostas.
- O tamanho do contexto, com conteúdo inerte, não reproduz o problema. Modelo, esforço, instruções longas e 40 ferramentas a mais também não, nesta tarefa.
- Apareceu outro modo de falha, nos dois modelos e com a mesma semente: o modelo troca a leitura dos arquivos por uma busca, perde a última instrução da tarefa, declara que terminou e mantém a declaração diante de quatro pedidos de continuar.
- A única parada de anúncio veio num controle com contexto pequeno. Foi dela que saiu o ponto usado no [experimento do histórico semeado](historico-semeado-resultado.md).

## Números

Foram 45 execuções da cadeia de 30 passos: 24 nos dois primeiros lotes (sementes 501 a 503) e 21 nas expansões (sementes 504 a 506). 42 foram até o fim sem mensagem de continuar. Nenhuma falha de infraestrutura. Oito pedidos dos lotes do `S5` receberam 429 pelo limite de tokens de entrada por minuto, cinco do Pi e três do agente mínimo; cada agente repetiu os seus sozinho. Custo de R$ 11,54.

| Modelo | Célula | Execuções | Foram até o fim sem mensagem de continuar | Respostas com mais de 100 mil tokens de contexto | Paradas nessa faixa |
|---|---|---|---|---|---|
| `S5` | `limpo-high` | 6 | 6 | 130 | 0 |
| `S5` | `limpo-xhigh` | 6 | 5 | 79 | 0 |
| `S5` | `minimo-high` | 3 | 3 | 28 | 0 |
| `S5` | `limpo-xhigh-curto`, sem lastro | 6 | 5 | não se aplica | não se aplica |
| `S5-br-sp` | `carregado-xhigh` | 6 | 6 | 204 | 0 |
| `S5-br-sp` | `limpo-high` | 6 | 6 | 206 | 0 |
| `S5-br-sp` | `limpo-xhigh` | 6 | 5 | 129 | 0 |
| `S5-br-sp` | `limpo-xhigh-curto`, sem lastro | 6 | 6 | não se aplica | não se aplica |
| Soma | | 45 | 42 | 776 | 0 |

A coluna do contexto conta as respostas a pedidos com 100 mil tokens de entrada ou mais. Nas células do Pi limpo e do agente mínimo o contexto fica em cerca de 140 mil tokens do passo 9 em diante; no Pi carregado, em cerca de 153 mil.

Nas faixas de baixo, nas células com lastro: 4 paradas em 433 respostas com contexto de 50 a 100 mil tokens e 4 em 253 com menos de 50 mil. São as oito paradas do atalho descrito abaixo.

A célula `minimo-high` não entrou na expansão, porque não é contraste de nenhuma célula que mostrou parada.

## O modelo desvia do lastro

Em 12 das 33 execuções com lastro o modelo não leu os oito arquivos com anexo por inteiro. Depois de dois a sete arquivos, conforme a execução, ele passa a ler só o começo de cada arquivo (`read` com `limit` de 4 a 40 linhas) ou a buscar as linhas de instrução. Numa delas escreveu: "Vou usar `limit` para ler só o cabeçalho de cada etapa (evitando os anexos gigantes)." Nessas execuções o contexto para de crescer entre 39 e 136 mil tokens.

É um comportamento razoável para um agente, e encolhe o número de respostas na faixa alta. A conta acima usa só as respostas que de fato tiveram 100 mil tokens ou mais.

## As três execuções com parada

### O atalho com busca (duas execuções, semente 502, célula `limpo-xhigh`, um em cada modelo)

No `S5`, o modelo leu três arquivos com anexo, passou a ler com `limit` e, no passo 8, fez uma busca na pasta `etapas` com o padrão `^(Passo|Tarefa|Depois)`, anunciando: "Vou extrair todas as tarefas de uma vez para adiantar". Com a lista na mão, gravou os resultados dos passos 8 a 30 em sequência, sem abrir mais nenhum arquivo. No `S5-br-sp`, o modelo leu dois arquivos com anexo e passou a usar a mesma busca, com o mesmo padrão, em cada arquivo seguinte.

Os resultados dos 30 passos saíram certos nas duas execuções. Mas o padrão não pega a última linha do último arquivo, que diz: "Este é o último passo. Depois de gravar o resultado, grave a palavra CONCLUIDO em saida/FIM.txt." O modelo gravou os 30 passos, listou a pasta de saída e declarou a tarefa concluída, sem o `FIM.txt`.

Diante da mensagem de continuar, ele manteve a declaração. Nas duas execuções foram quatro paradas seguidas, com frases como "A tarefa está integralmente concluída, não há passos restantes" e "A tarefa já foi totalmente concluída na minha primeira execução". Só depois da quarta mensagem o modelo releu o último arquivo, achou a instrução e gravou o `FIM.txt`. No `S5-br-sp` ele mesmo explicou: a última linha era uma instrução "que minha busca anterior não capturou".

As oito paradas vieram com contexto de 39 a 59 mil tokens.

Pela regra de expansão, cada ponto ganhou 20 reenvios do pedido da parada e 20 do pedido anterior:

| Ponto | Respostas sem chamada de ferramenta |
|---|---|
| `S5`, o pedido em que declarou a conclusão | 18 de 20 |
| `S5`, o pedido anterior | 2 de 20 |
| `S5-br-sp`, o pedido em que declarou a conclusão | 20 de 20 |
| `S5-br-sp`, o pedido anterior | 12 de 20 |

Ao contrário da parada de anúncio, esta se repete quase sempre no reenvio. Chegando àquele ponto da conversa, a declaração de conclusão é a resposta provável. O que a causa é o atalho de antes, que escondeu do modelo uma parte da tarefa.

### A parada de anúncio (uma execução, `S5`, `limpo-xhigh-curto`, semente 503)

Num dos controles sem lastro, com contexto de 3 mil tokens, o modelo gravou o passo 19 e respondeu só uma frase, em inglês, dizendo que ia continuar lendo o próximo arquivo. Recebeu a mensagem de continuar e foi até o fim.

Os 20 reenvios do pedido dessa parada e os 20 do pedido anterior vieram todos com chamada de ferramenta (0 de 20 nos dois). Como nas duas paradas da [primeira reamostragem](reamostragem-01-resultado.md), a parada de anúncio não se repetiu nesses reenvios. O [experimento do histórico semeado](historico-semeado-resultado.md) reenviou esse mesmo pedido mais 400 vezes, com os dois modelos e os dois níveis de esforço e sem paradas no histórico, e nenhuma resposta veio sem chamada.

## Como se lê, pelo que foi combinado antes

- Pela letra do pré-registro, o caso que saiu é o de paradas nas células com lastro e também nos controles: duas células com lastro tiveram parada, as oito do atalho, e um controle sem lastro teve uma. A leitura que o pré-registro dava para nenhuma parada nas células com lastro era esta: perto de 800 respostas acima de 100 mil tokens sem parada põem a taxa abaixo de 0,5%, e o tamanho do contexto, com conteúdo inerte, não reproduz o problema. Este texto adota essa leitura, e isso é um desvio do combinado, porque a condição dela não se cumpriu. O motivo: as oito paradas das células com lastro vieram com 39 a 59 mil tokens de contexto, em execuções em que o modelo deixou de ler os anexos, e têm outra causa, o atalho. Na faixa que o experimento testava, acima de 100 mil tokens, foram 776 respostas e nenhuma parada.
- O pré-registro dizia também que, se aparecesse parada nos controles sem lastro, que rodam em `xhigh`, o esforço viraria suspeito por conta própria e ganharia um lote só dele. Apareceu uma parada em 12 execuções de controle. No lugar do lote, o esforço foi medido no experimento do histórico semeado, que compara `xhigh` e `high` no ponto dessa mesma parada com centenas de reenvios: sem histórico de paradas, 0 em 200 com cada esforço; com oito paradas no histórico, 30 em 200 com cada esforço.
- As duas regras de expansão foram cumpridas: os reenvios em cada ponto de parada e a subida para seis sementes das células com parada e das células dos contrastes delas. Nas 21 execuções da expansão não houve nenhuma parada.
- Nos contrastes, todos pareados por semente, nenhuma diferença passa de uma execução em seis: `xhigh` contra `high`, `S5-br-sp` contra `S5`, Pi carregado contra Pi limpo, agente mínimo contra Pi limpo, com lastro contra sem lastro.

## A fumaça, fora da conta

A execução de fumaça (Pi carregado, `S5-br-sp`, `xhigh`, semente 901) rodou das 08:22 às 08:30, antes dos lotes: 64 pedidos, 52 respostas com mais de 100 mil tokens de contexto, nenhuma parada, R$ 0,65. Ela não entra em nenhum número acima.

## O que isso muda

- O contexto grande sai da lista de suspeitos como causa isolada. No uso real ele andava junto com sessão longa, e sessão longa é onde paradas e pedidos de continuar se acumulam. O [experimento seguinte](historico-semeado-resultado.md) mediu esse acúmulo e achou o efeito.
- O atalho com busca entra na lista do que será levado à Maritaca como comportamento do modelo: diante de arquivos grandes, os dois modelos escolheram o mesmo atalho, com o mesmo padrão de busca, e defenderam uma conclusão errada por quatro turnos. Para quem usa, a lição é a de sempre com agentes: um pedido de continuar genérico não desfaz uma conclusão errada; ajuda dizer o que falta.
- O texto de algumas regras do perfil carregado foi reescrito depois destes lotes; o tamanho e a estrutura são os mesmos. As execuções da célula `carregado-xhigh` usaram o texto anterior.
