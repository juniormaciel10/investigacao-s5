import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';

import { iniciarGravador } from './gravador.mjs';

const CHAVE = 'chave-de-teste-do-gancho-7a1d';
const AUTORIZACAO = 'Bearer chave-de-teste-do-gancho-7a1d';

function pastaNova(t) {
  const pasta = mkdtempSync(path.join(os.tmpdir(), 'gravador-gancho-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

// Sobe um servidor de teste local que faz o papel de um destino e guarda o que recebeu.
async function subirDestino(t, tratador = responderOk()) {
  const recebidos = [];
  const servidor = http.createServer((pedido, resposta) => {
    const partes = [];
    pedido.on('data', (p) => partes.push(p));
    pedido.on('end', () => {
      const bytes = Buffer.concat(partes);
      recebidos.push({ metodo: pedido.method, caminho: pedido.url, cabecalhos: pedido.headers, bytes: bytes.length, corpo: bytes.toString('utf8') });
      tratador(pedido, resposta);
    });
  });
  await new Promise((resolver) => servidor.listen(0, '127.0.0.1', resolver));
  t.after(() => {
    servidor.closeAllConnections();
    servidor.close();
  });
  return { url: `http://127.0.0.1:${servidor.address().port}`, recebidos };
}

function responderOk(texto = '{"ok":true}') {
  return (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'application/json' });
    resposta.end(texto);
  };
}

async function subirGravador(t, opcoes) {
  const gravador = await iniciarGravador(opcoes);
  t.after(() => gravador.fechar());
  return gravador;
}

const lerTodos = (pasta) => readdirSync(pasta).sort().map((nome) => JSON.parse(readFileSync(path.join(pasta, nome), 'utf8')));

const mandar = (url, corpo, caminho = '/chat/completions') =>
  fetch(url + caminho, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: AUTORIZACAO },
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  });

test('o corpo transformado chega ao destino com o content-length certo, e o arquivo guarda os dois corpos', async (t) => {
  const destino = await subirDestino(t);
  const pasta = pastaNova(t);
  const vistos = [];
  const gravador = await subirGravador(t, {
    destino: destino.url,
    pasta,
    transformar: (pedido) => {
      vistos.push(pedido);
      return { ...pedido.corpo, messages: [...pedido.corpo.messages, { role: 'user', content: 'plantada: ação' }] };
    },
  });
  const corpo = { model: 'S5', messages: [{ role: 'user', content: 'olá' }] };
  const resposta = await mandar(gravador.url, corpo, '/chat/completions?x=1');
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), { ok: true });

  const esperado = { model: 'S5', messages: [{ role: 'user', content: 'olá' }, { role: 'user', content: 'plantada: ação' }] };
  assert.equal(destino.recebidos.length, 1);
  assert.equal(destino.recebidos[0].corpo, JSON.stringify(esperado));
  assert.equal(destino.recebidos[0].cabecalhos['content-length'], String(Buffer.byteLength(JSON.stringify(esperado))));
  assert.equal(destino.recebidos[0].bytes, Buffer.byteLength(JSON.stringify(esperado)));
  assert.equal(destino.recebidos[0].cabecalhos.authorization, AUTORIZACAO);

  // O gancho é chamado uma vez, com o número, o método, o caminho e o corpo do cliente.
  assert.equal(vistos.length, 1);
  assert.deepEqual(vistos[0], { n: 1, metodo: 'POST', caminho: '/chat/completions?x=1', corpo });

  const [arquivo] = lerTodos(pasta);
  assert.deepEqual(arquivo.corpoPedido, esperado);
  assert.deepEqual(arquivo.corpoDoCliente, corpo);
  assert.deepEqual(Object.keys(arquivo).slice(5, 7), ['corpoPedido', 'corpoDoCliente']);
  assert.equal(arquivo.status, 200);
  assert.equal(arquivo.erro, null);
});

test('gancho que devolve undefined ou null não muda os bytes e não cria campo; corpo que não é objeto JSON não passa pelo gancho', async (t) => {
  const destino = await subirDestino(t);
  const pasta = pastaNova(t);
  let chamadas = 0;
  const devolucoes = [undefined, null];
  const gravador = await subirGravador(t, { destino: destino.url, pasta, transformar: () => devolucoes[chamadas++] });
  // Texto JSON com espaços a mais: os bytes têm de chegar como o cliente mandou.
  const texto = '{ "model": "S5",  "messages": [ ] }';
  await (await mandar(gravador.url, texto)).text();
  await (await mandar(gravador.url, texto)).text();
  assert.equal(chamadas, 2);
  await (await mandar(gravador.url, 'isto não é JSON')).text();
  await (await mandar(gravador.url, '[1, 2]')).text();
  await (await mandar(gravador.url, '"texto"')).text();
  await (await fetch(gravador.url + '/models')).text();
  assert.equal(chamadas, 2);

  assert.deepEqual(destino.recebidos.map((r) => r.corpo), [texto, texto, 'isto não é JSON', '[1, 2]', '"texto"', '']);
  const arquivos = lerTodos(pasta);
  assert.equal(arquivos.length, 6);
  assert.ok(arquivos.every((a) => !('corpoDoCliente' in a) && a.status === 200 && a.erro === null));
  assert.deepEqual(arquivos[0].corpoPedido, { model: 'S5', messages: [] });

  // Sem o gancho, os arquivos têm os mesmos campos.
  const outra = pastaNova(t);
  const semGancho = await subirGravador(t, { destino: destino.url, pasta: outra });
  await (await mandar(semGancho.url, texto)).text();
  assert.deepEqual(Object.keys(lerTodos(outra)[0]), Object.keys(arquivos[0]));
  await assert.rejects(iniciarGravador({ destino: destino.url, pasta, transformar: 'não' }), /transformar tem de ser uma funcao/);
});

test('gancho que lança erro derruba o pedido: nada chega ao destino e o erro gravado começa por transformacao-falhou', async (t) => {
  const destino = await subirDestino(t);
  const pasta = pastaNova(t);
  const ganchos = [
    () => { throw new Error('falta a fronteira do passo 3'); },
    () => 'um texto',
    () => [1],
    async () => ({ ok: false }),
    () => ({ ok: true }),
  ];
  let chamadas = 0;
  const gravador = await subirGravador(t, { destino: destino.url, pasta, transformar: (p) => ganchos[chamadas++](p) });
  const corpo = { model: 'S5', messages: [{ role: 'user', content: 'olá' }] };
  for (let i = 0; i < 4; i++) await assert.rejects(mandar(gravador.url, corpo), `pedido ${i + 1}`);
  assert.equal(destino.recebidos.length, 0);
  // O gravador continua atendendo depois da falha.
  assert.equal((await mandar(gravador.url, corpo)).status, 200);
  assert.equal(destino.recebidos.length, 1);
  assert.equal(destino.recebidos[0].corpo, '{"ok":true}');

  const arquivos = lerTodos(pasta);
  assert.equal(arquivos.length, 5);
  assert.equal(arquivos[0].erro, 'transformacao-falhou: falta a fronteira do passo 3');
  for (const arquivo of arquivos.slice(0, 4)) {
    assert.match(arquivo.erro, /^transformacao-falhou: /);
    assert.equal(arquivo.status, null);
    assert.deepEqual(arquivo.pedacos, []);
    // Nada foi ao destino: o corpo gravado é o do cliente, sem o campo novo.
    assert.deepEqual(arquivo.corpoPedido, corpo);
    assert.equal('corpoDoCliente' in arquivo, false);
  }
  assert.equal(arquivos[4].erro, null);
});

test('objeto devolvido que não vira texto JSON derruba o pedido pelo mesmo caminho das outras falhas', async (t) => {
  const destino = await subirDestino(t);
  const pasta = pastaNova(t);
  const circular = { model: 'S5' };
  circular.eu = circular;
  const ganchos = [
    // JSON.stringify devolve undefined, sem lançar erro.
    () => ({ model: 'S5', toJSON: () => undefined }),
    () => ({ toJSON: () => () => 1 }),
    // JSON.stringify lança erro.
    () => circular,
    () => ({ n: 10n }),
    () => ({ ok: true }),
  ];
  let chamadas = 0;
  const gravador = await subirGravador(t, { destino: destino.url, pasta, transformar: (p) => ganchos[chamadas++](p) });
  const corpo = { model: 'S5', messages: [{ role: 'user', content: 'olá' }] };
  for (let i = 0; i < 4; i++) await assert.rejects(mandar(gravador.url, corpo), `pedido ${i + 1}`);
  assert.equal(destino.recebidos.length, 0);
  // O gravador continua de pé e atende o pedido seguinte.
  assert.equal((await mandar(gravador.url, corpo)).status, 200);
  assert.equal(destino.recebidos.length, 1);
  assert.equal(destino.recebidos[0].corpo, '{"ok":true}');

  const arquivos = lerTodos(pasta);
  assert.equal(arquivos.length, 5);
  assert.equal(arquivos[0].erro, 'transformacao-falhou: a transformacao devolveu um objeto que nao vira texto JSON');
  assert.equal(arquivos[1].erro, arquivos[0].erro);
  for (const arquivo of arquivos.slice(0, 4)) {
    assert.match(arquivo.erro, /^transformacao-falhou: /);
    assert.equal(arquivo.status, null);
    assert.deepEqual(arquivo.pedacos, []);
    assert.deepEqual(arquivo.corpoPedido, corpo);
    assert.equal('corpoDoCliente' in arquivo, false);
  }
  assert.equal(arquivos[4].erro, null);
  assert.equal(gravador.contagem(), 5);
});

test('com destino seguinte, o pedido da troca reenvia o corpo transformado', async (t) => {
  const primeiro = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(409, { 'content-type': 'application/json', 'x-kit-fim-do-prefixo': '1' });
    resposta.end('{"error":{"message":"fim do prefixo"}}');
  });
  const segundo = await subirDestino(t);
  const pasta = pastaNova(t);
  let chamadas = 0;
  const gravador = await subirGravador(t, {
    destino: primeiro.url,
    destinoSeguinte: segundo.url,
    pasta,
    transformar: ({ corpo }) => {
      chamadas += 1;
      return { ...corpo, plantado: true };
    },
  });
  const resposta = await mandar(gravador.url, { model: 'S5', messages: [] });
  assert.equal(resposta.status, 200);
  const esperado = JSON.stringify({ model: 'S5', messages: [], plantado: true });
  // O gancho roda uma vez por pedido do cliente, e os dois destinos recebem o mesmo corpo novo.
  assert.equal(chamadas, 1);
  assert.equal(primeiro.recebidos[0].corpo, esperado);
  assert.equal(segundo.recebidos[0].corpo, esperado);
  assert.equal(segundo.recebidos[0].cabecalhos['content-length'], String(Buffer.byteLength(esperado)));
  const [arquivo] = lerTodos(pasta);
  assert.equal(arquivo.trocaDeDestino, true);
  assert.equal(arquivo.fase, 2);
  assert.deepEqual(arquivo.corpoPedido, { model: 'S5', messages: [], plantado: true });
  assert.deepEqual(arquivo.corpoDoCliente, { model: 'S5', messages: [] });
});

test('a chave no corpo vira <chave> nos dois campos, e o destino recebe o valor verdadeiro', async (t) => {
  const anterior = process.env.MARITACA_API_KEY;
  process.env.MARITACA_API_KEY = CHAVE;
  t.after(() => {
    if (anterior === undefined) delete process.env.MARITACA_API_KEY;
    else process.env.MARITACA_API_KEY = anterior;
  });
  const destino = await subirDestino(t);
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url, pasta, transformar: ({ corpo }) => ({ ...corpo, nota: `de novo ${CHAVE}` }) });
  await (await mandar(gravador.url, { model: 'S5', messages: [{ role: 'user', content: `a chave é ${CHAVE}` }] })).text();
  assert.ok(destino.recebidos[0].corpo.includes(`a chave é ${CHAVE}`));
  assert.ok(destino.recebidos[0].corpo.includes(`de novo ${CHAVE}`));
  const bruto = readFileSync(path.join(pasta, '0001.json'), 'utf8');
  assert.ok(!bruto.includes(CHAVE));
  const [arquivo] = lerTodos(pasta);
  assert.equal(arquivo.corpoDoCliente.messages[0].content, 'a chave é <chave>');
  assert.equal(arquivo.corpoPedido.messages[0].content, 'a chave é <chave>');
  assert.equal(arquivo.corpoPedido.nota, 'de novo <chave>');
});

test('o gancho que mexe no objeto recebido, ou no devolvido depois, não altera o registro', async (t) => {
  const destino = await subirDestino(t);
  const pasta = pastaNova(t);
  const devolvidos = [];
  const gravador = await subirGravador(t, {
    destino: destino.url,
    pasta,
    transformar: ({ n, corpo }) => {
      corpo.messages.push({ role: 'user', content: 'posta no objeto recebido' });
      corpo.model = 'outro';
      if (n === 1) return undefined;
      const novo = { model: 'S5', messages: [{ role: 'user', content: 'novo' }] };
      devolvidos.push(novo);
      return novo;
    },
  });
  const corpo = { model: 'S5', messages: [{ role: 'user', content: 'olá' }] };
  await (await mandar(gravador.url, corpo)).text();
  const resposta = await mandar(gravador.url, corpo);
  // Mexer no objeto devolvido depois do envio não chega ao arquivo.
  devolvidos[0].messages.push({ role: 'user', content: 'tarde demais' });
  await resposta.text();

  assert.equal(destino.recebidos[0].corpo, JSON.stringify(corpo));
  assert.equal(destino.recebidos[1].corpo, '{"model":"S5","messages":[{"role":"user","content":"novo"}]}');
  const arquivos = lerTodos(pasta);
  assert.deepEqual(arquivos[0].corpoPedido, corpo);
  assert.equal('corpoDoCliente' in arquivos[0], false);
  assert.deepEqual(arquivos[1].corpoDoCliente, corpo);
  assert.deepEqual(arquivos[1].corpoPedido, { model: 'S5', messages: [{ role: 'user', content: 'novo' }] });
});

test('o ritmo conta o tamanho do corpo transformado', async (t) => {
  const destino = await subirDestino(t);
  const pasta = pastaNova(t);
  const enchimento = 'x'.repeat(60);
  const gravador = await subirGravador(t, {
    destino: destino.url,
    pasta,
    ritmo: { tokensPorMinuto: 100, bytesPorToken: 1, janelaMs: 400 },
    transformar: ({ corpo }) => ({ ...corpo, enchimento }),
  });
  // Cada corpo do cliente tem menos de 30 bytes e o transformado passa de 80: dois do cliente
  // caberiam juntos na janela, e dois transformados não cabem.
  await (await mandar(gravador.url, { model: 'S5' })).text();
  await (await mandar(gravador.url, { model: 'S5' })).text();
  const arquivos = lerTodos(pasta);
  // O primeiro passa sem esperar a janela. A espera conta o tempo na fila do ritmo, que numa máquina
  // ocupada pode ser de alguns milissegundos, e por isso a comparação não é com zero.
  assert.ok(arquivos[0].esperaMs < 100, `espera de ${arquivos[0].esperaMs} ms no primeiro pedido`);
  assert.ok(arquivos[1].esperaMs >= 300, `espera de ${arquivos[1].esperaMs} ms`);
  assert.ok(destino.recebidos.every((r) => r.bytes > 80));
});
