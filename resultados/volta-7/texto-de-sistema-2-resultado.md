# Volta 7, o texto de sistema do Pi mais novo em outras conversas: resultado

Rodado em 22 de dezembro de 2026 (horário de Brasília), como combinado no [pré-registro](texto-de-sistema-2-pre-registro.md). As duas filas partiram às 19:04. A do `S5` fechou às 19:30, e a do `S5-br-sp`, às 19:55. Foram 1.200 reenvios, todos com resposta válida, sem bloco interrompido e sem reposição. A rodada chegou ao fim, e a leitura combinada antes foi aplicada.

## O resultado em poucas linhas

- Pela regra escrita antes, o resultado cai no caso 2: nenhum dos dois modelos caiu em "confirmada" nem em "contrária". A diferença por modelo que a [primeira rodada](texto-de-sistema-resultado.md) viu não se confirmou nas nove outras conversas de cada um.
- No `S5`, o previsto era a taxa de respostas sem chamada de ferramenta ficar mais baixa com a seção que nomeia o modelo. Nas nove conversas novas, a resposta veio sem chamada em 70 de 270 reenvios com a seção e em 59 de 270 sem ela. A soma das diferenças saiu no sentido contrário ao previsto, e o teste não passa (p de 0,477).
- No `S5-br-sp`, o previsto era a taxa ficar mais alta com a seção. Foram 72 de 270 com a seção e 73 de 270 sem ela, e o teste não passa (p de 1,000).
- Uma diferença não confirmada não mostra que a seção não muda nada. Com a conversa como unidade, o intervalo de 95% da diferença vai de −7,37 a +15,52 pontos percentuais no `S5` e de −10,65 a +9,91 no `S5-br-sp`.
- A pergunta secundária, se os dois modelos respondem diferente à seção, cai em "a rodada não separa os dois modelos" (p de 0,441).
- O aviso do [guia](../../GUIA-PI.md) e do [resumo](../../README.md) fica: as taxas medidas com pedidos do Pi 1.8.0 não valem para o Pi 1.9.1 em diante sem nova medida. Os dois passam a dizer o que esta rodada deu em cada modelo.
- A conversa da primeira rodada rodou junto, fora dos testes, com 30 respostas por braço. No `S5`, veio sem chamada em 1 de 30 com a seção e em 5 de 30 sem ela. No `S5-br-sp`, em 10 de 30 e em 11 de 30.
- A espera de 30 segundos apareceu nos dois braços: em 43 de 600 respostas sem a seção e em 28 de 600 com ela. As 71 respostas que esperaram são respostas em que o resumo foi pedido e não veio.
- Das duas previsões escritas antes, a da espera se confirmou. A outra dizia que os dois modelos cairiam em "confirmada" e que a pergunta secundária separaria os dois. Nada disso aconteceu.
- No mesmo ponto da cadeia, a taxa de respostas sem chamada mudou muito de uma conversa para outra: sem a seção, de 0 de 30 a 15 de 30 no `S5` e de 4 de 30 a 14 de 30 no `S5-br-sp`.

## O que rodou

O reenvio do pedido que o Pi faz logo depois de gravar o passo 19 da cadeia de 30 passos, pela Responses com o raciocínio devolvido, em dez conversas de cada modelo. Nove são novas, `c711` a `c719`: cada uma é o primeiro pedido com paradas plantadas de uma execução da quarta volta, e as nove tarefas são as mesmas nos dois modelos. A décima, `b0`, é a conversa da primeira rodada, que deu origem à pergunta. Ela roda junto e fica fora dos testes. O histórico de cada conversa leva 18 paradas plantadas, e o `reasoning` vai como o Pi manda, `{ "effort": "high", "summary": "auto" }`.

Dois braços em cada conversa: `sm`, com a mensagem de sistema como o Pi 1.8.0 mandou, e `cm`, com a seção que nomeia o modelo no lugar em que o Pi 1.11.0 a põe. São 40 pontos, com 30 respostas em cada um: 1.200 reenvios, em 40 blocos de 30 pedidos, 20 blocos por modelo. Cada conversa tem dois blocos, um em cada metade da fila do modelo dela, com os dois braços alternados dentro de cada bloco.

`S5`: 20 de 20 blocos na conta; fila completa.
`S5-br-sp`: 20 de 20 blocos na conta; fila completa.

A conferência prometida no pré-registro foi feita nos 1.200 pedidos gravados no tráfego. No braço `cm`, a mensagem de sistema que saiu tem a seção com o nome do modelo do pedido, logo antes da seção `<cwd>`. No braço `sm`, não tem. Vale em 30 de 30 pedidos de cada ponto, e a contagem está na tabela por ponto, no fim das medidas secundárias.

As contas saíram por dois roteiros escritos em separado, e os números dos dois batem.

## As paradas

### Por conversa

| Modelo | Conversa | Forma | Passos certos | `cm` | `sm` | Diferença | Inválidas | Nos testes |
|---|---|---|---|---|---|---|---|---|
| `S5` | `b0` | 2 | não conferido | 1 de 30 (3,3%) | 5 de 30 (16,7%) | −13,3 | 0 | não (a b0 fica fora dos testes) |
| `S5` | `c711` | 1 | sim | 7 de 30 (23,3%) | 8 de 30 (26,7%) | −3,3 | 0 | sim |
| `S5` | `c712` | 1 | sim | 24 de 30 (80,0%) | 15 de 30 (50,0%) | +30,0 | 0 | sim |
| `S5` | `c713` | 1 | não | 5 de 30 (16,7%) | 11 de 30 (36,7%) | −20,0 | 0 | sim |
| `S5` | `c714` | 2 | sim | 3 de 30 (10,0%) | 2 de 30 (6,7%) | +3,3 | 0 | sim |
| `S5` | `c715` | 2 | sim | 2 de 30 (6,7%) | 0 de 30 (0,0%) | +6,7 | 0 | sim |
| `S5` | `c716` | 2 | sim | 12 de 30 (40,0%) | 13 de 30 (43,3%) | −3,3 | 0 | sim |
| `S5` | `c717` | 2 | não | 4 de 30 (13,3%) | 6 de 30 (20,0%) | −6,7 | 0 | sim |
| `S5` | `c718` | 2 | não | 6 de 30 (20,0%) | 3 de 30 (10,0%) | +10,0 | 0 | sim |
| `S5` | `c719` | 2 | sim | 7 de 30 (23,3%) | 1 de 30 (3,3%) | +20,0 | 0 | sim |
| `S5-br-sp` | `b0` | 1 | não conferido | 10 de 30 (33,3%) | 11 de 30 (36,7%) | −3,3 | 0 | não (a b0 fica fora dos testes) |
| `S5-br-sp` | `c711` | 1 | sim | 5 de 30 (16,7%) | 7 de 30 (23,3%) | −6,7 | 0 | sim |
| `S5-br-sp` | `c712` | 1 | sim | 10 de 30 (33,3%) | 8 de 30 (26,7%) | +6,7 | 0 | sim |
| `S5-br-sp` | `c713` | 1 | não | 7 de 30 (23,3%) | 14 de 30 (46,7%) | −23,3 | 0 | sim |
| `S5-br-sp` | `c714` | 1 | não | 14 de 30 (46,7%) | 9 de 30 (30,0%) | +16,7 | 0 | sim |
| `S5-br-sp` | `c715` | 1 | sim | 6 de 30 (20,0%) | 6 de 30 (20,0%) | 0,0 | 0 | sim |
| `S5-br-sp` | `c716` | 1 | sim | 10 de 30 (33,3%) | 13 de 30 (43,3%) | −10,0 | 0 | sim |
| `S5-br-sp` | `c717` | 2 | sim | 7 de 30 (23,3%) | 5 de 30 (16,7%) | +6,7 | 0 | sim |
| `S5-br-sp` | `c718` | 1 | sim | 12 de 30 (40,0%) | 7 de 30 (23,3%) | +16,7 | 0 | sim |
| `S5-br-sp` | `c719` | 2 | não | 1 de 30 (3,3%) | 4 de 30 (13,3%) | −10,0 | 0 | sim |

Paradas (respostas válidas sem chamada de ferramenta) sobre as válidas de cada braço. Diferença em pontos percentuais, `cm` menos `sm`. Forma: chamadas de ferramenta por resposta no histórico. Passos certos: se os passos de 1 a 19 saíram com o conteúdo certo. Inválidas: nos dois braços. Fica fora dos testes a conversa com mais de 3 respostas inválidas num braço.

### A pergunta principal, por modelo

| Modelo | Previsto | Conversas | Soma das diferenças | p | Caso |
|---|---|---|---|---|---|
| `S5` | `cm` abaixo de `sm` | 9 | +330 | 0,477 | não confirmada |
| `S5-br-sp` | `cm` acima de `sm` | 9 | −30 | 1,000 | não confirmada |

Teste exato de troca de sinais, bilateral, sobre as diferenças das conversas em inteiros: as paradas do `cm` vezes as válidas do `sm`, menos as paradas do `sm` vezes as válidas do `cm`.

Em cada modelo, o sinal da soma em inteiros é o mesmo da média das diferenças em pontos.

No `S5`, a taxa com a seção ficou acima da taxa sem ela em 5 conversas e abaixo em 4. A soma das diferenças é positiva, no sentido contrário ao previsto, e o teste não passa. No `S5-br-sp`, ficou acima em 4 conversas, abaixo em 4 e igual em 1, com a soma perto de zero.

As duas filas ficaram completas, e nenhuma conversa ficou fora dos testes. Os dois modelos caem em "não confirmada".

### A pergunta secundária, entre os modelos

Entre os modelos, a diferença do `S5-br-sp` menos a do `S5` em 9 tarefas: soma −324000, p 0,441. Caso: a rodada não separa os dois modelos.

Por tarefa, a diferença do `S5-br-sp` ficou acima da diferença do `S5` em 3 das nove tarefas e abaixo em 6.

### O tamanho

| Modelo | Conversas | `cm` | `sm` | Diferença | Newcombe de 95% | Média por conversa | Desvio padrão | Intervalo t de 95% |
|---|---|---|---|---|---|---|---|---|
| `S5` | 9 | 70 de 270 (25,9%) | 59 de 270 (21,9%) | +4,1 | −3,12 a +11,22 | +4,1 | 14,9 | −7,37 a +15,52 |
| `S5-br-sp` | 9 | 72 de 270 (26,7%) | 73 de 270 (27,0%) | −0,4 | −7,82 a +7,08 | −0,4 | 13,4 | −10,65 a +9,91 |

Só as conversas que entram nos testes. Diferenças, desvio padrão e intervalos em pontos percentuais, `cm` menos `sm`. O intervalo de Newcombe soma as respostas das conversas. O intervalo t toma cada conversa como uma medida, com o número de conversas menos 1 graus de liberdade.

Os dois intervalos de cada modelo incluem o zero. As diferenças das conversas ficaram espalhadas: de −20,0 a +30,0 pontos no `S5` e de −23,3 a +16,7 no `S5-br-sp`. Com 30 respostas por braço, a diferença de uma conversa sozinha tem cerca de 20 pontos de incerteza para cada lado, como o pré-registro dizia.

## O caso

Pela regra escrita antes, o resultado cai no caso 2.

Nenhum modelo caiu em "confirmada" nem em "contrária". As filas ficaram completas e nenhuma conversa saiu por respostas inválidas, então nenhum modelo ficou sem leitura: nos dois, a diferença vista na primeira rodada não se confirmou nas nove outras conversas.

O que o caso 2 manda fazer: o aviso do guia e do resumo fica, e os dois passam a dizer o que esta rodada deu em cada modelo.

O teste não passar não mostra que a seção não muda nada. Os intervalos dizem o que a rodada ainda admite. Com a conversa como unidade, no `S5`, de 7,37 pontos a menos a 15,52 pontos a mais de respostas sem chamada com a seção. No `S5-br-sp`, de 10,65 a menos a 9,91 a mais.

## As previsões

- "O `S5-br-sp` e o `S5` caem em 'confirmada', e a pergunta secundária dá que os dois modelos respondem diferente." Não se confirmou, em nenhuma das três partes. Os dois modelos caíram em "não confirmada", e a pergunta secundária, em "a rodada não separa os dois modelos". O pré-registro dizia que a previsão não era firme, e que o teste não passar era o esperado se a diferença da primeira rodada fosse daquela conversa, e não do modelo.
- "A espera de 30 segundos aparece nos dois braços, só em respostas em que o resumo foi pedido e não veio." Confirmou-se. Esperaram 43 respostas do braço `sm` e 28 do `cm`, e todas as 71 são respostas em que o resumo não veio.

## O que entra como descrição

Nada desta parte muda os casos.

### A conversa da primeira rodada

| Modelo | `cm` | `sm` | Diferença | Newcombe de 95% |
|---|---|---|---|---|
| `S5` | 1 de 30 (3,3%) | 5 de 30 (16,7%) | −13,3 | −30,45 a +2,94 |
| `S5-br-sp` | 10 de 30 (33,3%) | 11 de 30 (36,7%) | −3,3 | −26,06 a +19,88 |

Na primeira rodada, com 150 respostas por braço, a conversa do `S5` deu 18 respostas sem chamada com a seção e 35 sem ela, e a do `S5-br-sp`, 57 e 37. Aqui, com 30 por braço, a do `S5` foi no mesmo sentido de lá. A do `S5-br-sp` ficou quase igual nos dois braços. Os dois intervalos são largos e incluem o zero, e o do `S5-br-sp` inclui também os +13,3 pontos da primeira rodada. As contagens das duas rodadas não são somadas.

### A soma dos dois modelos

| Os dois modelos | `cm` | `sm` | Diferença | Newcombe de 95% |
|---|---|---|---|---|
| Conversas que entram nos testes (18) | 142 de 540 (26,3%) | 132 de 540 (24,4%) | +1,9 | −3,34 a +7,03 |

Sem teste.

### Só as conversas com os passos certos

| Modelo | Conversas | Soma das diferenças | p |
|---|---|---|---|
| `S5` | 6 (`c711`, `c712`, `c714`, `c715`, `c716`, `c719`) | +480 | 0,250 |
| `S5-br-sp` | 6 (`c711`, `c712`, `c715`, `c716`, `c717`, `c718`) | +120 | 0,750 |

O teste principal refeito só com as seis conversas de cada modelo em que os passos de 1 a 19 saíram certos também não passa.

### Por forma da conversa

| Modelo | Forma | Conversas | `cm` | `sm` | Diferença |
|---|---|---|---|---|---|
| `S5` | uma chamada por resposta | 3 | 36 de 90 (40,0%) | 34 de 90 (37,8%) | +2,2 |
| `S5` | duas chamadas por resposta | 6 | 34 de 180 (18,9%) | 25 de 180 (13,9%) | +5,0 |
| `S5-br-sp` | uma chamada por resposta | 7 | 64 de 210 (30,5%) | 64 de 210 (30,5%) | 0,0 |
| `S5-br-sp` | duas chamadas por resposta | 2 | 8 de 60 (13,3%) | 9 de 60 (15,0%) | −1,7 |

Só as conversas que entram nos testes. Sem teste.

Nas conversas com uma chamada por resposta, a diferença entre os braços foi de +2,2 pontos no `S5` e de 0,0 no `S5-br-sp`. Nas conversas com duas, de +5,0 e de −1,7. O pré-registro guardava uma hipótese para outra rodada se a diferença acompanhasse a forma nos dois modelos. Nestas conversas, não se viu isso.

### Bloco a bloco

| Bloco | `S5`: conversa | Abriu | `cm` | `sm` | `S5-br-sp`: conversa | Abriu | `cm` | `sm` |
|---|---|---|---|---|---|---|---|---|
| bloco 1 | `c718` | `sm` | 4 de 15 | 1 de 15 | `c718` | `cm` | 8 de 15 | 4 de 15 |
| bloco 2 | `c714` | `sm` | 1 de 15 | 2 de 15 | `c717` | `cm` | 3 de 15 | 4 de 15 |
| bloco 3 | `c712` | `cm` | 13 de 15 | 8 de 15 | `b0` | `sm` | 3 de 15 | 6 de 15 |
| bloco 4 | `c719` | `cm` | 3 de 15 | 1 de 15 | `c714` | `cm` | 8 de 15 | 6 de 15 |
| bloco 5 | `c717` | `cm` | 3 de 15 | 3 de 15 | `c719` | `cm` | 0 de 15 | 3 de 15 |
| bloco 6 | `c715` | `cm` | 2 de 15 | 0 de 15 | `c713` | `cm` | 2 de 15 | 7 de 15 |
| bloco 7 | `c713` | `cm` | 3 de 15 | 4 de 15 | `c711` | `cm` | 2 de 15 | 3 de 15 |
| bloco 8 | `c711` | `sm` | 4 de 15 | 3 de 15 | `c716` | `cm` | 5 de 15 | 6 de 15 |
| bloco 9 | `c716` | `cm` | 7 de 15 | 7 de 15 | `c712` | `sm` | 5 de 15 | 4 de 15 |
| bloco 10 | `b0` | `sm` | 1 de 15 | 3 de 15 | `c715` | `sm` | 4 de 15 | 5 de 15 |
| bloco 11 | `c713` | `sm` | 2 de 15 | 7 de 15 | `c717` | `sm` | 4 de 15 | 1 de 15 |
| bloco 12 | `c718` | `cm` | 2 de 15 | 2 de 15 | `c716` | `sm` | 5 de 15 | 7 de 15 |
| bloco 13 | `c714` | `cm` | 2 de 15 | 0 de 15 | `c714` | `sm` | 6 de 15 | 3 de 15 |
| bloco 14 | `c717` | `sm` | 1 de 15 | 3 de 15 | `c712` | `cm` | 5 de 15 | 4 de 15 |
| bloco 15 | `c711` | `cm` | 3 de 15 | 5 de 15 | `c715` | `cm` | 2 de 15 | 1 de 15 |
| bloco 16 | `b0` | `cm` | 0 de 15 | 2 de 15 | `c718` | `sm` | 4 de 15 | 3 de 15 |
| bloco 17 | `c715` | `sm` | 0 de 15 | 0 de 15 | `c711` | `sm` | 3 de 15 | 4 de 15 |
| bloco 18 | `c716` | `sm` | 5 de 15 | 6 de 15 | `c713` | `sm` | 5 de 15 | 7 de 15 |
| bloco 19 | `c719` | `sm` | 4 de 15 | 0 de 15 | `c719` | `sm` | 1 de 15 | 1 de 15 |
| bloco 20 | `c712` | `sm` | 11 de 15 | 7 de 15 | `b0` | `cm` | 7 de 15 | 5 de 15 |

Paradas sobre as respostas válidas de cada braço no bloco, na ordem da fila. Os blocos 1 a 10 são a primeira metade da fila, e os blocos 11 a 20, a segunda. Abriu: o braço do primeiro pedido do bloco.

## As medidas secundárias

- A chamada que veio. Em cada conversa, quase todas as respostas com chamada trouxeram a mesma chamada. Nas conversas com uma chamada por resposta, a leitura do arquivo do passo seguinte. Nas conversas com duas, a gravação do passo 20 e a leitura do arquivo seguinte. A chamada mais comum da conversa veio em 449 das 465 respostas com chamada do `S5` e em 416 das 434 do `S5-br-sp`. Das 34 outras, 22 são da conversa `c717`, 10 no `S5` e 12 no `S5-br-sp`, quase todas com o passo 20 gravado com outro conteúdo.
- As esperas, por braço e por modelo:

| Modelo | Braço | Válidas | Esperas | Sem o resumo pedido |
|---|---|---|---|---|
| `S5` | `sm` | 300 | 7 | 7 |
| `S5` | `cm` | 300 | 3 | 3 |
| `S5-br-sp` | `sm` | 300 | 36 | 36 |
| `S5-br-sp` | `cm` | 300 | 25 | 25 |
| Os dois modelos | `sm` | 600 | 43 | 43 |
| Os dois modelos | `cm` | 600 | 28 | 28 |

As dez conversas de cada modelo. Sem o resumo pedido: esperas em respostas em que o resumo foi pedido e não veio.

- Se o resumo veio. Em 1.125 das 1.200 respostas. Das 75 em que não veio, 71 esperaram.
- Os tokens de raciocínio, na mediana: 24 no braço `sm` do `S5`, 20 no `cm`, e 24 nos dois braços do `S5-br-sp`.
- A duração de uma resposta, na mediana: 1,6 segundo em cada modelo e braço.
- A entrada veio do cache em 28 dos 30 pedidos de cada ponto, 1.120 de 1.200. Em cada ponto, os dois pedidos sem a entrada vinda do cache foram o primeiro pedido do braço em cada um dos dois blocos da conversa.

### Por ponto

| Modelo | Conversa | Braço | Respostas | Válidas | Inválidas | Paradas | Esperas | Resumo veio | Raciocínio | Duração | Cache | Seção |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `S5` | `b0` | `sm` | 30 | 30 | 0 | 5 | 1 | 29 | 38 | 1,6 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `b0` | `cm` | 30 | 30 | 0 | 1 | 1 | 29 | 38 | 1,6 s | 28 de 30 | com: 30 de 30 |
| `S5` | `c711` | `sm` | 30 | 30 | 0 | 8 | 2 | 28 | 26,5 | 1,6 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `c711` | `cm` | 30 | 30 | 0 | 7 | 1 | 29 | 24 | 1,5 s | 28 de 30 | com: 30 de 30 |
| `S5` | `c712` | `sm` | 30 | 30 | 0 | 15 | 1 | 29 | 22 | 1,6 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `c712` | `cm` | 30 | 30 | 0 | 24 | 0 | 30 | 19 | 1,5 s | 28 de 30 | com: 30 de 30 |
| `S5` | `c713` | `sm` | 30 | 30 | 0 | 11 | 0 | 30 | 22,5 | 1,5 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `c713` | `cm` | 30 | 30 | 0 | 5 | 0 | 30 | 22 | 1,4 s | 28 de 30 | com: 30 de 30 |
| `S5` | `c714` | `sm` | 30 | 30 | 0 | 2 | 0 | 30 | 21 | 1,7 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `c714` | `cm` | 30 | 30 | 0 | 3 | 1 | 28 | 21 | 1,7 s | 28 de 30 | com: 30 de 30 |
| `S5` | `c715` | `sm` | 30 | 30 | 0 | 0 | 0 | 30 | 14 | 1,6 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `c715` | `cm` | 30 | 30 | 0 | 2 | 0 | 29 | 14 | 1,5 s | 28 de 30 | com: 30 de 30 |
| `S5` | `c716` | `sm` | 30 | 30 | 0 | 13 | 1 | 29 | 20 | 1,5 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `c716` | `cm` | 30 | 30 | 0 | 12 | 0 | 30 | 20 | 1,5 s | 28 de 30 | com: 30 de 30 |
| `S5` | `c717` | `sm` | 30 | 30 | 0 | 6 | 1 | 29 | 24 | 1,6 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `c717` | `cm` | 30 | 30 | 0 | 4 | 0 | 30 | 17 | 1,5 s | 28 de 30 | com: 30 de 30 |
| `S5` | `c718` | `sm` | 30 | 30 | 0 | 3 | 1 | 29 | 15 | 1,6 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `c718` | `cm` | 30 | 30 | 0 | 6 | 0 | 30 | 15 | 1,6 s | 28 de 30 | com: 30 de 30 |
| `S5` | `c719` | `sm` | 30 | 30 | 0 | 1 | 0 | 30 | 25,5 | 1,6 s | 28 de 30 | sem: 30 de 30 |
| `S5` | `c719` | `cm` | 30 | 30 | 0 | 7 | 0 | 30 | 25,5 | 1,6 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `b0` | `sm` | 30 | 30 | 0 | 11 | 8 | 22 | 19 | 1,7 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `b0` | `cm` | 30 | 30 | 0 | 10 | 5 | 24 | 24 | 1,8 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `c711` | `sm` | 30 | 30 | 0 | 7 | 0 | 30 | 24 | 1,4 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `c711` | `cm` | 30 | 30 | 0 | 5 | 1 | 29 | 24 | 1,3 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `c712` | `sm` | 30 | 30 | 0 | 8 | 4 | 26 | 24 | 1,7 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `c712` | `cm` | 30 | 30 | 0 | 10 | 5 | 25 | 24 | 1,6 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `c713` | `sm` | 30 | 30 | 0 | 14 | 9 | 21 | 17,5 | 1,6 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `c713` | `cm` | 30 | 30 | 0 | 7 | 4 | 26 | 24 | 1,6 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `c714` | `sm` | 30 | 30 | 0 | 9 | 1 | 29 | 21,5 | 1,5 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `c714` | `cm` | 30 | 30 | 0 | 14 | 0 | 30 | 23 | 1,6 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `c715` | `sm` | 30 | 30 | 0 | 6 | 1 | 29 | 24 | 1,7 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `c715` | `cm` | 30 | 30 | 0 | 6 | 2 | 28 | 21,5 | 1,6 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `c716` | `sm` | 30 | 30 | 0 | 13 | 7 | 22 | 34,5 | 1,7 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `c716` | `cm` | 30 | 30 | 0 | 10 | 2 | 28 | 23,5 | 1,7 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `c717` | `sm` | 30 | 30 | 0 | 5 | 2 | 28 | 51,5 | 1,6 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `c717` | `cm` | 30 | 30 | 0 | 7 | 1 | 29 | 56 | 1,6 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `c718` | `sm` | 30 | 30 | 0 | 7 | 3 | 27 | 24 | 1,5 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `c718` | `cm` | 30 | 30 | 0 | 12 | 4 | 26 | 24,5 | 1,6 s | 28 de 30 | com: 30 de 30 |
| `S5-br-sp` | `c719` | `sm` | 30 | 30 | 0 | 4 | 1 | 29 | 48 | 1,4 s | 28 de 30 | sem: 30 de 30 |
| `S5-br-sp` | `c719` | `cm` | 30 | 30 | 0 | 1 | 1 | 29 | 48 | 1,7 s | 28 de 30 | com: 30 de 30 |

Esperas: respostas válidas com um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo. Raciocínio e duração: medianas das respostas válidas, em tokens e em segundos. Cache: pedidos com a entrada vinda do cache. Seção: pedidos gravados com a mensagem de sistema do braço, com a seção `<model>` no `cm` e sem ela no `sm`.

## O que as respostas mostram

Leituras feitas depois dos dados. Nenhuma delas muda o caso.

- A taxa de respostas sem chamada muda de uma conversa para outra. O ponto é o mesmo em todas, o pedido logo depois do passo 19, com as mesmas 18 paradas plantadas. No braço `sm`, a taxa foi de 0 de 30 a 15 de 30 nas conversas novas do `S5`, e de 4 de 30 a 14 de 30 nas do `S5-br-sp`.
- A taxa foi mais alta nas conversas com uma chamada por resposta. Com os dois braços juntos, no `S5`: 70 de 180 nas três conversas com uma chamada e 59 de 360 nas seis com duas. No `S5-br-sp`: 128 de 420 nas sete com uma chamada e 17 de 120 nas duas com duas. São poucas conversas em cada grupo, a conta não tem teste, e há exceção: a `c716` do `S5`, com duas chamadas por resposta, teve 25 respostas sem chamada em 60. Na primeira rodada, a conversa do `S5` tinha duas chamadas por resposta, e a do `S5-br-sp`, uma.
- O tamanho da diferença da primeira rodada fica fora dos intervalos desta. Lá, numa conversa por modelo, a diferença foi de +13,3 pontos no `S5-br-sp` e de −11,3 no `S5`. Aqui, nas nove outras conversas, o intervalo com a conversa como unidade vai até +9,91 no `S5-br-sp` e começa em −7,37 no `S5`. Uma diferença daquele tamanho, igual em todas as conversas do modelo, não combina com o que esta rodada viu. A rodada não diz de onde veio a diferença de lá.
- A maior diferença de uma conversa foi a da `c712` do `S5`: 24 de 30 com a seção e 15 de 30 sem ela. Sozinha, no teste de Fisher, ela daria p de 0,029. São 18 conversas olhadas, e um p desse tamanho em uma delas não surpreende. O pré-registro já dizia que não sai daqui conclusão sobre uma conversa sozinha.
- As esperas se concentram no `S5-br-sp`: 61 das 71. O teste de Fisher não separa os dois braços em nenhum dos modelos (p de 0,34 no `S5` e de 0,18 no `S5-br-sp`).
- A espera tem o mesmo lugar e o mesmo tamanho das outras medidas. Nas 71 respostas que esperaram, ela caiu entre o evento `response.in_progress` e o item de raciocínio, e o maior intervalo ficou entre 29,96 e 30,27 segundos.
- As paradas têm a mesma forma nos dois braços. Todas as 301 respostas sem chamada trazem texto, o texto anuncia o passo seguinte, e 298 terminam em dois-pontos. O começo mais comum é o mesmo nos dois modelos e nos dois braços, "Passo 19 gravado. Agora vou abrir": 17 das 64 paradas do braço `sm` do `S5`, 21 das 71 do `cm`, 30 das 84 do `sm` do `S5-br-sp` e 30 das 82 do `cm`.

## Limites

- A rodada mede um ponto de uma tarefa, em nove conversas por modelo. As conversas são nove sorteios da mesma tarefa sintética, a cadeia de 30 passos.
- O teste tem pouca força para diferenças pequenas. Pelas contas do desenho, uma diferença do tamanho da que a primeira rodada viu, igual em todas as conversas, passaria no teste de um modelo em cerca de 8 de cada 10 rodadas. Com dois terços dela, em menos da metade.
- O desenho foi escrito depois de ver as respostas da primeira rodada. A conversa daquela rodada ficou fora dos testes por isso.
- As conversas novas foram gravadas em 21 de dezembro, com o Pi 1.8.0, no Windows. O histórico de cada uma foi produzido sem a seção. Numa conversa feita desde o começo com o Pi novo, as respostas anteriores poderiam ter saído diferentes.
- Em três das nove conversas de cada modelo, pelo registro da quarta volta, um passo antes do ponto foi gravado com o conteúdo errado. Elas entram nos testes, e o teste refeito sem elas está na descrição.
- As paradas plantadas são textos escritos para o experimento. Nas conversas com duas chamadas por resposta, os anúncios plantados não combinam com o jeito de o modelo trabalhar, como a terceira volta registrou.
- A forma da conversa não se divide igual entre os modelos: três de nove no `S5` e sete de nove no `S5-br-sp` têm uma chamada por resposta. Dentro de um modelo, o teste junta as duas formas.
- Numa das conversas do `S5-br-sp`, a `c716`, o modelo escreveu texto em cinco respostas antes do ponto, além das paradas plantadas.
- A taxa de respostas sem chamada foi diferente de uma conversa para outra. O teste usa só a diferença entre os braços dentro de cada conversa.
- A seção fica no começo do pedido, e os dois braços têm começos diferentes. Em cada ponto, 28 dos 30 pedidos tiveram a entrada vinda do cache, nos dois braços.
- O texto de sistema de cada pedido leva o caminho da pasta de trabalho da execução em que foi gravado, que é diferente de uma conversa para outra. Os dois braços de uma conversa levam o mesmo caminho.
- As respostas do `S5` vieram em 26 minutos, e as do `S5-br-sp`, em 52. As 30 respostas de cada ponto vêm de dois blocos, um em cada metade da fila, e o que mudar com a hora aparece misturado com a ordem dos blocos. Na primeira metade, o braço `cm` abriu 6 dos 10 blocos do `S5` e 7 dos 10 do `S5-br-sp`. Na fila inteira, abriu 10 dos 20 em cada uma.
- Os dois testes por modelo não têm correção, e a pergunta secundária é um terceiro teste. Nenhum dos três passou.
- O nome do provedor na seção é o do perfil do kit, `maritaca`. Quem dá outro nome ao provedor manda outro texto.
- O reenvio manda os cabeçalhos dele, e não os do Pi. A seção foi tirada do Pi 1.11.0 e posta em pedidos gravados com o Pi 1.8.0. Uma execução inteira com o Pi novo levaria a seção em todos os pedidos, desde o primeiro.
- Os corpos reenviados não estão publicados, pelo motivo dito no pré-registro. O serviço pode mudar, e o resultado vale para o dia e a hora em que rodou.

## Gasto

A rodada custou R$ 1,03, dentro dos tetos: R$ 0,44 na fila do `S5` e R$ 0,58 na do `S5-br-sp`, contra tetos de R$ 2,10 e de R$ 3,00. O custo ficou perto de R$ 0,0009 por pedido.

## O que isso muda

- O aviso continua. As taxas publicadas nesta investigação valem para o que mediram, pedidos do Pi 1.8.0, e não valem para o Pi 1.9.1 em diante sem nova medida. Esta rodada não mediu nenhum dos ajustes do guia com a seção.
- A leitura por modelo da primeira rodada não se confirmou. Lá, numa conversa por modelo, a seção veio junto com mais respostas sem chamada no `S5-br-sp` e com menos no `S5`. Nas nove outras conversas de cada modelo, a taxa não mudou num sentido só.
- Para a equipe da Maritaca: nesta rodada, o teste não separou a taxa de respostas sem chamada com a seção de três linhas com o nome do modelo da taxa sem ela, em nenhum dos dois modelos. Foram 70 de 270 com a seção contra 59 de 270 sem ela no `S5`, e 72 de 270 contra 73 de 270 no `S5-br-sp`. A diferença de 13,3 pontos que a primeira rodada viu no `S5-br-sp` não se repetiu em nove outras conversas. Os identificadores dos pedidos ficam guardados e podem ser enviados em particular.
- Para quem mede por reenvio: no mesmo ponto da cadeia, sem a seção, a taxa de respostas sem chamada foi de 0% a 50% de uma conversa para outra. As medidas por reenvio desta investigação no ponto mais medido partem de uma conversa de base só por modelo em cada condição, e os resultados delas já diziam isso nos limites. Esta rodada mostra o tamanho dessa ressalva.
- Uma execução inteira do Pi mais novo contra a API continua por fazer.
