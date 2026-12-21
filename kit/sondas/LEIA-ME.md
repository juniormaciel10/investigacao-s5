# sondas

Um executor de sondas de API. Cada sonda manda poucos pedidos pequenos, grava o que voltou no fio e compara com o que a documentação da Maritaca ou o comportamento da OpenAI fazem esperar. O resultado é uma matriz: uma linha por sonda.

Toda sonda tem um motivo dito: um campo que um cliente de verdade manda (o agente Pi, o SDK da OpenAI) ou um recurso que a documentação da Maritaca descreve. O conteúdo das mensagens é inventado e inofensivo.

## Rodar contra o servidor falso

É o padrão e não custa nada. Em um terminal, na pasta do kit:

```
node servidor-falso/servidor.mjs --porta 8787
```

Em outro:

```
node sondas/sondar.mjs --base http://127.0.0.1:8787 --saida /tmp/sondas
node sondas/sondar.mjs --listar
node sondas/sondar.mjs --ajuda
```

Sem `--api-real`, o executor recusa qualquer base que não seja `127.0.0.1` ou `localhost`, para ninguém gastar sem querer. O servidor falso não confere campo nem chave, então a matriz dele só mostra que o executor funciona.

## Rodar contra a API real

```
export MARITACA_API_KEY=...
node sondas/sondar.mjs --base https://chat.maritaca.ai/api --saida /tmp/sondas-real --api-real
```

Isso custa dinheiro. O lote inteiro são 51 pedidos, mais até 6 se a sonda R01 for recusada. O gasto de cada um depende de quanto o modelo raciocina e escreve: vários pedidos saem com esforço de raciocínio alto e com o limite de saída máximo do modelo (65.536 tokens no S5). O executor soma o custo estimado pelo uso que cada resposta informa (reais por milhão de tokens, entrada, cache e saída: S5 0,50 / 0,05 / 2,50; S5-br-sp 30% acima; S5-nano 0,10 / 0,01 / 0,60) e para antes do pedido seguinte quando a soma passa do teto. O teto padrão é R$ 1,50 e muda com `--teto`. A estimativa não aplica desconto de horário e não substitui a conferência do saldo antes e depois.

Outras proteções:

- Um pedido por vez, no máximo 20 por minuto (`--ritmo`).
- Um status 429 para o lote inteiro e registra o `Retry-After`. Nenhum pedido é repetido.
- A chave vem só da variável de ambiente `MARITACA_API_KEY`. O cabeçalho de autorização não é gravado nem impresso, e o valor da chave vira `<chave>` se aparecer em algum texto gravado.
- Fora da máquina local a base tem de ser `https`.

Códigos de saída: 0 lote completo; 1 erro; 2 parado por 429; 3 parado pelo teto.

## Opções

| Opção | O que faz |
|---|---|
| `--base URL` | base da API; os caminhos (`/chat/completions`, `/v1/responses`, `/models`) são acrescentados a ela |
| `--saida PASTA` | pasta dos registros e da matriz |
| `--so C01,C02` | roda só essas sondas |
| `--modelo NOME` | modelo dos pedidos (padrão `S5`) |
| `--api-real` | aceita base fora da máquina local |
| `--ritmo N` | pedidos por minuto, no máximo (padrão 20) |
| `--teto REAIS` | teto do custo estimado (padrão 1.50) |
| `--ferramentas-de ARQ` | troca a ferramenta das sondas pelas do campo `tools` de um corpo de pedido capturado, no formato da Chat Completions ou da Responses; o executor converte para o outro formato |
| `--listar` | mostra as sondas, com motivo e esperado |

Sem `--ferramentas-de`, as sondas mandam uma ferramenta `read { path, offset, limit }`, com só `path` obrigatório.

## O que fica gravado

- `<saida>/<id>/<passo>.json`, um por pedido: `pedido` (método, caminho e corpo), `inicio`, `status`, `cabecalhosResposta`, `corpoTexto` (resposta inteira) ou `pedacos` (fluxo: cada evento com `tMs`, o instante de chegada contado do envio), `tPrimeiroByteMs`, `maiorSilencioMs`, `duracaoMs` e `erro`. Os dois tempos de fluxo ficam `null` em resposta inteira.
- Na R01, se o primeiro pedido for recusado com 4xx, entra a escada: o pedido é reenviado sem um campo por vez, sempre a partir do corpo original, até um passar. Cada reenvio fica em `<passo>-sem-<campo>.json`, e o registro do passo ganha o campo `escada` com as tentativas e a retirada que passou. Se o erro aponta um dos campos, ele sai primeiro. As sondas R03 a R06 partem do corpo que passou.
- `matriz.json` e `matriz.md`.

## Como ler a matriz

Cada linha traz o id, o motivo da sonda, o esperado com a fonte entre parênteses, o observado e o veredito.

| Veredito | Quer dizer |
|---|---|
| `igual` | o observado bate com o esperado |
| `diferente da documentacao` | a documentação da Maritaca diz uma coisa e a API fez outra |
| `diferenca de compatibilidade` | a API fez diferente do que a OpenAI faz; a Maritaca não prometeu esse comportamento |
| `sem esperado` | não há esperado para comparar, ou a resposta não deu base para comparar; vale o que está na coluna do observado |
| `falha de infraestrutura` | rede, prazo, fluxo cortado, status 5xx, 401, 403 ou 429; não diz nada sobre o campo sondado |
| `nao rodou` | o lote parou antes desta sonda, ou no meio dela |

A fonte `maritaca` quer dizer que o esperado sai da documentação dela. A fonte `openai` quer dizer que o esperado é o comportamento de referência da OpenAI. Uma sonda com as duas fontes diz no veredito de qual das duas a diferença veio.

Algumas sondas dependem de o modelo escolher chamar a ferramenta (C04, C07, R03 a R05). Elas medem uma amostra pequena; o observado diz o que veio em cada pedido.

A C08 manda doze pedidos pequenos: um sem nenhum dos quatro campos de amostragem e um para cada valor de cada campo (`presence_penalty` 0, 1.5 e 2, e 0 de novo com `reasoning_effort: "none"`; `frequency_penalty` 0 e 0.5; `temperature` 0 e 0.7; `top_p` 1, 0.95 e 0.9). O motivo: clientes compatíveis com a OpenAI costumam mandar esses campos em todo pedido, muitas vezes com o valor padrão escrito, e a documentação da Maritaca dá um intervalo para cada um. O observado diz, campo por campo, quais valores foram aceitos (status 200) e quais foram recusados, com o texto do erro do primeiro valor recusado. O veredito só é `igual` se os doze pedidos derem 200. Em `detalhes` ficam o status de cada passo e, quando o erro diz qual é o único valor aceito, esse valor por campo, em `padraoDeclarado`.

## Sondas do lote 1

| Id | O que sonda |
|---|---|
| G01 | limites de contexto e de saída na lista de modelos |
| C01 | o corpo que o Pi manda à Chat Completions, em fluxo |
| C02 | campo `store`, com `false` e com `true` |
| C03 | `max_tokens` e `max_completion_tokens` |
| C04 | chamada de ferramenta em fluxo e fora dele |
| C05 | segunda volta com chamada e resultado de ferramenta no histórico |
| C06 | os seis níveis de `reasoning_effort` |
| C07 | texto e chamada na mesma resposta, cinco vezes |
| C08 | `presence_penalty`, `frequency_penalty`, `temperature` e `top_p`, um valor por pedido |
| R01 | o corpo que o Pi manda à Responses, com escada |
| R02 | `/responses` e `/v1/chat/completions` |
| R03 | segunda volta devolvendo todos os itens de saída |
| R04 | segunda volta sem os itens de raciocínio |
| R05 | reenvio da mensagem com `phase`, `annotations`, `status` e `id` |
| R06 | ferramenta com campo opcional, sem `strict` e com `strict: false` |
| U01 | `prompt_tokens` do mesmo pedido sem ferramentas, com uma e com todas |
| U02 | `prompt_tokens` com argumentos de chamada curtos e longos e com resultado de ferramenta longo |

## Arquivos

| Arquivo | O que faz |
|---|---|
| `sondar.mjs` | `rodarSondas(...)`, `verificarBase(...)` e a linha de comando |
| `definicoes.mjs` | as sondas: motivo, esperado, passos e a leitura das respostas |
| `escada.mjs` | `escada({ corpo, candidatos, enviar })`, `retirar` e `tem` |
| `ferramentas.mjs` | a ferramenta padrão e a conversão entre os dois formatos |
| `leitura.mjs` | leitura das respostas da Chat Completions e da Responses |
| `custo.mjs` | tabela de preços e custo estimado |

## Limites

- Em fluxo, o registro guarda os eventos já separados, com o instante de cada um. Os bytes brutos ficam com o gravador do kit.
- A troca da chave por `<chave>` acha o valor inteiro. Se uma resposta em fluxo devolvesse a chave partida em vários pedaços, os pedaços ficariam no registro.
- Resposta 200 sem `usage` não entra na soma do custo; a matriz conta quantas foram.

## Testes

```
node --test --test-concurrency=1 sondas
```

Só falam com o servidor falso e gravam em pasta temporária do sistema.
