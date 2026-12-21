import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { setTimeout as esperar } from 'node:timers/promises';

import {
  executarLinhaDeComando,
  iniciarGravador,
  mascararCabecalhos,
  trocarSegredo,
  trocarSegredoNosPedacos,
} from './gravador.mjs';
import { gerarCertificadoDeTeste } from './certificado-de-teste.mjs';

const SEGREDO = 'Bearer chave-de-teste-do-cabecalho-9f3a';

function pastaNova(t) {
  const pasta = mkdtempSync(path.join(os.tmpdir(), 'gravador-teste-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

// Sobe um servidor de teste local que faz o papel do destino.
async function subirDestino(t, tratador, tls = null) {
  const recebidos = [];
  const atender = (pedido, resposta) => {
    const partes = [];
    pedido.on('data', (p) => partes.push(p));
    pedido.on('end', () => {
      const visto = {
        metodo: pedido.method,
        caminho: pedido.url,
        cabecalhos: pedido.headers,
        corpo: Buffer.concat(partes).toString('utf8'),
      };
      recebidos.push(visto);
      tratador(pedido, resposta, visto);
    });
  };
  const servidor = tls ? https.createServer(tls, atender) : http.createServer(atender);
  await new Promise((resolver) => servidor.listen(0, '127.0.0.1', resolver));
  t.after(() => {
    servidor.closeAllConnections();
    servidor.close();
  });
  const porta = servidor.address().port;
  return { porta, url: `${tls ? 'https' : 'http'}://127.0.0.1:${porta}`, recebidos };
}

async function subirGravador(t, opcoes) {
  const gravador = await iniciarGravador(opcoes);
  t.after(() => gravador.fechar());
  return gravador;
}

function lerArquivo(pasta, nome = '0001.json') {
  const texto = readFileSync(path.join(pasta, nome), 'utf8');
  return { texto, json: JSON.parse(texto) };
}

async function esperarArquivo(pasta, nome = '0001.json', prazoMs = 5000) {
  const limite = Date.now() + prazoMs;
  while (!existsSync(path.join(pasta, nome))) {
    if (Date.now() > limite) throw new Error(`o arquivo ${nome} nao apareceu`);
    await esperar(10);
  }
  return lerArquivo(pasta, nome);
}

function comPrazo(promessa, ms, mensagem) {
  let relogio;
  const prazo = new Promise((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new Error(mensagem)), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(relogio));
}

function coletor() {
  let texto = '';
  return { write: (t) => { texto += t; return true; }, texto: () => texto };
}

test('repassa o fluxo pedaco a pedaco: o cliente ve o primeiro antes de o destino mandar o ultimo', async (t) => {
  let avisarQueOClienteLeu;
  const clienteLeuOPrimeiro = new Promise((resolver) => { avisarQueOClienteLeu = resolver; });
  let ultimoEnviado = false;
  const primeiro = 'data: {"n":1}\n\n';
  const segundo = 'data: {"n":2}\n\n';
  const ultimo = 'data: [DONE]\n\n';

  const destino = await subirDestino(t, async (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'text/event-stream' });
    resposta.write(primeiro);
    // O destino so segue depois que o cliente disser que leu o primeiro pedaco.
    await clienteLeuOPrimeiro;
    await esperar(150);
    resposta.write(segundo);
    await esperar(60);
    ultimoEnviado = true;
    resposta.end(ultimo);
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url + '/api/', pasta });

  const resposta = await fetch(gravador.url + '/chat/completions?origem=teste', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: SEGREDO },
    body: JSON.stringify({ model: 'modelo', stream: true }),
  });
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get('content-type'), 'text/event-stream');

  const leitor = resposta.body.getReader();
  const decodificador = new TextDecoder();
  const lido = await comPrazo(
    leitor.read(),
    5000,
    'o primeiro pedaco nao chegou ao cliente enquanto o destino ainda estava no meio do fluxo',
  );
  assert.equal(decodificador.decode(lido.value, { stream: true }), primeiro);
  assert.equal(ultimoEnviado, false, 'o destino ainda nao tinha mandado o ultimo pedaco');
  avisarQueOClienteLeu();

  let resto = '';
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    resto += decodificador.decode(value, { stream: true });
  }
  assert.equal(resto, segundo + ultimo);

  // O destino recebeu o pedido no caminho certo, com a autorizacao intacta.
  assert.equal(destino.recebidos.length, 1);
  const visto = destino.recebidos[0];
  assert.equal(visto.caminho, '/api/chat/completions?origem=teste');
  assert.equal(visto.metodo, 'POST');
  assert.equal(visto.cabecalhos.authorization, SEGREDO);
  assert.equal(visto.cabecalhos['accept-encoding'], 'identity');
  assert.equal(visto.cabecalhos.host, `127.0.0.1:${destino.porta}`);
  assert.equal(visto.cabecalhos['transfer-encoding'], undefined);
  assert.deepEqual(JSON.parse(visto.corpo), { model: 'modelo', stream: true });
  assert.equal(visto.cabecalhos['content-length'], String(Buffer.byteLength(visto.corpo)));

  // O arquivo ja esta no disco quando o cliente ve o fim da resposta.
  const { json } = lerArquivo(pasta);
  assert.equal(json.n, 1);
  assert.equal(json.metodo, 'POST');
  assert.equal(json.caminho, '/chat/completions?origem=teste');
  assert.deepEqual(json.corpoPedido, { model: 'modelo', stream: true });
  assert.equal(json.status, 200);
  assert.equal(json.cabecalhosResposta['content-type'], 'text/event-stream');
  assert.equal(json.erro, null);
  assert.ok(!Number.isNaN(Date.parse(json.inicio)));
  assert.equal(new Date(json.inicio).toISOString(), json.inicio);

  // Os pedacos ficam separados como vieram, com os instantes preservados.
  assert.deepEqual(json.pedacos.map((p) => p.texto), [primeiro, segundo, ultimo]);
  const [t1, t2, t3] = json.pedacos.map((p) => p.tMs);
  assert.ok(Number.isInteger(t1) && t1 >= 0);
  assert.ok(t2 - t1 >= 120, `intervalo entre o primeiro e o segundo pedaco: ${t2 - t1} ms`);
  assert.ok(t3 - t2 >= 40, `intervalo entre o segundo e o ultimo pedaco: ${t3 - t2} ms`);
  assert.ok(json.fimMs >= t3);
  assert.equal(gravador.contagem(), 1);
});

test('mascara os cabecalhos secretos antes de gravar e nao mexe no que repassa', async (t) => {
  const destino = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(200, {
      'content-type': 'application/json',
      'set-cookie': ['sessao=valor-do-cookie-de-resposta; Path=/'],
      'x-request-id': 'req-123',
    });
    resposta.end('{"ok":true}');
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url, pasta });

  const resposta = await fetch(gravador.url + '/v1/responses', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: SEGREDO,
      'Proxy-Authorization': 'Basic segredo-do-proxy',
      'X-Api-Key': 'segredo-x-api-key',
      'api-key': 'segredo-api-key',
      cookie: 'c=segredo-do-cookie',
      'x-outro': 'visivel',
    },
    body: '{"input":"oi"}',
  });
  await resposta.text();
  // O cliente recebe o cabecalho de resposta verdadeiro.
  assert.match(resposta.headers.get('set-cookie'), /valor-do-cookie-de-resposta/);
  // O destino recebe os segredos verdadeiros.
  assert.equal(destino.recebidos[0].cabecalhos.authorization, SEGREDO);
  assert.equal(destino.recebidos[0].cabecalhos['x-api-key'], 'segredo-x-api-key');
  assert.equal(destino.recebidos[0].cabecalhos['api-key'], 'segredo-api-key');
  assert.equal(destino.recebidos[0].cabecalhos.cookie, 'c=segredo-do-cookie');

  const { texto, json } = lerArquivo(pasta);
  assert.equal(json.cabecalhosPedido.authorization, '<mascarado>');
  assert.equal(json.cabecalhosPedido['proxy-authorization'], '<mascarado>');
  assert.equal(json.cabecalhosPedido['x-api-key'], '<mascarado>');
  assert.equal(json.cabecalhosPedido['api-key'], '<mascarado>');
  assert.equal(json.cabecalhosPedido.cookie, '<mascarado>');
  assert.equal(json.cabecalhosPedido['x-outro'], 'visivel');
  assert.equal(json.cabecalhosResposta['set-cookie'], '<mascarado>');
  assert.equal(json.cabecalhosResposta['x-request-id'], 'req-123');
  for (const segredo of [
    'chave-de-teste-do-cabecalho-9f3a',
    'segredo-do-proxy',
    'segredo-x-api-key',
    'segredo-api-key',
    'segredo-do-cookie',
    'valor-do-cookie-de-resposta',
  ]) {
    assert.ok(!texto.includes(segredo), `o arquivo nao pode trazer ${segredo}`);
  }
});

test('troca o valor da chave do ambiente em qualquer campo, mesmo partido entre pedacos', async (t) => {
  const chave = 'chave-de-mentira-"com aspas"-7d21';
  const anterior = process.env.MARITACA_API_KEY;
  process.env.MARITACA_API_KEY = chave;
  t.after(() => {
    if (anterior === undefined) delete process.env.MARITACA_API_KEY;
    else process.env.MARITACA_API_KEY = anterior;
  });

  const destino = await subirDestino(t, async (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'text/plain', 'x-eco': 'Bearer ' + encodeURIComponent(chave) });
    // A chave volta inteira num pedaco e partida entre outros dois.
    resposta.write(`inteira: ${chave}\n`);
    await esperar(40);
    resposta.write('partida: ' + chave.slice(0, 11));
    await esperar(40);
    resposta.end(chave.slice(11) + ' fim\n');
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url, pasta });

  const resposta = await fetch(gravador.url + '/chat/completions?k=' + encodeURIComponent(chave), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-chave-em-outro-lugar': 'Bearer ' + encodeURIComponent(chave) },
    body: JSON.stringify({ messages: [{ role: 'user', content: `minha chave e ${chave}` }] }),
  });
  const corpo = await resposta.text();
  // O cliente recebe os bytes verdadeiros.
  assert.equal(corpo, `inteira: ${chave}\npartida: ${chave} fim\n`);

  const { texto, json } = lerArquivo(pasta);
  for (const forma of [chave, JSON.stringify(chave).slice(1, -1), encodeURIComponent(chave), 'chave-de-mentira']) {
    assert.ok(!texto.includes(forma), 'o arquivo nao pode trazer a chave');
  }
  assert.equal(json.corpoPedido.messages[0].content, 'minha chave e <chave>');
  assert.equal(json.caminho, '/chat/completions?k=<chave>');
  assert.equal(json.cabecalhosPedido['x-chave-em-outro-lugar'], 'Bearer <chave>');
  assert.equal(json.cabecalhosResposta['x-eco'], 'Bearer <chave>');
  assert.equal(json.pedacos.map((p) => p.texto).join(''), 'inteira: <chave>\npartida: <chave> fim\n');
  assert.equal(json.pedacos.length, 3);
});

test('registra a queda do destino no meio do fluxo e o cliente recebe a mesma queda', async (t) => {
  const destino = await subirDestino(t, async (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'text/event-stream' });
    resposta.write('data: {"n":1}\n\n');
    await esperar(80);
    resposta.socket.destroy();
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url, pasta });

  const resposta = await fetch(gravador.url + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{"stream":true}',
  });
  assert.equal(resposta.status, 200);
  const leitor = resposta.body.getReader();
  const primeiro = await leitor.read();
  assert.equal(new TextDecoder().decode(primeiro.value), 'data: {"n":1}\n\n');
  await assert.rejects(async () => {
    for (;;) {
      const { done } = await leitor.read();
      if (done) break;
    }
  }, 'o cliente tem de ver a conexao cair, e nao um fim normal');

  const { json } = await esperarArquivo(pasta);
  assert.equal(json.status, 200);
  assert.match(json.erro, /^queda-do-destino: /);
  assert.deepEqual(json.pedacos.map((p) => p.texto), ['data: {"n":1}\n\n']);
  assert.ok(json.fimMs >= json.pedacos[0].tMs + 50);
});

test('repassa e grava um pedido sem fluxo', async (t) => {
  const corpoResposta = JSON.stringify({ id: 'x', choices: [{ message: { role: 'assistant', content: 'Olá, ação.' } }] });
  const destino = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(corpoResposta),
    });
    resposta.end(corpoResposta);
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url + '/api', pasta });

  const resposta = await fetch(gravador.url + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'm', stream: false }),
  });
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get('content-length'), String(Buffer.byteLength(corpoResposta)));
  assert.equal(await resposta.text(), corpoResposta);

  const { json } = lerArquivo(pasta);
  assert.equal(json.status, 200);
  assert.equal(json.erro, null);
  assert.equal(json.pedacos.map((p) => p.texto).join(''), corpoResposta);
  assert.deepEqual(json.corpoPedido, { model: 'm', stream: false });
});

test('repassa GET sem corpo e grava corpo que nao e JSON como texto', async (t) => {
  const destino = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'application/json' });
    resposta.end('{"data":[]}');
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url + '/api', pasta });

  const lista = await fetch(gravador.url + '/v1/models');
  assert.equal(await lista.text(), '{"data":[]}');
  assert.equal(destino.recebidos[0].caminho, '/api/v1/models');
  assert.equal(destino.recebidos[0].metodo, 'GET');
  assert.equal(destino.recebidos[0].corpo, '');
  assert.equal(lerArquivo(pasta, '0001.json').json.corpoPedido, null);

  const texto = await fetch(gravador.url + '/eco', { method: 'POST', body: 'isto nao e json' });
  await texto.text();
  assert.equal(destino.recebidos[1].corpo, 'isto nao e json');
  assert.equal(lerArquivo(pasta, '0002.json').json.corpoPedido, 'isto nao e json');
  assert.equal(lerArquivo(pasta, '0002.json').json.n, 2);
  assert.equal(gravador.contagem(), 2);
});

test('repassa erros 4xx e 5xx com o corpo e os cabecalhos', async (t) => {
  const respostas = {
    '/e422': [422, {}, '{"error":{"message":"extra_forbidden: store","type":"invalid_request_error"}}'],
    '/e429': [429, { 'retry-after': '1' }, '{"error":{"message":"limite de taxa","type":"rate_limit_error"}}'],
    '/e500': [500, {}, '{"error":{"message":"erro interno","type":"server_error"}}'],
  };
  const destino = await subirDestino(t, (pedido, resposta) => {
    const [status, cabecalhos, corpo] = respostas[pedido.url];
    resposta.writeHead(status, { 'content-type': 'application/json', ...cabecalhos });
    resposta.end(corpo);
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url, pasta });

  let n = 0;
  for (const [caminho, [status, cabecalhos, corpo]] of Object.entries(respostas)) {
    n += 1;
    const resposta = await fetch(gravador.url + caminho, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(resposta.status, status);
    assert.equal(await resposta.text(), corpo);
    for (const [nome, valor] of Object.entries(cabecalhos)) assert.equal(resposta.headers.get(nome), valor);

    const { json } = lerArquivo(pasta, `000${n}.json`);
    assert.equal(json.status, status);
    assert.equal(json.erro, null);
    assert.equal(json.pedacos.map((p) => p.texto).join(''), corpo);
    for (const [nome, valor] of Object.entries(cabecalhos)) assert.equal(json.cabecalhosResposta[nome], valor);
  }
});

test('funciona com destino https', async (t) => {
  const { chave, certificado } = gerarCertificadoDeTeste();
  const destino = await subirDestino(
    t,
    async (pedido, resposta) => {
      resposta.writeHead(200, { 'content-type': 'text/event-stream' });
      resposta.write('data: a\n\n');
      await esperar(60);
      resposta.end('data: [DONE]\n\n');
    },
    { key: chave, cert: certificado },
  );
  assert.match(destino.url, /^https:/);

  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url + '/api', pasta, opcoesTls: { ca: certificado } });
  const resposta = await fetch(gravador.url + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: SEGREDO },
    body: '{"stream":true}',
  });
  assert.equal(resposta.status, 200);
  assert.equal(await resposta.text(), 'data: a\n\ndata: [DONE]\n\n');
  assert.equal(destino.recebidos[0].caminho, '/api/chat/completions');
  assert.equal(destino.recebidos[0].cabecalhos.authorization, SEGREDO);

  const { json } = lerArquivo(pasta);
  assert.equal(json.status, 200);
  assert.equal(json.erro, null);
  assert.deepEqual(json.pedacos.map((p) => p.texto), ['data: a\n\n', 'data: [DONE]\n\n']);
  assert.equal(json.cabecalhosPedido.authorization, '<mascarado>');

  // Sem confiar no certificado, a conferencia continua ligada e o pedido falha.
  const pastaSemConfianca = pastaNova(t);
  const desconfiado = await subirGravador(t, { destino: destino.url + '/api', pasta: pastaSemConfianca });
  await assert.rejects(fetch(desconfiado.url + '/chat/completions', { method: 'POST', body: '{}' }));
  const falha = (await esperarArquivo(pastaSemConfianca)).json;
  assert.equal(falha.status, null);
  assert.match(falha.erro, /^falha-de-conexao: /);
  assert.equal(destino.recebidos.length, 1);
});

test('registra falha de conexao quando o destino nao responde', async (t) => {
  // Uma porta que acabou de ser liberada: ninguem escuta nela.
  const provisorio = http.createServer();
  await new Promise((resolver) => provisorio.listen(0, '127.0.0.1', resolver));
  const portaLivre = provisorio.address().port;
  await new Promise((resolver) => provisorio.close(resolver));

  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: `http://127.0.0.1:${portaLivre}/api`, pasta });
  await assert.rejects(
    fetch(gravador.url + '/chat/completions', { method: 'POST', headers: { authorization: SEGREDO }, body: '{"a":1}' }),
  );
  const { texto, json } = await esperarArquivo(pasta);
  assert.equal(json.status, null);
  assert.match(json.erro, /^falha-de-conexao: /);
  assert.deepEqual(json.pedacos, []);
  assert.deepEqual(json.corpoPedido, { a: 1 });
  assert.ok(!texto.includes('segredo-do-cabecalho'));
});

test('registra quando o cliente desiste no meio do fluxo', async (t) => {
  let destinoViuFechar;
  const fechou = new Promise((resolver) => { destinoViuFechar = resolver; });
  const destino = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'text/event-stream' });
    resposta.write('data: {"n":1}\n\n');
    resposta.on('close', destinoViuFechar);
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url, pasta });

  const controle = new AbortController();
  const resposta = await fetch(gravador.url + '/chat/completions', {
    method: 'POST',
    body: '{"stream":true}',
    signal: controle.signal,
  });
  const leitor = resposta.body.getReader();
  await leitor.read();
  controle.abort();

  const { json } = await esperarArquivo(pasta);
  assert.match(json.erro, /^cliente-desistiu: /);
  assert.equal(json.status, 200);
  assert.deepEqual(json.pedacos.map((p) => p.texto), ['data: {"n":1}\n\n']);
  // O pedido ao destino tambem e encerrado.
  await comPrazo(fechou, 5000, 'o destino nao viu a conexao fechar');
});

test('nao estraga um caractere UTF-8 cortado entre dois pedacos', async (t) => {
  const bytes = Buffer.from('data: ação e coração\n\n', 'utf8');
  const corte = bytes.indexOf(0xc3) + 1; // no meio do primeiro caractere de dois bytes
  const destino = await subirDestino(t, async (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
    resposta.write(bytes.subarray(0, corte));
    await esperar(60);
    resposta.end(bytes.subarray(corte));
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url, pasta });

  const resposta = await fetch(gravador.url + '/chat/completions', { method: 'POST', body: '{}' });
  assert.deepEqual(Buffer.from(await resposta.arrayBuffer()), bytes);

  const { json } = lerArquivo(pasta);
  assert.equal(json.pedacos.length, 2);
  assert.equal(json.pedacos.map((p) => p.texto).join(''), 'data: ação e coração\n\n');
  assert.ok(!json.pedacos.some((p) => p.texto.includes('\ufffd')));
});

test('fechar grava com erro o pedido que estava no meio', async (t) => {
  const destino = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'text/event-stream' });
    resposta.write('data: {"n":1}\n\n');
  });
  const pasta = pastaNova(t);
  const gravador = await iniciarGravador({ destino: destino.url, pasta });

  const resposta = await fetch(gravador.url + '/chat/completions', { method: 'POST', body: '{}' });
  const leitor = resposta.body.getReader();
  await leitor.read();
  await gravador.fechar();
  await gravador.fechar();

  const { json } = lerArquivo(pasta);
  assert.match(json.erro, /^gravador-fechado: /);
  await assert.rejects(async () => {
    for (;;) {
      const { done } = await leitor.read();
      if (done) break;
    }
  });
  await assert.rejects(fetch(gravador.url + '/chat/completions', { method: 'POST', body: '{}' }));
});

test('numera a partir de 0001 e continua depois do maior arquivo que ja existe na pasta', async (t) => {
  const destino = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'application/json' });
    resposta.end('{}');
  });
  const pasta = pastaNova(t);
  const primeiro = await iniciarGravador({ destino: destino.url, pasta });
  await (await fetch(primeiro.url + '/a')).text();
  await (await fetch(primeiro.url + '/b')).text();
  assert.equal(primeiro.contagem(), 2);
  await primeiro.fechar();
  assert.deepEqual(readdirSync(pasta).sort(), ['0001.json', '0002.json']);

  writeFileSync(path.join(pasta, 'anotacao.txt'), 'outro arquivo');
  const segundo = await subirGravador(t, { destino: destino.url, pasta });
  await (await fetch(segundo.url + '/c')).text();
  assert.equal(segundo.contagem(), 1);
  assert.deepEqual(readdirSync(pasta).sort(), ['0001.json', '0002.json', '0003.json', 'anotacao.txt']);
  assert.equal(lerArquivo(pasta, '0003.json').json.n, 3);
  assert.equal(lerArquivo(pasta, '0003.json').json.caminho, '/c');
});

test('iniciarGravador escuta so em 127.0.0.1 e recusa opcoes invalidas', async (t) => {
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: 'http://127.0.0.1:9/api', pasta: path.join(pasta, 'nova', 'pasta') });
  assert.equal(gravador.url, `http://127.0.0.1:${gravador.porta}`);
  assert.ok(gravador.porta > 0);
  assert.ok(existsSync(path.join(pasta, 'nova', 'pasta')));
  assert.equal(gravador.contagem(), 0);

  await assert.rejects(iniciarGravador({ pasta }), /falta o destino/);
  await assert.rejects(iniciarGravador({ destino: 'http://127.0.0.1:9' }), /falta a pasta/);
  await assert.rejects(iniciarGravador({ destino: 'nao e url', pasta }), /url valida/);
  await assert.rejects(iniciarGravador({ destino: 'ftp://127.0.0.1/x', pasta }), /http ou https/);
  await assert.rejects(iniciarGravador({ destino: 'http://usuario:senha@127.0.0.1/x', pasta }), /usuario e senha/);
});

test('ritmo: segura o repasse para a entrada estimada nao passar do limite da janela', async (t) => {
  const chegadas = [];
  const destino = await subirDestino(t, (pedido, resposta) => {
    chegadas.push(Date.now());
    resposta.writeHead(200, { 'content-type': 'application/json' });
    resposta.end('{}');
  });
  const pasta = pastaNova(t);
  // Cada corpo tem 350 bytes, 100 tokens pela estimativa de 3,5 bytes por token.
  // O limite de 250 por janela deixa passar dois pedidos por janela.
  const gravador = await subirGravador(t, { destino: destino.url, pasta, ritmo: { tokensPorMinuto: 250, janelaMs: 400 } });
  const corpo = JSON.stringify({ texto: 'x'.repeat(338) });
  assert.equal(Buffer.byteLength(corpo), 350);

  const respostas = await Promise.all(
    [1, 2, 3, 4, 5].map(() => fetch(gravador.url + '/chat/completions', { method: 'POST', body: corpo }).then((r) => r.text())),
  );
  assert.deepEqual(respostas, ['{}', '{}', '{}', '{}', '{}']);
  assert.equal(chegadas.length, 5);
  chegadas.sort((a, b) => a - b);
  // Em nenhuma janela de 400 ms chegam tres pedidos ao destino (a folga cobre o tempo de conexao).
  for (let i = 0; i + 2 < chegadas.length; i++) {
    assert.ok(chegadas[i + 2] - chegadas[i] >= 300, `pedidos ${i + 1} e ${i + 3} chegaram com ${chegadas[i + 2] - chegadas[i]} ms`);
  }
  assert.ok(chegadas[4] - chegadas[0] >= 700);

  const esperas = readdirSync(pasta).sort().map((nome) => lerArquivo(pasta, nome).json.esperaMs).sort((a, b) => a - b);
  assert.equal(esperas.length, 5);
  assert.ok(esperas.every((ms) => Number.isInteger(ms) && ms >= 0));
  assert.ok(esperas[0] < 200 && esperas[1] < 200, `dois pedidos passam sem esperar: ${esperas.join(', ')}`);
  assert.ok(esperas[2] >= 300 && esperas[3] >= 300 && esperas[4] >= 700, `tres pedidos esperam: ${esperas.join(', ')}`);
  assert.deepEqual(Object.keys(lerArquivo(pasta).json).slice(0, 4), ['n', 'inicio', 'esperaMs', 'metodo']);
});

test('ritmo: pedido maior que o limite inteiro passa quando a janela esvazia; sem ritmo nao ha esperaMs', async (t) => {
  const destino = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'application/json' });
    resposta.end('{}');
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url, pasta, ritmo: { tokensPorMinuto: 50, bytesPorToken: 1, janelaMs: 300 } });
  const corpo = 'y'.repeat(200);
  const inicio = Date.now();
  await (await fetch(gravador.url + '/a', { method: 'POST', body: corpo })).text();
  const depoisDoPrimeiro = Date.now();
  await (await fetch(gravador.url + '/b', { method: 'POST', body: corpo })).text();
  assert.ok(depoisDoPrimeiro - inicio < 250, 'o primeiro pedido passa na hora, mesmo acima do limite');
  assert.ok(Date.now() - inicio >= 300, 'o segundo espera a janela do primeiro acabar');
  assert.ok(lerArquivo(pasta, '0002.json').json.esperaMs >= 50);
  // Pedido sem corpo nao conta e nao espera.
  await (await fetch(gravador.url + '/c')).text();
  assert.ok(lerArquivo(pasta, '0003.json').json.esperaMs < 250);

  const pastaLivre = pastaNova(t);
  const livre = await subirGravador(t, { destino: destino.url, pasta: pastaLivre });
  await (await fetch(livre.url + '/a', { method: 'POST', body: corpo })).text();
  assert.equal('esperaMs' in lerArquivo(pastaLivre).json, false);

  for (const ritmo of [{}, { tokensPorMinuto: 0 }, { tokensPorMinuto: 'muitos' }, { tokensPorMinuto: 10, janelaMs: -1 }, { tokensPorMinuto: 10, bytesPorToken: 0 }, 7]) {
    await assert.rejects(iniciarGravador({ destino: destino.url, pasta, ritmo }), /ritmo\.(tokensPorMinuto|janelaMs|bytesPorToken) tem de ser um numero maior que zero/);
  }
});

test('mascararCabecalhos troca so os cabecalhos secretos, sem olhar maiusculas', () => {
  const entrada = {
    Authorization: 'Bearer chave-de-teste-x',
    'PROXY-AUTHORIZATION': 'y',
    'x-api-key': 'z',
    'Api-Key': 'w',
    cookie: 'a=b',
    'set-cookie': ['a=b', 'c=d'],
    'content-type': 'application/json',
  };
  const saida = mascararCabecalhos(entrada);
  assert.deepEqual(saida, {
    Authorization: '<mascarado>',
    'PROXY-AUTHORIZATION': '<mascarado>',
    'x-api-key': '<mascarado>',
    'Api-Key': '<mascarado>',
    cookie: '<mascarado>',
    'set-cookie': '<mascarado>',
    'content-type': 'application/json',
  });
  assert.equal(entrada.Authorization, 'Bearer chave-de-teste-x');
  assert.deepEqual(mascararCabecalhos(undefined), {});
});

test('trocarSegredo troca em textos, listas, objetos e nomes de campo', () => {
  const entrada = { a: 'x abc y abc', b: ['abc', 1, null, { abc: true }], c: 7 };
  assert.deepEqual(trocarSegredo(entrada, 'abc'), {
    a: 'x <chave> y <chave>',
    b: ['<chave>', 1, null, { '<chave>': true }],
    c: 7,
  });
  assert.equal(entrada.a, 'x abc y abc');
  assert.equal(trocarSegredo('abc', ''), 'abc');
  assert.equal(trocarSegredo('abc', undefined), 'abc');
  assert.equal(trocarSegredo('k=a%20b e "a b"', 'a b'), 'k=<chave> e "<chave>"');
});

test('trocarSegredoNosPedacos acha o segredo partido em dois ou tres pedacos', () => {
  const pedacos = [
    { tMs: 1, texto: 'inicio SEG' },
    { tMs: 2, texto: 'RE' },
    { tMs: 3, texto: 'DO meio SEGREDO fim SEGR' },
    { tMs: 4, texto: 'EDO' },
  ];
  const saida = trocarSegredoNosPedacos(pedacos, 'SEGREDO');
  assert.deepEqual(saida, [
    { tMs: 1, texto: 'inicio <chave>' },
    { tMs: 2, texto: '' },
    { tMs: 3, texto: ' meio <chave> fim <chave>' },
    { tMs: 4, texto: '' },
  ]);
  assert.equal(pedacos[0].texto, 'inicio SEG');
  assert.equal(trocarSegredoNosPedacos(pedacos, ''), pedacos);
});

test('linha de comando: ajuda, erros e subida', async (t) => {
  const ajuda = coletor();
  assert.equal((await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: coletor() })).codigo, 0);
  assert.match(ajuda.texto(), /--destino/);
  assert.match(ajuda.texto(), /--pasta/);
  assert.match(ajuda.texto(), /--porta/);
  assert.match(ajuda.texto(), /--tokens-por-minuto N/);

  const pasta = pastaNova(t);
  const casosDeErro = [
    [[], /obrigatorios/],
    [['--destino', 'http://127.0.0.1:9'], /obrigatorios/],
    [['--destino'], /falta o valor/],
    [['--destino', 'http://127.0.0.1:9', '--pasta', pasta, '--porta', 'abc'], /porta/],
    [['--destino', 'http://127.0.0.1:9', '--pasta', pasta, '--estranha'], /opcao desconhecida/],
    [['--destino', 'http://127.0.0.1:9', '--pasta', pasta, '--tokens-por-minuto', 'muitos'], /tokens-por-minuto pede um numero/],
    [['--destino', 'http://127.0.0.1:9', '--pasta', pasta, '--tokens-por-minuto', '0'], /tokens-por-minuto pede um numero/],
    [['--destino', 'ftp://127.0.0.1', '--pasta', pasta], /http ou https/],
  ];
  for (const [argumentos, padrao] of casosDeErro) {
    const saida = coletor();
    const erro = coletor();
    const resultado = await executarLinhaDeComando(argumentos, { saida, erro });
    assert.notEqual(resultado.codigo, 0, argumentos.join(' '));
    assert.equal(resultado.gravador, null);
    assert.match(erro.texto(), padrao);
    assert.equal(saida.texto(), '');
  }

  const destino = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'application/json' });
    resposta.end('{"ok":true}');
  });
  const saida = coletor();
  const resultado = await executarLinhaDeComando(['--destino', destino.url + '/api', '--pasta', pasta, '--porta', '0', '--tokens-por-minuto', '1000000'], {
    saida,
    erro: coletor(),
  });
  t.after(() => resultado.gravador?.fechar());
  assert.equal(resultado.codigo, 0);
  const primeiraLinha = JSON.parse(saida.texto().split('\n')[0]);
  assert.deepEqual(Object.keys(primeiraLinha), ['porta', 'url']);
  assert.equal(primeiraLinha.url, `http://127.0.0.1:${primeiraLinha.porta}`);
  const resposta = await fetch(primeiraLinha.url + '/v1/models', { headers: { authorization: SEGREDO } });
  assert.equal(await resposta.text(), '{"ok":true}');
  assert.equal(destino.recebidos[0].caminho, '/api/v1/models');
  assert.equal(lerArquivo(pasta).json.cabecalhosPedido.authorization, '<mascarado>');
  assert.equal(lerArquivo(pasta).json.esperaMs, 0);
});
