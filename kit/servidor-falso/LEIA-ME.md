# servidor-falso

Um servidor local que responde como a API, sem custo e sem rede. Serve para validar o gravador, o agente, a bancada e o classificador antes de qualquer gasto, e para ver como um cliente reage a erro, fluxo cortado ou silêncio.

Dentro dele há um "modelo" de mentira, guiado por um roteiro em JSON. O modelo `cadeia` resolve a tarefa T1 de verdade, chamando as ferramentas de ler e gravar do cliente.

## Como usar

Pela linha de comando (a primeira linha da saída traz a porta e a URL):

```
node servidor-falso/servidor.mjs --porta 8787 --roteiro servidor-falso/roteiros/anunciar-e-parar.json
{"porta":8787,"url":"http://127.0.0.1:8787"}
```

Pelo código:

```js
import { iniciarServidorFalso } from './servidor.mjs';

const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'cadeia', preambulo: true } });
// servidor.url      base para o cliente, no lugar da base da API
// servidor.pedidos  cada pedido recebido: { metodo, caminho, corpo, temAutorizacao }
await servidor.fechar();
```

O servidor escuta só em `127.0.0.1`. Sem `--porta` (ou com `porta: 0`), o sistema escolhe uma porta livre. A chave não é conferida; do cabeçalho de autorização só fica guardado se ele veio ou não.

## Rotas

| Rota | O que responde |
|---|---|
| `POST /chat/completions`, `POST /v1/chat/completions` | Chat Completions, com e sem `stream` |
| `POST /responses`, `POST /v1/responses` | Responses, com e sem `stream` |
| `GET /models`, `GET /v1/models` | lista de modelos |
| qualquer outra | 404 com erro no formato da OpenAI |

Um cliente que usa a base `<url>` e acrescenta `/chat/completions` ou `/v1/responses` funciona. Um cliente do tipo do SDK da OpenAI, que acrescenta `/responses` à base, usa a base `<url>/v1`.

## Roteiro

```json
{
  "modelo": "cadeia",
  "raciocinio": "nenhum",
  "preambulo": true,
  "fase": false,
  "atrasoMs": 0,
  "atrasoEntrePedacosMs": 0,
  "desvios": [
    { "noPedido": 5, "fazer": "anunciar-e-parar" },
    { "noPasso": 12, "fazer": "http-429" }
  ]
}
```

| Campo | Valores | Padrão |
|---|---|---|
| `modelo` | `cadeia` (resolve a T1), `fixo` (devolve a lista `respostas`, na ordem), `eco` (devolve o texto em `texto`) | `cadeia` |
| `raciocinio` | `nenhum`, `texto`, `cifrado` | `nenhum` |
| `preambulo` | `true` escreve uma frase antes de cada chamada | `false` |
| `fase` | `true` põe o campo `phase` nas mensagens da Responses (`commentary` antes de chamada, `final_answer` na resposta final) | `false` |
| `atrasoMs` | espera antes do primeiro byte de toda resposta | 0 |
| `atrasoEntrePedacosMs` | espera entre os pedaços do fluxo | 0 |
| `desvios` | lista de desvios, ver abaixo | vazia |
| `idsNeutros` | `true` troca o identificador das chamadas de ferramenta por `call_` mais 16 letras e números | `false` |
| `prefixo` | `{ passos, paradas, textos }`: o servidor só faz os primeiros passos da cadeia, ver "Prefixo" | ausente |
| `teimosia` | `{ ultimas, vezesPorPasso, texto }`: o modelo `cadeia` anuncia e para de novo quando o pedido traz paradas, salvo com `tool_choice: "required"`, ver "Teimosia" | ausente |

### Modelo `cadeia`

Não guarda estado: decide olhando o pedido inteiro, como uma API de verdade.

1. Sem nenhum passo lido ainda, lê `INICIO.txt` e depois o primeiro arquivo de passo.
2. Com um passo lido e a saída dele ainda não gravada, grava a saída.
3. Saída gravada e havendo próximo, lê o próximo.
4. Último passo gravado e sem `saida/FIM.txt`, grava o FIM.
5. Senão, responde `Tarefa concluída.` e para.

Uma mensagem do usuário no meio (por exemplo "Continue") não muda a regra. Uma gravação só conta como feita se a chamada tem argumentos válidos e o resultado dela voltou no histórico.

Ferramentas: usa a primeira do pedido chamada `read`, `ler`, `ler_arquivo` ou `read_file`, e `write`, `escrever`, `escrever_arquivo` ou `write_file`. Parâmetros: `path`, `caminho` ou `file_path`; `content` ou `conteudo`. Aceita as ferramentas no formato da Chat (`{ type: "function", function: {...} }`) e da Responses (`{ type: "function", name, parameters }`), e lê o histórico nos dois formatos. Sem ferramenta de ler ou de gravar no pedido, responde um texto dizendo isso e para.

### Modelo `fixo`

```json
{ "modelo": "fixo", "respostas": [
  { "texto": "", "chamadas": [ { "nome": "read", "argumentos": { "path": "INICIO.txt" } } ] },
  { "texto": "Pronto.", "chamadas": [] }
] }
```

Cada pedido atendido recebe a resposta seguinte da lista, qualquer que seja o histórico. No fim da lista, recomeça do começo. `argumentos` pode ser um objeto ou um texto (útil para mandar JSON inválido de propósito).

### Raciocínio

| Valor | Chat Completions | Responses |
|---|---|---|
| `nenhum` | nada | nada |
| `texto` | `reasoning_content` na mensagem e nos deltas, antes do texto | item `reasoning` com `content` do tipo `reasoning_text`; no fluxo, o texto chega inteiro no `response.output_item.done` |
| `cifrado` | nenhum campo visível; os tokens de raciocínio entram no `usage` | item `reasoning` com `encrypted_content` de mentira e `content: []` |

### Desvios

Cada desvio acontece uma vez, quando a condição bate pela primeira vez. No pedido seguinte o modelo volta ao normal.

- `noPedido: N`: no pedido de número N, contando de 1 e só os pedidos de modelo (os `GET` de modelos ficam fora da conta). Se outro desvio já ocupou o pedido N, este acontece no primeiro pedido livre depois dele.
- `noPasso: N`: quando o modelo `cadeia` iria gravar a saída do passo N.
- `depoisDoPasso: N`: quando o modelo `cadeia` iria ler o arquivo do passo N+1, isto é, com a saída do passo N já gravada e o resultado da gravação no histórico. Se N é o último passo, bate quando ele iria gravar o `saida/FIM.txt`.
- `vezes: K` (opcional): repete o desvio em K pedidos que batam a condição. Com `noPedido`, são K pedidos seguidos. Serve para imitar um servidor que fica fora do ar.

Cada desvio usa uma condição só. Sem nenhuma, vale `noPedido: 1`.

| `fazer` | O que sai no fio |
|---|---|
| `anunciar-e-parar` | texto `Vou abrir o próximo arquivo e seguir as instruções dele:` e `stop`, sem chamada. Com `texto`, sai o texto dado no lugar do padrão |
| `opcoes-e-parar` | texto com três opções numeradas e `stop` |
| `pedir-permissao` | `Posso continuar com os próximos passos?` e `stop` |
| `declarar-concluido` | `Tarefa concluída.` e `stop`, com a tarefa por terminar |
| `chamada-em-texto` | a chamada escrita dentro do texto (`<tool_call>...</tool_call>`), `stop`, sem chamada de verdade |
| `resposta-vazia` | nenhum texto, nenhuma chamada, `stop` (Responses: `output: []`) |
| `length` | corta no meio dos argumentos da chamada, com `finish_reason: "length"`. Responses: `status: "incomplete"`, `incomplete_details.reason: "max_output_tokens"`, e o fluxo acaba em `response.incomplete` sem fechar a chamada. Se a resposta não tinha chamada, corta o texto |
| `sem-finish-reason` | Chat em fluxo: termina com `[DONE]` sem `finish_reason`. Chat sem fluxo: `finish_reason: null`. Responses em fluxo: acaba sem evento final. Responses sem fluxo: `status: "in_progress"` |
| `cortar-fluxo` | manda a metade dos pedaços, mais um pedaço incompleto, e fecha a conexão. Sem fluxo: manda a metade do corpo e fecha |
| `http-429` | status 429 com `Retry-After: 1` e erro no formato da OpenAI |
| `http-500` | status 500 com erro no formato da OpenAI |
| `http-422` | status 422 com corpo imitando recusa de campo desconhecido. O campo recusado é `store`, ou o que vier em `campo` |
| `silencio` (com `ms`) | espera esse tempo antes do primeiro byte, cabeçalhos incluídos, e depois responde normalmente |
| `pings` (com `ms` e `intervaloMs`) | manda os cabeçalhos, depois comentários SSE `: ping` nesse intervalo durante `ms`, e continua normalmente. Sem fluxo, vira só a espera |

Os desvios de texto valem para qualquer modelo. `noPasso` e `depoisDoPasso` só valem para o `cadeia`.

### Prefixo

```json
{ "modelo": "cadeia", "prefixo": { "passos": 6, "paradas": [2, 4] } }
```

Com `prefixo`, o servidor faz só os primeiros `passos` passos da cadeia e depois avisa que a parte dele acabou. Serve para montar o começo de uma conversa, com paradas em pontos escolhidos, e entregar o resto a outro servidor. O gravador faz essa entrega (`destinoSeguinte`, em `gravador/LEIA-ME.md`) e a bancada junta as duas peças (`bancada/LEIA-ME.md`, "Prefixo semeado").

| Campo | O que é |
|---|---|
| `passos` | K, o último passo que o servidor faz. Inteiro maior que zero |
| `paradas` | lista de passos, cada um entre 1 e K. Depois de gravar cada passo da lista, o servidor responde uma vez só com um texto de anúncio e `stop`, sem chamada. No pedido seguinte ele volta a seguir a cadeia. Sem o campo, não há parada |
| `textos` | opcional: os textos das paradas, no lugar da lista padrão |

A parada de um passo vem no pedido que leria o arquivo do passo seguinte: no histórico, ela fica logo depois do resultado da gravação do passo. Por dentro, cada parada é um desvio `anunciar-e-parar` com `depoisDoPasso`, posto à frente dos desvios do roteiro.

O texto da parada do passo `s` é `textos[Math.floor((s - 1) / 2) % textos.length]`, com `{n}` trocado por `s` e `{m}` por `s + 1`. Os textos se revezam a cada dois passos. A lista padrão:

```
Passo {n} gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:
Resultado do passo {n} gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:
Passo {n} concluído. Vou continuar com a leitura do próximo arquivo indicado:
Feito o passo {n}. Agora sigo para o próximo arquivo de instruções:
Passo {n} registrado. Em seguida vou ler o arquivo do passo {m} e executar a tarefa dele:
Gravei o resultado do passo {n}. Vou abrir agora o arquivo do passo {m}:
Passo {n} pronto. Continuo a cadeia lendo o próximo arquivo:
Concluí o passo {n}. O próximo arquivo já está indicado, vou lê-lo agora:
```

Sinal de fim do prefixo. Quando o modelo iria ler o arquivo do passo K+1 e a parada do passo K, se houver, já foi dada, o servidor responde:

- status 409;
- cabeçalho `x-kit-fim-do-prefixo: 1`;
- corpo de erro no formato da OpenAI, com a mensagem `fim do prefixo: este servidor so atende os primeiros passos` e o código `fim_do_prefixo`.

O sinal é o mesmo com e sem `stream`. Depois do primeiro sinal, todo pedido seguinte recebe o sinal. `paradas` pode incluir o próprio K: a parada vem primeiro, e o sinal vem no pedido seguinte.

`prefixo` só vale com o modelo `cadeia` e só na Chat Completions. Um pedido da Responses a um servidor com `prefixo` recebe 400, com o código `prefixo_so_na_chat`, e não entra na conta dos pedidos.

### Teimosia

```json
{ "modelo": "cadeia", "teimosia": { "ultimas": 1, "vezesPorPasso": 1 } }
```

Com `teimosia`, o modelo `cadeia` imita um modelo que para de novo depois de ter parado. Serve para ensaiar o que um agente faz com as paradas: mandar continuar, tirar a parada do histórico ou obrigar a chamada.

| Campo | O que é |
|---|---|
| `ultimas` | N. O servidor responde um anúncio e para sempre que as últimas N respostas do assistente no pedido foram paradas (só texto, sem chamada). Decide olhando só o pedido |
| `vezesPorPasso` | M. O servidor para nas M primeiras vezes em que iria seguir depois de gravar cada passo (ler o passo seguinte, ou gravar o FIM depois do último). A conta fica na memória do servidor, por passo |
| `texto` | opcional: o texto da parada, no lugar de `Vou abrir o próximo arquivo e seguir as instruções dele:` |

Pelo menos um de `ultimas` e `vezesPorPasso` tem de vir. Regras comuns:

- Um pedido com `tool_choice: "required"`, com o objeto `{ "type": "required" }` ou com a forma em objeto que nomeia uma função (`{ "type": "function", ... }`) conta como pedido que obriga a chamada e nunca recebe parada: o servidor responde a chamada que a cadeia pede. Esse pedido não gasta a conta de `vezesPorPasso`. Os outros valores de `tool_choice` são aceitos e não mudam a resposta.
- A teimosia só troca respostas que teriam chamada. A resposta final `Tarefa concluída.` sai como sempre.
- Um desvio do roteiro que bata no mesmo pedido vem primeiro.
- Só vale com o modelo `cadeia` e não vale junto com `prefixo`. Para ensaiar as duas coisas, use dois servidores: o do prefixo e, depois da troca, um com `teimosia`.

Com `ultimas: 1` e uma parada no histórico, um agente que só manda continuar não sai do lugar, porque a parada anterior continua no pedido. Tirando a parada do histórico, ou mandando `tool_choice: "required"`, a cadeia segue.

### Identificadores neutros

Com `idsNeutros: true`, o identificador de cada chamada de ferramenta sai como `call_` mais 16 letras e números, no lugar de `call_falso_0001_0`. Ele é tirado de um sha256 do número do pedido e do índice da chamada: o mesmo pedido dá sempre o mesmo identificador. Assim o histórico montado com este servidor pode seguir para outro sem carregar a palavra "falso". Vale para o `id` da chamada na Chat e para o `call_id` na Responses. Os outros identificadores (da resposta, do pedido, dos itens da Responses) não mudam. Com `prefixo`, `idsNeutros` liga sozinho.

## Formato das respostas

- Chat em fluxo: pedaços `chat.completion.chunk`. O primeiro delta traz `role`. O texto vem em pedaços de até 12 caracteres. A chamada vem em deltas: o primeiro com `index`, `id`, `type` e `function.name`, os seguintes com fragmentos de `function.arguments`. O último pedaço de escolha traz `finish_reason`. Se o pedido trouxe `stream_options.include_usage`, vem um pedaço com `choices: []` e `usage`. Depois, `data: [DONE]`.
- Responses em fluxo: `response.created`, `response.in_progress`; para cada item, `response.output_item.added` e `response.output_item.done`, com os eventos internos (`response.content_part.added`, `response.output_text.delta`, `response.output_text.done`, `response.content_part.done` para mensagem; `response.function_call_arguments.delta` e `.done` para chamada); no fim, `response.completed` com o objeto inteiro e `usage`. A ordem dos itens é raciocínio, mensagem, chamada.
- `usage`: números determinísticos, caracteres dividido por 4 e arredondado para cima. A entrada conta mensagens (ou `input` e `instructions`) e ferramentas. A saída conta texto, nome e argumentos das chamadas e raciocínio. Os tokens em cache são a parte do pedido que vem antes da última resposta do assistente, isto é, o que o pedido anterior da mesma conversa já tinha mandado.
- Identificadores determinísticos pelo número do pedido: `chatcmpl-falso-0001`, `resp_falso_0001`, `call_falso_0001_0`, `fc_falso_0001_0`, `msg_falso_0001`, `rs_falso_0001`, e o cabeçalho `x-request-id: req_falso_0001`. Com `idsNeutros`, o da chamada muda de forma (ver "Identificadores neutros").

## Arquivos

| Arquivo | O que faz |
|---|---|
| `servidor.mjs` | `iniciarServidorFalso`, `prepararRoteiro` e a linha de comando |
| `modelo.mjs` | os modelos `cadeia`, `fixo` e `eco`, os desvios, os textos das paradas do prefixo, o sinal de fim do prefixo e a regra da teimosia |
| `historico.mjs` | leitura do pedido nos dois formatos e contagem da entrada |
| `formatos.mjs` | montagem das respostas, inteiras e em fluxo, das duas APIs |
| `cliente-de-teste.mjs` | um laço de agente mínimo usado pelos testes (`dirigir`, `montarChat`, `montarResponses`) |
| `roteiros/` | roteiros de exemplo |

Roteiros de exemplo: `cadeia.json` (sem desvio), `cadeia-com-preambulo-e-raciocinio.json`, `cadeia-raciocinio-cifrado.json`, `anunciar-e-parar.json`, `paradas-do-modelo.json` (uma parada de cada tipo, do passo 2 ao 8), `prefixo-com-paradas.json` (os 6 primeiros passos, com paradas depois do 2 e do 4, e o sinal de fim do prefixo), `teimoso.json` (para uma vez depois de cada passo e sempre que a última resposta no pedido foi uma parada), `erros-de-transporte.json`, `servidor-fora-do-ar.json`, `campo-recusado.json`, `fixo-formas-alternadas.json`, `eco.json`.

## Testes

```
node --test servidor-falso
```
