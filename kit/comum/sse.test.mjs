import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAnalisadorSSE, lerSSE } from './sse.mjs';

const codificar = (texto) => new TextEncoder().encode(texto);

test('evento simples com data e linha em branco', () => {
  const a = criarAnalisadorSSE();
  assert.deepEqual(a.alimentar('data: {"a":1}\n\n'), [{ evento: null, dados: '{"a":1}' }]);
  assert.deepEqual(a.finalizar(), []);
});

test('campo event, data em varias linhas e fim de linha com CRLF', () => {
  const a = criarAnalisadorSSE();
  const itens = a.alimentar('event: resposta\r\ndata: um\r\ndata: dois\r\n\r\n');
  assert.deepEqual(itens, [{ evento: 'resposta', dados: 'um\ndois' }]);
});

test('comentario sai como item proprio, sem esperar linha em branco', () => {
  const a = criarAnalisadorSSE();
  assert.deepEqual(a.alimentar(': ping\n'), [{ comentario: 'ping' }]);
  assert.deepEqual(a.alimentar(':\n\ndata: x\n\n'), [{ comentario: '' }, { evento: null, dados: 'x' }]);
});

test('pedacos cortados em qualquer ponto dao o mesmo resultado', () => {
  const fluxo = 'event: a\r\ndata: primeiro\r\n\r\n: ping\n\ndata: {"t":"ação é"}\n\ndata: [DONE]\n\n';
  const inteiro = criarAnalisadorSSE();
  const esperado = [...inteiro.alimentar(fluxo), ...inteiro.finalizar()];
  assert.equal(esperado.length, 4);
  const bytes = codificar(fluxo);
  for (let corte = 1; corte < bytes.length; corte++) {
    const a = criarAnalisadorSSE();
    const itens = [
      ...a.alimentar(bytes.subarray(0, corte)),
      ...a.alimentar(bytes.subarray(corte)),
      ...a.finalizar(),
    ];
    assert.deepEqual(itens, esperado, `corte no byte ${corte}`);
  }
});

test('um byte por vez, com caractere UTF-8 de varios bytes', () => {
  const a = criarAnalisadorSSE();
  const itens = [];
  for (const b of codificar('data: coração 𝄞 fim\n\n')) itens.push(...a.alimentar(Uint8Array.of(b)));
  assert.deepEqual(itens, [{ evento: null, dados: 'coração 𝄞 fim' }]);
});

test('evento sem linha em branco final sai marcado como incompleto', () => {
  const a = criarAnalisadorSSE();
  assert.deepEqual(a.alimentar('data: {"a":'), []);
  assert.deepEqual(a.finalizar(), [{ evento: null, dados: '{"a":', incompleto: true }]);
});

test('campo desconhecido e evento sem data sao ignorados', () => {
  const a = criarAnalisadorSSE();
  assert.deepEqual(a.alimentar('id: 7\nretry: 10\nevent: so-nome\n\ndata:sem espaco\n\n'), [
    { evento: null, dados: 'sem espaco' },
  ]);
});

test('lerSSE le iteravel assincrono e marca tMs', async () => {
  async function* corpo() {
    yield codificar('data: um\n\nda');
    await new Promise((r) => setTimeout(r, 30));
    yield codificar('ta: dois\n\n');
  }
  const itens = [];
  for await (const item of lerSSE(corpo())) itens.push(item);
  assert.deepEqual(itens.map((i) => i.dados), ['um', 'dois']);
  assert.ok(Number.isInteger(itens[0].tMs) && itens[0].tMs >= 0);
  assert.ok(itens[1].tMs >= itens[0].tMs + 20);
});

test('lerSSE le ReadableStream', async () => {
  const corpo = new ReadableStream({
    start(c) {
      c.enqueue(codificar(': ping\n\nevent: e\ndata: x\n\n'));
      c.close();
    },
  });
  const itens = [];
  for await (const item of lerSSE(corpo)) itens.push(item);
  assert.equal(itens[0].comentario, 'ping');
  assert.equal(itens[1].evento, 'e');
  assert.equal(itens[1].dados, 'x');
});

test('lerSSE recusa corpo que nao e fluxo', async () => {
  await assert.rejects(async () => {
    for await (const _ of lerSSE({})) void _;
  }, TypeError);
});
