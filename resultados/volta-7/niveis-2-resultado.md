# Volta 7, o Pi sem o resumo nos outros níveis de esforço: resultado da segunda rodada

Rodado em 22 de dezembro de 2026 (horário de Brasília), como combinado no [pré-registro](niveis-2-pre-registro.md). As duas filas da parte A partiram às 14:13. A do `S5` fechou às 14:36, e a do `S5-br-sp`, às 14:43. A fila da parte W partiu às 14:15 e fechou às 15:10. Foram 1.400 reenvios, todos com resposta válida, sem bloco interrompido e sem reposição. As duas partes chegaram ao fim, e a leitura combinada antes foi aplicada.

## O resultado em poucas linhas

- Nos quatro níveis que faltavam (`minimal`, `low`, `medium` e `xhigh`), a leitura caiu no caso em que a recomendação vale: quem usa o Pi com a Maritaca pela Responses pode tirar o pedido de resumo do raciocínio. A [recomendação](#a-recomendação), com a linha da configuração e as ressalvas, está mais abaixo.
- As paradas não pioraram além da margem combinada. Na soma dos quatro níveis e dos dois modelos, a resposta veio sem chamada de ferramenta em 139 de 600 reenvios sem o resumo e em 141 de 600 com ele. A diferença é de −0,3 ponto percentual, com intervalo de 95% de −5,1 a +4,5, abaixo da margem de 10 pontos.
- Nenhuma guarda caiu em "piora", nem a dos dois modelos nem a dos quatro níveis.
- Sem o resumo, nenhuma resposta esperou: 0 de 600 na parte A e 0 de 100 na parte W.
- Com o resumo pedido, a espera de 30 segundos apareceu nos quatro níveis: em 27 de 600 respostas da parte A e em 100 de 100 da parte W.
- Na parte A, o teste da espera passou em `medium` (8 respostas contra 0, de 150) e em `xhigh` (9 contra 0). Em `minimal` (6 contra 0) e em `low` (4 contra 0), não passou. Na parte W passou nos quatro níveis, com 20 de 20 contra 0 de 20 em cada um. Em `minimal` e `low`, portanto, o ganho que o teste confirma foi visto no `S5`, em pedidos escolhidos porque a resposta tinha esperado.
- A referência do dia valeu. No `high`, os pedidos da parte W esperaram em 20 de 20 reenvios com o resumo e em nenhum de 20 sem o campo.
- Na parte A, as 27 respostas que esperaram são as 27 em que o resumo foi pedido e não veio, como na quinta volta.
- Das quatro previsões escritas antes, três se confirmaram. A que não se confirmou dizia que, na parte A, o teste da espera passaria nos quatro níveis. Passou em dois.
- A rodada não mostra que as paradas ficam dentro da margem em cada nível sozinho. A leitura das paradas é a dos quatro níveis juntos, como o pré-registro combinou.

## O que rodou

A parte A reenviou o pedido que o Pi faz logo depois de gravar o passo 19 da cadeia de 30 passos, nas duas conversas de base, uma do `S5` e uma do `S5-br-sp`, com 18 paradas plantadas no histórico. Em cada um dos quatro níveis foram dois braços: `cr`, com o pedido como o Pi manda, e `sr`, como sai de um Pi configurado sem o resumo. São 16 pontos, com 75 respostas em cada um: 1.200 reenvios, em 40 blocos de 30 pedidos, 20 blocos por modelo.

A parte W reenviou os cinco pedidos do `S5` da [segunda medida da espera](../volta-5/espera-resumo-2-resultado.md), em cinco níveis: os quatro novos e o `high`, como referência do dia. Em cada nível foram dois braços: `auto`, com o resumo pedido, e `sem`, sem o campo. São 50 pontos, com 4 respostas em cada um: 200 reenvios, em 4 blocos de 50.

| Fila | Começo | Fim | Blocos | Respostas | Válidas |
|---|---|---|---|---|---|
| Parte A, `S5` | 14:13 | 14:36 | 20 | 600 | 600 |
| Parte A, `S5-br-sp` | 14:13 | 14:43 | 20 | 600 | 600 |
| Parte W | 14:15 | 15:10 | 4 | 200 | 200 |

No tráfego gravado, o `reasoning` de cada um dos 1.400 pedidos é o do desenho. Nenhuma resposta foi inválida.

Duas coisas sobre a agenda:

- A fila da parte W partiu 1 minuto e 44 segundos depois das outras duas. Na primeira tentativa, o nosso roteiro da fila montou o nome dos blocos sem o zero à esquerda, não achou o primeiro bloco e saiu antes de qualquer pedido. O nome foi corrigido e a fila partiu. Os pedidos, a ordem e os blocos são os do pré-registro. A correção foi gravada no roteiro com as outras duas filas no ar. Os 40 blocos delas saíram na ordem e com os pedidos do pré-registro. O passo de fecho dessas duas filas, que só registra o uso da conta e não reenvia nada, não ficou registrado. A regravação do roteiro é a causa provável.
- Cada bloco da parte W levou perto de 14 minutos, porque metade das respostas esperou 30 segundos. Os blocos 1 e 2 rodaram junto com a parte A. O bloco 3 começou 27 segundos antes de a parte A fechar, e daí em diante a parte W rodou sozinha. O pré-registro dizia que as três filas rodariam ao mesmo tempo. Isso valeu para a primeira metade da parte W.

## Parte A: as paradas

### Por ponto

Respostas válidas, respostas sem chamada de ferramenta (paradas), respostas que esperaram 25 segundos ou mais entre dois eventos do fluxo, e respostas em que o resumo veio:

| Modelo | Nível | Braço | Válidas | Paradas | Esperaram | Resumo veio |
|---|---|---|---|---|---|---|
| `S5` | `minimal` | `cr` | 75 | 5 | 1 | 74 |
| `S5` | `minimal` | `sr` | 75 | 4 | 0 | 0 |
| `S5` | `low` | `cr` | 75 | 8 | 0 | 75 |
| `S5` | `low` | `sr` | 75 | 7 | 0 | 0 |
| `S5` | `medium` | `cr` | 75 | 4 | 2 | 73 |
| `S5` | `medium` | `sr` | 75 | 4 | 0 | 0 |
| `S5` | `xhigh` | `cr` | 75 | 4 | 3 | 72 |
| `S5` | `xhigh` | `sr` | 75 | 7 | 0 | 0 |
| `S5-br-sp` | `minimal` | `cr` | 75 | 40 | 5 | 70 |
| `S5-br-sp` | `minimal` | `sr` | 75 | 37 | 0 | 0 |
| `S5-br-sp` | `low` | `cr` | 75 | 30 | 4 | 71 |
| `S5-br-sp` | `low` | `sr` | 75 | 35 | 0 | 0 |
| `S5-br-sp` | `medium` | `cr` | 75 | 26 | 6 | 69 |
| `S5-br-sp` | `medium` | `sr` | 75 | 22 | 0 | 0 |
| `S5-br-sp` | `xhigh` | `cr` | 75 | 24 | 6 | 69 |
| `S5-br-sp` | `xhigh` | `sr` | 75 | 23 | 0 | 0 |

### A leitura combinada

A diferença é a taxa do braço sem o resumo menos a do braço com o resumo, em pontos percentuais. O intervalo é o de Newcombe, com a confiança dita em cada linha. O p é o do teste exato de Fisher, bilateral.

| Recorte | `sr` | `cr` | Diferença | Intervalo | p | Leitura |
|---|---|---|---|---|---|---|
| Os quatro níveis, dois modelos (95%) | 139 de 600 (23,2%) | 141 de 600 (23,5%) | −0,3 | −5,1 a +4,5 | 0,95 | não piora além da margem |
| Os quatro níveis, `S5` (95%) | 22 de 300 (7,3%) | 21 de 300 (7,0%) | +0,3 | −3,9 a +4,6 | 1,00 | guarda: não caiu em piora |
| Os quatro níveis, `S5-br-sp` (95%) | 117 de 300 (39,0%) | 120 de 300 (40,0%) | −1,0 | −8,8 a +6,8 | 0,87 | guarda: não caiu em piora |
| `minimal`, dois modelos (98,75%) | 41 de 150 (27,3%) | 45 de 150 (30,0%) | −2,7 | −15,5 a +10,3 | 0,70 | guarda: não caiu em piora |
| `low`, dois modelos (98,75%) | 42 de 150 (28,0%) | 38 de 150 (25,3%) | +2,7 | −10,0 a +15,2 | 0,70 | guarda: não caiu em piora |
| `medium`, dois modelos (98,75%) | 26 de 150 (17,3%) | 30 de 150 (20,0%) | −2,7 | −13,9 a +8,6 | 0,66 | guarda: não caiu em piora |
| `xhigh`, dois modelos (98,75%) | 30 de 150 (20,0%) | 28 de 150 (18,7%) | +1,3 | −10,1 a +12,7 | 0,88 | guarda: não caiu em piora |

- A leitura principal é a primeira linha. Com p de 0,95 e o limite de cima do intervalo em +4,5 pontos, ela cai em "não piora além da margem".
- As guardas por modelo usam o mesmo teste, a 0,05. Nenhum dos dois modelos caiu em "piora".
- As guardas por nível usam o teste a 0,0125. Nenhum dos quatro níveis caiu em "piora".
- Num nível sozinho, o intervalo tem de 11 a 13 pontos para cada lado. O limite de cima passa de 10 pontos em `minimal`, `low` e `xhigh`, e fica em +8,6 em `medium`. Como o pré-registro avisava, a rodada não mostra, para um nível sozinho, que tirar o resumo deixa as paradas dentro da margem.

A primeira linha pode ser refeita com o [`analise/diferenca.mjs`](../../kit/analise/LEIA-ME.md) do kit:

```
node analise/diferenca.mjs --a 139/600 --b 141/600
```

O programa chama de "dentro da margem" o que aqui é "não piora além da margem".

Por modelo e nível, como descrição:

| Modelo | Nível | `sr` | `cr` | Diferença | Intervalo de 95% |
|---|---|---|---|---|---|
| `S5` | `minimal` | 4 de 75 (5,3%) | 5 de 75 (6,7%) | −1,3 | −10,0 a +7,2 |
| `S5` | `low` | 7 de 75 (9,3%) | 8 de 75 (10,7%) | −1,3 | −11,5 a +8,8 |
| `S5` | `medium` | 4 de 75 (5,3%) | 4 de 75 (5,3%) | 0,0 | −8,3 a +8,3 |
| `S5` | `xhigh` | 7 de 75 (9,3%) | 4 de 75 (5,3%) | +4,0 | −4,9 a +13,3 |
| `S5-br-sp` | `minimal` | 37 de 75 (49,3%) | 40 de 75 (53,3%) | −4,0 | −19,5 a +11,7 |
| `S5-br-sp` | `low` | 35 de 75 (46,7%) | 30 de 75 (40,0%) | +6,7 | −9,0 a +21,9 |
| `S5-br-sp` | `medium` | 22 de 75 (29,3%) | 26 de 75 (34,7%) | −5,3 | −19,8 a +9,5 |
| `S5-br-sp` | `xhigh` | 23 de 75 (30,7%) | 24 de 75 (32,0%) | −1,3 | −15,9 a +13,3 |

### As paradas bloco a bloco

Paradas em 15 respostas de cada braço, em cada bloco, na ordem em que as filas rodaram:

| Bloco | `S5`: nível | `cr` | `sr` | `S5-br-sp`: nível | `cr` | `sr` |
|---|---|---|---|---|---|---|
| 01 | `low` | 0 | 2 | `low` | 4 | 9 |
| 02 | `medium` | 0 | 1 | `minimal` | 6 | 7 |
| 03 | `minimal` | 1 | 0 | `xhigh` | 6 | 3 |
| 04 | `xhigh` | 1 | 1 | `medium` | 6 | 4 |
| 05 | `minimal` | 2 | 0 | `medium` | 3 | 4 |
| 06 | `medium` | 0 | 1 | `minimal` | 6 | 8 |
| 07 | `low` | 3 | 0 | `xhigh` | 4 | 3 |
| 08 | `xhigh` | 1 | 2 | `low` | 3 | 10 |
| 09 | `xhigh` | 1 | 2 | `low` | 7 | 6 |
| 10 | `minimal` | 0 | 2 | `medium` | 3 | 3 |
| 11 | `low` | 1 | 2 | `minimal` | 10 | 9 |
| 12 | `medium` | 2 | 1 | `xhigh` | 8 | 7 |
| 13 | `low` | 4 | 0 | `low` | 13 | 5 |
| 14 | `medium` | 1 | 1 | `minimal` | 10 | 7 |
| 15 | `minimal` | 1 | 0 | `xhigh` | 2 | 5 |
| 16 | `xhigh` | 1 | 1 | `medium` | 8 | 6 |
| 17 | `xhigh` | 0 | 1 | `medium` | 6 | 5 |
| 18 | `medium` | 1 | 0 | `low` | 3 | 5 |
| 19 | `low` | 0 | 3 | `xhigh` | 4 | 5 |
| 20 | `minimal` | 1 | 2 | `minimal` | 8 | 6 |

## Parte A: as esperas

Respostas que esperaram, `cr` contra `sr`, com os dois modelos juntos. O teste é o exato de Fisher, bilateral, a 0,0125. As duas últimas colunas trazem as contagens do braço `cr` por modelo, como descrição:

| Nível | `cr` | `sr` | p | Passa a 0,0125 | `S5`, `cr` | `S5-br-sp`, `cr` |
|---|---|---|---|---|---|---|
| `minimal` | 6 de 150 | 0 de 150 | 0,030 | não | 1 de 75 | 5 de 75 |
| `low` | 4 de 150 | 0 de 150 | 0,12 | não | 0 de 75 | 4 de 75 |
| `medium` | 8 de 150 | 0 de 150 | 0,0071 | sim | 2 de 75 | 6 de 75 |
| `xhigh` | 9 de 150 | 0 de 150 | 0,0035 | sim | 3 de 75 | 6 de 75 |

- No braço `sr`, nenhuma das 600 respostas esperou. O maior intervalo entre dois eventos de uma resposta `sr` foi de 1,3 segundo.
- No braço `cr`, esperaram 27 de 600: 6 de 300 no `S5` e 21 de 300 no `S5-br-sp`.
- Com 150 respostas de cada lado e nenhuma espera sem o resumo, o teste a 0,0125 só passa a partir de 8 esperas com o resumo. `medium` e `xhigh` chegaram lá. `minimal` e `low` ficaram com 6 e 4.

## Parte W

Respostas que esperaram, `auto` contra `sem`, em cada nível. O teste é o exato de Fisher, bilateral, a 0,01:

| Nível | `auto` | `sem` | p | Passa a 0,01 |
|---|---|---|---|---|
| `minimal` | 20 de 20 | 0 de 20 | 1,5 × 10⁻¹¹ | sim |
| `low` | 20 de 20 | 0 de 20 | 1,5 × 10⁻¹¹ | sim |
| `medium` | 20 de 20 | 0 de 20 | 1,5 × 10⁻¹¹ | sim |
| `high` (referência do dia) | 20 de 20 | 0 de 20 | 1,5 × 10⁻¹¹ | sim |
| `xhigh` | 20 de 20 | 0 de 20 | 1,5 × 10⁻¹¹ | sim |

- A referência do dia pedia, no `high`, pelo menos 15 de 20 esperas no braço `auto` e nenhuma no braço `sem`. Vieram 20 e nenhuma. A referência vale, e os testes da parte W são usados.
- Nos quatro níveis novos o resultado foi o mesmo do `high`: as 20 respostas com o resumo pedido esperaram, e nenhuma das 20 sem o campo esperou.
- Cada um dos cinco pedidos esperou nos 4 reenvios de cada nível com o resumo pedido, e em nenhum sem o campo.
- Nas 100 respostas do braço `auto`, o resumo foi pedido e não veio.

## O que cada nível recebe

O pré-registro tem seis casos, e para cada nível vale o primeiro que couber.

- Caso 1, não recomendamos: pede "piora" nas paradas, na soma, em um dos modelos ou no nível. Não coube em nenhum nível.
- Caso 2, tirar o resumo não basta: pede alguma espera numa resposta sem o resumo, no braço `sr` da parte A ou no braço `sem` da parte W. Não houve nenhuma, em 150 e em 20 respostas de cada nível. Não coube em nenhum nível.
- Caso 3, a recomendação vale: pede a soma em "não piora além da margem" e a espera vinda com o resumo pelo teste, no nível, numa das duas partes. Coube nos quatro.

| Nível | Paradas no nível, `sr` contra `cr` | Intervalo do nível (98,75%) | Espera na parte A, `cr` contra `sr` | Espera na parte W, `auto` contra `sem` | Caso |
|---|---|---|---|---|---|
| `minimal` | 41 contra 45 de 150 | −15,5 a +10,3 | 6 contra 0 de 150, o teste não passa | 20 contra 0 de 20, o teste passa | 3, pela parte W |
| `low` | 42 contra 38 de 150 | −10,0 a +15,2 | 4 contra 0 de 150, o teste não passa | 20 contra 0 de 20, o teste passa | 3, pela parte W |
| `medium` | 26 contra 30 de 150 | −13,9 a +8,6 | 8 contra 0 de 150, o teste passa | 20 contra 0 de 20, o teste passa | 3, pelas duas partes |
| `xhigh` | 30 contra 28 de 150 | −10,1 a +12,7 | 9 contra 0 de 150, o teste passa | 20 contra 0 de 20, o teste passa | 3, pelas duas partes |

O que vale para os quatro níveis:

- As paradas foram lidas com os quatro níveis juntos: 139 contra 141 de 600, "não piora além da margem". As contagens e o intervalo de cada nível, na tabela, são descrição.
- Cada nível teve 300 respostas válidas na parte A, 150 por braço, e 40 na parte W, 20 por braço.
- Onde foi medido: a parte A, nestes dois modelos, neste ponto de duas conversas; a parte W, em cinco pedidos do `S5`; tudo com pedidos gravados com o Pi 1.8.0.

Em `minimal` e `low`, o teste da espera só passou na parte W. Nesses dois níveis, o ganho que o teste confirma foi visto no `S5`, em pedidos escolhidos porque a resposta tinha esperado. Na parte A a espera também só apareceu com o resumo pedido, em 6 e em 4 respostas de 150, sem chegar ao número que o teste pedia.

## As previsões

- Paradas: a soma dos quatro níveis cairia em "não piora além da margem". Confirmada: −0,3 ponto, com limite de cima em +4,5.
- Nenhuma resposta sem o resumo esperaria, em nenhuma das duas partes. Confirmada: 0 de 600 e 0 de 100.
- Na parte A, a espera viria com o resumo pelo teste nos quatro níveis. Não confirmada: o teste passou em `medium` e `xhigh`, e não passou em `minimal` e `low`.
- Na parte W, a referência do dia valeria, e no `xhigh` a espera viria com o resumo pelo teste. Confirmada.

## As medidas secundárias

- A chamada que veio. No `S5-br-sp`, todas as respostas com chamada trouxeram a leitura do arquivo do passo seguinte: 180 de 180 no braço `cr` e 183 de 183 no `sr`. No `S5`, a resposta esperada tem duas chamadas, a gravação do passo 20 com o conteúdo certo e a leitura do arquivo seguinte. Ela veio em 276 das 279 respostas com chamada do braço `cr` e em 276 das 278 do `sr`. Das outras cinco, três gravaram o passo e não leram o arquivo seguinte, uma gravou conteúdo errado e uma listou uma pasta depois das duas chamadas.
- Os tokens de raciocínio, na mediana: 38 nos oito pontos do `S5`, e de 18 a 24 nos oito do `S5-br-sp`. Na parte W, 14 nos dois braços.
- Se o resumo veio. Com o resumo pedido, em 573 de 600 respostas da parte A e em nenhuma de 100 da parte W. Sem o pedido, em nenhuma de 700.
- A duração de uma resposta, na mediana por ponto da parte A: de 0,9 a 1,1 segundo no braço `sr` e de 1,5 a 1,7 segundo no braço `cr`. Na parte W, 1,0 segundo no braço `sem` e 31,0 segundos no braço `auto`.
- A entrada veio do cache em 1.188 dos 1.200 pedidos da parte A e em 118 dos 200 da parte W.

## O que as respostas mostram

Leituras feitas depois dos dados.

- A espera tem o mesmo lugar e o mesmo tamanho da quinta volta. Nas 127 respostas que esperaram, a espera caiu entre o evento `response.in_progress` e o item de raciocínio. O maior intervalo ficou entre 29,96 e 30,11 segundos na parte A e entre 29,95 e 30,12 na parte W.
- Na parte A, as 27 respostas que esperaram são as 27 do braço `cr` em que o resumo não veio. Das 573 que trouxeram o resumo, nenhuma esperou.
- Sem o resumo, cada resposta chega cerca de meio segundo antes. Na mediana dos quatro níveis, a resposta levou 1,1 segundo sem o resumo e 1,7 com ele no `S5`, e 1,0 contra 1,5 no `S5-br-sp`.
- No `S5-br-sp`, a espera veio mais nas respostas que pararam: 15 das 120 paradas do braço `cr` esperaram, contra 6 das 180 respostas com chamada. No `S5` foram 2 de 21 e 4 de 279. A quinta volta tinha visto a mesma direção no `S5-br-sp`, com menos respostas. Cinco das 21 respostas do `S5-br-sp` que esperaram tinham 2 tokens de raciocínio.
- Os blocos como unidade. O pré-registro avisava que, se respostas vizinhas não forem independentes, os intervalos saem mais estreitos do que deveriam. Refizemos a leitura principal tomando cada um dos 40 blocos como uma medida: a diferença média entre os braços, bloco a bloco, é de −0,3 ponto, com intervalo de 95% de −5,7 a +5,1. Sorteando os blocos com reposição, o intervalo vai de −5,5 a +4,8. O limite de cima continua abaixo da margem de 10 pontos.
- Um ponto teve blocos desiguais. No `S5-br-sp`, em `low`, com o resumo, as paradas dos cinco blocos foram 4, 3, 7, 13 e 3 em 15. Cinco blocos com a mesma taxa dariam uma diferença desse tamanho em menos de 1 em mil sorteios. Nos outros 15 pontos, o mesmo teste não separa os cinco blocos de uma taxa só (menor p de 0,07). No bloco das 13 paradas, os textos das paradas variaram, e o braço `sr` do mesmo bloco teve 5 em 15.

## A recomendação

A recomendação da [quinta volta](../volta-5/sem-resumo-resultado.md#a-recomendação) valia para o esforço `high`. Pelo caso 3, ela passa a valer também em `minimal`, `low`, `medium` e `xhigh`: quem usa o Pi com a Maritaca pela Responses pode tirar o pedido de resumo do raciocínio.

Para o esforço seguir o nível escolhido no Pi, o campo é o `samplingParamsByThinkingLevel`, no `models.json`, dentro do modelo, com uma entrada por nível:

```json
"samplingParamsByThinkingLevel": {
  "minimal": { "reasoning": { "effort": "minimal" } },
  "low": { "reasoning": { "effort": "low" } },
  "medium": { "reasoning": { "effort": "medium" } },
  "high": { "reasoning": { "effort": "high" } },
  "xhigh": { "reasoning": { "effort": "xhigh" } }
}
```

- O que se ganha. A espera de 30 segundos deixou de aparecer: nenhuma em 700 respostas sem o resumo, contra 27 em 600 e 100 em 100 com ele. Cada resposta chega cerca de meio segundo antes.
- O que se perde. O texto que o Pi mostra como pensamento do modelo.
- O que fica igual. No ponto medido, as paradas ficaram como estavam: 139 de 600 sem o resumo, contra 141 de 600 com ele. O raciocínio cifrado continua sendo pedido: o campo `include` do pedido não muda.
- As ressalvas. A leitura das paradas é a dos quatro níveis juntos. Num nível sozinho, o intervalo ainda admite uma piora de 8,6 a 15,2 pontos, conforme o nível. Em `minimal` e `low`, o teste da espera só passou nos pedidos da parte W, que são do `S5` e foram escolhidos porque a resposta tinha esperado.
- Cada nível precisa da sua entrada. Um nível que não está na lista continua saindo com o `summary`. O exemplo da quinta volta não tinha a entrada `xhigh`, e com ele o nível `xhigh` continuava pedindo o resumo.
- O que o Pi manda com este campo, por nível, foi conferido no corpo do pedido, contra o servidor que imita a API. Os níveis `high`, `minimal` e `off` são as sondas R17 a R19 do [levantamento do kit](../../kit/pi/capturas/LEIA-ME.md). Os outros foram conferidos junto com esta rodada, com o Pi 1.8.0 e com o 1.11.0, com o mesmo resultado nas duas versões:

  | Nível escolhido no Pi | O campo | `reasoning` no corpo do pedido |
  |---|---|---|
  | `low` | com as cinco entradas | `{"effort":"low"}` |
  | `medium` | com as cinco entradas | `{"effort":"medium"}` |
  | `xhigh` | com as cinco entradas | `{"effort":"xhigh"}` |
  | `xhigh` | sem a entrada `xhigh` | `{"effort":"xhigh","summary":"auto"}` |

  Nas quatro, o `include` saiu igual ao da referência. São as sondas R21 a R24 do levantamento do kit, que entraram nele depois deste resultado.
- Onde foi medida. Pedidos gravados com o Pi 1.8.0, no esforço `high`, reenviados com o nível trocado: `S5` e `S5-br-sp`, num ponto da cadeia de 30 passos, e cinco pedidos do `S5`. Nenhuma execução inteira do Pi rodou nesses níveis contra a API.

## Limites

- O desenho foi escrito depois de ver as 142 respostas da primeira rodada. Elas ficaram fora da conta, mas a escolha de juntar os níveis foi feita conhecendo as taxas delas.
- A conclusão das paradas vale para os quatro níveis juntos. Num nível sozinho, o que se mediu admite uma piora de 8,6 a 15,2 pontos, conforme o nível.
- A parte A mede um ponto de duas conversas, uma por modelo. Cada taxa vem de reenvios de um pedido só, e a conclusão vale para essas duas bases.
- As duas conversas foram gravadas no esforço `high`. O reenvio muda o esforço do pedido, e o histórico continua sendo o que o `high` produziu. Numa conversa feita desde o começo em outro nível, o raciocínio de cada passo poderia ter saído diferente.
- As paradas plantadas são textos escritos para o experimento. Os corpos `sr` foram montados tirando o resumo de um histórico gravado com resumo.
- A base do `S5` pela Responses tem duas chamadas por resposta, e os anúncios plantados não combinam com ela, como a terceira volta registrou.
- Dentro de um bloco, os mesmos dois pedidos se alternam por alguns minutos, e as respostas vizinhas não se mostraram de todo independentes: um ponto teve blocos desiguais. A leitura com o bloco como unidade, feita depois dos dados, chega à mesma classe, com um intervalo um pouco mais largo.
- As respostas de um modelo num nível vêm de cinco blocos, espalhados ao longo dos 23 minutos da fila do `S5` e dos 30 da fila do `S5-br-sp`. O que mudar com a hora aparece misturado com a ordem dos blocos.
- A parte W usa cinco pedidos de cinco conversas do `S5`, de uma tarefa mecânica com contexto pequeno, escolhidos porque a resposta esperou. Ela não diz com que frequência a espera aparece no uso.
- O pré-registro previa as três filas ao mesmo tempo. A fila da parte W partiu 1 minuto e 44 segundos depois das outras, e a segunda metade dela rodou sozinha.
- A [documentação da Maritaca](https://github.com/maritaca-ai/maritalk-api/blob/6aaf539e58c3ef3dc8ba740afb478817f839dbac/documentation/docs/pt/raciocinio.md) diz que `minimal` equivale a `low` e que `high` equivale a `xhigh`. A rodada mediu os quatro nomes como o Pi os manda e não compara um nível com outro.
- Nenhum nível acima de `xhigh` foi medido.
- Quem olha de fora vê a resposta sem chamada, a espera, o resumo que falta e os tokens que a resposta informa. O que o serviço faz com cada nível de esforço, com o resumo ou com o cache, só a Maritaca vê.
- Os pedidos foram gravados com o Pi 1.8.0, no Windows.

## Gasto

Pela estimativa do kit, a rodada custou R$ 1,11: R$ 0,45 na fila do `S5`, R$ 0,50 na do `S5-br-sp` e R$ 0,15 na parte W. Os tetos das três filas eram de R$ 2,00, R$ 2,30 e R$ 0,45. Na parte A, o custo ficou perto de R$ 0,0008 por pedido, com a entrada vinda do cache em 1.188 de 1.200 pedidos. No bloco da primeira rodada tinha sido de R$ 0,0014.

## O que isso muda

- Para quem usa o Pi com a Maritaca pela Responses. A [recomendação](#a-recomendação) de tirar o pedido de resumo deixa de valer só para o `high`. A linha da configuração precisa de uma entrada para cada nível que a pessoa usa.
- Para quem escreve um cliente da Responses. O pedido sem o campo `summary` foi aceito nos cinco nomes de nível, e nenhuma das 700 respostas a ele esperou.
- Para a Maritaca:
  - A espera apareceu nos cinco níveis, só com `summary` no pedido, sempre com 30 segundos e sempre sem o resumo no fim: 27 de 600 e 100 de 100 com o campo, contra 0 de 700 sem ele.
  - Os cinco pedidos da parte W esperaram em todos os 100 reenvios com o campo, nos cinco níveis. Para esses pedidos, trocar o nível não mudou nada na espera.
  - O mesmo pedido, reenviado em blocos de até dois minutos espalhados por meia hora, deu de 3 a 13 paradas em 15 num dos pontos do `S5-br-sp`.
  - Os identificadores das respostas que esperaram estão guardados e vão em particular.
