# Gravador de tráfego

Proxy local que fica entre um agente e uma API no padrão da OpenAI. Ele repassa cada pedido ao destino, devolve a resposta ao agente em fluxo e grava um arquivo por pedido com o que passou no fio: o corpo enviado, o status, os cabeçalhos e cada pedaço da resposta com o instante em que chegou.

Serve para provar o que o serviço mandou. Se o fluxo gravado traz uma chamada de ferramenta e o agente não a executou, a perda foi no agente. Se o fluxo gravado termina sem chamada, o agente recebeu exatamente isso.

Não tem dependências. Precisa de Node 20 ou mais novo.

## Como usar

Pela linha de comando, a partir da pasta `kit/`:

```
node gravador/gravador.mjs --destino https://chat.maritaca.ai/api --pasta ./trafego
```

A primeira linha da saída diz onde o gravador está escutando:

```
{"porta":53817,"url":"http://127.0.0.1:53817"}
```

Aponte o agente para essa `url` no lugar da URL do destino. O caminho de cada pedido é acrescentado ao caminho do destino: um pedido a `http://127.0.0.1:53817/chat/completions` vai para `https://chat.maritaca.ai/api/chat/completions`.

Opções:

| Opção | O que faz |
|---|---|
| `--destino <url>` | Base da API de destino, `http` ou `https`. Obrigatória |
| `--pasta <dir>` | Pasta onde entram os arquivos. É criada se não existir. Obrigatória |
| `--porta N` | Porta local. O padrão é 0, que deixa o sistema escolher uma livre |
| `--tokens-por-minuto N` | Segura o repasse para a entrada estimada dos pedidos não passar de N tokens por minuto. Sem a opção, nada é segurado |
| `--destino-seguinte <url>` | Segundo destino, `http` ou `https`. O gravador passa a usá-lo quando o primeiro avisa que a parte dele acabou. Ver "Troca de destino" |
| `--ajuda` | Mostra as opções |

O código de saída é 2 quando falta ou sobra opção e 1 quando o gravador não consegue subir. Para encerrar, use Ctrl+C.

Dentro de um programa:

```js
import { iniciarGravador } from './gravador/gravador.mjs';

const gravador = await iniciarGravador({
  destino: 'https://chat.maritaca.ai/api',
  pasta: './trafego',
});
console.log(gravador.url);        // base a entregar ao agente
// ... o agente trabalha ...
console.log(gravador.contagem()); // pedidos recebidos até agora
await gravador.fechar();
```

`iniciarGravador({ destino, pasta, porta = 0, opcoesTls, ritmo, destinoSeguinte, avisos })` devolve `{ porta, url, contagem(), fase, pedidosAntesDaTroca, fechar() }`. `ritmo` é opcional e está descrito em "Limite de tokens por minuto". `destinoSeguinte`, `fase` e `pedidosAntesDaTroca` estão em "Troca de destino". `avisos` está em "Avisos". `opcoesTls` é opcional e vai para a conexão `https` com o destino; serve para confiar no certificado de um servidor local de teste (`{ ca: certificado }`). A conferência do certificado nunca é desligada pelo gravador.

O gravador escuta só em `127.0.0.1`.

## O que é gravado

Um arquivo por pedido, `0001.json`, `0002.json` e assim por diante. Se a pasta já tiver arquivos desse tipo, a numeração continua depois do maior, e nada é sobrescrito.

```json
{
  "n": 1,
  "inicio": "2025-01-01T12:00:00.000Z",
  "metodo": "POST",
  "caminho": "/chat/completions",
  "cabecalhosPedido": { "content-type": "application/json", "authorization": "<mascarado>" },
  "corpoPedido": { "model": "S5", "stream": true, "messages": [] },
  "status": 200,
  "cabecalhosResposta": { "content-type": "text/event-stream" },
  "pedacos": [
    { "tMs": 812, "texto": "data: {\"choices\":[]}\n\n" },
    { "tMs": 5320, "texto": "data: [DONE]\n\n" }
  ],
  "fimMs": 5321,
  "erro": null
}
```

| Campo | Significado |
|---|---|
| `n` | Número do pedido, igual ao nome do arquivo |
| `inicio` | Horário em que o pedido chegou ao gravador, em ISO 8601 |
| `esperaMs` | Só aparece com `ritmo`: quanto o pedido ficou segurado antes de ir ao destino, em milissegundos |
| `caminho` | Caminho e parâmetros como o cliente mandou, sem o caminho do destino |
| `cabecalhosPedido` | Cabeçalhos que o cliente mandou, com os segredos mascarados |
| `corpoPedido` | O JSON do pedido. Se o corpo não for JSON, o texto. Sem corpo, `null` |
| `fase` | Só aparece com `destinoSeguinte`: 1 se o pedido foi atendido pelo primeiro destino, 2 se foi pelo destino seguinte |
| `trocaDeDestino` | Só aparece, com `true`, no pedido em que o gravador trocou de destino |
| `status` | Status que o destino devolveu. `null` se o destino não chegou a responder |
| `cabecalhosResposta` | Cabeçalhos que o destino devolveu, com os segredos mascarados |
| `pedacos` | Cada pedaço da resposta como veio da rede, em UTF-8. `tMs` é o tempo em milissegundos desde `inicio` |
| `fimMs` | Milissegundos de `inicio` até o fim da resposta ou até a falha |
| `erro` | `null` quando a resposta terminou inteira. Senão, um texto que começa por um dos motivos abaixo |

Motivos em `erro`:

| Começo do texto | O que aconteceu |
|---|---|
| `falha-de-conexao:` | O gravador não conseguiu resposta do destino (recusa, nome não resolvido, certificado inválido) |
| `queda-do-destino:` | O destino começou a responder e a conexão caiu antes do fim |
| `cliente-desistiu:` | O cliente fechou a conexão antes do fim |
| `gravador-fechado:` | O gravador foi fechado com o pedido no meio |

O arquivo é gravado quando a resposta termina ou falha. Quando o cliente vê o fim de uma resposta inteira, o arquivo dela já está no disco.

## Limite de tokens por minuto

Uma conta de API tem um limite de tokens de entrada por minuto. Um agente com contexto grande encosta nele com poucos pedidos e passa a receber 429. Com `ritmo`, o gravador segura os pedidos para isso não acontecer:

```js
const gravador = await iniciarGravador({
  destino: 'https://chat.maritaca.ai/api',
  pasta: './trafego',
  ritmo: { tokensPorMinuto: 1500000 },
});
```

- A entrada de cada pedido é estimada pelo tamanho do corpo: bytes divididos por `bytesPorToken` (3,5 por padrão). O gravador não conhece o tokenizador do modelo. Texto corrido costuma dar menos tokens que essa conta, e conteúdo cheio de números e códigos pode dar mais: compare com o uso informado nas respostas e ajuste `bytesPorToken`.
- Um pedido espera enquanto a soma dos pedidos repassados no último minuto, mais a dele, passar de `tokensPorMinuto`. Os pedidos passam na ordem em que chegaram.
- Um pedido maior que o limite inteiro passa quando a janela esvazia. Pedido sem corpo não conta e não espera.
- `janelaMs` troca o tamanho da janela (60.000 por padrão). Serve para teste.
- `tMs` e `fimMs` continuam contando a partir da chegada do pedido ao gravador, então incluem a espera. Para o tempo que o destino levou, desconte `esperaMs`.
- O cliente fica com a conexão aberta durante a espera. Se ele tiver um prazo curto para o começo da resposta, aumente esse prazo.

O limite vale para um gravador. Dois gravadores apontados para a mesma conta não sabem um do outro.

## Troca de destino

Com `destinoSeguinte`, o gravador começa mandando os pedidos a `destino` e, a um sinal dele, passa a mandar tudo ao destino seguinte. Serve para um servidor local fazer o começo de uma conversa e a API de verdade fazer o resto, sem o agente notar a troca: ele fala com o gravador do começo ao fim.

```js
const gravador = await iniciarGravador({
  destino: 'http://127.0.0.1:8787',                // servidor falso com `prefixo` no roteiro
  destinoSeguinte: 'https://chat.maritaca.ai/api',
  pasta: './trafego',
});
```

- O sinal é o cabeçalho `x-kit-fim-do-prefixo` numa resposta do primeiro destino, com qualquer valor e qualquer status. O servidor falso manda esse cabeçalho quando o roteiro tem `prefixo` (`servidor-falso/LEIA-ME.md`).
- A resposta que trouxe o sinal não chega ao cliente e não é gravada. O gravador reenvia o mesmo pedido ao destino seguinte, com o mesmo método, o mesmo caminho, os mesmos cabeçalhos e o mesmo corpo, e entrega ao cliente a resposta nova, pedaço a pedaço se ela vier em fluxo. O caminho do pedido é acrescentado ao caminho de cada destino.
- A troca acontece uma vez. Dali em diante todos os pedidos vão ao destino seguinte, e o cabeçalho do sinal, se vier dele, passa adiante como qualquer outro.
- O cabeçalho de autorização do cliente vai aos dois destinos. O servidor falso do kit não confere nem guarda a chave. Por isso, com `destinoSeguinte`, um primeiro destino em `http` tem de ser desta máquina (`127.0.0.1`, `localhost` ou `[::1]`); com outro endereço o gravador não sobe.
- Se o destino seguinte falhar no pedido da troca, o erro chega ao cliente como qualquer erro de destino, e a troca continua valendo.
- Com `ritmo`, o pedido da troca conta uma vez só.
- Cada arquivo gravado ganha `fase`. O do pedido da troca tem `fase: 2`, `trocaDeDestino: true` e só a resposta do destino novo.
- `gravador.fase` vale 1 antes da troca e 2 depois. `gravador.pedidosAntesDaTroca` diz quantos pedidos tiveram a resposta do primeiro destino entregue ao cliente; fica `null` enquanto a troca não aconteceu.

Sem `destinoSeguinte` nada muda: os arquivos não ganham campo, `gravador.fase` fica em 1 e uma resposta com o cabeçalho do sinal passa ao cliente como veio.

## Avisos

Quem sobe o gravador dentro de um programa pode pedir para ser avisado, no mesmo processo, de dois momentos:

```js
const gravador = await iniciarGravador({
  destino, destinoSeguinte, pasta,
  avisos: {
    aoTrocar: ({ n }) => { /* o pedido n provocou a troca de destino */ },
    aoGravar: ({ n, fase, status, erro }) => { /* o arquivo do pedido n está no disco */ },
  },
});
```

- `aoTrocar` é chamado uma vez, na troca de destino, antes de o pedido ser reenviado ao destino seguinte.
- `aoGravar` é chamado depois de cada tentativa de gravar o arquivo do pedido, antes de o cliente ver o fim da resposta. Ele é chamado também quando a gravação falha; nesse caso o erro da gravação vai para a saída de erro.
- As duas funções rodam dentro do repasse: têm de ser rápidas e não podem esperar nada. Um erro dentro delas vai para a saída de erro e o repasse segue.

A bancada usa os avisos para ligar a extensão de retomada do Pi na troca e para saber em que passo da tarefa cada resposta chegou (`bancada/LEIA-ME.md`, "Retomada"). Sem `avisos`, nada muda.

## Segredos

Os valores dos cabeçalhos `authorization`, `proxy-authorization`, `x-api-key`, `api-key`, `cookie` e `set-cookie` viram `<mascarado>` no momento da captura, antes de qualquer gravação. O destino e o cliente recebem os valores verdadeiros; só o registro é mascarado.

Se a variável de ambiente `MARITACA_API_KEY` existir, toda ocorrência do valor dela em qualquer campo do arquivo vira `<chave>`: no corpo do pedido, no caminho, nos cabeçalhos e nos pedaços da resposta, inclusive quando o valor chega partido entre dois pedaços. O gravador não lê a chave de nenhum outro lugar e não a usa para nada além dessa troca.

Outros segredos que um agente ponha no corpo do pedido não são reconhecidos. Revise os arquivos antes de compartilhar.

## Como o repasse funciona

- Cada pedaço da resposta vai ao cliente assim que chega do destino. Nada espera pelo fim. O gravador não tem prazo próprio: um silêncio longo do destino chega ao cliente como silêncio.
- O gravador pede `accept-encoding: identity` ao destino, para os pedaços gravados serem texto legível.
- Os cabeçalhos que valem só para uma conexão não são repassados (`connection`, `keep-alive`, `transfer-encoding`, `te`, `trailer`, `upgrade`, `proxy-connection`, `proxy-authenticate`, `proxy-authorization`). `host` passa a ser o do destino e `content-length` do pedido é recalculado.
- Status e corpo de erro (4xx e 5xx) passam como vieram.
- Se o destino cair no meio da resposta, o gravador derruba a conexão com o cliente, que vê a mesma queda. Se o destino nem responder, o cliente também vê a conexão cair, sem um status inventado pelo gravador.
- O gravador abre uma conexão nova com o destino a cada pedido.

## Limites

- O corpo do pedido é lido inteiro antes de ser enviado ao destino. Só a resposta é repassada em fluxo.
- O limite de tokens por minuto usa uma estimativa pelo tamanho do corpo, não a contagem do serviço.
- Os pedaços são guardados como texto UTF-8. Uma resposta binária não é reproduzida byte a byte no arquivo (o cliente recebe os bytes certos).
- Um caractere UTF-8 cortado entre dois pedaços aparece inteiro no segundo.
- Não há suporte a `CONNECT` nem a troca de protocolo (WebSocket).

## Testes

A partir da pasta `kit/`:

```
node --test gravador
```

Os testes sobem servidores locais em `127.0.0.1`, em portas escolhidas pelo sistema, e não usam rede externa. O teste de `https` usa um certificado autoassinado gerado na hora por `certificado-de-teste.mjs`, só na memória.
