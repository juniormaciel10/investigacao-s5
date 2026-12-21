import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pedirJSON, pedirFluxo } from './http.mjs';

// Servidor local de teste; `tratar` recebe (pedido, resposta, corpo em texto).
async function servidor(t, tratar) {
  const s = http.createServer((pedido, resposta) => {
    const partes = [];
    pedido.on('data', (p) => partes.push(p));
    pedido.on('end', () => tratar(pedido, resposta, Buffer.concat(partes).toString('utf8')));
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  t.after(() => {
    s.closeAllConnections();
    s.close();
  });
  return `http://127.0.0.1:${s.address().port}`;
}

const SSE = { 'content-type': 'text/event-stream' };

test('pedirJSON manda corpo em JSON e devolve status, cabecalhos, texto e json', async (t) => {
  const url = await servidor(t, (pedido, resposta, corpo) => {
    resposta.writeHead(201, { 'content-type': 'application/json', 'x-teste': 'sim' });
    resposta.end(JSON.stringify({ metodo: pedido.method, tipo: pedido.headers['content-type'], corpo: JSON.parse(corpo) }));
  });
  const r = await pedirJSON({ url, corpo: { a: 1 } });
  assert.equal(r.status, 201);
  assert.equal(r.cabecalhos['x-teste'], 'sim');
  assert.deepEqual(r.json, { metodo: 'POST', tipo: 'application/json', corpo: { a: 1 } });
  assert.equal(r.texto, JSON.stringify(r.json));
});

test('pedirJSON sem corpo usa GET, e json e null quando o corpo nao e JSON', async (t) => {
  const url = await servidor(t, (pedido, resposta) => {
    resposta.writeHead(500, { 'content-type': 'text/plain' });
    resposta.end(`erro em ${pedido.method}`);
  });
  const r = await pedirJSON({ url });
  assert.equal(r.status, 500);
  assert.equal(r.texto, 'erro em GET');
  assert.equal(r.json, null);
});

test('pedirJSON respeita o metodo e os cabecalhos pedidos', async (t) => {
  const url = await servidor(t, (pedido, resposta) => {
    resposta.end(JSON.stringify({ metodo: pedido.method, extra: pedido.headers['x-extra'] }));
  });
  const r = await pedirJSON({ url, metodo: 'PUT', cabecalhos: { 'x-extra': 'v' }, corpo: 'texto' });
  assert.deepEqual(r.json, { metodo: 'PUT', extra: 'v' });
});

test('pedirJSON lanca erro de prazo', async (t) => {
  const url = await servidor(t, () => {});
  await assert.rejects(pedirJSON({ url, prazoMs: 80 }), (erro) => erro.codigo === 'PRAZO');
});

test('pedirFluxo entrega os itens SSE com tMs', async (t) => {
  const url = await servidor(t, (pedido, resposta) => {
    resposta.writeHead(200, SSE);
    resposta.write('data: um\n\n');
    setTimeout(() => resposta.end(': ping\n\ndata: [DONE]\n\n'), 40);
  });
  const r = await pedirFluxo({ url, corpo: { stream: true } });
  assert.equal(r.status, 200);
  assert.equal(r.texto, null);
  const itens = [];
  for await (const item of r.itens) itens.push(item);
  assert.deepEqual(itens.map((i) => i.dados ?? `:${i.comentario}`), ['um', ':ping', '[DONE]']);
  assert.ok(itens.every((i) => Number.isInteger(i.tMs)));
});

test('pedirFluxo com resposta de erro em JSON devolve texto e itens vazios', async (t) => {
  const url = await servidor(t, (pedido, resposta) => {
    resposta.writeHead(429, { 'content-type': 'application/json', 'retry-after': '1' });
    resposta.end('{"error":{"message":"limite"}}');
  });
  const r = await pedirFluxo({ url, corpo: {} });
  assert.equal(r.status, 429);
  assert.equal(r.cabecalhos['retry-after'], '1');
  assert.equal(JSON.parse(r.texto).error.message, 'limite');
  const itens = [];
  for await (const item of r.itens) itens.push(item);
  assert.deepEqual(itens, []);
});

test('pedirFluxo aborta por silencio no meio do fluxo', async (t) => {
  const url = await servidor(t, (pedido, resposta) => {
    resposta.writeHead(200, SSE);
    resposta.write('data: um\n\n');
  });
  const r = await pedirFluxo({ url, corpo: {}, prazoSilencioMs: 100 });
  const itens = [];
  await assert.rejects(async () => {
    for await (const item of r.itens) itens.push(item);
  }, (erro) => erro.codigo === 'SILENCIO');
  assert.equal(itens.length, 1);
});

test('pedirFluxo aborta por silencio antes dos cabecalhos', async (t) => {
  const url = await servidor(t, () => {});
  await assert.rejects(pedirFluxo({ url, corpo: {}, prazoSilencioMs: 80 }), (erro) => erro.codigo === 'SILENCIO');
});

test('pedirFluxo nao aborta por silencio enquanto chegam bytes, nem que sejam comentarios', async (t) => {
  const url = await servidor(t, (pedido, resposta) => {
    resposta.writeHead(200, SSE);
    let n = 0;
    const relogio = setInterval(() => {
      n += 1;
      if (n < 6) resposta.write(': ping\n\n');
      else {
        clearInterval(relogio);
        resposta.end('data: fim\n\n');
      }
    }, 40);
  });
  const r = await pedirFluxo({ url, corpo: {}, prazoSilencioMs: 150 });
  const itens = [];
  for await (const item of r.itens) itens.push(item);
  assert.equal(itens.length, 6);
  assert.equal(itens.at(-1).dados, 'fim');
});

test('pedirFluxo aborta pelo prazo total', async (t) => {
  const url = await servidor(t, (pedido, resposta) => {
    resposta.writeHead(200, SSE);
    const relogio = setInterval(() => resposta.write(': ping\n\n'), 20);
    resposta.on('close', () => clearInterval(relogio));
  });
  const r = await pedirFluxo({ url, corpo: {}, prazoMs: 150 });
  await assert.rejects(async () => {
    for await (const _ of r.itens) void _;
  }, (erro) => erro.codigo === 'PRAZO');
});

test('pedirFluxo propaga a queda da conexao no meio do fluxo', async (t) => {
  const url = await servidor(t, (pedido, resposta) => {
    resposta.writeHead(200, SSE);
    resposta.write('data: um\n\ndata: {"a"');
    setTimeout(() => resposta.destroy(), 30);
  });
  const r = await pedirFluxo({ url, corpo: {} });
  const itens = [];
  await assert.rejects(async () => {
    for await (const item of r.itens) itens.push(item);
  });
  assert.equal(itens.length, 1);
});

test('cancelar interrompe a leitura', async (t) => {
  const url = await servidor(t, (pedido, resposta) => {
    resposta.writeHead(200, SSE);
    resposta.write('data: um\n\n');
  });
  const r = await pedirFluxo({ url, corpo: {} });
  await assert.rejects(async () => {
    for await (const _ of r.itens) r.cancelar();
  }, (erro) => erro.codigo === 'CANCELADO');
});
