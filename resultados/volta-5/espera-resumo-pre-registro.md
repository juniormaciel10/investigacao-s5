# Volta 5, a espera de 30 segundos e o resumo do raciocínio: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, antes de qualquer reenvio deste experimento. Este arquivo não muda depois que o primeiro pedido parte.

## O que foi visto

Pela Responses API, quando o pedido leva `reasoning.summary`, algumas respostas ficam cerca de 30 segundos paradas antes de começar. O [resultado da terceira volta](../volta-3/raciocinio-devolvido-resultado.md) registrou 9 casos em 400 reenvios, e eram as mesmas 9 respostas em que o resumo do raciocínio não veio.

Nas execuções inteiras da quarta volta a espera apareceu bem mais. A quarta volta ainda está rodando quando este texto é escrito. A espera não é medida dela, e a contagem abaixo cobre as 20 execuções do `S5` pela Responses que já terminaram (18 do primeiro lote e 2 de teste do encanamento):

- 109 de 1.024 respostas esperaram.
- Das 1.021 respostas com item de raciocínio, 108 vieram sem o resumo, e as 108 esperaram. Nas 913 em que o resumo veio, nenhuma esperou. Das 3 respostas sem item de raciocínio, 1 esperou.
- A espera cai sempre no mesmo lugar: entre o evento `response.in_progress` e o primeiro item da resposta. Nesse intervalo o serviço manda comentários de `ping`.
- Ela vem em blocos. Cinco execuções não tiveram nenhuma. Uma teve 21 em 68 respostas, e nela a espera veio numa resposta sim, outra não, dezesseis vezes seguidas.
- É mais comum quando o raciocínio da resposta é curto: 94 de 563 respostas com 1 a 20 tokens de raciocínio, contra 13 de 440 com 21 a 100.
- Varia com a hora. Nas duas conversas de base da terceira volta, gravadas perto das 15:40 (horário de Brasília), nenhuma das 96 respostas esperou. Entre 17:40 e 19:15 do mesmo dia, foram de 4% a 35% das respostas, por faixa de dez minutos.
- Pela Chat Completions, que não tem resumo, nenhuma espera: 0 em 200 reenvios da terceira volta e 0 em 71 respostas de uma execução inteira.

## Por que importa

Com o raciocínio ligado, o Pi 1.8.0 pede o resumo em todo pedido pela Responses, com `summary: "auto"`, e mostra esse resumo como o pensamento do modelo. Cada espera soma 30 segundos a um passo. Numa das execuções, 20 esperas somaram 10 minutos a uma cadeia que, sem elas, leva perto de 2.

## A hipótese

O resumo é produzido à parte da resposta. Quando essa produção não responde, o serviço espera 30 segundos e segue sem o resumo. Se for isso, um pedido que não pede resumo não espera.

A documentação da Maritaca dá o campo `reasoning.summary` como opcional, com o padrão "sem resumo", e aceita `auto` (igual a `detailed`), `concise` e `detailed`.

## O que roda

Reenvio de pedidos gravados, com [`kit/reenvio/reenviar.mjs`](../../kit/reenvio/LEIA-ME.md). Os pedidos saem das duas conversas de base da terceira volta: Pi limpo, cadeia de 30 passos, Responses com o raciocínio devolvido, sem paradas plantadas, uma conversa do `S5` e uma do `S5-br-sp`. De cada conversa, os pedidos de número 5, 10, 15, 20 e 25.

Cada pedido vai em três braços, que só diferem no campo `reasoning` do topo do corpo:

| Braço | `reasoning` |
|---|---|
| `auto` | `{ "effort": "high", "summary": "auto" }`, como o Pi manda |
| `concise` | `{ "effort": "high", "summary": "concise" }` |
| `sem` | `{ "effort": "high" }` |

São 20 reenvios de cada pedido em cada braço: 100 respostas por braço e por modelo, 600 no total. Os 15 pontos de cada modelo vão em rodízio, um reenvio de cada por volta, e assim a hora pesa igual nos três braços. A ordem dos braços dentro da volta muda de um pedido para o outro. Os dois modelos rodam ao mesmo tempo, cada um com um pedido por vez e 0,3 segundo de pausa. Teto de gasto: R$ 1,00 por modelo.

## O que se mede

- Espera, a medida principal, por resposta: um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`.
- Secundárias: se o resumo veio; os tokens de raciocínio; o tempo até o primeiro evento e a duração total; a forma da resposta, com ou sem chamada de ferramenta, para ver se pedir o resumo muda a resposta.
- Respostas com status diferente de 200, ou com o fluxo sem o evento de fim, ficam fora da conta e são listadas.

## Como o resultado será lido

A comparação principal é `auto` contra `sem`, com os dois modelos juntos (200 contra 200) e mostrados também separados, pelo teste exato de Fisher, bilateral. O resultado cai em um caso só:

- Sem condição de leitura: o braço `auto` com menos de 10 esperas em 200. O serviço não estava no estado em que a espera aparece. A rodada é publicada assim mesmo e repetida em outro horário, até duas vezes, em pastas novas.
- A espera vem com o pedido do resumo: `auto` com 10 esperas ou mais e `sem` com nenhuma. Zero em 200 ainda admite uma taxa de até cerca de 2%.
- O resumo explica parte da espera: `auto` com 10 ou mais, `sem` com alguma, e p abaixo de 0,05.
- A espera não depende do resumo: `auto` com 10 ou mais e p de 0,05 ou mais. A hipótese estava errada, e isso será dito.

Se o serviço recusar o pedido sem `summary`, ou com `concise`, isso é dito, e o braço fica sem medida.

O braço `concise` é exploratório: mostra se a espera depende do tipo de resumo pedido.

Previsão escrita antes: no braço `sem`, nenhuma resposta espera.

## O que vem depois, se a previsão se confirmar

- Uma extensão pequena do Pi que tira o campo `summary` do pedido, medida em execuções inteiras, com pré-registro próprio.
- Os identificadores das respostas que esperaram vão para a Maritaca, em particular, para conferência nos registros do servidor.

## Limites declarados

- São dez pedidos de duas conversas de uma tarefa mecânica, com contexto pequeno.
- A espera varia com a hora. Uma rodada mede o serviço naquela hora.
- O reenvio manda um pedido por vez, por modelo. Ele não mede o que acontece com muitos pedidos ao mesmo tempo.
- Enquanto a rodada anda, a bancada pode estar rodando execuções de outros lotes pela mesma conta. Os horários ficam registrados.
- Quem olha de fora vê a espera e o resumo que falta. O que o serviço faz nesses 30 segundos só a Maritaca vê.
- A contagem da seção "O que foi visto" vem de execuções de uma volta que ainda não terminou. Ela é refeita com todas as execuções no resultado.
