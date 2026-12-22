# Volta 5, a espera de 30 segundos e o resumo do raciocínio: resultado da primeira medida

Rodado em 21 de dezembro de 2026, das 19:21 às 20:20 (horário de Brasília), como combinado no [pré-registro](espera-resumo-pre-registro.md): 600 reenvios, 300 por modelo, sem rodada refeita. A repetição que a regra manda rodou no mesmo dia, das 21:03 às 22:03, e está [mais abaixo](#a-repetição). As contagens saem do leitor do kit, [`analise/espera.mjs`](../../kit/analise/LEIA-ME.md).

## O resultado em poucas linhas

- Pela regra escrita antes, a rodada ficou sem condição de leitura. O braço `auto`, que manda o pedido como o Pi manda, não teve nenhuma espera em 200 reenvios. O braço `sem`, que tira o `summary`, também não teve nenhuma.
- A repetição deu o mesmo: nenhuma espera em 200 reenvios com `auto`, nenhuma em 200 sem o campo, e 199 em 200 com `concise`.
- A regra supunha que, nesse caso, o serviço não estaria no estado em que a espera aparece. Os dados não deixam dizer isso. Na mesma hora e pela mesma conta, execuções inteiras da quarta volta tiveram 55 esperas em 1.053 respostas. A espera não apareceu nestes dez pedidos, reenviados sozinhos.
- O braço exploratório trouxe o achado da rodada. Com `summary: "concise"`, as 200 respostas esperaram 30 segundos e nenhuma veio com resumo, nos dois modelos.
- Nas execuções inteiras, a contagem refeita com todas elas dá 164 esperas em 2.077 respostas pela Responses. As 164 vieram sem o resumo. Nas 1.912 em que o resumo veio, nenhuma esperou. Pela Chat Completions, nenhuma espera em 483 respostas.
- A espera pesa mais quando o pedido vai sem os itens de raciocínio das respostas anteriores: 62 de 413 respostas, contra 5 de 414 com eles, na mesma parte das execuções. Essa leitura foi feita depois de ver os dados.
- Sem espera nenhuma, pedir o resumo custou perto de meio segundo por resposta.
- A pergunta do pré-registro ficou aberta nesta rodada. Quem a respondeu foi a [segunda medida](espera-resumo-2-resultado.md), com pré-registro próprio, que reenviou pedidos cuja resposta tinha esperado: 50 esperas em 50 com o resumo pedido, nenhuma em 50 sem ele.

## O que foi feito

Dez pedidos gravados, cinco de cada conversa de base da [terceira volta](../volta-3/raciocinio-devolvido-resultado.md) (Pi limpo, cadeia de 30 passos, Responses com o raciocínio devolvido, sem paradas plantadas), foram reenviados 20 vezes em cada um de três braços. Os braços só diferem no campo `reasoning` do corpo:

| Braço | `reasoning` |
|---|---|
| `auto` | `{ "effort": "high", "summary": "auto" }`, como o Pi manda |
| `concise` | `{ "effort": "high", "summary": "concise" }` |
| `sem` | `{ "effort": "high" }` |

Os pontos foram em rodízio, um reenvio de cada por volta, com os dois modelos ao mesmo tempo e um pedido por vez em cada modelo. Todo o tráfego passou pelo gravador.

Os 600 pedidos tiveram status 200 e fluxo terminado. Nenhuma resposta ficou fora da conta. O serviço aceitou o pedido sem `summary` e o pedido com `concise`. Custo: R$ 0,44, de um teto de R$ 2,00.

## Números

Respostas que esperaram (um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`):

| Braço | `S5` | `S5-br-sp` | Os dois somados | Intervalo de 95% da soma |
|---|---|---|---|---|
| `auto` | 0 de 100 | 0 de 100 | 0 de 200 | de 0% a 1,9% |
| `sem` | 0 de 100 | 0 de 100 | 0 de 200 | de 0% a 1,9% |
| `concise` | 100 de 100 | 100 de 100 | 200 de 200 | de 98,1% a 100% |

O resultado foi o mesmo nos cinco pedidos de cada conversa e do começo ao fim da rodada.

## Como se lê, pelo que foi combinado antes

- A comparação principal, `auto` contra `sem`: 0 de 200 contra 0 de 200 (p = 1, teste exato de Fisher). Nos dois modelos separados, 0 de 100 contra 0 de 100.
- O caso em que o resultado cai: sem condição de leitura. O braço `auto` teve menos de 10 esperas em 200.
- A regra manda publicar a rodada assim mesmo e repeti-la em outro horário, até duas vezes, em pastas novas. A primeira repetição está [mais abaixo](#a-repetição). A segunda não será feita, e o motivo está lá.
- A previsão dizia que no braço `sem` nenhuma resposta esperaria. Nenhuma esperou. Isso não confirma a hipótese, porque no braço `auto` também não houve espera.
- O serviço não recusou nenhum braço.

### O que a regra supunha e não se sustenta

Leitura feita depois dos dados. O pré-registro explicava o caso assim: com `auto` sem esperas, o serviço não estaria no estado em que a espera aparece. A explicação pela hora não fecha com o que rodou ao lado.

Enquanto a rodada andava, a bancada rodou pela mesma conta o lote do `S5-br-sp` da quarta volta, das 19:31 às 20:30: 18 conversas inteiras do Pi pela Responses, todas com `summary: "auto"`. Nelas, 55 de 1.053 respostas esperaram, com esperas em todas as faixas de dez minutos das 19:30 às 20:29, de 2% a 10% das respostas por faixa. No mesmo intervalo, o braço `auto` desta rodada teve 0 de 200.

A diferença está no pedido. Os dez pedidos reenviados aqui vêm de duas conversas em que nenhuma resposta esperou. As esperas da quarta volta vêm de outras conversas, e nelas se juntam em algumas execuções e em algumas posições. A [segunda medida](espera-resumo-2-resultado.md) parte daí: reenvia pedidos cuja resposta esperou.

## O braço `concise`

Era exploratório, para ver se a espera depende do tipo de resumo pedido. O que veio:

- As 200 respostas esperaram. O maior intervalo de cada uma ficou entre 29,9 e 31,1 segundos.
- Em todas, a espera caiu no mesmo lugar das esperas das execuções inteiras: entre o evento `response.in_progress` e o primeiro item da resposta, que é o item de raciocínio. Nesse intervalo vieram dois comentários de `ping` em 189 respostas e um em 11. Em 5 dessas 11, um segundo `ping` chegou depois do primeiro item, de 30,9 a 32,4 segundos do começo da resposta.
- Nenhuma das 200 trouxe resumo. O item de raciocínio veio com a lista de resumo vazia.
- Fora isso, a resposta foi a mesma dos outros braços: duas chamadas de ferramenta no `S5` e uma no `S5-br-sp`, nas 200.
- Status 200 em todas. O serviço não avisa que o resumo falhou.

A documentação da Maritaca lista `concise` entre os valores aceitos de `reasoning.summary`. Nesta rodada, pedir `concise` foi o mesmo que pedir uma espera de 30 segundos em toda resposta, sem resumo no fim.

O comportamento é o mesmo das esperas com `auto` nas execuções inteiras: 30 segundos parados no mesmo ponto do fluxo, e a resposta sem o resumo. Lido depois dos dados, isso apoia a hipótese de um prazo de 30 segundos na produção do resumo, com a resposta inteira esperando por ele. Por essa hipótese, com `concise` o prazo estourou sempre, e com `auto`, só em algumas respostas.

## A repetição

A regra do pré-registro mandava repetir a rodada em outro horário. A repetição rodou no mesmo dia, das 21:03 às 22:03, com os mesmos dez pedidos e os mesmos três braços, em pastas novas: 600 reenvios, todos com status 200 e fluxo terminado. Custo: R$ 0,35, de um teto de R$ 2,00.

| Braço | `S5` | `S5-br-sp` | Os dois somados | Intervalo de 95% da soma |
|---|---|---|---|---|
| `auto` | 0 de 100 | 0 de 100 | 0 de 200 | de 0% a 1,9% |
| `sem` | 0 de 100 | 0 de 100 | 0 de 200 | de 0% a 1,9% |
| `concise` | 100 de 100 | 99 de 100 | 199 de 200 | de 97,2% a 99,9% |

- Pela regra, de novo sem condição de leitura: o braço `auto` não teve nenhuma espera em 200 reenvios. Nas duas rodadas somadas, 0 de 400 com `auto` e 0 de 400 sem o campo.
- A hora também não explica desta vez. Enquanto a repetição andava, a [medida do Pi sem o resumo](sem-resumo-resultado.md) reenviava outros pedidos pela mesma conta. Com `summary: "auto"`, os dois pedidos dela com paradas no histórico tiveram 13 esperas em 300 reenvios, e os dois sem paradas, nenhuma em 300.
- A regra permite mais uma repetição, e ela não será feita. A pergunta do pré-registro foi respondida pela [segunda medida](espera-resumo-2-resultado.md), e estes dez pedidos não esperaram com `auto` em nenhum dos dois horários.
- O braço `concise` se repetiu: 199 de 200 respostas esperaram, todas sem resumo e no mesmo ponto do fluxo. Em 198 o maior intervalo ficou entre 29,9 e 30,3 segundos. Uma resposta do `S5` esperou 44,8 segundos.
- A única resposta com `concise` que não esperou, do `S5-br-sp`, foi também a única que trouxe o resumo, em 400 reenvios com `concise` nas duas rodadas. Ela raciocinou muito mais que as outras: 4.981 tokens de raciocínio, contra uma mediana de 38. O primeiro evento dela só chegou depois de 15,7 segundos, sem `ping` antes.
- O resumo veio nas 200 respostas do braço `auto` e em nenhuma do braço `sem`.
- As medianas de duração repetiram as da primeira rodada. No braço `sem`, 1,08 segundo no `S5` e 0,96 no `S5-br-sp`; no `auto`, 1,65 e 1,46; no `concise`, 31,15 e 30,93. Pedir o resumo custou de novo perto de meio segundo por resposta.
- O pedido que manda inverter a palavra "carro" voltou a dar palavra errada no `S5-br-sp`: 14 de 60 reenvios, contra 18 de 60 na primeira rodada.

## As medidas secundárias

Medianas por braço, no relógio de quem gravou:

| Modelo | Braço | Até o primeiro evento | Do primeiro ao último evento | Duração total |
|---|---|---|---|---|
| `S5` | `sem` | 0,93 s | 0,07 s | 1,07 s |
| `S5` | `auto` | 0,95 s | 0,56 s | 1,60 s |
| `S5` | `concise` | 0,91 s | 30,11 s | 31,03 s |
| `S5-br-sp` | `sem` | 0,78 s | 0,05 s | 0,85 s |
| `S5-br-sp` | `auto` | 0,84 s | 0,53 s | 1,39 s |
| `S5-br-sp` | `concise` | 0,73 s | 30,11 s | 30,90 s |

- Se o resumo veio: nas 200 respostas do braço `auto`, e em nenhuma das outras 400.
- O custo do resumo quando ele vem. O tempo até o primeiro evento é igual nos três braços. O que muda é o trecho seguinte: com `auto` a resposta leva perto de meio segundo a mais para chegar inteira, nos dois modelos. Em respostas curtas como estas, isso é de 50% a 64% a mais na duração.
- Tokens de raciocínio, mediana: 38 nos três braços do `S5`; 37, 37,5 e 46 no `S5-br-sp` (`sem`, `auto`, `concise`).
- A forma da resposta não mudou com o braço: duas chamadas no `S5` e uma no `S5-br-sp`, em todas as 600. Pedir ou não o resumo não mudou o que o modelo fez.

## A contagem nas execuções inteiras, refeita

O pré-registro trazia uma contagem parcial, das 20 execuções que tinham terminado. Com todas as execuções da quarta volta pela Responses (36 dos dois lotes e 2 de teste do encanamento), todas com `summary: "auto"`:

| API e modelo | Esperaram | Respostas |
|---|---|---|
| Responses, `S5` | 109 | 1.024 |
| Responses, `S5-br-sp` | 55 | 1.053 |
| Chat Completions, `S5` (4 execuções) | 0 | 285 |
| Chat Completions, `S5-br-sp` (3 execuções) | 0 | 198 |

- Das 2.076 respostas com item de raciocínio, 164 vieram sem o resumo, e as 164 esperaram. Nas 1.912 em que o resumo veio, nenhuma esperou.
- As 164 esperas caíram entre `response.in_progress` e o item de raciocínio.
- Raciocínio curto espera mais: 126 de 1.001 respostas com 1 a 20 tokens de raciocínio, contra 34 de 1.006 com 21 a 100.
- Por faixa de dez minutos, das 17:40 às 20:29, a fração foi de 2% a 35% nas faixas com 45 respostas ou mais.
- Vem em blocos. Das 38 execuções, 9 não tiveram nenhuma espera. Duas tiveram 20 e 21, e nelas a espera veio numa resposta sim, outra não, dezesseis vezes seguidas.

### Onde a espera pesa mais

Esta parte foi olhada depois dos dados. Nas execuções da quarta volta, o gravador muda os pedidos a partir de um ponto da cadeia (o desenho está no [pré-registro dela](../volta-4/semeadura-pre-registro.md)). Até o ponto, as células `y` e `z` mandam o mesmo tipo de pedido. Do ponto em diante, `y` manda cada pedido sem os itens de raciocínio das respostas anteriores, e `z` os devolve. Nas 36 execuções dos dois lotes:

| Parte da execução | Célula `y` | Célula `z` |
|---|---|---|
| Até o ponto (as duas com o raciocínio devolvido) | 66 de 595 | 14 de 558 |
| Do ponto em diante (`y` sem os itens de raciocínio no pedido, `z` com eles) | 62 de 413 | 5 de 414 |

- Do ponto em diante, as 18 execuções de `y` tiveram espera, de 1 a 8 cada. Em `z`, 3 de 18. Pelo teste de permutação exato sobre a soma por execução, p abaixo de 0,0001.
- A diferença aparece nos dois modelos (`S5`: 29 de 205 contra 4 de 181; `S5-br-sp`: 33 de 208 contra 1 de 233) e nas duas faixas de raciocínio: com até 16 tokens, 31 de 136 contra 4 de 75; acima de 16, 31 de 277 contra 1 de 339.
- Até o ponto, `y` também teve mais esperas, com as duas células iguais por desenho. Aí a conta é frágil: quatro execuções de `y` respondem por 50 das 66, e por execução o teste dá p = 0,025, sem critério combinado antes. Não temos explicação para essa parte, e ela pode ser acaso de poucos blocos.

O que dá para dizer de fora: o resumo falha mais quando o pedido chega sem os itens de raciocínio das respostas anteriores, quando o raciocínio da resposta é curto e, sempre, quando o pedido leva `concise`. A comparação entre `y` e `z` não foi desenhada para isso. Nos pedidos de `y` depois do ponto também mudam as respostas que o modelo dá.

## O que o fluxo mostra além da espera

Leituras feitas depois dos dados.

- O tempo de uma resposta é quase todo o tempo até o primeiro evento. No braço `sem`, depois do primeiro evento a resposta inteira chegou em 0,07 segundo no `S5` e em 0,05 no `S5-br-sp`, na mediana, com cerca de 115 tokens visíveis.
- Durante o raciocínio o fluxo fica mudo. Três respostas do `S5-br-sp`, no mesmo pedido, pensaram muito mais que as outras: 8.633, 9.383 e 12.229 tokens de raciocínio, contra uma mediana de 37. Nelas o primeiro evento, o `response.created`, só chegou depois de 28,8, 25,9 e 36,9 segundos, sem nenhum comentário de `ping` antes, e o resto veio em menos de um segundo. Elas não contam como espera pela medida combinada, que olha o intervalo entre dois eventos. Para um cliente com prazo de inatividade, são o mesmo problema.
- O `response.created` foi o primeiro evento das 600 respostas, e ele só sai depois do raciocínio. Dos 394 comentários de `ping` da rodada, 389 vieram no intervalo entre `response.in_progress` e o primeiro item, e os outros 5 logo depois dele. Antes do primeiro evento, nenhum.
- Depois da espera, a resposta chega inteira quase na hora: 0,08 segundo do fim da espera ao último evento, na mediana das 200 respostas do braço `concise`. Ao que tudo indica, o conteúdo já estava pronto enquanto o fluxo esperava.
- O pedido das três respostas longas mandava gravar a palavra "carro" com as letras na ordem inversa. Em 60 reenvios, o `S5-br-sp` gravou `orrac` 42 vezes e uma palavra errada 18 vezes (`orarc` 14, `orrrac` 2, `orrad` 1 e `orcrac` 1). Por braço, 15, 15 e 12 certas em 20 (`auto`, `sem`, `concise`). É o mesmo erro de inversão de letras que as outras voltas registraram.

## Correção da contagem do pré-registro

O pré-registro não muda. A contagem da seção "O que foi visto" foi feita com um roteiro que lia o fluxo pedaço a pedaço e perdia o evento cuja linha chegava cortada entre dois pedaços. O leitor do kit lê linha a linha. Para as mesmas 20 execuções, o certo é:

- 109 de 1.024 respostas esperaram, como estava escrito.
- Das 1.023 respostas com item de raciocínio, 109 vieram sem o resumo, e as 109 esperaram. Nas 914 em que o resumo veio, nenhuma esperou. O texto dizia 1.021, 108 e 913, e contava uma espera numa resposta sem item de raciocínio. Essa resposta tinha o item.
- 13 de 441 respostas com 21 a 100 tokens de raciocínio esperaram. O texto dizia 13 de 440.

A leitura não muda: toda espera veio sem resumo, e nenhuma resposta com resumo esperou.

## Limites

- São dez pedidos de duas conversas de uma tarefa mecânica, com contexto pequeno. Nas duas conversas de base nenhuma resposta tinha esperado.
- A rodada mede o serviço naquela hora, com um pedido por vez por modelo.
- A bancada rodava execuções de outro lote pela mesma conta enquanto a rodada andava.
- Os tempos são do relógio de quem gravou, depois do gravador. Eles incluem a rede.
- A contagem das execuções inteiras vem de uma volta desenhada para outra pergunta. As respostas de uma execução não são independentes, e as comparações por resposta exageram a certeza. A comparação entre as células foi feita por execução.
- Quem olha de fora vê a espera e o resumo que falta. O que o serviço faz nesses 30 segundos só a Maritaca vê.
- Tudo foi conferido só com o Pi 1.8.0, no Windows.

## O que isso muda

- Para quem usa a Responses da Maritaca. Não peça `summary: "concise"`: nas duas rodadas, 399 de 400 respostas esperaram 30 segundos ou mais e vieram sem resumo. Um cliente com prazo de inatividade menor que 30 segundos, e que não conte o comentário de `ping` como atividade, desiste dessas respostas. Um raciocínio longo deixa o fluxo mudo pelo tempo que durar, sem `ping`.
- Para quem usa o Pi. Com o raciocínio ligado, o Pi 1.8.0 pede `summary: "auto"` em todo pedido pela Responses. Nas execuções inteiras, 8% das respostas esperaram 30 segundos. Se tirar o `summary` tira a espera, é o que a [segunda medida](espera-resumo-2-resultado.md) testou, e como tirar no Pi está na [recomendação](sem-resumo-resultado.md#a-recomendação) da medida seguinte.
- Para a Maritaca:
  - `summary: "concise"` falhou em 399 de 400 pedidos, nas duas rodadas, sempre com 30 segundos de espera ou mais e status 200. A única resposta que trouxe o resumo tinha 4.981 tokens de raciocínio.
  - Com `auto`, toda espera vem com o resumo faltando e nenhuma resposta com resumo espera. A espera cai sempre entre `response.in_progress` e o item de raciocínio.
  - O resumo falha mais com raciocínio curto e com pedidos sem os itens de raciocínio das respostas anteriores.
  - Quando o resumo não fica pronto, a resposta poderia seguir sem esperar por ele. Depois da espera ela chega inteira em menos de um décimo de segundo, na mediana.
  - O `response.created` só sai depois do raciocínio. Num raciocínio longo o cliente não recebe nem ele nem um `ping` por dezenas de segundos.
  - Os identificadores das respostas que esperaram vão em particular, para conferência nos registros do servidor.
