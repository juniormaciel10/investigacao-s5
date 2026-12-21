# comum

Peças pequenas que o resto do kit usa. Só módulos `node:`, sem dependências.

| Arquivo | O que faz |
|---|---|
| `sse.mjs` | `criarAnalisadorSSE()` e `lerSSE(corpo)`: leem um fluxo de Server-Sent Events, mesmo cortado em qualquer ponto |
| `http.mjs` | `pedirJSON(...)` e `pedirFluxo(...)`: pedidos HTTP com prazo total e prazo de silêncio |
| `chave.mjs` | `lerChave()`: lê `MARITACA_API_KEY` do ambiente. É o único lugar do kit que lê a chave |
| `caixa.mjs` | `resolverDentro(base, relativo)`: caminho absoluto dentro de `base`, ou erro se sair dela |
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

## Testes

```
node --test comum
```
