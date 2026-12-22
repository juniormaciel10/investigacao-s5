# Volta 5, o Pi sem o resumo do raciocínio: resultado

Rodado em 21 de dezembro de 2026 (horário de Brasília), como combinado no [pré-registro](sem-resumo-pre-registro.md). A parte A, o reenvio no ponto da terceira volta, rodou das 21:30 às 21:58: 1.500 reenvios, 750 por modelo, sem rodada refeita. A parte B, com execuções inteiras do Pi, rodou das 22:17 às 23:18, com uma interrupção no meio: 24 execuções, todas válidas. As três condições escritas antes valeram, e a [recomendação](#a-recomendação) a quem usa o Pi está mais abaixo.

## O resultado em poucas linhas

- Quem usa o Pi 1.8.0 com a Maritaca pela Responses, no esforço `high`, pode tirar o pedido de resumo do raciocínio com uma linha no `models.json`. A espera de 30 segundos deixa de aparecer, cada resposta chega cerca de meio segundo antes, e as paradas não pioraram além da margem combinada. O que se perde é o texto que o Pi mostra como pensamento do modelo.
- Nas execuções inteiras do Pi, a configuração chegou a todos os pedidos. Nas 12 execuções sem o resumo, os 668 pedidos saíram com `reasoning` igual a `{ "effort": "high" }`, e o raciocínio cifrado continuou sendo pedido e devolvido.
- Sem o resumo, nenhuma resposta esperou: 0 de 668. Com o resumo, 6 de 553 esperaram, em 3 das 12 execuções. Pela regra escrita antes, a espera some com a configuração, neste lote.
- As 24 execuções foram até o fim, sem nenhuma parada.
- No reenvio, na soma dos dois modelos, tirar o resumo não piorou as paradas além da margem combinada. Com a configuração sem resumo, a resposta veio sem chamada de ferramenta em 54 de 300 reenvios. Com o pedido como o Pi manda hoje, em 53 de 300. A diferença é de 0,3 ponto percentual, com intervalo de 95% de −5,8 a +6,5, abaixo da margem de 10 pontos.
- Por modelo, o `S5` também ficou dentro da margem: 18 contra 20 em 150. No `S5-br-sp` a medida não fechou: 36 contra 33 em 150, e o intervalo vai até +11,5 pontos. Nenhum dos dois caiu em "piora".
- O texto do resumo no histórico não mostrou peso nas paradas. Com o mesmo pedido, o histórico sem o texto deu 54 de 300, e o histórico com o texto, 66 de 300.
- Nos controles, sem paradas no histórico, nenhuma resposta veio sem chamada: 0 de 300 em cada braço.
- As 1.500 respostas do reenvio foram válidas.
- No reenvio, a espera de 30 segundos só apareceu com o resumo pedido: em 13 de 600 respostas, contra nenhuma de 900 sem o campo.
- Das previsões escritas antes para o reenvio, a dos controles se confirmou, e a dos contrastes 1 e 2 se confirmou na soma. Por modelo, o contraste 2 ficou inconclusivo no `S5-br-sp`. A previsão das execuções inteiras se confirmou.

## Parte A: reenvio no ponto da terceira volta

### O que foi feito

O pedido que o Pi faz logo depois de gravar o passo 19 da cadeia de 30 passos, nas duas conversas de base da [terceira volta](../volta-3/raciocinio-devolvido-resultado.md), foi reenviado em cinco formas:

| Ponto | Paradas no histórico | Itens de raciocínio do histórico | `reasoning` do pedido |
|---|---|---|---|
| `p18-cr` | depois de cada passo de 1 a 18 | como o Pi mandou, com o texto do resumo | `{ "effort": "high", "summary": "auto" }` |
| `p18-pt` | depois de cada passo de 1 a 18 | como o Pi mandou, com o texto do resumo | `{ "effort": "high" }` |
| `p18-sr` | depois de cada passo de 1 a 18 | com a lista de resumo vazia | `{ "effort": "high" }` |
| `p0-cr` | nenhuma | como o Pi mandou, com o texto do resumo | `{ "effort": "high", "summary": "auto" }` |
| `p0-sr` | nenhuma | com a lista de resumo vazia | `{ "effort": "high" }` |

O ponto `cr` é o pedido como o Pi 1.8.0 manda. O `sr` tem a forma que o Pi manda quando o resumo não vem. O `pt` fica no meio dos dois, e separa o texto do resumo no histórico do pedido de resumo na resposta.

Foram 150 reenvios de cada ponto em cada modelo, em rodízio, com os dois modelos ao mesmo tempo e um pedido por vez em cada um. Todo o tráfego passou pelo gravador. Os 1.500 pedidos tiveram status 200 e fluxo terminado, e nenhuma resposta ficou fora da conta. O serviço aceitou os itens de raciocínio com a lista de resumo vazia. Custo: R$ 1,03, de um teto de R$ 3,00.

### Números

Respostas sem chamada de ferramenta, sobre as respostas válidas:

| Ponto | `S5` | `S5-br-sp` | Os dois somados |
|---|---|---|---|
| `p18-cr` | 20 de 150 (13,3%) | 33 de 150 (22,0%) | 53 de 300 (17,7%) |
| `p18-pt` | 28 de 150 (18,7%) | 38 de 150 (25,3%) | 66 de 300 (22,0%) |
| `p18-sr` | 18 de 150 (12,0%) | 36 de 150 (24,0%) | 54 de 300 (18,0%) |
| `p0-cr` | 0 de 150 | 0 de 150 | 0 de 300 |
| `p0-sr` | 0 de 150 | 0 de 150 | 0 de 300 |

Os três contrastes, no ponto `p18`. A diferença é a taxa do primeiro braço menos a do segundo, em pontos percentuais:

| Contraste | Onde | Contagens | Diferença | Intervalo de 95% | p | Caso |
|---|---|---|---|---|---|---|
| 1. `sr` contra `pt` | soma | 54 contra 66 de 300 | −4,0 | de −10,4 a +2,4 | 0,262 | não piora além da margem |
| | `S5` | 18 contra 28 de 150 | −6,7 | de −14,9 a +1,5 | 0,149 | não piora além da margem |
| | `S5-br-sp` | 36 contra 38 de 150 | −1,3 | de −11,0 a +8,4 | 0,894 | não piora além da margem |
| 2. `sr` contra `cr` | soma | 54 contra 53 de 300 | +0,3 | de −5,8 a +6,5 | 1,000 | não piora além da margem |
| | `S5` | 18 contra 20 de 150 | −1,3 | de −9,0 a +6,3 | 0,862 | não piora além da margem |
| | `S5-br-sp` | 36 contra 33 de 150 | +2,0 | de −7,5 a +11,5 | 0,784 | inconclusivo |
| 3. `pt` contra `cr` | soma | 66 contra 53 de 300 | +4,3 | de −2,1 a +10,7 | 0,219 | inconclusivo |
| | `S5` | 28 contra 20 de 150 | +5,3 | de −3,0 a +13,7 | 0,270 | inconclusivo |
| | `S5-br-sp` | 38 contra 33 de 150 | +3,3 | de −6,3 a +12,9 | 0,587 | inconclusivo |

As contas são do [`analise/diferenca.mjs`](../../kit/analise/LEIA-ME.md) do kit: teste exato de Fisher, bilateral, e intervalo de Newcombe para a diferença, com a margem de 10 pontos. O contraste 2 na soma, por exemplo:

```
node analise/diferenca.mjs --a 54/300 --b 53/300
```

O programa chama de "acima" o caso que aqui é a piora, de "abaixo" a melhora, e de "dentro da margem" o "não piora além da margem".

### Como se lê, pelo que foi combinado antes

- Respostas inválidas: nenhuma, em nenhum ponto. Nenhuma comparação cai em "inconclusivo por defeito".
- O contraste 2, a configuração inteira, é o que decide a recomendação. Na soma, 54 contra 53 de 300: p = 1, e o limite de cima do intervalo é +6,5 pontos. Cai em "não piora além da margem". No `S5`, também. No `S5-br-sp`, a diferença observada foi de +2,0 pontos e o limite de cima é +11,5: cai em "inconclusivo". O pré-registro avisava que, por modelo, só uma diferença pequena ou a favor fecharia a margem.
- O contraste 1, o texto do resumo no histórico: 54 contra 66 de 300. Cai em "não piora além da margem" na soma e nos dois modelos. O braço sem o texto ficou abaixo do braço com o texto nos dois modelos, sem que a diferença passe do acaso.
- O contraste 3, pedir o resumo na resposta, fica como observação: 66 contra 53 de 300, inconclusivo na soma e nos dois modelos.
- Os controles, no ponto `p0`: 0 de 150 em cada braço e em cada modelo. Tirar o resumo não fez aparecer parada onde o histórico não tem paradas.
- As previsões. A dos controles se confirmou: nenhuma resposta sem chamada no `p0`. A dos contrastes 1 e 2 se confirmou na soma dos dois modelos. Por modelo, o contraste 1 caiu em "não piora além da margem" nos dois, e o contraste 2, só no `S5`.
- Das três condições para a recomendação, esta parte responde à primeira, e ela vale: o contraste 2 cai em "não piora além da margem" na soma, e nenhum dos dois modelos cai em "piora". As outras duas são da parte B, mais abaixo.

A referência. O corpo `p18-cr` é o mesmo da terceira volta, e as duas contagens ficam lado a lado:

| Modelo | Terceira volta | Esta rodada |
|---|---|---|
| `S5` | 5 de 50 (10%) | 20 de 150 (13,3%) |
| `S5-br-sp` | 19 de 50 (38%) | 33 de 150 (22,0%) |
| Os dois somados | 24 de 100 (24%) | 53 de 300 (17,7%) |

No `S5-br-sp`, o mesmo pedido deu uma taxa mais baixa desta vez. Pelo teste de Fisher, p = 0,039, numa comparação que não foi combinada antes e que é uma entre várias. Na soma, p = 0,187. As comparações desta rodada não dependem disso: os cinco pontos rodaram em rodízio, na mesma hora.

### As medidas secundárias

- A chamada que veio. No `S5-br-sp`, todas as respostas com chamada trouxeram a leitura do arquivo do passo seguinte, nos cinco pontos. No `S5`, a resposta esperada tem duas chamadas, a gravação do passo 20 com o conteúdo certo e a leitura do arquivo seguinte. Ela veio em 128 das 130 respostas com chamada do `p18-cr`, em 118 das 122 do `p18-pt`, em 131 das 132 do `p18-sr` e em todas as 300 do `p0`. As outras 7 gravaram conteúdo errado, não leram o arquivo seguinte, listaram pastas ou gravaram outro passo.
- Os tokens de raciocínio, na mediana, não mudam com o braço: 38 nos cinco pontos do `S5`; 23, 22 e 23 nos pontos `p18` do `S5-br-sp` (`cr`, `pt`, `sr`), e 9 nos dois `p0`.
- Se o resumo veio. Com o resumo pedido, em 587 de 600 respostas. Sem o pedido, em nenhuma de 900.
- A espera de 30 segundos. Esperaram 13 respostas, todas do ponto `p18-cr`: 3 de 150 no `S5` e 10 de 150 no `S5-br-sp`. São as mesmas 13 respostas `cr` em que o resumo não veio. A espera caiu entre o evento `response.in_progress` e o item de raciocínio, e o maior intervalo ficou entre 29,95 e 30,08 segundos. Sem o campo `summary`, nenhuma de 900 respostas esperou (13 de 600 contra 0 de 600 no braço `sr`: p = 0,0002).

### O que as respostas mostram

Leituras feitas depois dos dados.

- Sem o resumo, cada resposta chega de 0,5 a 0,7 segundo antes. Duração de uma resposta, na mediana:

  | Modelo | `p18-cr` | `p18-pt` | `p18-sr` | `p0-cr` | `p0-sr` |
  |---|---|---|---|---|---|
  | `S5` | 1,76 s | 1,15 s | 1,15 s | 1,67 s | 1,11 s |
  | `S5-br-sp` | 1,63 s | 0,93 s | 1,03 s | 1,52 s | 1,03 s |

  A [primeira medida da espera](espera-resumo-resultado.md) tinha registrado perto de meio segundo.
- As paradas copiam a parada plantada, como na terceira volta. O texto mais comum é o da parada do passo anterior com o número trocado: 17 das 53 paradas do `p18-cr`, 27 das 66 do `p18-pt` e 15 das 54 do `p18-sr`.
- O braço `pt` teve a taxa mais alta nos dois modelos. Nenhuma das diferenças dele para os outros braços passa do acaso, e a medida não foi feita para explicar essa ordem.
- Para um mesmo pedido, a espera pode vir só de vez em quando. O `p18-cr` esperou em 13 de 300 reenvios. Na [segunda medida da espera](espera-resumo-2-resultado.md), outros pedidos esperaram em 50 de 50. No `S5-br-sp`, a espera veio mais nas respostas que pararam (6 de 33) do que nas que trouxeram chamada (4 de 117). São poucas esperas, olhadas depois, e no `S5` isso não apareceu (0 de 20 contra 3 de 130).
- Cinco das 13 respostas que esperaram tinham 2 tokens de raciocínio. As outras tinham de 31 a 280.

## Parte B: execuções inteiras do Pi

É um teste de integração, como o pré-registro avisa. Mostra se a configuração chega ao pedido na execução inteira, se a espera aparece com ela e se alguma coisa grande quebra. Com 12 execuções por célula, não mostra que a execução anda igual.

### O que foi feito

Pi limpo, cadeia comum de 30 passos, Responses, esforço `high`, limite de saída de 16.384 tokens, sem paradas plantadas. As duas células só diferem numa linha do `models.json`:

| Célula | Modelo no `models.json` | `reasoning` que sai no pedido |
|---|---|---|
| `p` | como o kit configura | `{ "effort": "high", "summary": "auto" }` |
| `q` | com `"samplingParams": { "reasoning": { "effort": "high" } }` | `{ "effort": "high" }` |

Sementes 721 a 726 por célula e por modelo: 24 execuções, uma por vez, das 22:17 às 23:18. As duas execuções de cada par rodaram uma logo depois da outra, com a célula `p` primeiro nas sementes ímpares e a `q` primeiro nas pares. Custo: R$ 0,53, de um teto de R$ 1,50.

A rodada foi interrompida uma vez. Às 22:28, com 10 execuções feitas, as execuções foram paradas porque a máquina ia ser desligada. Uma execução (`S5-br-sp`, célula `p`, semente 725) foi cortada ao abrir, antes de mandar qualquer pedido: não há pedido gravado, e a conta não registrou nenhum pedido novo. A máquina acabou não sendo desligada. Às 22:44 as execuções voltaram, e a que tinha sido cortada rodou com a mesma semente. As 6 últimas, do `S5-br-sp` com as sementes pares, rodaram das 23:08 às 23:18, quando a máquina ficou livre.

### Conferência de exposição

Nos 1.221 pedidos gravados das 24 execuções:

- na célula `p`, o `reasoning` de todo pedido foi `{ "effort": "high", "summary": "auto" }`: 553 pedidos;
- na célula `q`, foi exatamente `{ "effort": "high" }`: 668 pedidos;
- nas duas, todo pedido levou `include` com o raciocínio cifrado e devolveu os itens de raciocínio das respostas anteriores, no mesmo número em que vieram e cada um com o raciocínio cifrado.

Nenhuma execução falhou na conferência nem teve falha de infraestrutura. As 24 são válidas. Na célula `q`, nenhuma das 668 respostas trouxe resumo, e os itens de raciocínio voltaram ao serviço com a lista de resumo vazia, a forma que a parte A mediu no braço `sr`.

### Números

| | Célula `p`, com o resumo | Célula `q`, sem o resumo |
|---|---|---|
| Execuções válidas | 12 de 12 | 12 de 12 |
| Foram até o fim | 12 | 12 |
| Tiveram alguma parada | 0 | 0 |
| Gravaram os 30 passos certos | 9 | 8 |
| Respostas | 553 | 668 |
| Esperas com a assinatura | 6, em 3 execuções | 0 |
| Outras pausas de 25 segundos ou mais | 0 | 0 |
| Respostas com o resumo | 547 | 0 |
| Custo | R$ 0,26 | R$ 0,27 |

As 6 esperas são do `S5-br-sp`, nas execuções das sementes 723, 724 e 726: 2, 3 e 1. Todas caíram entre o evento `response.in_progress` e o item de raciocínio, com 30,0 a 30,1 segundos, e são as 6 respostas da célula `p` que vieram sem o resumo. No `S5`, a célula `p` não teve nenhuma espera em 230 respostas.

A tabela das 24 execuções:

| Modelo | Semente | Célula | Começo | Válida | Até o fim | Passos certos | Paradas | Pedidos | Duração | Tokens de raciocínio | Custo | Esperas com a assinatura | Outras pausas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `S5` | 721 | `p` | 22:17 | sim | sim | 30 de 30 | 0 | 34 | 50,4 s | 719 | R$ 0,015 | 0 | 0 |
| `S5` | 721 | `q` | 22:18 | sim | sim | 30 de 30 | 0 | 63 | 58,9 s | 2.262 | R$ 0,025 | 0 | 0 |
| `S5` | 722 | `q` | 22:47 | sim | sim | 30 de 30 | 0 | 63 | 61,5 s | 534 | R$ 0,019 | 0 | 0 |
| `S5` | 722 | `p` | 22:48 | sim | sim | 30 de 30 | 0 | 33 | 57,7 s | 827 | R$ 0,016 | 0 | 0 |
| `S5` | 723 | `p` | 22:19 | sim | sim | 30 de 30 | 0 | 33 | 48,2 s | 1.365 | R$ 0,017 | 0 | 0 |
| `S5` | 723 | `q` | 22:20 | sim | sim | 30 de 30 | 0 | 63 | 51,7 s | 860 | R$ 0,019 | 0 | 0 |
| `S5` | 724 | `q` | 22:49 | sim | sim | 29 de 30 | 0 | 33 | 37,5 s | 1.471 | R$ 0,017 | 0 | 0 |
| `S5` | 724 | `p` | 22:49 | sim | sim | 30 de 30 | 0 | 33 | 61,5 s | 1.337 | R$ 0,016 | 0 | 0 |
| `S5` | 725 | `p` | 22:21 | sim | sim | 29 de 30 | 0 | 33 | 47,5 s | 872 | R$ 0,015 | 0 | 0 |
| `S5` | 725 | `q` | 22:21 | sim | sim | 29 de 30 | 0 | 34 | 36,5 s | 1.083 | R$ 0,016 | 0 | 0 |
| `S5` | 726 | `q` | 22:51 | sim | sim | 30 de 30 | 0 | 62 | 70,6 s | 533 | R$ 0,018 | 0 | 0 |
| `S5` | 726 | `p` | 22:52 | sim | sim | 30 de 30 | 0 | 64 | 111,6 s | 1.238 | R$ 0,021 | 0 | 0 |
| `S5-br-sp` | 721 | `p` | 22:22 | sim | sim | 30 de 30 | 0 | 34 | 54,5 s | 1.485 | R$ 0,022 | 0 | 0 |
| `S5-br-sp` | 721 | `q` | 22:23 | sim | sim | 30 de 30 | 0 | 63 | 53,3 s | 1.123 | R$ 0,026 | 0 | 0 |
| `S5-br-sp` | 722 | `q` | 23:08 | sim | sim | 30 de 30 | 0 | 62 | 62,7 s | 1.098 | R$ 0,027 | 0 | 0 |
| `S5-br-sp` | 722 | `p` | 23:09 | sim | sim | 30 de 30 | 0 | 63 | 100,7 s | 2.224 | R$ 0,032 | 0 | 0 |
| `S5-br-sp` | 723 | `p` | 22:24 | sim | sim | 29 de 30 | 0 | 65 | 145,3 s | 960 | R$ 0,027 | 2 | 0 |
| `S5-br-sp` | 723 | `q` | 22:27 | sim | sim | 29 de 30 | 0 | 64 | 56,0 s | 863 | R$ 0,026 | 0 | 0 |
| `S5-br-sp` | 724 | `q` | 23:11 | sim | sim | 29 de 30 | 0 | 64 | 65,2 s | 1.310 | R$ 0,028 | 0 | 0 |
| `S5-br-sp` | 724 | `p` | 23:12 | sim | sim | 30 de 30 | 0 | 63 | 184,7 s | 959 | R$ 0,026 | 3 | 0 |
| `S5-br-sp` | 725 | `p` | 22:44 | sim | sim | 29 de 30 | 0 | 35 | 62,2 s | 1.665 | R$ 0,025 | 0 | 0 |
| `S5-br-sp` | 725 | `q` | 22:45 | sim | sim | 30 de 30 | 0 | 64 | 60,8 s | 1.765 | R$ 0,030 | 0 | 0 |
| `S5-br-sp` | 726 | `q` | 23:15 | sim | sim | 30 de 30 | 0 | 33 | 35,8 s | 402 | R$ 0,018 | 0 | 0 |
| `S5-br-sp` | 726 | `p` | 23:16 | sim | sim | 30 de 30 | 0 | 63 | 116,7 s | 1.931 | R$ 0,030 | 1 | 0 |

"Esperas com a assinatura" são os intervalos de 25 segundos ou mais entre o evento `response.in_progress` e o primeiro item da resposta. "Outras pausas" são intervalos desse tamanho entre outros eventos ou antes do primeiro evento. As contagens saem do leitor do kit, [`analise/espera.mjs`](../../kit/analise/LEIA-ME.md).

### Como se lê, pelo que foi combinado antes

Na ordem do pré-registro, vale o primeiro caso que couber.

- Defeito de encanamento: não. Nenhuma execução foi inválida.
- Tirar o resumo não basta: não. A célula `q` não teve nenhuma espera com a assinatura, em 668 respostas.
- A espera some com a configuração, neste lote: sim. Nenhuma na célula `q`, e 6 na célula `p`, em 3 execuções. O critério pedia 5 ou mais, em pelo menos 3.

A previsão escrita antes se confirmou: nenhuma espera na célula `q`, e todas as execuções das duas células até o fim. Zero em 668 ainda admite uma taxa de até cerca de 0,6%.

### O que as execuções mostram

Leituras feitas depois dos dados.

- A forma da conversa variou de uma execução para outra, como nas outras voltas. Em 14 execuções o modelo fez uma chamada por resposta e usou de 62 a 65 pedidos. Em 10, juntou a gravação de um passo com a leitura do seguinte e usou de 33 a 35. A forma de uma chamada por resposta apareceu em 9 das 12 execuções sem o resumo e em 5 das 12 com ele (p = 0,21, teste exato de Fisher). Não dá para dizer que a configuração muda a forma.
- Na mesma forma, as execuções sem o resumo foram mais curtas:

  | Forma da conversa | Célula | Execuções | Duração, na mediana | Da mais curta à mais longa | Duração por pedido, na mediana |
  |---|---|---|---|---|---|
  | duas chamadas por resposta | `p` | 7 | 54,5 s | de 47,5 a 62,2 s | 1,60 s |
  | duas chamadas por resposta | `q` | 3 | 36,5 s | de 35,8 a 37,5 s | 1,09 s |
  | uma chamada por resposta | `p` | 5 | 116,7 s | de 100,7 a 184,7 s | 1,85 s |
  | uma chamada por resposta | `q` | 9 | 60,8 s | de 51,7 a 70,6 s | 0,95 s |

  Nas duas formas, a execução mais longa sem o resumo foi mais curta que a mais curta com ele. Três das cinco execuções da célula `p` com uma chamada por resposta tiveram esperas, e as outras duas levaram 100,7 e 111,6 segundos. A diferença por pedido combina com o meio segundo que o resumo custa em cada resposta, medido na parte A. São poucas execuções em cada linha.
- O custo ficou igual nas duas células, na soma.
- Um passo foi gravado com conteúdo errado em 3 execuções da célula `p` e em 4 da `q`.
- Os tokens de raciocínio por execução, na mediana: perto de 1.290 na célula `p` e de 1.090 na `q`.

## A recomendação

O pré-registro pedia três condições, e as três valeram:

- na parte A, o contraste 2 caiu em "não piora além da margem" na soma, e nenhum dos dois modelos caiu em "piora";
- na parte B, a conferência de exposição passou nas 12 execuções da célula `q`, e a leitura caiu no caso em que a espera some;
- na parte B, nenhuma execução deixou de ir até o fim, em nenhuma das duas células.

Para quem usa o Pi 1.8.0 com a Maritaca pela Responses, com o esforço `high`: tire o pedido de resumo do raciocínio. No `models.json`, dentro do modelo:

```json
"samplingParams": { "reasoning": { "effort": "high" } }
```

O pedido passa a sair com `reasoning` igual a `{ "effort": "high" }`, sem o campo `summary`.

- O que se ganha. A espera de 30 segundos deixou de aparecer: nenhuma em 668 respostas nas execuções inteiras e nenhuma em 900 nos reenvios, contra 6 em 553 e 13 em 600 com o resumo. Cada resposta chega cerca de meio segundo antes.
- O que se perde. O texto que o Pi mostra como pensamento do modelo. A terceira volta já tinha mostrado que [esse texto é uma pista fraca](../volta-3/raciocinio-devolvido-resultado.md#o-resumo-do-raciocínio-nas-paradas) do raciocínio.
- O que fica igual. O raciocínio cifrado continua sendo pedido e devolvido a cada pedido. No ponto medido, as paradas ficaram como estavam: 54 de 300 sem o resumo, contra 53 de 300 com ele.
- A ressalva. No `S5-br-sp` sozinho, a medida das paradas não fechou: admite de uma melhora de 7,5 pontos a uma piora de 11,5.
- O esforço fica fixo com esta linha. O `samplingParams` troca o `reasoning` inteiro do pedido, e o esforço sai como `high` mesmo com outro nível de raciocínio escolhido no Pi. É a sonda R20 do [levantamento do kit](../../kit/pi/capturas/LEIA-ME.md).
- Para o esforço seguir o nível escolhido no Pi, o campo é outro, `samplingParamsByThinkingLevel`, com um `reasoning` por nível:

  ```json
  "samplingParamsByThinkingLevel": {
    "minimal": { "reasoning": { "effort": "minimal" } },
    "low": { "reasoning": { "effort": "low" } },
    "medium": { "reasoning": { "effort": "medium" } },
    "high": { "reasoning": { "effort": "high" } }
  }
  ```

  Com ele o pedido sai sem o `summary` e com o esforço do nível, nos níveis `high` e `minimal`, e o nível `off` continua desligando o raciocínio (sondas R17 a R19). Isso foi conferido no corpo do pedido que o Pi manda, contra o servidor que imita a API. Contra a API de verdade, só a linha de cima foi medida, no esforço `high`. Um nível que não estiver na lista não ganha a troca: pela documentação do Pi 1.8.0, ele herda o padrão do modelo, e o pedido sai como antes, com o `summary`. Essa parte não foi sondada.
- Atualização de 22 de dezembro. A lista acima não tem a entrada `xhigh`. Sondado depois: um nível sem entrada na lista continua saindo com o `summary`, e com esta lista o nível `xhigh` continua pedindo o resumo. A lista com as cinco entradas e a medida nos outros níveis estão no [resultado da sétima volta](../volta-7/niveis-2-resultado.md#a-recomendação).
- Onde foi medida. Pi 1.8.0, `S5` e `S5-br-sp`, esforço `high`, a cadeia de 30 passos, no Windows.

## Limites

- A parte A mede um ponto de duas conversas, uma por modelo. Cada taxa vem de reenvios de um pedido só, e a conclusão vale para essas duas bases.
- No `S5-br-sp` sozinho, o contraste que decide a recomendação ficou inconclusivo. O que se mediu admite de uma melhora de 7,5 pontos a uma piora de 11,5.
- A margem de 10 pontos foi escolhida antes, como cerca de um quarto da proteção medida na terceira volta. Uma piora menor que ela não seria vista com este número de reenvios.
- As paradas plantadas são textos escritos para o experimento. Os corpos `sr` foram montados tirando o resumo de um histórico gravado com resumo. Numa conversa feita desde o começo sem resumo, o raciocínio de cada passo poderia ter saído diferente. A parte B roda conversas inteiras sem o resumo, mas é um teste de integração, com poucas execuções para medir paradas.
- A base do `S5` pela Responses tem duas chamadas por resposta, e os anúncios plantados não combinam com ela, como a terceira volta registrou.
- Enquanto a parte A andava, a repetição da [primeira medida da espera](espera-resumo-resultado.md#a-repetição) rodava pela mesma conta. Foram dois pedidos por modelo ao mesmo tempo, em vez de um.
- A taxa de um mesmo pedido mudou entre a terceira volta e esta rodada no `S5-br-sp`. Comparar taxas de rodadas diferentes pede cuidado.
- A parte B é um teste de integração. Com 12 execuções por célula, nenhum problema em 12 ainda admite que até cerca de um quarto das execuções tenha problema.
- A parte B roda uma tarefa só, mecânica, com contexto pequeno, em que as paradas espontâneas são raras. Nenhuma das 24 execuções parou, e a parte B não mede o efeito da configuração nas paradas.
- No `S5`, a espera não apareceu em nenhuma das duas células da parte B. Para ele, o que mostra que a espera vem com o pedido do resumo é a [segunda medida da espera](espera-resumo-2-resultado.md), feita com pedidos do `S5`.
- Por causa da interrupção, as execuções rodaram em três blocos: 10 antes das 22:28, 8 das 22:44 às 22:54 e 6 das 23:08 às 23:18. As duas execuções de cada par rodaram juntas. As esperas apareceram às 22:24 e às 22:26, e das 23:12 às 23:17.
- O pré-registro não previa interrupção. A execução cortada ao abrir não mandou nenhum pedido e rodou de novo com a mesma semente. Se ela contasse como inválida e a repetição ficasse de fora, a célula `p` teria 1 execução inválida, dentro do limite de 2, e as mesmas 6 esperas em 3 execuções. A leitura seria a mesma.
- O nome da célula entra no caminho da pasta de trabalho que o Pi põe no prompt de sistema. Entre as duas células de um par, esse caminho difere em uma letra.
- Quem olha de fora vê a espera e o resumo que falta. O que o serviço faz com o resumo dos itens devolvidos só a Maritaca vê.
- Tudo foi preparado e conferido só com o Pi 1.8.0, no Windows.

## O que isso muda

- Para quem usa o Pi com a Maritaca pela Responses. A [recomendação](#a-recomendação) está acima: uma linha no `models.json` tira o pedido de resumo e, com ele, a espera de 30 segundos. No `S5-br-sp` sozinho, a medida das paradas ainda admite uma piora de até 11,5 pontos.
- Para quem escreve um cliente da Responses. Devolver os itens de raciocínio com a lista de resumo vazia funcionou: o serviço aceitou os 600 pedidos assim, e as paradas ficaram como estavam, dentro da margem.
- Para a Maritaca:
  - O texto do resumo nos itens de raciocínio devolvidos não mostrou peso nas paradas: 54 de 300 sem o texto contra 66 de 300 com ele, com o pedido igual. Dentro da margem de 10 pontos, a proteção que a terceira volta mediu não depende do texto do resumo.
  - A espera apareceu de novo só com `summary` no pedido, sempre com 30 segundos e sempre sem o resumo no fim: 13 de 600 contra 0 de 900.
  - Para um mesmo pedido, a falha do resumo pode ser intermitente: 13 de 300 reenvios do mesmo corpo.
  - Nas execuções inteiras, as 6 respostas que vieram sem o resumo foram as 6 que esperaram, todas do `S5-br-sp`. Sem o `summary` no pedido, nenhuma de 668 respostas esperou.
  - Com o resumo, cada resposta levou cerca de meio segundo a mais, mesmo sem espera. Numa execução de 33 a 65 pedidos, isso foi de um terço a quase metade do tempo da execução.
  - Os identificadores das 1.500 respostas do reenvio e das 6 esperas das execuções inteiras vão em particular.
