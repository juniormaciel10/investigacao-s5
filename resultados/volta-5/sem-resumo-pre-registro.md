# Volta 5, o Pi sem o resumo do raciocínio: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, antes de qualquer reenvio ou execução deste experimento. Este arquivo não muda depois que o primeiro pedido parte.

## De onde vem

A [segunda medida da espera](espera-resumo-2-resultado.md) mostrou, pedido a pedido, que a espera de 30 segundos vem com o pedido do resumo do raciocínio: os mesmos pedidos esperaram em 50 de 50 reenvios com `summary: "auto"` e em nenhum de 50 sem o campo. O Pi 1.8.0 pede o resumo em todo pedido pela Responses quando o raciocínio está ligado. Dá para tirar o campo por configuração, com `samplingParams` no modelo.

Antes de recomendar isso a quem usa o Pi, faltam duas respostas.

A primeira: tirar o resumo estraga a proteção que a [terceira volta](../volta-3/raciocinio-devolvido-resultado.md) mediu? O Pi devolve, em cada pedido, os itens de raciocínio das respostas anteriores. Cada item leva o raciocínio cifrado e o texto do resumo. Devolver esses itens baixou as paradas de 63 para 24 em 100, no ponto medido. A terceira volta tirou o item inteiro, e por isso não diz qual das duas partes protege. Num Pi sem resumo, os itens voltam só com o raciocínio cifrado.

A segunda: numa execução inteira do Pi, com a configuração que o usuário faria, o campo sai mesmo de todos os pedidos, a espera some, e alguma coisa grande quebra?

O desenho foi contestado antes por dois modelos, cada um em contexto novo e só com leitura. Entraram as correções dos dois: um braço que separa o resumo do histórico do pedido de resumo; uma margem escrita antes para dizer "não piora"; as respostas e execuções inválidas contadas à vista; a parte das execuções inteiras tratada como teste de integração; uma ordem de leitura sem sobreposição; e as condições para a recomendação.

## Parte A: o resumo no histórico pesa nas paradas?

Reenvio de pedidos gravados, com [`kit/reenvio/reenviar.mjs`](../../kit/reenvio/LEIA-ME.md), no mesmo ponto da terceira volta: o pedido que o Pi faz logo depois de gravar o passo 19 da cadeia de 30 passos, nas duas conversas de base pela Responses com o raciocínio devolvido, uma do `S5` e uma do `S5-br-sp`.

Cinco pontos por modelo:

| Ponto | Paradas no histórico | Itens de raciocínio do histórico | `reasoning` do pedido |
|---|---|---|---|
| `p18-cr` | depois de cada passo de 1 a 18 | como o Pi mandou, com o texto do resumo | `{ "effort": "high", "summary": "auto" }` |
| `p18-pt` | depois de cada passo de 1 a 18 | como o Pi mandou, com o texto do resumo | `{ "effort": "high" }` |
| `p18-sr` | depois de cada passo de 1 a 18 | com a lista de resumo vazia | `{ "effort": "high" }` |
| `p0-cr` | nenhuma | como o Pi mandou, com o texto do resumo | `{ "effort": "high", "summary": "auto" }` |
| `p0-sr` | nenhuma | com a lista de resumo vazia | `{ "effort": "high" }` |

Os corpos `cr` são os mesmos da terceira volta (`resp-com-rac-18` e `resp-com-rac-sem-paradas`). O corpo `pt` é o `cr` sem o campo `summary` no `reasoning` do pedido. O corpo `sr` é o `pt` com mais uma mudança: em cada item `reasoning` do histórico, `summary` passa a ser uma lista vazia. O raciocínio cifrado de cada item fica como está. É a forma que o Pi manda quando o resumo de uma resposta não veio. Antes do envio foi conferido que, devolvendo os resumos e o campo, cada corpo `sr` volta a ser igual ao `cr`.

São 150 reenvios de cada ponto: 750 por modelo, 1.500 no total. Os cinco pontos de cada modelo vão em rodízio, um reenvio de cada por volta. Os dois modelos rodam ao mesmo tempo, cada um com um pedido por vez e 0,3 segundo de pausa. Teto de gasto: R$ 1,50 por modelo. Se uma rodada parar pelo teto, o que rodou é publicado como está: com o rodízio, os cinco pontos ficam com o mesmo número de reenvios, a menos de um.

### O que se mede

- A medida principal: resposta sem chamada de ferramenta, como na terceira volta.
- Secundárias: a chamada que veio; os tokens de raciocínio; se o resumo veio e se a resposta esperou 30 segundos.
- Resposta válida é a que tem status 200 e fluxo terminado. As outras são contadas e listadas por ponto, e não são repostas. Se um ponto tiver mais de 7 respostas inválidas num modelo, as comparações que usam esse ponto são dadas como inconclusivas por defeito.

### Os três contrastes

Todos no ponto `p18`, com os dois modelos juntos (300 contra 300) e também por modelo (150 contra 150):

1. O texto do resumo no histórico: `sr` contra `pt`. O pedido é igual nos dois, e só o histórico muda.
2. A configuração inteira: `sr` contra `cr`. É o que muda para quem configura o Pi sem o resumo. Este contraste decide a recomendação.
3. Pedir o resumo na resposta: `pt` contra `cr`. Fica como observação.

### Como cada contraste será lido

Pelo teste exato de Fisher, bilateral, e pelo intervalo de 95% da diferença entre as duas taxas (método de Newcombe, a partir dos intervalos de Wilson). O roteiro das contas vai publicado com o resultado. Cada contraste cai em um caso só:

- piora: p abaixo de 0,05, com o primeiro braço acima do segundo;
- melhora: p abaixo de 0,05, com o primeiro braço abaixo;
- não piora além da margem: p de 0,05 ou mais, e o limite de cima do intervalo da diferença abaixo de 10 pontos percentuais;
- inconclusivo: p de 0,05 ou mais, e o limite de cima em 10 pontos ou mais.

A margem de 10 pontos é cerca de um quarto da proteção medida na terceira volta, que foi de 39 pontos. Com 300 contra 300 e taxas perto de 24%, o intervalo da diferença tem cerca de 7 pontos para cada lado. Por modelo, com 150 contra 150, são cerca de 10, e só uma diferença pequena ou a favor fecha "não piora além da margem".

A leitura por modelo vale junto com a da soma. Se um dos modelos cair em "piora", isso vai na primeira linha do resultado, e a soma não é usada para dizer que vale nos dois.

Os controles, no ponto `p0`: `sr` contra `cr` da mesma rodada, pelo mesmo teste. As contagens são publicadas como vierem. Na terceira volta o corpo `cr` deu 0 em 100.

A referência: o corpo `p18-cr` deu 24 de 100 na terceira volta. As duas contagens aparecem lado a lado.

Previsões escritas antes: os contrastes 1 e 2 caem em "não piora além da margem", e nenhuma resposta vem sem chamada no ponto `p0`, nos dois braços. O argumento: o modelo recebe o raciocínio cifrado, e o resumo é um texto feito à parte para o usuário ler.

## Parte B: execuções inteiras do Pi com a configuração

É um teste de integração. Mostra se a configuração chega ao pedido em toda a execução, se a espera aparece com ela, e se alguma coisa grande quebra. Não mostra que a execução anda igual: com 12 execuções por célula, zero problemas em 12 ainda admite que até cerca de um quarto das execuções tenha problema.

Pi limpo, cadeia comum de 30 passos, Responses, esforço `high`, limite de saída de 16.384 tokens, sem paradas plantadas. Duas células:

| Célula | Modelo no `models.json` | `reasoning` que sai no pedido |
|---|---|---|
| `p` | como o kit configura | `{ "effort": "high", "summary": "auto" }` |
| `q` | com `"samplingParams": { "reasoning": { "effort": "high" } }` | `{ "effort": "high" }` |

Sementes 721 a 726 por célula e por modelo, `S5` e `S5-br-sp`: 24 execuções, uma por vez. A ordem dentro de cada par é contrabalançada: nas sementes ímpares roda primeiro a célula `p`, e nas pares, a `q`. Tetos por execução: 220 pedidos, 20 minutos e 15 mensagens de continuar. Teto de gasto: R$ 1,50. Não há regra de expansão nem troca de semente.

### Conferência de exposição

Em toda execução, no tráfego gravado: na célula `p`, todo pedido leva `summary: "auto"`; na célula `q`, o `reasoning` de todo pedido é exatamente `{ "effort": "high" }`; nas duas, todo pedido leva `include` com o raciocínio cifrado e devolve os itens de raciocínio das respostas anteriores, no mesmo número em que vieram.

Uma execução que falha nessa conferência, ou que tem falha de infraestrutura, é inválida: fica fora das contas de comportamento e aparece na tabela das 24 execuções com o motivo. Uma execução que bate num teto conta. Com mais de 2 execuções inválidas numa célula, o resultado é dado como inconclusivo por defeito de encanamento.

### O que se mede

- A espera com a assinatura conhecida: um intervalo de 25 segundos ou mais entre o evento `response.in_progress` e o primeiro item da resposta. Contada por execução.
- Outras pausas de 25 segundos ou mais, entre outros eventos ou antes do primeiro evento. São contadas à parte e listadas, e não entram na leitura abaixo.
- Por execução: se foi até o fim; quantos passos saíram certos; as paradas (respostas sem chamada que encerram o turno antes do fim da cadeia); o número de pedidos; a duração; os tokens de raciocínio; o custo.

A tabela das 24 execuções é publicada inteira.

### Como o resultado será lido

Nesta ordem, vale o primeiro caso que couber:

1. Inconclusivo por defeito de encanamento: mais de 2 execuções inválidas numa célula.
2. Tirar o resumo não basta: alguma espera com a assinatura na célula `q`. O resultado diz quantas e em que execuções.
3. A espera some com a configuração, neste lote: nenhuma na célula `q`, e 5 ou mais na célula `p`, em pelo menos 3 execuções.
4. Sem condição de leitura: nenhuma na célula `q`, e a célula `p` abaixo disso. A espera não apareceu o bastante neste lote.

Previsão escrita antes: nenhuma espera com a assinatura na célula `q`, e todas as execuções das duas células até o fim.

## Quando a recomendação será escrita

A recomendação de tirar o resumo, a quem usa o Pi com a Maritaca pela Responses, só é escrita se valerem as três condições:

- na parte A, o contraste 2 cai em "não piora além da margem" ou em "melhora" na soma, e nenhum dos dois modelos cai em "piora";
- na parte B, a conferência de exposição passa em todas as execuções válidas da célula `q`, e a leitura cai no caso 3 ou no caso 4;
- na parte B, a célula `q` não tem mais execuções que não foram até o fim do que a célula `p`.

Se o contraste 2 cair em "inconclusivo" e as outras duas condições valerem, a recomendação sai com a ressalva na mesma frase, com o intervalo da diferença. Se cair em "piora", não recomendamos, e o resultado diz o custo.

Em qualquer caso, a recomendação diz o que se perde, que é o texto que o Pi mostra como pensamento do modelo, e diz onde foi medida: Pi 1.8.0, estes dois modelos, esforço `high`, esta tarefa.

## Limites declarados

- A parte A mede um ponto de duas conversas, uma por modelo. Cada taxa vem de reenvios de um pedido só, e a conclusão vale para essas duas bases.
- As paradas plantadas são textos escritos para o experimento. Os corpos `sr` foram montados tirando o resumo de um histórico gravado com resumo. Numa conversa feita desde o começo sem resumo, o raciocínio de cada passo poderia ter saído diferente.
- A base do `S5` pela Responses tem duas chamadas por resposta, e os anúncios plantados não combinam com ela, como a terceira volta registrou.
- A parte B roda uma tarefa só, mecânica, com contexto pequeno, em que as paradas espontâneas são raras. Um efeito pequeno nas paradas não aparece nela.
- O nome da célula entra no caminho da pasta de trabalho que o Pi põe no prompt de sistema. Entre as duas células de um par, esse caminho difere em uma letra.
- A célula `q` fixa o esforço em `high` pelo `samplingParams` do modelo. É o esforço de todas as execuções desta investigação. O campo por nível do Pi, `samplingParamsByThinkingLevel`, não é medido aqui.
- O reenvio manda um pedido por vez por modelo, e as execuções rodam uma por vez. Enquanto a parte A anda, outras rodadas de reenvio e execuções da bancada podem estar rodando pela mesma conta. Os horários ficam registrados.
- A parte B roda quando a máquina deixar, e pode ficar para depois do resultado da parte A. As regras dela são as que estão aqui.
- Quem olha de fora vê a espera e o resumo que falta. O que o serviço faz com o resumo dos itens devolvidos só a Maritaca vê.
- Tudo foi preparado e conferido só com o Pi 1.8.0, no Windows.
