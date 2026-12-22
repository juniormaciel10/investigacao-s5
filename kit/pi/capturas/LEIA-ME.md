# Capturas do corpo dos pedidos do Pi

Esta pasta guarda o que o Pi 1.8.0 manda no fio quando fala com um serviço no padrão da OpenAI configurado como o provedor `maritaca` do kit. Tudo foi capturado contra o servidor falso, com o gravador no meio. Nenhum pedido foi à API real.

Este arquivo e os quatro corpos são gerados por `capturar-corpo.mjs`. Para refazer, a partir da pasta `kit/`:

```
node pi/capturar-corpo.mjs
```

O texto descreve o que o Pi envia. Ele não diz o que o serviço real aceita: isso se descobre com as sondas contra a API.

## Arquivos

| Arquivo | O que é |
|---|---|
| `corpo-chat-1.json` | primeiro pedido da variante `chat` (só o texto de sistema, a mensagem do usuário e as ferramentas) |
| `corpo-chat-3.json` | terceiro pedido da variante `chat` (já com duas respostas do modelo e dois resultados de ferramenta no histórico) |
| `corpo-responses-1.json` | primeiro pedido da variante `responses` |
| `corpo-responses-3.json` | terceiro pedido da variante `responses` |

Nos corpos, a pasta de trabalho aparece como `<pasta>`, a pasta onde o Pi está instalado como `<pacote-do-pi>` e a data do dia, quando o Pi a manda, como `<data>`. O resto está como saiu.

A tarefa usada é uma cadeia de 2 passos (`tarefas/t1.mjs`, semente 1), com o modelo `cadeia` do servidor falso escrevendo uma frase antes de cada chamada. O perfil é o que `perfil.mjs` grava, com os campos `compat` de partida, nível de raciocínio `high` e as ferramentas `read`, `write`, `edit`, `ls`, `grep` e `find`.

## Que base faz o Pi chamar cada rota

O Pi junta o `baseUrl` do `models.json` com um final fixo: `/chat/completions` na API `openai-completions` e `/responses` na API `openai-responses`. Ele não acrescenta `/v1` por conta própria.

| Variante do kit | `api` no `models.json` | `baseUrl` no `models.json` | Rota chamada |
|---|---|---|---|
| `chat` | `openai-completions` | `<base>` | `/chat/completions` |
| `chat` | `openai-completions` | `<base>/v1` | `/v1/chat/completions` |
| `responses` | `openai-responses` | `<base>` | `/responses` |
| `responses` | `openai-responses` | `<base>/v1` | `/v1/responses` |

Para o Pi chamar `/v1/responses`, o `baseUrl` tem de terminar em `/v1`. Com a base da Maritaca isso dá:

| Variante | `baseUrl` | Pedido que sai |
|---|---|---|
| `chat` | `https://chat.maritaca.ai/api` | `POST https://chat.maritaca.ai/api/chat/completions` |
| `responses` | `https://chat.maritaca.ai/api/v1` | `POST https://chat.maritaca.ai/api/v1/responses` |

`criarPerfilPi` recebe sempre a base que termina em `/api` (ou a URL do gravador) e acrescenta o `/v1` sozinho na variante `responses`.

## Campos de primeiro nível, variante `chat`

Rota: `POST /chat/completions`.

| Campo | `corpo-chat-1.json` | `corpo-chat-3.json` |
|---|---|---|
| `model` | `"S5"` | `"S5"` |
| `messages` | lista com 2 itens | lista com 6 itens |
| `stream` | `true` | `true` |
| `stream_options` | `{"include_usage":true}` | `{"include_usage":true}` |
| `max_completion_tokens` | `65536` | `65536` |
| `tools` | lista com 6 itens | lista com 6 itens |
| `reasoning_effort` | `"high"` | `"high"` |

## Campos de primeiro nível, variante `responses`

Rota: `POST /v1/responses`.

| Campo | `corpo-responses-1.json` | `corpo-responses-3.json` |
|---|---|---|
| `model` | `"S5"` | `"S5"` |
| `input` | lista com 2 itens | lista com 8 itens |
| `stream` | `true` | `true` |
| `store` | `false` | `false` |
| `max_output_tokens` | `65536` | `65536` |
| `tools` | lista com 6 itens | lista com 6 itens |
| `reasoning` | `{"effort":"high","summary":"auto"}` | `{"effort":"high","summary":"auto"}` |
| `include` | `["reasoning.encrypted_content"]` | `["reasoning.encrypted_content"]` |

## Cabeçalhos enviados

Cabeçalhos do primeiro pedido de cada variante, como chegaram ao gravador. O valor do `authorization` leva a chave e nunca é gravado. Os valores de sistema, versão e arquitetura são os da máquina que rodou a captura.

| Cabeçalho | `chat` | `responses` |
|---|---|---|
| `host` | `127.0.0.1:<porta>` | `127.0.0.1:<porta>` |
| `connection` | `keep-alive` | `keep-alive` |
| `accept` | `application/json` | `application/json` |
| `x-stainless-retry-count` | `0` | `0` |
| `x-stainless-timeout` | `300` | `300` |
| `x-stainless-lang` | `js` | `js` |
| `x-stainless-package-version` | `7.59.0` | `7.59.0` |
| `x-stainless-os` | `Windows` | `Windows` |
| `x-stainless-arch` | `x64` | `x64` |
| `x-stainless-runtime` | `node` | `node` |
| `x-stainless-runtime-version` | `v26.13.1` | `v26.13.1` |
| `authorization` | vai (segredo, valor não mostrado) | vai (segredo, valor não mostrado) |
| `user-agent` | `pi/1.8.0 (win32; node/v26.13.1; x64)` | `pi/1.8.0 (win32; node/v26.13.1; x64)` |
| `content-type` | `application/json` | `application/json` |
| `accept-language` | `*` | `*` |
| `sec-fetch-mode` | `cors` | `cors` |
| `accept-encoding` | `gzip, deflate` | `gzip, deflate` |
| `content-length` | `<tamanho>` | `<tamanho>` |
| `session-id` | não vai | `<id da sessão>` |
| `x-client-request-id` | não vai | `<id da sessão>` |

Na variante `responses`, `session-id` e `x-client-request-id` levaram o mesmo identificador nos 7 pedidos da execução.

## Levantamento da variante `responses`

Cada linha abaixo é uma execução do Pi numa cadeia de 1 passo, mudando uma coisa só em relação à referência. A referência (R0) é o provedor sem nenhum campo `compat`, que mostra o que o Pi faz por padrão com um provedor próprio na API `openai-responses`.

Na referência o Pi manda para `/v1/responses` um corpo com os campos `model`, `input`, `stream`, `prompt_cache_key`, `store`, `max_output_tokens`, `tools`, `reasoning`, `include`:

| Campo | Valor na referência |
|---|---|
| `model` | `"S5"` |
| `stream` | `true` |
| `prompt_cache_key` | `"<id da sessão>"` |
| `store` | `false` |
| `max_output_tokens` | `65536` |
| `reasoning` | `{"effort":"high","summary":"auto"}` |
| `include` | `["reasoning.encrypted_content"]` |

Pontos que valem para todas as execuções da variante:

- O texto de sistema vai como primeiro item de `input`, com papel `developer` na referência. O Pi não usa o campo `instructions`.
- `stream` é sempre `true` e `store` é sempre `false`.
- Com raciocínio ligado, vão `reasoning: { effort, summary: "auto" }` e `include: ["reasoning.encrypted_content"]`.
- As ferramentas vão no formato achatado da Responses, com os campos `type`, `name`, `description`, `parameters`.
- Cabeçalhos além dos da variante `chat`: `session-id`, `x-client-request-id`.

### O que cada campo muda

| Sonda | Mudança | Diferença no primeiro pedido, contra a referência | Tarefa concluída |
|---|---|---|---|
| R1 | `supportsDeveloperRole: false` | o texto de sistema vai com papel `system` no lugar de `developer` | sim |
| R2 | `promptCacheKeyMode: "disabled"` | sai `prompt_cache_key` | sim |
| R3 | `supportsLongCacheRetention: false` | nenhuma diferença no primeiro pedido | sim |
| R4 | `sessionAffinityFormat: "openai-nosession"` | sai o cabeçalho `session-id` | sim |
| R5 | `sessionAffinityFormat: "openrouter"` | entra o cabeçalho `x-session-id`; sai o cabeçalho `session-id`; sai o cabeçalho `x-client-request-id` | sim |
| R6 | `supportsMaxOutputTokens: false` | sai `max_output_tokens` | sim |
| R7 | `supportsStrictMode: true` | cada ferramenta ganha o campo `strict` | sim |
| R8 | `supportsStrictMode: false` | nenhuma diferença no primeiro pedido | sim |
| R9 | os campos de partida do kit juntos | sai `prompt_cache_key`; o texto de sistema vai com papel `system` no lugar de `developer` | sim |
| R10 | nível `off` | sai `include`; `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"none"}` | sim |
| R11 | nível `minimal` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"minimal","summary":"auto"}` | sim |
| R12 | nível `xhigh` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"xhigh","summary":"auto"}` | sim |
| R13 | `samplingParams: { reasoning: { effort: "high" } }` no modelo | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"high"}` | sim |
| R14 | base sem `/v1` no fim | rota `/responses` no lugar de `/v1/responses` | sim |
| R15 | servidor devolve raciocínio cifrado e `phase` | nenhuma diferença no primeiro pedido | sim |
| R16 | servidor devolve raciocínio em texto | nenhuma diferença no primeiro pedido | sim |
| R17 | `samplingParamsByThinkingLevel` com `reasoning: { effort }` em `minimal`, `low`, `medium` e `high`, no nível `high` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"high"}` | sim |
| R18 | o mesmo `samplingParamsByThinkingLevel`, no nível `minimal` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"minimal"}` | sim |
| R19 | o mesmo `samplingParamsByThinkingLevel`, no nível `off` | sai `include`; `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"none"}` | sim |
| R20 | o `samplingParams` da R13, no nível `minimal` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"high"}` | sim |
| R21 | `samplingParamsByThinkingLevel` com `reasoning: { effort }` em `minimal`, `low`, `medium`, `high` e `xhigh`, no nível `low` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"low"}` | sim |
| R22 | o `samplingParamsByThinkingLevel` da R21, no nível `medium` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"medium"}` | sim |
| R23 | o `samplingParamsByThinkingLevel` da R21, no nível `xhigh` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"xhigh"}` | sim |
| R24 | o `samplingParamsByThinkingLevel` da R17 (sem a entrada `xhigh`), no nível `xhigh` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"xhigh","summary":"auto"}` | sim |
| R25a | nível `max`, com o `thinkingLevelMap` do perfil do kit (que vai até `xhigh`) | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"xhigh","summary":"auto"}` | sim |
| R25b | o `samplingParamsByThinkingLevel` da R21 mais uma entrada `max`, no nível `max`, com o `thinkingLevelMap` do perfil do kit | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"xhigh"}` | sim |
| R25c | `thinkingLevelMap` com a entrada `max: "max"`, no nível `max` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"max","summary":"auto"}` | sim |
| R25d | o `thinkingLevelMap` da R25c e o `samplingParamsByThinkingLevel` da R25b, no nível `max` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"max"}` | sim |
| R25e | o `thinkingLevelMap` da R25c e o `samplingParamsByThinkingLevel` da R21 (sem a entrada `max`), no nível `max` | `reasoning` passa de `{"effort":"high","summary":"auto"}` para `{"effort":"max","summary":"auto"}` | sim |

### O que nenhum campo `compat` desliga

- A lista de campos `compat` da documentação do Pi não tem chave para `store: false`, `stream: true` nem `include`. Nas sondas, `include` só saiu com o nível `off` (R10).
- `summary: "auto"` dentro de `reasoning` também não tem chave. A sonda R13 mostra um contorno: no nível `high`, o campo `samplingParams` do modelo troca o `reasoning` inteiro do corpo. A sonda R20 repete a R13 com outro nível escolhido no Pi. As sondas R17 a R19 e R21 a R23 fazem a troca por nível, com `samplingParamsByThinkingLevel`. A troca só acontece no nível que tem entrada no campo: num nível sem entrada, o Pi manda o `reasoning` de sempre, com `summary: "auto"` (R24, R25e). O campo não tira o `include` (R21 a R25e). A tabela mostra o que saiu em cada uma.
- O Pi aceita o nível `max` na linha de comando, mas só o usa num modelo cujo `thinkingLevelMap` tenha a entrada `max`. O perfil do kit vai até `xhigh`. Com ele, pedir `max` dá o mesmo corpo que pedir `xhigh`, e a entrada do `samplingParamsByThinkingLevel` que vale é a de `xhigh` (R25a, R25b). Com `max: "max"` no `thinkingLevelMap`, sai `effort: "max"`, e a entrada que vale é a de `max` (R25c, R25d).
- Nenhum dos valores testados de `sessionAffinityFormat` tira todos os cabeçalhos de sessão: `openai-nosession` tira `session-id` e deixa `x-client-request-id` (R4); `openrouter` troca os dois por `x-session-id` (R5).
- Os cabeçalhos `x-stainless-*` e o `user-agent` apareceram em todas as sondas, com os mesmos nomes.

### Devolução do raciocínio e da fase

Terceiro pedido, item a item depois do texto de sistema, quando o servidor devolve raciocínio:

- Raciocínio cifrado e `phase` (R15): `user(content)`, `reasoning(encrypted_content, summary[0])`, `message(assistant, phase=commentary, id)`, `function_call`, `function_call_output`, `reasoning(encrypted_content, summary[0])`, `message(assistant, phase=commentary, id)`, `function_call`, `function_call_output`.
- Raciocínio em texto (R16): `user(content)`, `reasoning(content[reasoning_text], summary[0])`, `message(assistant, id)`, `function_call`, `function_call_output`, `reasoning(content[reasoning_text], summary[0])`, `message(assistant, id)`, `function_call`, `function_call_output`.
- Sem raciocínio (R0): `user(content)`, `message(assistant, id)`, `function_call`, `function_call_output`, `message(assistant, id)`, `function_call`, `function_call_output`.

O Pi devolve cada item `reasoning` antes da mensagem e da chamada da mesma resposta, com o conteúdo cifrado ou o texto que recebeu, e devolve a mensagem com o `id` e a `phase` que o servidor mandou.

### Campos de partida do kit na variante `responses`

`perfil.mjs` grava `{"supportsDeveloperRole":false,"supportsLongCacheRetention":false,"promptCacheKeyMode":"disabled"}`. O motivo de cada um:

- `supportsDeveloperRole: false`: o texto de sistema vai com papel `system`, igual à variante `chat`.
- `promptCacheKeyMode: "disabled"`: tira `prompt_cache_key`, um campo que a documentação da Maritaca não lista.
- `supportsLongCacheRetention: false`: não mudou o pedido nas sondas (R3). Pela documentação do Pi, ele desliga a retenção longa do cache, que só entraria com o cache longo ligado; esse caso não foi exercitado aqui.

A sonda R9 mostra o corpo com os três juntos. São pontos de partida: o que o serviço real aceita ou recusa sai das sondas contra a API, e a opção `compat` de `criarPerfilPi` e do motor troca qualquer um deles.

## Levantamento da variante `chat`

A referência (C0) é o provedor sem nenhum campo `compat`. Nela o Pi manda para `/chat/completions` um corpo com os campos `model`, `messages`, `stream`, `stream_options`, `store`, `max_completion_tokens`, `tools`, `reasoning_effort`:

| Campo | Valor na referência |
|---|---|
| `model` | `"S5"` |
| `stream` | `true` |
| `stream_options` | `{"include_usage":true}` |
| `store` | `false` |
| `max_completion_tokens` | `65536` |
| `reasoning_effort` | `"high"` |

O texto de sistema vai como primeira mensagem, com papel `system` na referência. As ferramentas vão no formato da Chat Completions, com os campos `type`, `function`.

| Sonda | Mudança | Diferença no primeiro pedido, contra a referência | Tarefa concluída |
|---|---|---|---|
| C1 | `supportsStore: false` | sai `store` | sim |
| C2 | `supportsStore: true` | nenhuma diferença no primeiro pedido | sim |
| C3 | `supportsDeveloperRole: false` | nenhuma diferença no primeiro pedido | sim |
| C4 | `supportsDeveloperRole: true` | o texto de sistema vai com papel `developer` no lugar de `system` | sim |
| C5 | `supportsReasoningEffort: true` | nenhuma diferença no primeiro pedido | sim |
| C6 | `supportsReasoningEffort: false` | sai `reasoning_effort` | sim |
| C7 | `maxTokensField: "max_completion_tokens"` | nenhuma diferença no primeiro pedido | sim |
| C8 | `maxTokensField: "max_tokens"` | entra `max_tokens: 65536`; sai `max_completion_tokens` | sim |
| C9 | `supportsUsageInStreaming: false` | sai `stream_options` | sim |
| C10 | os campos de partida do kit juntos | sai `store` | sim |
| C11 | nível `off` | `reasoning_effort` passa de `"high"` para `"none"` | sim |
| C12 | nível `xhigh` | `reasoning_effort` passa de `"high"` para `"xhigh"` | sim |
| C13 | base com `/v1` no fim | rota `/v1/chat/completions` no lugar de `/chat/completions` | sim |
| C14 | servidor devolve raciocínio em texto (`reasoning_content`) | nenhuma diferença no primeiro pedido | sim |

Terceiro pedido quando o servidor devolve raciocínio em texto (C14), mensagem a mensagem depois do texto de sistema: `user(content)`, `assistant(content, reasoning_content, tool_calls)`, `tool(content, tool_call_id)`, `assistant(content, reasoning_content, tool_calls)`, `tool(content, tool_call_id)`. Sem raciocínio (C0): `user(content)`, `assistant(content, tool_calls)`, `tool(content, tool_call_id)`, `assistant(content, tool_calls)`, `tool(content, tool_call_id)`.

## Limites deste levantamento

- O servidor falso aceita qualquer campo. Uma execução concluída aqui mostra que o Pi e o formato combinam, e mais nada.
- Cada sonda rodou uma vez. O corpo que o Pi monta não depende de sorteio, então uma vez basta para ver os campos.
- Só o primeiro e o terceiro pedidos foram olhados. Compactação, troca de modelo no meio da sessão e repetição depois de erro ficam fora.
- Vale para a versão do Pi indicada no topo. Em outra versão, rode de novo. As sondas R21 a R25e foram repetidas com o Pi 1.11.0 e deram o mesmo resultado.
