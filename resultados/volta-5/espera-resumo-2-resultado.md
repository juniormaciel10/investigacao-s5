# Volta 5, a espera de 30 segundos, segunda medida: resultado

Rodado em 21 de dezembro de 2026, das 20:20 às 21:03 (horário de Brasília), como combinado no [pré-registro](espera-resumo-2-pre-registro.md): 200 reenvios, numa rodada só. As contagens saem do leitor do kit, [`analise/espera.mjs`](../../kit/analise/LEIA-ME.md).

## O resultado em poucas linhas

- A espera acompanha o pedido. Os cinco pedidos cuja resposta tinha esperado na execução original esperaram de novo em todos os reenvios: 50 de 50.
- Tirar o campo `summary` do mesmo pedido tira a espera: 0 de 50. Pelo critério combinado, a espera vem com o pedido do resumo.
- A espera é daquele pedido. O pedido seguinte de cada uma das cinco conversas não esperou nenhuma vez: 0 de 50, com o resumo em todas.
- Tirar do histórico os itens de raciocínio das respostas anteriores, mantendo o pedido do resumo, deu 25 de 50. Dois pedidos continuaram esperando sempre, e os outros três quase pararam de esperar.
- As duas previsões escritas antes se confirmaram.
- O tamanho do raciocínio não decide. Um pedido com 7 tokens de raciocínio esperou nas 10 vezes, e outro com 7 tokens recebeu o resumo nas 10.

## O que foi feito

Cinco pedidos gravados nas execuções do `S5` pela Responses da [quarta volta](../volta-4/semeadura-pre-registro.md), todos de antes do ponto em que as paradas são plantadas e todos com resposta que esperou na execução original (`w1` a `w5`). E o pedido seguinte de cada uma dessas execuções, cuja resposta não tinha esperado (`n1` a `n5`). A escolha foi feita antes de qualquer reenvio e está na tabela do pré-registro.

| Braço | Pedidos | O que muda no corpo |
|---|---|---|
| `auto` | `w1` a `w5` | nada: o pedido como o Pi mandou, com `summary: "auto"` |
| `sem` | `w1` a `w5` | `reasoning` passa a ser `{ "effort": "high" }`, sem o campo `summary` |
| `si` | `w1` a `w5` | os itens de raciocínio das respostas anteriores saem do histórico; o `summary: "auto"` fica |
| `vizinho` | `n1` a `n5` | nada: o pedido seguinte, como o Pi mandou |

Foram 10 reenvios de cada ponto, em rodízio, um pedido por vez. Os 200 pedidos tiveram status 200 e fluxo terminado, e nenhuma resposta ficou fora da conta. Custo: R$ 0,12, de um teto de R$ 0,50.

## Números

Respostas que esperaram (um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`):

| Pedido | `auto` | `sem` | `si` | `vizinho` |
|---|---|---|---|---|
| `w1` e `n1` | 10 de 10 | 0 de 10 | 4 de 10 | 0 de 10 |
| `w2` e `n2` | 10 de 10 | 0 de 10 | 0 de 10 | 0 de 10 |
| `w3` e `n3` | 10 de 10 | 0 de 10 | 1 de 10 | 0 de 10 |
| `w4` e `n4` | 10 de 10 | 0 de 10 | 10 de 10 | 0 de 10 |
| `w5` e `n5` | 10 de 10 | 0 de 10 | 10 de 10 | 0 de 10 |
| Soma | 50 de 50 | 0 de 50 | 25 de 50 | 0 de 50 |
| Intervalo de 95% | de 92,9% a 100% | de 0% a 7,1% | de 36,6% a 63,4% | de 0% a 7,1% |

As 75 esperas caíram entre o evento `response.in_progress` e o item de raciocínio, e o maior intervalo de cada uma ficou entre 29,9 e 30,1 segundos. As esperas se espalharam por igual do começo ao fim da rodada.

## Como se lê, pelo que foi combinado antes

- Primeiro, se a espera acompanha o pedido. O braço `auto` teve 50 esperas em 50, acima do corte de 5. A espera se repete quando o pedido é mandado de novo, e as comparações valem.
- A comparação principal, `auto` contra `sem`: 50 de 50 contra 0 de 50 (p < 0,0001, teste exato de Fisher). Com nenhuma espera em `sem`, o caso é o primeiro da lista: a espera vem com o pedido do resumo. Zero em 50 ainda admite uma taxa de até cerca de 7%.
- `auto` contra `vizinho`: 50 de 50 contra 0 de 50 (p < 0,0001). A espera é do pedido: o pedido seguinte da mesma conversa, uma resposta depois, não esperou.
- `auto` contra `si`: 50 de 50 contra 25 de 50 (p < 0,0001). Os itens de raciocínio do histórico pesam, e pesam de modo diferente em cada pedido. Sem eles, `w2` deixou de esperar, `w3` e `w1` esperaram 1 e 4 vezes em 10, e `w4` e `w5` continuaram esperando nas 10.
- As previsões. No braço `sem`, nenhuma resposta esperaria: nenhuma esperou. No braço `auto`, `w1` e `w2` esperariam em mais da metade dos reenvios: esperaram nos 10 de cada.

## As medidas secundárias

- Se o resumo veio. No braço `auto`, em nenhuma das 50. No `vizinho`, nas 50. No `si`, nas 25 que não esperaram e em nenhuma das 25 que esperaram. Nas 200 respostas valeu o que as execuções inteiras já mostravam: toda espera vem sem resumo, e nenhuma resposta com resumo espera.
- A duração, na mediana: 31,0 segundos no braço `auto`, 0,97 no `sem` e 1,50 no `vizinho`.
- A forma da resposta: uma chamada de ferramenta e nenhum texto, nas 200. Em cada ponto as 10 respostas trouxeram a mesma chamada.
- Os tokens de raciocínio. Com o raciocínio devolvido, a resposta a um mesmo pedido se repete: nos braços `auto` e `sem`, as 10 respostas de `w1` tiveram 11 tokens de raciocínio, as de `w2` tiveram 7 e as de `w4` tiveram 16; em `w3` foram 11 ou 14, e em `w5`, 30 com uma ou duas exceções. A [terceira volta](../volta-3/raciocinio-devolvido-resultado.md) já tinha registrado essa repetição.

| Pedido | Tokens de raciocínio das 10 respostas | Esperaram | Com resumo |
|---|---|---|---|
| `w1`, braço `auto` | 11 em todas | 10 | 0 |
| `w2`, braço `auto` | 7 em todas | 10 | 0 |
| `w3`, braço `auto` | 11 ou 14 | 10 | 0 |
| `w4`, braço `auto` | 16 em todas | 10 | 0 |
| `w5`, braço `auto` | 30 em nove, 23 em uma | 10 | 0 |
| `n1` | 36 em todas | 0 | 10 |
| `n2` | de 56 a 99 | 0 | 10 |
| `n3` | 9 em todas | 0 | 10 |
| `n4` | 7 em todas | 0 | 10 |
| `n5` | 11 em todas | 0 | 10 |

## O que as respostas mostram

Leituras feitas depois dos dados.

- A hora e a carga do serviço não bastam para explicar a espera. Na mesma rodada, com os pontos em rodízio, os mesmos cinco pedidos esperaram sempre e os outros cinco nunca.
- O tamanho do raciocínio não explica. `w2` e `n4` têm 7 tokens de raciocínio em todas as respostas: `w2` ficou sem resumo nas 10, e `n4` recebeu o resumo nas 10. `w1` e `n5` têm 11 tokens, com o mesmo contraste. Nas execuções inteiras o raciocínio curto espera mais, na soma. Aqui, pedido a pedido, o que decide é outra coisa, que o tamanho não mostra.
- A leitura mais simples: a produção do resumo falha para certos raciocínios, sempre que eles aparecem, e o serviço segura a resposta por 30 segundos antes de desistir. Como o raciocínio vem cifrado, de fora não dá para ver o que esses raciocínios têm em comum.
- O braço `si` combina com isso. Sem os itens de raciocínio no histórico, o modelo raciocina de outro jeito a cada reenvio, com contagens de tokens que variam, e a espera vem em algumas respostas e em outras não. Em `w4` e `w5` as respostas voltaram a se repetir, com 13 a 15 e com 9 tokens, e as 10 de cada esperaram.
- Isso explica os blocos das execuções inteiras. Numa conversa em que o modelo repete a mesma forma de raciocínio a cada passo, se essa forma derruba o resumo, a espera vem em todo passo. Foi o que se viu nas duas execuções com dezesseis esperas seguidas.
- Uma resposta do braço `sem` demorou 12,4 segundos para começar, com 16 tokens de raciocínio e sem nenhum comentário de `ping`. Ela não conta como espera, e não tem relação com o resumo, que não foi pedido. Foi uma em 200.

## Correção da contagem do pré-registro

O pré-registro não muda. A contagem parcial da primeira medida que ele cita, com 447 das 600 respostas lidas, foi feita com um roteiro que lia o fluxo pedaço a pedaço e deixava de fora a resposta cuja linha final chegava cortada entre dois pedaços. Naquele momento havia duas respostas completas a mais. A contagem final, pelo leitor do kit, está no [resultado da primeira medida](espera-resumo-resultado.md) e diz o mesmo: nenhuma espera em `auto` e em `sem`, e todas em `concise`.

A contagem das execuções inteiras citada ali, 20 esperas em 533 respostas, confere pelo leitor do kit. A contagem completa, com todas as execuções da quarta volta pela Responses, também está no resultado da primeira medida: 164 esperas em 2.077 respostas.

## Limites

- São cinco pedidos de cinco conversas do `S5`, de uma tarefa mecânica com contexto pequeno, escolhidos porque a resposta esperou. As taxas daqui não valem como frequência da espera no uso. Nas execuções inteiras da quarta volta, 8% das respostas esperaram.
- O `S5-br-sp` não entrou nesta medida.
- Com 10 reenvios por ponto, a taxa de um pedido sozinho tem intervalo largo.
- A rodada mandou um pedido por vez. Não mede o que acontece com muitos pedidos ao mesmo tempo.
- Tirar os itens de raciocínio do histórico muda a conversa que o modelo vê. A forma da resposta não mudou, mas o raciocínio dela mudou.
- Quem olha de fora vê a espera e o resumo que falta. O que o serviço faz nesses 30 segundos só a Maritaca vê.
- Os pedidos reenviados levam o raciocínio cifrado da conta que os gravou. A documentação da Maritaca diz que ele só vale para essa conta, e por isso os corpos não entram no kit como casos prontos.

## O que isso muda

- Para quem usa o Pi com a Maritaca pela Responses. A espera de 30 segundos vem do resumo do raciocínio, que o Pi 1.8.0 pede em todo pedido quando o raciocínio está ligado. O Pi não tem uma chave própria para o resumo. O campo `samplingParams` do modelo, no `models.json`, troca o `reasoning` inteiro do pedido: com `"samplingParams": { "reasoning": { "effort": "high" } }` o pedido sai sem o `summary`, como mostra a sonda R13 do [levantamento do kit](../../kit/pi/capturas/LEIA-ME.md). O que se perde é o texto que o Pi mostra como pensamento do modelo. O raciocínio cifrado continua sendo pedido e devolvido, e é ele que protege das paradas, pelo que a terceira volta mediu. O efeito nas paradas e em execuções inteiras foi medido depois, com pré-registro próprio: [resultado](sem-resumo-resultado.md).
- Para quem escreve um cliente da Responses. Só peça `reasoning.summary` se for mostrar o resumo. Quem pede precisa aguentar 30 segundos sem evento útil, contando os comentários de `ping` como sinal de vida.
- Para a Maritaca:
  - A espera é reproduzível. O mesmo pedido, mandado de novo, espera de novo: 50 de 50. Sem o `summary`, 0 de 50.
  - A falha acompanha o pedido. Na mesma rodada, o pedido seguinte da mesma conversa recebeu o resumo sem espera, e a resposta inteira levou um segundo e meio, na mediana.
  - Em toda espera o serviço segura por 30 segundos uma resposta que, ao que tudo indica, já está pronta, e a entrega sem o resumo e sem aviso.
  - Os identificadores das 200 respostas vão em particular. Com eles dá para ver, nos registros do servidor, o que o raciocínio dessas respostas tem que derruba o resumo.
