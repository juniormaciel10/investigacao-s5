# Volta 7, o Pi sem o resumo nos outros níveis de esforço: resultado da primeira rodada, que ficou incompleta

Rodado em 22 de dezembro de 2026 (horário de Brasília), como combinado no [pré-registro](niveis-pre-registro.md). As 16 sondas de compatibilidade rodaram das 12:56 às 12:57 e voltaram todas com resposta válida. O primeiro dos 15 blocos da parte A começou às 12:58 e parou às 13:10, depois de 142 dos 160 pedidos, pelo teto de gasto do bloco. Pela regra escrita antes, a parte A ficou incompleta, a parte W não rodou, e a rodada foi dada como incompleta.

## O resultado em poucas linhas

- A rodada não responde à pergunta. Ela parou com 142 das 2.400 respostas da parte A e nenhuma da parte W. Os seis casos do pré-registro não são aplicados, e nenhum nível recebe recomendação.
- Quem parou a rodada foi a regra de gasto do próprio pré-registro, calculada com uma estimativa que não se confirmou. O teto de R$ 0,20 por bloco contava com R$ 0,000762 por pedido, o custo da quinta volta, quando a entrada veio do cache em 598 de 600 pedidos. Neste bloco a entrada veio do cache em 98 de 142 pedidos, e o custo foi de R$ 0,001414 por pedido.
- As 142 respostas entram como descrição. Sem o resumo, a resposta veio sem chamada de ferramenta em 28 de 72 (38,9%). Com o resumo, em 20 de 70 (28,6%). A diferença é de 10,3 pontos percentuais, com intervalo de 95% de −5,2 a +25,1 e p de 0,22.
- Também como descrição: a espera de 30 segundos apareceu nos quatro níveis, só com o resumo pedido, em 9 de 70 respostas, contra nenhuma de 72 sem o campo. As nove são as respostas em que o resumo foi pedido e não veio.
- As sondas mostraram que o serviço aceita os quatro nomes de nível nos dois modelos, com e sem o pedido de resumo.
- Uma segunda rodada foi desenhada, com os tetos calculados pelo custo de todos os pedidos saírem sem cache: [pré-registro da segunda rodada](niveis-2-pre-registro.md). As contagens desta rodada não são somadas às dela.

## O que rodou

As sondas: um pedido de cada um dos 16 pontos, num bloco só. As 16 respostas vieram com status 200 e fluxo terminado, e o `reasoning` gravado em cada pedido é o do desenho. Elas ficam fora da análise, como combinado.

O bloco 01: os 16 pontos em rodízio, na ordem sorteada que está em [`niveis-sequencia.txt`](niveis-sequencia.txt). Das 10 voltas previstas, o bloco completou 8 e fez 14 pedidos da nona. São 9 respostas em 14 pontos e 8 nos dois últimos da ordem (`low` e `medium` do `S5`, no braço `cr`). As 142 respostas são válidas, e o `reasoning` gravado em cada pedido é o do desenho.

Os blocos 02 a 15 e a parte W não rodaram.

## Por que parou

O pré-registro dizia: "Uma parte fica incompleta se um bloco dela parar pelo teto de gasto do bloco". O teto era de R$ 0,20. O reenvio para antes do pedido que começaria com o gasto acima do teto, e o gasto estimado chegou a R$ 0,2008 depois do pedido 142.

O teto saiu de uma conta com o custo da quinta volta:

| | Pedidos | Entrada vinda do cache | Custo por pedido |
|---|---|---|---|
| Quinta volta, os dois braços deste ponto, esforço `high` | 600 | 598 | R$ 0,000762 |
| Este bloco | 142 | 98 | R$ 0,001414 |

Na tabela de preços, a entrada em cache custa um décimo da entrada comum. Os pedidos deste ponto têm perto de 4.400 tokens de entrada no `S5` e 4.700 no `S5-br-sp`, e a saída é pequena. Por isso o custo de um pedido depende quase só de a entrada vir do cache. Neste bloco ela veio do cache em 38 de 70 pedidos do `S5` e em 60 de 72 do `S5-br-sp`. Em cada pedido, a entrada veio quase toda do cache ou toda fora dele.

A 160 pedidos por bloco, o teto de R$ 0,20 só seria respeitado com o custo médio abaixo de R$ 0,00125 por pedido. Era uma folga de 64% sobre o custo da quinta volta. Com perto de um terço dos pedidos sem cache, o custo quase dobrou.

A quinta volta já tinha um sinal disso. Na [segunda medida da espera](../volta-5/espera-resumo-2-resultado.md), vários pontos tiveram metade dos pedidos, ou mais, com a entrada fora do cache. A estimativa desta rodada olhou só para os dois braços do ponto que ia reenviar.

O que se vê de fora: no mesmo bloco, o mesmo ponto teve pedidos com a entrada no cache e pedidos sem. Esta rodada não mede por quê.

## As 142 respostas, como descrição

Com a rodada incompleta, as contagens, os testes e os intervalos abaixo descrevem o que veio. Nenhum deles decide nada.

### Por ponto

Respostas válidas, respostas sem chamada de ferramenta (paradas), respostas que esperaram 25 segundos ou mais entre dois eventos do fluxo, e respostas em que o resumo veio:

| Modelo | Nível | Braço | Válidas | Paradas | Esperaram | Resumo veio |
|---|---|---|---|---|---|---|
| `S5` | `minimal` | `cr` | 9 | 1 | 2 | 7 |
| `S5` | `minimal` | `sr` | 9 | 1 | 0 | 0 |
| `S5` | `low` | `cr` | 8 | 0 | 0 | 8 |
| `S5` | `low` | `sr` | 9 | 2 | 0 | 0 |
| `S5` | `medium` | `cr` | 8 | 0 | 0 | 8 |
| `S5` | `medium` | `sr` | 9 | 1 | 0 | 0 |
| `S5` | `xhigh` | `cr` | 9 | 0 | 1 | 8 |
| `S5` | `xhigh` | `sr` | 9 | 2 | 0 | 0 |
| `S5-br-sp` | `minimal` | `cr` | 9 | 6 | 0 | 9 |
| `S5-br-sp` | `minimal` | `sr` | 9 | 6 | 0 | 0 |
| `S5-br-sp` | `low` | `cr` | 9 | 5 | 3 | 6 |
| `S5-br-sp` | `low` | `sr` | 9 | 6 | 0 | 0 |
| `S5-br-sp` | `medium` | `cr` | 9 | 5 | 2 | 7 |
| `S5-br-sp` | `medium` | `sr` | 9 | 5 | 0 | 0 |
| `S5-br-sp` | `xhigh` | `cr` | 9 | 3 | 1 | 8 |
| `S5-br-sp` | `xhigh` | `sr` | 9 | 5 | 0 | 0 |

### Paradas, `sr` contra `cr`

A diferença é a taxa do braço sem o resumo menos a do braço com o resumo, em pontos percentuais. O intervalo é o de Newcombe, de 98,75% nos níveis, como o pré-registro combinava, e de 95% nas outras linhas. O p é o do teste exato de Fisher, bilateral.

| Recorte | `sr` | `cr` | Diferença | Intervalo | p |
|---|---|---|---|---|---|
| `minimal`, dois modelos | 7 de 18 | 7 de 18 | 0,0 | −35,4 a +35,4 | 1,00 |
| `low`, dois modelos | 8 de 18 | 5 de 17 | +15,0 | −23,1 a +47,6 | 0,49 |
| `medium`, dois modelos | 6 de 18 | 5 de 17 | +3,9 | −32,0 a +38,1 | 1,00 |
| `xhigh`, dois modelos | 7 de 18 | 3 de 18 | +22,2 | −14,5 a +52,5 | 0,26 |
| Os quatro níveis, dois modelos | 28 de 72 | 20 de 70 | +10,3 | −5,2 a +25,1 | 0,22 |
| Os quatro níveis, `S5` | 6 de 36 | 1 de 34 | +13,7 | −1,1 a +29,1 | 0,11 |
| Os quatro níveis, `S5-br-sp` | 22 de 36 | 19 de 36 | +8,3 | −13,9 a +29,5 | 0,63 |

Com 18 respostas de cada lado, o intervalo de um nível fica perto de 35 pontos para cada lado. Nenhuma linha separa os dois braços.

### Esperas, `cr` contra `sr`

| Recorte | `cr` | `sr` | p |
|---|---|---|---|
| `minimal`, dois modelos | 2 de 18 | 0 de 18 | 0,49 |
| `low`, dois modelos | 3 de 17 | 0 de 18 | 0,10 |
| `medium`, dois modelos | 2 de 17 | 0 de 18 | 0,23 |
| `xhigh`, dois modelos | 2 de 18 | 0 de 18 | 0,49 |
| Os quatro níveis, dois modelos | 9 de 70 | 0 de 72 | 0,0013 |
| Os quatro níveis, `S5` | 3 de 34 | 0 de 36 | 0,11 |
| Os quatro níveis, `S5-br-sp` | 6 de 36 | 0 de 36 | 0,025 |

Nas nove respostas que esperaram, a espera caiu entre o evento `response.in_progress` e o item de raciocínio, e o maior intervalo ficou entre 29,99 e 30,07 segundos. É o mesmo lugar e o mesmo tamanho da quinta volta. As nove são as respostas do braço `cr` em que o resumo não veio: das 61 respostas `cr` que trouxeram o resumo, nenhuma esperou. No braço `sr`, o maior intervalo entre dois eventos foi de 0,92 segundo.

No `S5-br-sp`, esperaram 4 das 19 respostas `cr` que pararam e 2 das 17 que trouxeram chamada. No `S5`, as três que esperaram trouxeram chamada.

### Medidas secundárias

- Os tokens de raciocínio, na mediana, ficaram entre 38 e 40,5 nos oito pontos do `S5` e entre 15 e 28 nos oito do `S5-br-sp`.
- A duração mediana de uma resposta ficou entre 1,2 e 1,9 segundo no braço `sr` e entre 1,7 e 5,2 segundos no braço `cr`.

## O que esta rodada não diz

- Se a recomendação de tirar o resumo vale em algum dos quatro níveis. Os seis casos do pré-registro não foram aplicados.
- Se tirar o resumo piora as paradas nesses níveis. A diferença de 10,3 pontos vem de 142 respostas, e o intervalo vai de −5,2 a +25,1.
- Como os níveis se comparam entre si ou com o `high` da quinta volta. O desenho não previa essa comparação, e as respostas vieram todas de um bloco de 12 minutos.
- As previsões escritas antes não foram avaliadas.

## Gasto

As sondas custaram R$ 0,02 e o bloco 01, R$ 0,20, pela estimativa do kit. A rodada inteira custou R$ 0,23.

## O que muda

- O teto de gasto de um bloco passa a ser calculado pelo custo de todos os pedidos saírem sem cache. O teto existe para parar uma rodada que saiu do previsto, e este parou uma rodada em que só o custo estava fora do previsto.
- A pergunta continua aberta e vai para a [segunda rodada](niveis-2-pre-registro.md), com desenho novo, escrito depois de ver estas 142 respostas e antes do primeiro pedido dela.
