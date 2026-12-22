# comum

Peças pequenas que o resto do kit usa. Só módulos `node:`, sem dependências.

| Arquivo | O que faz |
|---|---|
| `sse.mjs` | `criarAnalisadorSSE()` e `lerSSE(corpo)`: leem um fluxo de Server-Sent Events, mesmo cortado em qualquer ponto |
| `http.mjs` | `pedirJSON(...)` e `pedirFluxo(...)`: pedidos HTTP com prazo total e prazo de silêncio |
| `chave.mjs` | `lerChave()`: lê `MARITACA_API_KEY` do ambiente. É o único lugar do kit que lê a chave |
| `caixa.mjs` | `resolverDentro(base, relativo)`: caminho absoluto dentro de `base`, ou erro se sair dela. `saiDaPasta(base, caminho)`: diz se um caminho pedido por um agente cai fora de `base` |
| `sorteio.mjs` | `criarSorteio(semente)`: sorteio que se repete com a mesma semente |

## Exemplos

```js
import { pedirFluxo } from './http.mjs';

const r = await pedirFluxo({
  url: 'http://127.0.0.1:8787/chat/completions',
  cabecalhos: { authorization: `Bearer ${chave}` },
  corpo: { model: 'S5', stream: true, messages: [{ role: 'user', content: 'Oi' }] },
  prazoSilencioMs: 60000,
});
for await (const item of r.itens) {
  if (item.comentario !== undefined) continue;      // keep-alive, por exemplo ": ping"
  if (item.dados === '[DONE]') break;
  console.log(item.tMs, item.evento, JSON.parse(item.dados));
}
```

```js
import { resolverDentro } from './caixa.mjs';
resolverDentro('/tmp/tarefa', 'saida/passo-01.txt'); // caminho absoluto
resolverDentro('/tmp/tarefa', '../fora.txt');        // lança erro
```

```js
import { saiDaPasta } from './caixa.mjs';
saiDaPasta('/tmp/tarefa', 'saida/passo-01.txt');     // false
saiDaPasta('/tmp/tarefa', '@../gabarito.json');      // true
saiDaPasta('/tmp/tarefa', 'file:///tmp/tarefa/a');   // true: endereço file: conta sempre como fora
```

```js
import { criarSorteio } from './sorteio.mjs';
const s = criarSorteio(42);
s.inteiro(1, 6); s.escolher(['a', 'b']); s.embaralhar([1, 2, 3]); s.palavra(5);
```

## Detalhes que vale saber

- Item de SSE: `{ evento, dados }` para um evento e `{ comentario }` para uma linha que começa com `:`. `lerSSE` acrescenta `tMs`, os milissegundos desde o começo da leitura.
- Se o fluxo acabar no meio de um evento, o pedaço que sobrou sai com `incompleto: true`.
- `pedirFluxo` devolve também `texto` e `cancelar()`. Quando a resposta não é `text/event-stream` (um erro em JSON, por exemplo), `itens` vem vazio e `texto` traz o corpo.
- Erros de prazo trazem o campo `codigo`: `PRAZO` (prazo total), `SILENCIO` (nenhum byte no intervalo) ou `CANCELADO`.
- `resolverDentro` aceita caminho absoluto quando ele fica dentro de `base`.
- `saiDaPasta` lê o caminho de todos os jeitos que as ferramentas de arquivo do Pi leem antes de abrir, na 1.8.0 e na 1.11.0: como veio, com os espaços especiais trocados por espaço comum, e cada uma das duas leituras sem um `@` da frente. O caminho conta como fora se sair em alguma delas. Em cada leitura, trata o vazio como a própria pasta, conta `~` e `file:` como fora, lê `/c/pasta` como `C:\pasta` no Windows e passa o resto a `resolverDentro`. Depois confere as quatro variantes do nome que o Pi tenta quando o arquivo pedido não existe (espaço estreito antes de `AM.` ou `PM.`, forma NFD, apóstrofo curvo no lugar do reto, NFD com apóstrofo curvo), trocadas no caminho inteiro e só no caminho pedido: se alguma existe no disco e o caminho real dela fica fora de `base`, o caminho conta como fora. Devolve sempre verdadeiro ou falso e, na dúvida, verdadeiro. É o ponto único da decisão: a bancada conta com ela as chamadas que saem da pasta (`foraDaPasta`) e a cerca do motor do Pi barra com ela (`pi/LEIA-ME.md`, "Cerca").
- `trocarEspacosEspeciais(texto)`, também de `caixa.mjs`, faz só a troca dos espaços.

## Testes

```
node --test comum
```
