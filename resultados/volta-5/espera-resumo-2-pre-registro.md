# Volta 5, a espera de 30 segundos, segunda medida: os pedidos que esperaram, reenviados

Escrito em 21 de dezembro de 2026, antes de qualquer reenvio desta medida. Este arquivo não muda depois que o primeiro pedido parte.

## O que a primeira medida está mostrando

A [primeira medida](espera-resumo-pre-registro.md) reenvia dez pedidos de duas conversas gravadas em que nenhuma resposta tinha esperado. Ela ainda roda quando este texto é escrito. Com 447 das 600 respostas lidas:

- braço `auto`, como o Pi manda: 0 esperas em 149, e o resumo veio nas 149;
- braço `sem`, sem o campo `summary`: 0 em 149;
- braço `concise`: 149 esperas em 149, e em nenhuma o resumo veio.

Se terminar assim, a comparação principal dela cai no caso "sem condição de leitura", que estava escrito antes: o braço `auto` não esperou, e não há o que comparar com o braço `sem`.

Enquanto ela roda, a bancada faz execuções inteiras pela mesma conta, pela Responses, e nelas a espera continua aparecendo: 20 em 533 respostas nas nove execuções terminadas até agora. Na mesma hora, uns pedidos esperam e outros não. A hora não explica tudo.

Nas execuções do `S5` da quarta volta, a espera se repete dentro de uma mesma conversa. Em duas delas a resposta esperou numa resposta sim, outra não, dezesseis vezes seguidas. A outra execução da mesma tarefa de uma delas, com a mesma configuração até aquele ponto, teve uma espera só.

## A pergunta

A espera acompanha o pedido? Se o pedido cuja resposta esperou for mandado de novo, igual, a resposta espera de novo?

Se acompanhar, dá para medir com força o que a primeira medida não está conseguindo: se tirar o campo `summary` do mesmo pedido tira a espera.

## O que roda

Reenvio de pedidos gravados, com [`kit/reenvio/reenviar.mjs`](../../kit/reenvio/LEIA-ME.md). Os pedidos saem das execuções do `S5` pela Responses da [quarta volta](../volta-4/semeadura-pre-registro.md), todos de antes do ponto em que as paradas são plantadas. Até esse ponto o pedido é o que o Pi manda, sem nenhuma alteração.

Foram escolhidos, antes de qualquer reenvio, cinco pedidos cuja resposta esperou na execução original, de cinco execuções diferentes:

| Pedido | De onde vem | Itens de raciocínio no histórico | Deles, sem resumo |
|---|---|---|---|
| `w1` | execução em que a espera veio dezesseis vezes seguidas; o pedido da resposta 20 | 19 | 6 |
| `w2` | a outra execução com dezesseis seguidas; o pedido da resposta 20 | 19 | 6 |
| `w3` | execução com dez esperas espalhadas antes do ponto; o pedido da resposta 25 | 24 | 4 |
| `w4` | execução com quatro esperas antes do ponto; o pedido da resposta 23 | 22 | 1 |
| `w5` | execução com uma espera só antes do ponto; o pedido da resposta 21 | 20 | 0 |

E, de cada uma dessas execuções, o pedido seguinte (`n1` a `n5`), cuja resposta não esperou na execução original.

Braços:

| Braço | Pedidos | O que muda no corpo |
|---|---|---|
| `auto` | `w1` a `w5` | nada: o pedido como o Pi mandou, com `summary: "auto"` |
| `sem` | `w1` a `w5` | `reasoning` passa a ser `{ "effort": "high" }`, sem o campo `summary` |
| `si` | `w1` a `w5` | os itens de raciocínio das respostas anteriores saem do histórico, com `semear.mjs --sem-raciocinio`; o `summary: "auto"` fica |
| `vizinho` | `n1` a `n5` | nada: o pedido seguinte, como o Pi mandou |

São 10 reenvios de cada ponto: 50 respostas por braço, 200 no total. Os 20 pontos vão em rodízio, um reenvio de cada por volta, um pedido por vez, com 0,3 segundo de pausa. A ordem dos braços dentro da volta muda de um pedido para o outro. Teto de gasto: R$ 0,50. A rodada parte quando a primeira medida terminar.

## O que se mede

Como na primeira medida. Espera: um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`. Secundárias: se o resumo veio; os tokens de raciocínio; a duração; a forma da resposta. Respostas com status diferente de 200, ou com o fluxo sem o evento de fim, ficam fora da conta e são listadas.

## Como o resultado será lido

Primeiro, se a espera acompanha o pedido: o braço `auto`, com 50 respostas.

- Menos de 5 esperas em 50: a espera não se repete quando o pedido é mandado de novo. As outras comparações ficam sem condição de leitura, e o resultado é publicado assim.
- 5 ou mais: a espera se repete, e valem as comparações abaixo, todas pelo teste exato de Fisher, bilateral, 50 contra 50.

As comparações:

- `auto` contra `sem`, a principal. Com nenhuma espera em `sem`: a espera vem com o pedido do resumo. Zero em 50 ainda admite uma taxa de até cerca de 7%. Com alguma espera em `sem` e p abaixo de 0,05: o resumo explica parte. Com p de 0,05 ou mais: a espera não depende do resumo, a hipótese estava errada, e isso será dito.
- `auto` contra `vizinho`: mostra se a espera é daquele pedido ou da conversa. Taxas parecidas dizem que qualquer pedido daquela conversa espera. `vizinho` bem abaixo diz que é o pedido.
- `auto` contra `si`: mostra se a espera depende dos itens de raciocínio devolvidos no histórico.

A taxa de cada um dos cinco pedidos aparece separada, porque eles vêm de conversas diferentes.

Previsões escritas antes: no braço `sem`, nenhuma resposta espera. No braço `auto`, os dois pedidos das execuções com dezesseis esperas seguidas, `w1` e `w2`, esperam em mais da metade dos reenvios.

## Limites declarados

- São cinco pedidos de cinco conversas do `S5`, de uma tarefa mecânica com contexto pequeno, escolhidos porque a resposta esperou. As taxas daqui não valem como frequência da espera no uso.
- Com 10 reenvios por ponto, a taxa de um pedido sozinho tem intervalo largo.
- O reenvio manda um pedido por vez. Enquanto a rodada anda, a bancada pode estar rodando execuções de outros lotes pela mesma conta.
- Tirar os itens de raciocínio do histórico muda a conversa que o modelo vê, e a resposta pode mudar de forma. A forma das respostas é publicada por braço.
- Quem olha de fora vê a espera e o resumo que falta. O que o serviço faz nesses 30 segundos só a Maritaca vê.
- A contagem das execuções inteiras vem de uma volta que ainda não terminou. Ela é refeita com todas as execuções no resultado.
