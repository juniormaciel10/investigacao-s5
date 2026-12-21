# Volta 1, compatibilidade da API e integração com o Pi: resultado

Reúne o que as sondas de API de 21 de dezembro de 2026, a primeira tarefa pelas duas APIs e o tráfego gravado da primeira volta mostram sobre a conversa entre o agente de código Pi 1.8.0 e a API da Maritaca. Não houve pré-registro: são sondas de compatibilidade e contagens sobre tráfego que já estava gravado. As sondas estão no kit, em [`kit/sondas/`](../../kit/sondas/LEIA-ME.md), e qualquer pessoa pode repeti-las.

O achado principal da volta, sobre as paradas no meio da tarefa, está no [resultado do histórico semeado](historico-semeado-resultado.md). Este texto trata do resto: o que um cliente feito para a API da OpenAI encontra de diferente, onde a documentação e o serviço não batem, a configuração do Pi que funciona e o estado dos 18 pontos de atenção que a leitura do código do Pi levantou.

## O resultado em poucas linhas

- Os dois corpos de pedido que o Pi monta, o da Chat Completions e o da Responses, são aceitos como saem. Na Chat é preciso um campo de configuração, `supportsStore: false`. Sem ele o Pi manda `store`, e a API recusa o pedido com 422.
- O Pi pela Responses devolve o raciocínio cifrado a cada pedido, sem código novo. Numa tarefa de 3 passos, os 9 pedidos depois do primeiro levaram de volta todos os itens `reasoning` recebidos, e a API aceitou todos.
- A API tem três formatos de corpo de erro. As respostas não trazem identificador de pedido nem limites de taxa nos cabeçalhos, e o 429 vem sem `Retry-After`.
- Em 11.359 respostas da Chat Completions gravadas na volta não apareceu nenhum dos defeitos de transporte que a leitura do código do Pi temia: nenhum delta de chamada sem `index`, nenhum fluxo sem `finish_reason`, nenhum corte por `length`, nenhum valor de `finish_reason` fora de `stop` e `tool_calls`.
- Dos 18 pontos de atenção, 9 não acontecem nesta amostra, 2 acontecem, 2 acontecem em parte e 5 não foram testados.
- A documentação e o serviço divergem em pontos que pesam para quem escreve um agente: o nome do limite de saída, o campo `store` na Chat, os formatos de erro, os eventos de chamada de função no fluxo da Responses e a posição da mensagem em `output`. A lista, com a correção sugerida para cada ponto, está [abaixo](#onde-a-documentação-e-o-serviço-não-batem).

## O que foi medido

Sondas do lote 1. Rodaram das 05:54 às 06:11, um pedido por vez, com conteúdo inventado: 88 pedidos, dos quais 73 entram neste texto (72 `POST` e a consulta à lista de modelos). Os outros 15 são as sondas de contagem de tokens (U01 e U02 no kit), que ficam fora. Dos 72, 33 foram ao `S5`, 33 ao `S5-nano` e 6 ao `S5-br-sp`, que rodou só uma parte das sondas. Os pedidos com ferramentas levaram as seis ferramentas que o Pi 1.8.0 manda (`read`, `write`, `edit`, `ls`, `grep`, `find`), com a descrição e o esquema tirados de um corpo capturado do próprio Pi. Seis pedidos da sonda C02 foram recusados com 422 (quatro com `store` e dois com um campo que não existe, num passo que saiu da sonda do kit) e dois da sonda C03 com 400; os outros 64 tiveram status 200. A sonda dos campos de amostragem rodou depois, às 10:28, e tem [resultado próprio](amostragem-resultado.md).

Primeira tarefa pelas duas APIs. Às 06:20, uma cadeia de 3 passos foi feita quatro vezes com o `S5`, esforço `high`: pelo agente mínimo do kit e pelo Pi, cada um pela Chat Completions e pela Responses. Foram 30 pedidos (6, 8, 6 e 10), todos com status 200, e as quatro execuções foram até o fim sem mensagem de continuar.

Tráfego da volta. Tudo pela Chat Completions, com `S5` e `S5-br-sp`, esforço `high` ou `xhigh`.

| Conjunto | Pedidos respondidos pela API | Status 200 | Outros status |
|---|---|---|---|
| Execuções da bancada (131, contando as duas de fumaça) | 6.226 | 6.216 | 10 com 429 |
| Reenvios de pedidos gravados (124 pontos de reenvio) | 5.343 | 5.143 | 200 com 400 |
| Soma | 11.569 | 11.359 | 210 |

Dos 6.226 pedidos das execuções, 5.264 saíram do Pi e 962 do agente mínimo. Ficam fora da conta 1.765 pedidos das execuções com prefixo semeado, que foram respondidos pelo modelo de mentira do kit, e um pedido que teve a conexão derrubada antes de qualquer byte de resposta. Os 200 pedidos com status 400 são os que levaram `presence_penalty: 1.5` na quinta rodada do histórico semeado.

As contas da seção dos 18 pontos usam as 11.359 respostas com status 200 e, onde está dito, as 30 da primeira tarefa e as das sondas.

## A configuração do Pi que funciona

É a que [`kit/pi/perfil.mjs`](../../kit/pi/perfil.mjs) grava. As execuções do Pi nesta volta usaram esse perfil; nos lotes do contexto grande e do prefixo semeado, com a saída máxima trocada para 16.384 tokens. O que o Pi manda com cada campo, medido contra o servidor falso, está em [`kit/pi/capturas/LEIA-ME.md`](../../kit/pi/capturas/LEIA-ME.md). Aqui fica o que a API real fez.

### Variante Chat Completions

| Campo | Valor | Motivo | O que sustenta |
|---|---|---|---|
| `api` | `openai-completions` | o Pi chama `<baseUrl>/chat/completions` | sonda C01: o corpo do Pi dá 200 nos três modelos |
| `baseUrl` | `https://chat.maritaca.ai/api` | é a rota da referência da Maritaca | sonda R02: `/api/v1/chat/completions` também respondeu 200 |
| `compat.supportsStore` | `false` | tira `store` do corpo | sonda C02: `store: false` e `store: true` dão 422 |
| `compat.maxTokensField` | `max_completion_tokens` | é o padrão do Pi | sonda C03: os dois nomes cortam a saída no valor pedido |
| `compat.supportsReasoningEffort` | `true` | é o padrão do Pi; o corpo leva `reasoning_effort` | sonda C06: os seis valores são aceitos |
| `compat.supportsDeveloperRole` | `false` | é o padrão do Pi na Chat; o texto de sistema vai com papel `system` | sonda C01 |
| `thinkingLevelMap` | `off` para `none`; `minimal`, `low`, `medium`, `high` e `xhigh` com o mesmo nome | o nível `off` do Pi passa a mandar `reasoning_effort: "none"` | sonda C06: `none` deu 0 tokens de raciocínio no `S5` e no `S5-nano` |
| `contextWindow` e `maxTokens` | 1.000.000 e 65.536 (`S5`, `S5-br-sp`); 256.000 e 32.768 (`S5-nano`) | o Pi usa os dois números para decidir a compactação e o limite de saída de cada pedido | sonda G01: são os valores de `GET /api/models` |
| `cost` | preço em reais por milhão de tokens | o Pi soma o custo com essa tabela | ver o ponto N, abaixo |

Sem `supportsStore: false`, o Pi manda `store: false` em todo pedido da Chat, e a API responde 422. Contra o servidor falso, o Pi não repetiu um 422: o turno acabou com erro na primeira resposta. As duas medidas juntas dizem que, sem esse campo, nenhum pedido passa. É o único dos quatro campos `compat` que muda o corpo; os outros três repetem o padrão do Pi e ficam escritos para o perfil não depender dele.

Sem `off` no mapa de níveis, o Pi não manda `reasoning_effort` quando o nível é `off`. A referência da Maritaca diz que, omitido, o campo vale `xhigh`. O nível desligado do Pi rodaria então com o esforço máximo. Isto vem da leitura do código do Pi e da documentação; não foi medido.

### Variante Responses

| Campo | Valor | Motivo | O que sustenta |
|---|---|---|---|
| `api` | `openai-responses` | o Pi chama `<baseUrl>/responses` | sonda R01: o corpo do Pi dá 200 nos três modelos, sem tirar campo nenhum |
| `baseUrl` | `https://chat.maritaca.ai/api/v1` | o Pi só acrescenta `/responses`, e a rota da referência é `/api/v1/responses` | sonda R02: `/api/responses` também respondeu 200 |
| `compat.supportsDeveloperRole` | `false` | o texto de sistema vai como primeiro item de `input`, com papel `system` | sonda R01 e os 10 pedidos do Pi na primeira tarefa |
| `compat.promptCacheKeyMode` | `disabled` | tira `prompt_cache_key`, que a documentação da Maritaca não lista | sonda R01: com o campo no corpo a API também respondeu 200 |
| `compat.supportsLongCacheRetention` | `false` | impede o campo de retenção longa do cache | não mudou nenhum pedido capturado; não foi sondado contra a API |

O que o Pi manda na Responses e nenhum campo `compat` desliga também foi aceito: `store: false`, `include: ["reasoning.encrypted_content"]`, `reasoning: { effort, summary: "auto" }`, `max_output_tokens: 65536`, e os cabeçalhos `session-id` e `x-client-request-id`.

Sem `supportsDeveloperRole: false`, o Pi manda o texto de sistema com papel `developer`. A referência da Maritaca lista esse papel entre os aceitos em `input`; ele não foi sondado. Sem `promptCacheKeyMode: "disabled"`, o pedido leva `prompt_cache_key` e é aceito do mesmo jeito.

## Diferenças para quem vem de um cliente da OpenAI

Só o que foi visto no fio. As frases sobre a API da OpenAI vêm da referência oficial dela, consultada em 21 de dezembro de 2026; as frases sobre o Pi, da leitura do código do Pi 1.8.0 e das capturas do kit.

### `store` na Chat Completions

O Pi, sem ajuste, manda `store: false` em todo pedido da Chat. Na [referência da OpenAI](https://developers.openai.com/api/reference/resources/chat), `store` é um parâmetro da Chat Completions. A API da Maritaca recusou o pedido com 422, com `false` e com `true`, no `S5` e no `S5-nano` (sonda C02):

```json
{"detail":[{"type":"extra_forbidden","loc":["body","store"],"msg":"Extra inputs are not permitted","input":false}]}
```

Na Responses, `store` é aceito e está documentado.

### Três formatos de erro

| Status | Onde apareceu | Corpo |
|---|---|---|
| 422 | `store` na Chat (sonda C02) | `{"detail":[{"type":"extra_forbidden","loc":["body","store"],"msg":"Extra inputs are not permitted","input":false}]}` |
| 400 | os dois limites de saída juntos (sonda C03); `presence_penalty` fora do valor fixo (200 reenvios) | `{"error":{"message":"...","type":"invalid_request_error","param":"max_completion_tokens","code":"invalid_field"}}` |
| 429 | limite de tokens por minuto (10 pedidos das execuções) | `{"detail":"Rate limit exceeded. You requested ... input tokens. The current rate limiting for input and output tokens is ... input tokens/min and ... output tokens/min. Your current usage is ... Please try again later. You were not charged for this request."}` |

O formato do 400 é o que o [guia de erros da OpenAI](https://developers.openai.com/api/docs/guides/error-codes) descreve, com `error.message`, `error.type`, `error.param` e `error.code`. Nos outros dois a chave é `detail`: uma lista de objetos no 422 e um texto no 429. Um cliente que lê só `error.message` fica sem mensagem nesses dois casos. O Pi decide se repete um pedido procurando palavras no texto do erro; como o texto que ele monta leva o status, o 429 foi repetido (ponto I, abaixo).

### Cabeçalhos de identificação e de limite de taxa

A [visão geral da referência da OpenAI](https://developers.openai.com/api/reference/overview) lista os cabeçalhos de resposta `x-request-id` e `x-ratelimit-*`. Nas respostas da API da Maritaca não veio nenhum dos dois. Os cabeçalhos vistos foram só estes: `server`, `date`, `content-type`, `transfer-encoding` ou `content-length`, `connection`, `vary`, `strict-transport-security`, `x-frame-options`, `content-security-policy`, `x-content-type-options`, `referrer-policy` e, nas respostas com status 200, `cache-control`. Vale para as 11.359 respostas com status 200, para as sondas e para os erros 400, 422 e 429.

O identificador que existe é o campo `id` do corpo. Quem precisa relatar um pedido à Maritaca tem de guardar esse campo, e um pedido recusado ou cortado antes do corpo fica sem identificador nenhum.

### `Retry-After` no 429

O [guia de limites de taxa da OpenAI](https://developers.openai.com/api/docs/guides/rate-limits) diz que `Retry-After` pode vir nas respostas 429. Nos 10 pedidos com 429 desta volta o cabeçalho não veio. O corpo diz o limite e o uso do minuto, e não diz quanto esperar.

### `max_tokens` e `max_completion_tokens`

Na referência da OpenAI, `max_tokens` está marcado como obsoleto, e o nome atual é `max_completion_tokens`, que é o que o Pi manda. A referência da Maritaca lista só `max_tokens`. A API aceita os dois: com `max_tokens: 64` e com `max_completion_tokens: 64` a saída foi cortada em 64 tokens, com `finish_reason: "length"`, no `S5` e no `S5-nano` (sonda C03). Com os dois no mesmo pedido e valores diferentes, a resposta foi 400:

```json
{"error":{"message":"You specified both 'max_completion_tokens' and 'max_tokens' parameters with different values. Both parameters have the same function, please set only one of them","type":"invalid_request_error","param":"max_completion_tokens","code":"invalid_field"}}
```

### Campos de amostragem

`presence_penalty` só é aceito no valor fixo de cada modelo e `top_p` só em 0.95. Está no [resultado dos campos de amostragem](amostragem-resultado.md).

### O que a Responses devolve no objeto da resposta

Com o corpo do Pi (sonda R01 e a primeira tarefa), o objeto `response` trouxe:

- `reasoning: { context: "all_turns", effort: "high", mode: "standard", summary: "detailed" }`. O pedido levava `summary: "auto"`, e a referência da Maritaca diz que `auto` é igual a `detailed`.
- `store: false`, `temperature: 1`, `top_p: 0.95`, `frequency_penalty: 0`, `truncation: "disabled"`, `parallel_tool_calls: true`, `service_tier: "default"`.
- `presence_penalty: 0`. Na Chat, a mensagem de erro da API diz que o único valor aceito é o padrão, 2 no `S5`. Não medimos qual dos dois vale na Responses.
- `tools: []`, com seis ferramentas no pedido, e `prompt_cache_key: null`, com o campo preenchido no pedido. O modelo recebeu as ferramentas: a resposta trouxe a chamada de `read`.

Nas sondas da Responses, 21 respostas trouxeram resumo do raciocínio. O texto de sistema e a mensagem do usuário estavam em português, e as descrições das ferramentas, tiradas do Pi, em inglês. O título do resumo veio em português em 8 respostas, em inglês em 8 e em espanhol em 5, por exemplo `**Reading the file**` e `**Lectura de archivo solicitada**`.

### Formato dos identificadores de item

Na Responses os identificadores vieram com estes começos: `resp-` (resposta), `msg-` (mensagem), `fc-` (chamada de função), `rs_` (raciocínio) e `call_` (o `call_id` da chamada). São os mesmos dos exemplos da referência da Maritaca. Na Chat, o `id` da resposta é um UUID e o da chamada começa com `call_`.

Isso muda uma coisa no Pi. Ele só devolve o `id` de um item `function_call` quando o valor começa com `fc_`, com sublinhado. Como o da Maritaca começa com `fc-`, o Pi devolve cada chamada sem `id`, só com `call_id`, `name`, `arguments` e `status`. Na referência da OpenAI o `id` desse item é opcional, e a API da Maritaca aceitou os 9 pedidos em que isso aconteceu (ponto B, abaixo).

### `strict` nas ferramentas

O Pi não manda `strict`, e os esquemas das ferramentas dele têm campos opcionais fora de `required`. O [guia de chamada de funções da OpenAI](https://developers.openai.com/api/docs/guides/function-calling) diz que, na Responses, sem `strict` o serviço tenta o modo estrito e volta ao modo comum quando o esquema não serve, e que nesse caso a ferramenta aparece na resposta com `strict: false`. A referência da Maritaca diz que o padrão é `true`. A API aceitou as ferramentas do Pi sem `strict` e com `strict: false` (sonda R06, `S5` e `S5-nano`). Como a resposta devolve `tools: []`, não dá para ver qual valor foi aplicado.

### O campo `phase`

Na [referência da Responses da OpenAI](https://developers.openai.com/api/reference/resources/responses), a mensagem do assistente tem um campo `phase`, com os valores `commentary` e `final_answer`, e o texto pede que o cliente o preserve nos pedidos seguintes. O Pi guarda e devolve esse campo quando ele vem. Na API da Maritaca a mensagem de saída veio com `id`, `type`, `role`, `content` e `status`, sem `phase`, no `S5` e no `S5-nano` (sonda R05, dois pedidos em cada modelo, e a mensagem final do Pi na primeira tarefa). Devolver a mensagem como veio foi aceito. Mandar `phase` na entrada não foi sondado.

### O que funcionou como o Pi espera

Pela leitura do código, é este o formato que o Pi sabe ler.

- Fluxo da Chat: deltas com `role`, `content` e `tool_calls`, um pedaço final com `choices: []` e o `usage`, e `data: [DONE]` no fim, em todas as respostas em fluxo.
- Chamada no fluxo: o primeiro delta traz `index`, `id`, `type`, `function.name` e `arguments: ""`; os seguintes trazem `index` e os fragmentos dos argumentos. Em todos os deltas há `index`.
- `finish_reason`: `tool_calls` quando há chamada, com e sem fluxo; `stop` e `length` nos outros casos.
- O `usage` da Chat traz `completion_tokens_details.reasoning_tokens` e `prompt_tokens_details.cached_tokens`; o da Responses, `output_tokens_details.reasoning_tokens` e `input_tokens_details.cached_tokens`.
- Segunda volta de um laço de agente: a mensagem do assistente com `content: null` e `tool_calls`, a mensagem `tool` em texto e uma mensagem `user` logo depois de `tool` são aceitas (sonda C05 e o tráfego da volta).
- Fluxo da Responses: os eventos que o Pi exige estão lá, na ordem `response.created`, `response.in_progress`, `response.output_item.added`, os eventos do resumo do raciocínio, `response.output_item.done`, `response.function_call_arguments.delta` e `.done`, e `response.completed`.
- O `S5-nano` manda o raciocínio em texto no campo `reasoning_content` dos deltas da Chat, como a documentação diz. No `S5` e no `S5-br-sp` nenhum delta trouxe esse campo, e a mensagem sem fluxo traz `reasoning_content: null`.

## Onde a documentação e o serviço não batem

A documentação é a do repositório público [`maritaca-ai/maritalk-api`](https://github.com/maritaca-ai/maritalk-api/tree/6aaf539e58c3ef3dc8ba740afb478817f839dbac/documentation), no commit `6aaf539`, de 7 de dezembro de 2026. Os caminhos abaixo são relativos à pasta `documentation/`, com a linha depois dos dois-pontos. Cada item diz se foi conferido no serviço ou se vem só da leitura da documentação. A lista traz também pontos em que a documentação não diz o que o serviço faz e um, o 12, em que os números batem e falta o valor exato.

### Conferido no serviço

1. Nome do limite de saída na Chat. Está escrito: a referência lista só `max_tokens` (`api/pt/completion.md:84`). O que acontece: `max_completion_tokens` também é aceito e corta a saída do mesmo jeito (sonda C03). Sugestão: listar os dois nomes e dizer que mandar os dois com valores diferentes dá 400.

2. `store` na Chat. Está escrito: a referência da Chat não cita o campo. O que acontece: o pedido com `store` é recusado com 422 (sonda C02). Sugestão: dizer na página de compatibilidade que `store` não é aceito na Chat, ou aceitar e ignorar o campo, já que clientes feitos para a OpenAI o mandam.

3. Códigos e corpo de erro. Está escrito: a única tabela de códigos fica na referência da Responses, com "`400` | Parâmetro não suportado ou requisição inválida" e "`422` | Erro de validação" (`api/pt/responses-api-response.md:252` e `:254`); não há exemplo de corpo de resposta de erro. O que acontece: na Chat, um campo que a API não conhece dá 422, e um valor não aceito num campo conhecido dá 400; os corpos vêm em três formatos (acima). Sugestão: uma tabela de erros para a Chat, com um exemplo de corpo de cada formato e a regra que separa o 400 do 422.

4. Eventos de chamada de função no fluxo da Responses. Está escrito: a tabela de eventos (`api/pt/responses-api-response.md:224` a `:239`) não tem `response.function_call_arguments.delta` nem `response.function_call_arguments.done`. O que acontece: os dois são enviados a cada chamada (sonda R01 e a primeira tarefa). Sugestão: acrescentar os dois à tabela.

5. Posição da mensagem em `output`. Está escrito: o guia da Responses lê a resposta em `output[0]`: "o acesso à resposta muda de `choices[0].message.content` para `output[0].content[0].text`" (`docs/pt/responses-api.md:59`) e `tool_call = response.output[0]` (`docs/pt/responses-api.md:311`). A página de raciocínio diz o contrário para os S5: "Nos modelos S5 o primeiro item de `output` é o `reasoning`, e a mensagem vem depois" (`docs/pt/raciocinio.md:36`). O que acontece: nos três modelos o primeiro item foi `reasoning` (sonda R01). Sugestão: levar o aviso da página de raciocínio para o guia da Responses e trocar os exemplos.

6. Rota da Chat com e sem `/v1`. Está escrito: a referência dá `POST https://chat.maritaca.ai/api/chat/completions` (`api/pt/completion.md:14`), e a tabela do guia da Responses dá `POST /v1/chat/completions` (`docs/pt/responses-api.md:21`). Na Responses, o exemplo com o SDK usa a base `https://chat.maritaca.ai/api`, com que o SDK chama `/api/responses`, e o exemplo com `curl` chama `/api/v1/responses` (`docs/pt/responses-api.md:81` e `:97`). O que acontece: as quatro rotas respondem 200 (sondas C01, R01 e R02). Sugestão: dizer que as duas formas valem, ou escolher uma e usá-la em todos os exemplos.

7. `content` do assistente na Chat. Está escrito: "**content** (string) **Obrigatório**: O conteúdo da resposta do assistente." (`api/pt/completion.md:53`). O que acontece: a mensagem do assistente com `content: null` e `tool_calls` é aceita; foi assim em 11.178 pedidos com status 200 nesta volta. Sugestão: descrever `tool_calls` na mensagem do assistente e `tool_call_id` na mensagem `tool`, e dizer que `content` pode ser nulo quando há chamadas.

8. Tokens de raciocínio no `usage` da Chat. Está escrito: a referência lista `prompt_tokens`, `completion_tokens` e `total_tokens` (`api/pt/completion-response.md:73` a `:75`). O que acontece: o `usage` traz também `completion_tokens_details.reasoning_tokens` e `prompt_tokens_details.cached_tokens` (sonda C01). Sugestão: listar os dois campos.

9. Valores de `finish_reason`. Está escrito: "Indica por que o modelo parou de gerar, por exemplo, \"stop\"." (`api/pt/completion-response.md:36`). O que acontece: vieram `stop`, `tool_calls` e `length`. Sugestão: listar os valores possíveis.

10. Cabeçalhos. Está escrito: nada; a busca por `x-ratelimit`, `Retry-After` e `x-request-id` na documentação não acha nenhuma ocorrência. O que acontece: nenhum dos três é enviado, e o 429 informa o limite e o uso só no texto do corpo. Sugestão: mandar `Retry-After` no 429 e um identificador de pedido em toda resposta, ou dizer na página de limites que eles não existem.

11. Objeto da resposta da Chat. Está escrito: o exemplo traz `"object": "chat_completion"` (`api/pt/completion-response.md:88`) e `"logprobs": None` (`:98`), e a descrição diz "O tipo de objeto, que é sempre chat.completion." (`:62`). O que acontece: o serviço manda `chat.completion`, e `chat.completion.chunk` no fluxo. Sugestão: corrigir o exemplo.

12. Limites exatos. Está escrito: "256K" de contexto no `S5-nano` (`docs/pt/modelos.md:70`) e "64K" de saída no `S5` e no `S5-br-sp` (`:71`). O que acontece: `GET /api/models` dá 65.536 de saída no `S5` e no `S5-br-sp`, e 256.000 de contexto e 32.768 de saída no `S5-nano` (sonda G01). Os números batem com a documentação. Sugestão: escrever os valores exatos, que é o que um agente precisa pôr na configuração.

13. `content` do item `reasoning` na entrada. Está escrito, na referência: "**content** (array): Deve ficar vazio (`[]`). Texto aqui retorna `400` (`array_above_max_length`)." (`api/pt/responses-api.md:71`). Na página de raciocínio, para o `S5-nano`: "devolva o item `reasoning` como veio, com o texto em `content`" (`docs/pt/raciocinio.md:285`). O que acontece: no `S5-nano`, o item devolvido com o texto em `content` foi aceito (sonda R03). Sugestão: dizer na referência que a regra do vazio vale para o `S5` e o `S5-br-sp`.

14. Campos de amostragem. Está no [resultado próprio](amostragem-resultado.md).

### Só na leitura da documentação

15. Desconto do cache nos S5. A abertura da página diz "Nos modelos S5 (`S5`, `S5-br-sp`, `S5-nano`) o desconto é de **90%** (1/10 do preço de input)." (`docs/pt/cache-de-prompt.md:8`). O resto da mesma página fala em 75% sem ressalva: "Tokens cacheados pagam 25% do preço de input padrão." (`:44`) e "O desconto de cache (75%) se aplica apenas aos tokens de input em cache." (`:54`). Na página de preços, a nota 1 dá os 90% dos S5 (`docs/pt/precos.md:38`), a caixa logo abaixo repete o 75% sem ressalva (`:45`), e a tabela dá R$ 0,05 de entrada em cache no `S5` (`:16`), que é um décimo do preço de entrada. Sugestão: pôr a ressalva dos S5 em cada frase que cita 75%.

16. Dois esquemas de autenticação. Os exemplos com `curl` mandam o cabeçalho `Authorization` com o esquema `Bearer` (`docs/pt/primeiros-passos-s5.md:63`), e o exemplo de chamada direta da referência manda o mesmo cabeçalho com o esquema `Key` (`api/pt/completion.md:274`). Todos os pedidos desta investigação usaram o primeiro e foram aceitos; o segundo não foi testado. Sugestão: dizer se os dois valem e qual é o preferido.

17. Exemplo de ferramentas da referência da Chat. O exemplo passa a lista de funções direto em `tools`, com `"name"` no primeiro nível de cada item (`api/pt/completion.md:227` e `:255`). O exemplo de JavaScript usa o invólucro `type: "function"` com a função dentro (`docs/pt/examples/csharp-js.md:50`). Todos os pedidos da Chat nesta investigação usaram o invólucro e foram aceitos; o formato sem invólucro não foi testado. Sugestão: usar um formato só.

18. Chamada de funções sem os S5. A página abre falando do sabiá-3 (`docs/pt/chamada-funcao.md:7`), e o exemplo de continuação devolve só os itens `function_call` (`docs/pt/chamada-funcao.md:226`). A página de raciocínio recomenda o contrário para os S5: "**Fluxos agênticos:** devolva sempre os itens `reasoning` (ou use `previous_response_id`). Sem eles o modelo recomeça o raciocínio a cada etapa e gasta mais tokens." (`docs/pt/raciocinio.md:291`). Sugestão: um exemplo de chamada de funções com S5 que devolve o item `reasoning`.

19. `status` da resposta sem "incomplete". A referência diz "Status da resposta: `"completed"`, `"failed"` ou `"in_progress"`." (`api/pt/responses-api-response.md:39`) e descreve em seguida o campo `incomplete_details`, "Detalhes sobre por que a resposta está incompleta (ex: atingiu `max_output_tokens`)." (`:155`). Sugestão: dizer qual `status` vem numa resposta cortada pelo limite.

20. Padrão de `model`. O campo está marcado como obrigatório e a linha seguinte diz "Padrão é `sabia-4`." (`api/pt/completion.md:25` e `:26`). Sugestão: tirar uma das duas afirmações.

## Os 18 pontos de atenção da integração com o Pi

A leitura do código do Pi 1.8.0 levantou 18 pontos em que a integração com a Maritaca poderia falhar. Cada um juntava um fato do código e uma suspeita sobre o serviço. A tabela diz o que foi conferido, em que amostra, e o resultado. "Não acontece" quer dizer que não apareceu na amostra indicada.

| Ponto | O que foi conferido e como | Resultado | Prova pública |
|---|---|---|---|
| A. Pela Chat Completions o raciocínio do `S5` nunca volta ao modelo | Nas 11.359 respostas da Chat, os deltas trouxeram só `role`, `content` e `tool_calls`; nenhum campo de raciocínio veio, então o Pi não tem o que devolver. O efeito disso sobre as paradas não foi medido | acontece; efeito não testado | [resumo](../../README.md), em "O que falta" |
| B. A variante Responses do Pi manda campos nunca testados contra a Maritaca | Sonda R01 nos três modelos e a primeira tarefa pelo Pi: 10 pedidos, todos com 200. Do segundo pedido em diante o Pi devolveu todos os itens `reasoning` recebidos, com `id` e `encrypted_content`, cada um antes da chamada da mesma resposta; devolveu cada `function_call` sem `id`; mandou `session-id` e `x-client-request-id`. A tarefa foi até o fim | não acontece | [linha do tempo](../../LINHA-DO-TEMPO.md), 06:21; [capturas](../../kit/pi/capturas/LEIA-ME.md) |
| C. Delta de `tool_calls` sem `index` quebraria a chamada | 366.285 deltas de `tool_calls` nas 11.359 respostas: nenhum sem `index`. No tráfego das sondas e da primeira tarefa, outros 618, nenhum sem `index` | não acontece | sonda C04 do [kit](../../kit/sondas/LEIA-ME.md) |
| D. Chamada escrita como texto não é recuperada | Busca por `<tool_call` e `{"name":` no texto das respostas. Execuções: 0 em 6.216. Reenvios: 2 em 5.143, as duas entre as 200 respostas com `tool_choice: "required"`; nas duas a chamada de verdade também veio. O Pi não manda `tool_choice` | acontece em parte | [histórico semeado](historico-semeado-resultado.md) |
| E. Nível `off` vira `none`, e metade dos níveis se repete | Os seis valores são aceitos, e `none` deu 0 tokens de raciocínio (sonda C06). A bancada rodou só `high` e `xhigh`; o efeito dos níveis baixos sobre as paradas não foi medido | não testado | [histórico semeado](historico-semeado-resultado.md), para `high` contra `xhigh` |
| F. `max_completion_tokens: 65536` em todo pedido | 2.264 pedidos do Pi com 65.536 e 3.000 com 16.384: nenhum recusado por causa do campo. 65.536 é o limite que `GET /api/models` informa. Valor acima do limite e entrada perto do fim da janela não foram testados | não acontece | [pré-registro do contexto grande](contexto-pre-registro.md), para os 16.384 |
| G. `length` abaixo do limite declarado custa uma compactação e uma repetição | Nenhuma das 11.359 respostas terminou com `length`. O que o Pi faz diante de um `length` foi visto só contra o servidor falso | não acontece | [`kit/pi/LEIA-ME.md`](../../kit/pi/LEIA-ME.md) |
| H. A mensagem de estouro de contexto pode não ser reconhecida | Nenhum pedido chegou perto da janela de 1 milhão de tokens; o maior contexto da volta ficou em cerca de 153 mil | não testado | |
| I. `Retry-After` ignorado e repetição decidida pelo texto do erro | 10 pedidos com 429, 7 deles do Pi, em 4 execuções. Nenhum trouxe `Retry-After`. O Pi repetiu cada um sozinho, 2 segundos depois, e 4 segundos depois quando a primeira repetição também deu 429; a segunda repetição passou sempre. As 4 execuções foram até o fim sem mensagem de continuar. Espera pedida maior que a do Pi e erro de saldo não apareceram | acontece em parte | [três lotes](lotes-seguintes-resultado.md), em "Limite de taxa" |
| J. Fluxo sem `finish_reason` vira erro e repete o pedido inteiro | Nas 11.359 respostas, todas trouxeram `finish_reason` e `[DONE]`. Um pedido teve a conexão derrubada antes de qualquer byte; o Pi o repetiu 2 segundos depois e a execução seguiu | não acontece | [piloto](piloto-resultado.md) |
| K. Silêncio longo durante o raciocínio | Maior espera sem nenhum byte dentro de um pedido: 61,0 s nos reenvios e 44,5 s nas execuções, as duas antes do primeiro byte. Oito respostas esperaram 30 s ou mais. O prazo do Pi é de 5 minutos. A maior duração de um pedido foi de 62,7 s | não acontece | |
| L. Formas de mensagem que a Maritaca precisa aceitar | Aceitas, com status 200: assistente com `content: null` e `tool_calls` (11.178 pedidos), usuário em lista de partes (10.400), `tool` em texto (11.265), `user` logo depois de `tool` (305). Duas mensagens de usuário seguidas não apareceram em nenhum pedido | não acontece | sonda C05 do [kit](../../kit/sondas/LEIA-ME.md) |
| M. `PI_CACHE_RETENTION=long` faz a Chat mandar dois campos a mais | O motor do kit não repassa variáveis `PI_*` ao Pi, e os dois campos não foram sondados na Chat. Na Responses, `prompt_cache_key` foi aceito (sonda R01) | não testado | [`kit/pi/LEIA-ME.md`](../../kit/pi/LEIA-ME.md) |
| N. Custo mostrado em dólar, com tarifa em real e sem desconto de horário | Pela leitura do código, o Pi multiplica os tokens pela tabela do perfil, mostra o total com `$` e não tem como aplicar o desconto noturno. Nos lotes, a conta cobrou o valor que o `usage` das respostas dava. O total da tela do Pi não foi comparado com a conta | acontece | [`kit/pi/LEIA-ME.md`](../../kit/pi/LEIA-ME.md); [piloto](piloto-resultado.md) |
| O. Trocar de modelo ou de API no meio da sessão apaga raciocínio e `phase` | Nenhuma execução trocou de modelo no meio | não testado | |
| P. A extensão de continuação tem uma regra de contexto | O Pi recusa a continuação sem mensagem nova quando a última mensagem é do assistente. Na primeira volta nenhuma extensão rodou contra a API. Na segunda, a extensão de retomada do kit, que tira a resposta do contexto antes de pedir a continuação, rodou em 24 execuções e fez 78 novas tentativas em 22 delas: o Pi aceitou todas, e todas tiveram resposta com status 200 | não acontece | [retomada em execuções inteiras](../volta-2/retomada-resultado.md) |
| Q. Versão do Pi como variável de medida | Tudo rodou no Pi 1.8.0 | não testado | |
| R. `finish_reason` fora da lista vira erro | Valores vistos nas 11.359 respostas: `tool_calls` em 10.321 e `stop` em 1.038. Nas sondas, também `length`, em 4 respostas com limite de 64 tokens pedido de propósito | não acontece | |

### O ponto B, pedido por pedido

É o que decide se "o Pi pela Responses devolve o raciocínio" vale na prática. Na primeira tarefa, com o `S5`:

| Pedido | O que o Pi mandou em `input`, além do texto de sistema e da mensagem do usuário | Status | O que a API devolveu |
|---|---|---|---|
| 1 | nada | 200 | `reasoning`, `function_call` |
| 2 | 1 `reasoning`, 1 `function_call`, 1 `function_call_output` | 200 | `reasoning`, `function_call` |
| 3 a 9 | a cada pedido, mais um trio `reasoning`, `function_call`, `function_call_output` | 200 | `reasoning`, `function_call`; no pedido 9, `reasoning` e quatro `function_call` |
| 10 | 9 `reasoning`, 12 `function_call`, 12 `function_call_output` | 200 | `reasoning`, `message` |

Em todos os pedidos, cada item `reasoning` voltou com o `id` (`rs_...`), o `encrypted_content` e o resumo que a API tinha mandado. Cada `function_call` voltou com `call_id`, `name`, `arguments` e `status: "completed"`, sem `id`. O agente mínimo do kit, na mesma tarefa, devolveu as chamadas com o `id` (`fc-...`), e a API também aceitou os 8 pedidos dele.

### O ponto I, o que o Pi fez depois do 429

| Execução | Pedidos com 429 | O que veio depois |
|---|---|---|
| Pi carregado, cadeia narrada | 1 | repetido 2,0 s depois: 200 |
| Pi carregado, lote das instruções | 1 | repetido 2,0 s depois: 200 |
| Pi limpo, contexto grande | 2 seguidos | repetido 2,0 s depois: 429; repetido 4,0 s depois: 200 |
| Pi limpo, contexto grande | 2 seguidos e 1 no pedido seguinte | 2,0 s: 429; 4,0 s: 200; no pedido seguinte, 2,0 s: 200 |

Os outros 3 pedidos com 429 foram do agente mínimo, que também repetiu e seguiu. O Pi faz no máximo três repetições, com esperas de 2, 4 e 8 segundos. O limite da Maritaca é por minuto: um minuto inteiro acima do limite esgotaria as três. Isso não aconteceu nesta volta.

## Limites

- Quase todo o tráfego é da Chat Completions. Da Responses há as sondas (23 pedidos) e uma tarefa de 3 passos (18 pedidos). O ponto B vale para essa amostra.
- As contagens "não acontece" valem para o `S5` e o `S5-br-sp`, com esforço `high` ou `xhigh`, no dia 21 de dezembro de 2026. O `S5-nano` aparece só nas sondas.
- Cada passo de sonda rodou uma vez por modelo; a C07 repete o mesmo pedido cinco vezes. O `S5-br-sp` rodou só C01, C04, R01 e R03.
- O que o Pi faz diante de 422, de 500, de `length` e de resposta vazia foi visto contra o servidor falso, e não contra a API.
- As frases sobre a API da OpenAI vêm da documentação oficial, lida no dia indicado. Nenhum pedido foi feito à API da OpenAI.
- A leitura da documentação da Maritaca foi feita na versão em português, num commit. A versão em inglês foi comparada só por nomes de campo e números.
- As sondas de contagem de tokens e os identificadores dos pedidos ficam fora deste texto.
- Tudo foi conferido só com o Pi 1.8.0, no Windows.
