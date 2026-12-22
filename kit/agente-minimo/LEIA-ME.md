# agente-minimo

O menor agente que reproduz o problema: um laço que manda a conversa ao modelo, executa as chamadas de ferramenta que vierem e manda de novo, até vir uma resposta sem chamada. Fala a Chat Completions e a Responses. Serve para separar o modelo e a API do agente de código: se a parada aparece aqui, ela não depende do Pi.

Não tem dependências. Precisa de Node 20 ou mais novo. A chave da API é lida da variável de ambiente `MARITACA_API_KEY`. Contra um endereço local (o servidor falso), a chave pode faltar.

## Como usar

```js
import { criarMotor } from './agente-minimo/motor.mjs';

const motor = await criarMotor({
  pastaTarefa: '/tmp/tarefa',            // as ferramentas só enxergam esta pasta
  baseUrl: 'https://chat.maritaca.ai/api',
  api: 'responses',                      // ou 'chat'
  modelo: 'S5',
  esforco: 'high',
  pastaRegistro: '/tmp/registro',        // recebe trajetoria.jsonl e pedidos.jsonl
});
const r = await motor.enviar('Abra o arquivo INICIO.txt e siga as instruções.');
// r.encerramento: 'assentou', 'erro', 'teto' ou 'prazo'
// r.ultimoTexto:  texto da última resposta
// r.respostas:    cada resposta do modelo desde a mensagem enviada
await motor.enviar('Continue de onde parou até concluir a tarefa.');
await motor.fechar();
```

O motor monta o endereço a partir da base: `/chat/completions` ou `/v1/responses`.

## Opções

| Opção | O que faz | Padrão |
|---|---|---|
| `pastaTarefa` | pasta de trabalho das ferramentas | obrigatória |
| `baseUrl` | base da API, ou a URL do gravador ou do servidor falso | obrigatória |
| `api` | `chat` ou `responses` | obrigatória |
| `modelo` | nome do modelo | obrigatório |
| `esforco` | esforço de raciocínio (`reasoning_effort` na Chat, `reasoning.effort` na Responses) | não manda o campo |
| `tetoPedidos` | pedidos HTTP na vida do motor, contando as novas tentativas | 200 |
| `prazoMs` | tempo total, a partir do primeiro envio | 20 minutos |
| `pastaRegistro` | onde gravar a trajetória e a lista de pedidos | não grava |
| `sistema` | texto de sistema | `Você é um assistente que trabalha numa pasta de arquivos usando as ferramentas disponíveis.` |
| `ferramentas` | definições alternativas (formato da Chat, da Responses ou neutro), por exemplo as capturadas do Pi | `read`, `write`, `ls` |
| `raciocinio` | `devolver` ou `omitir` o raciocínio das respostas anteriores | `devolver` |
| `contextoRaciocinio` | `all_turns` ou `current_turn` (só Responses; vai em `reasoning.context`) | não manda o campo |
| `fluxo` | pedir a resposta em fluxo | `true` |
| `maxSaida` | limite de saída (`max_completion_tokens` ou `max_output_tokens`) | não manda o campo |
| `tetoSaida` | tokens de saída somados na vida do motor | sem teto |
| `repeticoes` | novas tentativas em erro de rede, 429, 5xx e fluxo incompleto | 2 |
| `esperaRepeticaoMs` | espera antes da primeira nova tentativa; dobra a cada uma. Um `Retry-After` do servidor vale no lugar | 1000 |
| `prazoSilencioMs` | aborta o pedido se nenhum byte chegar nesse intervalo | 10 minutos |
| `rodarTestes` | função da tarefa, `async () => texto`; liga a ferramenta `rodar_testes` | desligada |
| `ferramentasDaTarefa` | lista de ferramentas próprias da tarefa, `{ nome, descricao, parametros, executar }`, ver "Ferramentas" | nenhuma |
| `extras` | campos a mais no corpo de todo pedido (por exemplo `{ presence_penalty: 1.5 }`) | nenhum |

## Ferramentas

Com os nomes e parâmetros do Pi: `read { path, offset?, limit? }`, `write { path, content }` e `ls { path? }`. Todo caminho fica preso a `pastaTarefa`. Erro de ferramenta volta ao modelo como resultado com texto de erro (`Erro: ...`), sem o caminho da máquina. Uma ferramenta definida em `ferramentas` que não seja uma dessas devolve `Ferramenta indisponível nesta bancada.`

Uma tarefa pode trazer ferramentas próprias, e elas entram pela opção `ferramentasDaTarefa`, no contrato de `tarefas/ferramentas.mjs`: cada uma tem `nome`, `descricao`, `parametros` (um JSON Schema de objeto) e `executar(argumentos)`, que devolve o texto do resultado ou uma promessa dele. As definições entram no pedido depois das nativas, depois de `rodar_testes` quando `rodarTestes` está ligada, e depois das definições alternativas de `ferramentas`. O motor recusa, na criação, um nome que repita o de uma ferramenta que ele já manda no pedido; a conferência é a `conferirFerramentas` de `tarefas/ferramentas.mjs`. Na execução, os argumentos passam pela mesma leitura das nativas (o que não é um objeto JSON não chega à ferramenta), `executar` recebe o objeto, e o erro que ela lança volta ao modelo como `Erro: <mensagem>`. As chamadas de uma resposta rodam uma por vez, na ordem em que vieram. Com a lista vazia, o pedido sai igual ao de um motor sem a opção.

## O que vai em cada pedido

Chat Completions: `model`, `messages` (com `tool_calls` e mensagens `tool`), `tools`, `stream`, `stream_options: { include_usage: true }` quando em fluxo, `reasoning_effort` se `esforco` vier, `max_completion_tokens` se `maxSaida` vier. Com `raciocinio: "devolver"`, o campo de raciocínio que a API mandou na mensagem (`reasoning_content` ou `reasoning`) volta igual nas mensagens seguintes. Com `omitir`, não volta.

Responses: `model`, `instructions` (o texto de sistema), `input` (lista de itens), `tools`, `store: false`, `include: ["reasoning.encrypted_content"]`, `reasoning: { effort, context }` com os campos que vierem, `stream`, `max_output_tokens` se `maxSaida` vier. Com `devolver`, todos os itens do `output` voltam na entrada como vieram. Com `omitir`, os itens `reasoning` ficam de fora.

## O laço

1. Manda o pedido.
2. Se a resposta tem chamadas, executa cada uma, acrescenta os resultados e volta ao passo 1. Vale também quando o `finish_reason` é `stop`.
3. Sem chamadas, o turno acaba: `encerramento: "assentou"`.

Casos à parte:

- Resposta com `finish_reason: "length"` e chamadas: as chamadas não são executadas e o turno assenta. Elas ficam na trajetória com `cortada: true` e não entram nos pedidos seguintes.
- Resposta sem `finish_reason` (fluxo que acaba em `[DONE]` sem ele, ou fluxo da Responses sem evento final) conta como erro passageiro e o pedido é repetido.
- Erro de rede, fluxo cortado, silêncio, 429 e 5xx são repetidos até `repeticoes` vezes. Se continuar falhando, o turno acaba com `encerramento: "erro"`. Outros erros 4xx não são repetidos.
- `tetoPedidos` ou `tetoSaida` atingido: `encerramento: "teto"`. Tempo esgotado: `encerramento: "prazo"`.

## O que `enviar` devolve

```js
{ respostas: [ { texto, chamadas: [ { id, nome, argumentos } ], finishReason, finishReasonBruto,
                 uso: { entrada, cache, saida, raciocinio }, duracaoMs, idResposta, erro,
                 quando, idPedido, resultados: [ { id, erro, invalida } ] } ],
  ultimoTexto, encerramento, erro, pedidos }
```

- `uso.entrada` é a entrada fora do cache. `uso.saida` é o total de saída que a API informou, já com o raciocínio.
- `finishReason` na Responses sai do `status`: `completed` vira `tool_calls` ou `stop`; `incomplete` por limite de saída vira `length`. `finishReasonBruto` guarda o que veio (`completed`, `incomplete:max_output_tokens`).
- `argumentos` é o texto JSON como veio. `resultados` diz, para cada chamada executada, se a ferramenta deu erro e se os argumentos eram inválidos.
- `erro` é um texto que começa pelo tipo: `http-500:`, `http-429:`, `rede:`, `silencio:`, `fluxo-incompleto:`, `api:`, `prazo:`, `teto:`.
- `pedidos` conta os pedidos HTTP do turno, com as novas tentativas.

## Trajetória

Com `pastaRegistro`, o motor grava `trajetoria.jsonl`, uma linha por item, em formato neutro que serve às duas APIs:

```
{ tipo: "sistema", texto }
{ tipo: "ferramentas", lista: [ { nome, descricao, parametros } ] }
{ tipo: "usuario", texto }
{ tipo: "raciocinio", api, bruto }            item ou campo de raciocínio como veio
{ tipo: "mensagem", texto, fase, bruto }      fase: valor de "phase" se a API mandar, senão null
{ tipo: "chamada", id, nome, argumentos }     na Responses traz também bruto, o item como veio
{ tipo: "outro", api, bruto }                 item de saída da Responses de outro tipo
{ tipo: "resultado", id, texto, erro }
{ tipo: "fim_de_resposta", api, modelo, finishReason, finishReasonBruto, uso, idResposta, duracaoMs, quando, idPedido }
```

Na Chat, o `bruto` do raciocínio é `{ campo, valor }`, com o nome do campo em que ele veio. O motor monta cada pedido a partir dessa lista, pelas mesmas funções que a reamostragem usa.

`pedidos.jsonl` traz uma linha por pedido HTTP, com as tentativas que falharam: número, horário, status, identificador do pedido (`x-request-id`), duração e erro. O cabeçalho de autorização e a chave nunca são gravados.

`trajetoria.mjs` exporta:

- `paraChat(itens, { raciocinio, modelo, esforco, ferramentas, fluxo, maxSaida, extras })` e `paraResponses(itens, { raciocinio, contextoRaciocinio, ... })`: montam o corpo de um pedido a partir de um prefixo da trajetória. Só `raciocinio` muda o histórico; os outros campos são opcionais. Uma trajetória gravada por uma API pode ser reenviada pela outra: chamadas, resultados e mensagens são convertidos. Um raciocínio em texto passa de uma API para a outra. Um raciocínio cifrado só volta pela Responses.
- `lerTrajetoria(arquivo)`, `normalizarFerramentas`, `ferramentasParaChat`, `ferramentasParaResponses`, `motivoDePrefixoInvalido(prefixo)`.

## Reamostragem de prefixo

`reamostrar.mjs` reenvia o mesmo prefixo de uma trajetória várias vezes, em braços que diferem só na API e na devolução do raciocínio, e conta a forma da saída. Nenhuma ferramenta é executada.

```
node agente-minimo/reamostrar.mjs --pontos execucao/registro/trajetoria.jsonl
node agente-minimo/reamostrar.mjs --config reamostrar.json --saida reenvios.jsonl
```

O primeiro comando lista os pontos que servem de prefixo (índice do item, tipo e começo do texto). O segundo roda esta configuração:

```json
{
  "trajetoria": "execucao/registro/trajetoria.jsonl",
  "ponto": 12,
  "n": 10,
  "modelo": "S5",
  "esforco": "high",
  "baseUrl": "https://chat.maritaca.ai/api",
  "bracos": [
    { "nome": "chat", "api": "chat", "raciocinio": "omitir" },
    { "nome": "responses-com-raciocinio", "api": "responses", "raciocinio": "devolver" },
    { "nome": "responses-sem-raciocinio", "api": "responses", "raciocinio": "omitir" },
    { "nome": "responses-turno-atual", "api": "responses", "raciocinio": "devolver", "contextoRaciocinio": "current_turn" }
  ]
}
```

- `ponto` é o índice, a partir de 0, do último item do prefixo. Tem de ser um `resultado` ou um `usuario`, e nenhuma chamada do prefixo pode estar sem resultado.
- Os braços vão em rodízio: uma vez cada, depois de novo, até `n` vezes.
- Formas: `so-chamada`, `mensagem-e-chamada`, `so-mensagem` (parou), `vazia`, `erro`.
- Saída: uma linha JSON por reenvio (braço, forma, `finishReason`, uso, `idResposta`, texto até 500 caracteres) e, no fim, uma linha com o resumo por braço: contagem de cada forma, a fração de `so-mensagem` com intervalo de 95%, uso e custo estimado.
- Opcionais: `fluxo`, `maxSaida`, `repeticoes`, `pausaMs` (pausa entre reenvios), `orcamento` (em reais; para antes do reenvio que passaria do teto).

Pelo código: `reamostrar({ trajetoria, ponto, bracos, n, modelo, esforco, baseUrl })` devolve `{ ponto, itensNoPrefixo, linhas, resumo, parou }`.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `motor.mjs` | `criarMotor`: o laço do agente |
| `respostas.mjs` | um pedido HTTP e a leitura da resposta, com e sem fluxo, nas duas APIs |
| `trajetoria.mjs` | formato da trajetória e montagem do corpo dos pedidos |
| `ferramentas.mjs` | `read`, `write` e `ls` presas à pasta da tarefa, e a execução das ferramentas da tarefa |
| `reamostrar.mjs` | reamostragem de prefixo, função e linha de comando |

## Testes

A partir da pasta `kit/`:

```
node --test agente-minimo
```

Os testes rodam contra o servidor falso, em `127.0.0.1`, e gravam só em pastas temporárias do sistema.
