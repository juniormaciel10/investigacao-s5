import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { setTimeout as esperar } from 'node:timers/promises';

import { executarLinhaDeComando, iniciarGravador } from './gravador.mjs';
import { gerarCertificadoDeTeste } from './certificado-de-teste.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { dirigir, montarChat } from '../servidor-falso/cliente-de-teste.mjs';
import { gerarT1, verificarT1 } from '../tarefas/t1.mjs';

const SEGREDO = 'Bearer chave-de-teste-da-troca-51c2';
const CONTINUAR = 'Continue de onde parou até concluir a tarefa.';
const CORPO_DO_SINAL = '{"error":{"message":"fim do prefixo: este servidor so atende os primeiros passos"}}';

function pastaNova(t) {
  const pasta = mkdtempSync(path.join(os.tmpdir(), 'gravador-troca-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

// Sobe um servidor de teste local que faz o papel de um destino.
async function subirDestino(t, tratador, tls = null) {
  const recebidos = [];
  const atender = (pedido, resposta) => {
    const partes = [];
    pedido.on('data', (p) => partes.push(p));
    pedido.on('end', () => {
      const visto = { metodo: pedido.method, caminho: pedido.url, cabecalhos: pedido.headers, corpo: Buffer.concat(partes).toString('utf8'), chegada: Date.now() };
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

// Destino que responde o sinal de troca a todo pedido.
const destinoQueSinaliza = (t) =>
  subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(409, { 'content-type': 'application/json', 'x-kit-fim-do-prefixo': '1' });
    resposta.end(CORPO_DO_SINAL);
  });

const responderOk = (texto = '{"ok":true}') => (pedido, resposta) => {
  resposta.writeHead(200, { 'content-type': 'application/json' });
  resposta.end(texto);
};

async function subirGravador(t, opcoes) {
  const gravador = await iniciarGravador(opcoes);
  t.after(() => gravador.fechar());
  return gravador;
}

async function subirFalso(t, roteiro) {
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(() => servidor.fechar());
  return servidor;
}

const lerArquivo = (pasta, nome) => JSON.parse(readFileSync(path.join(pasta, nome), 'utf8'));
const lerTodos = (pasta) => readdirSync(pasta).sort().map((nome) => lerArquivo(pasta, nome));

async function esperarArquivo(pasta, nome, prazoMs = 5000) {
  const limite = Date.now() + prazoMs;
  while (!existsSync(path.join(pasta, nome))) {
    if (Date.now() > limite) throw new Error(`o arquivo ${nome} nao apareceu`);
    await esperar(10);
  }
  return lerArquivo(pasta, nome);
}

async function portaSemNinguem() {
  const provisorio = http.createServer();
  await new Promise((resolver) => provisorio.listen(0, '127.0.0.1', resolver));
  const porta = provisorio.address().port;
  await new Promise((resolver) => provisorio.close(resolver));
  return porta;
}

function coletor() {
  let texto = '';
  return { write: (t) => { texto += t; return true; }, texto: () => texto };
}

for (const fluxo of [false, true]) {
  test(`troca no sinal entre dois servidores falsos: o cliente recebe a resposta do segundo, que recebe o historico inteiro (${fluxo ? 'com' : 'sem'} fluxo)`, async (t) => {
    const primeiro = await subirFalso(t, { modelo: 'cadeia', prefixo: { passos: 3, paradas: [2] } });
    const segundo = await subirFalso(t, { modelo: 'cadeia' });
    const pasta = pastaNova(t);
    const gravador = await subirGravador(t, { destino: primeiro.url, destinoSeguinte: segundo.url, pasta });
    assert.equal(gravador.fase, 1);
    assert.equal(gravador.pedidosAntesDaTroca, null);

    const pastaTarefa = pastaNova(t);
    const { prompt, gabarito } = gerarT1({ pasta: pastaTarefa, semente: 61, passos: 5 });
    const r = await dirigir({ url: gravador.url, api: 'chat', fluxo, pasta: pastaTarefa, mensagens: [prompt, CONTINUAR] });

    // O cliente nunca viu o 409: a cadeia seguiu ate o fim, com a parada plantada no meio.
    assert.deepEqual(r.textos, ['Passo 2 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:', 'Tarefa concluída.']);
    assert.equal(verificarT1({ pasta: pastaTarefa, gabarito }).concluida, true);
    // Primeiro destino: INICIO, 3 leituras, 3 gravacoes, 1 parada e o pedido do sinal.
    // Segundo destino: 2 leituras, 2 gravacoes, o FIM e a resposta final.
    assert.equal(r.pedidos, 14);
    assert.equal(gravador.contagem(), 14);
    assert.equal(primeiro.pedidos.length, 9);
    assert.equal(segundo.pedidos.length, 6);
    assert.equal(gravador.fase, 2);
    assert.equal(gravador.pedidosAntesDaTroca, 8);

    // O segundo destino recebeu o mesmo pedido que o primeiro recusou, com o historico inteiro.
    assert.deepEqual(segundo.pedidos[0], primeiro.pedidos[8]);
    const historico = segundo.pedidos[0].corpo.messages;
    assert.equal(historico[0].content, prompt);
    assert.equal(historico.filter((m) => m.role === 'tool').length, 7);
    assert.equal(historico.at(-1).content, 'Gravado: saida/passo-03.txt');
    assert.equal(segundo.pedidos[0].temAutorizacao, true);

    const arquivos = lerTodos(pasta);
    assert.equal(arquivos.length, 14);
    assert.deepEqual(arquivos.map((a) => a.fase), [...Array(8).fill(1), ...Array(6).fill(2)]);
    assert.deepEqual(arquivos.map((a) => a.trocaDeDestino === true), [...Array(8).fill(false), true, ...Array(5).fill(false)]);
    assert.ok(arquivos.slice(0, 8).every((a) => !('trocaDeDestino' in a)));
    assert.ok(arquivos.every((a) => a.status === 200 && a.erro === null));
    // O arquivo do pedido da troca guarda so a resposta do destino novo.
    const troca = arquivos[8];
    const texto = troca.pedacos.map((p) => p.texto).join('');
    assert.ok(!texto.includes('fim do prefixo'));
    assert.equal(troca.cabecalhosResposta['x-kit-fim-do-prefixo'], undefined);
    assert.equal(troca.cabecalhosResposta['x-request-id'], 'req_falso_0001');
    // A resposta gravada e a leitura do passo 4, feita pelo destino novo.
    const chamada = fluxo
      ? montarChat(texto.split('\n\n').filter((bloco) => bloco !== '').map((bloco) => ({ dados: bloco.replace(/^data: /, '') }))).chamadas[0]
      : { nome: JSON.parse(texto).choices[0].message.tool_calls[0].function.name, argumentos: JSON.parse(texto).choices[0].message.tool_calls[0].function.arguments };
    assert.deepEqual([chamada.nome, JSON.parse(chamada.argumentos)], ['read', { path: `etapas/${gabarito.etapas[3]}.txt` }]);
    assert.match(troca.cabecalhosResposta['content-type'], fluxo ? /text\/event-stream/ : /application\/json/);
    if (fluxo) assert.ok(troca.pedacos.length >= 1 && texto.endsWith('data: [DONE]\n\n'));
    assert.deepEqual(troca.corpoPedido.messages, historico);
    assert.deepEqual(Object.keys(troca).slice(5, 9), ['corpoPedido', 'fase', 'trocaDeDestino', 'status']);
    assert.equal(troca.cabecalhosPedido.authorization, '<mascarado>');
  });
}

test('o pedido reenviado na troca leva o mesmo metodo, caminho, cabecalhos e corpo, e a resposta nova chega em fluxo', async (t) => {
  const primeiro = await destinoQueSinaliza(t);
  let avisarQueOClienteLeu;
  const clienteLeu = new Promise((resolver) => { avisarQueOClienteLeu = resolver; });
  let ultimoEnviado = false;
  const segundo = await subirDestino(t, async (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'text/event-stream' });
    resposta.write('data: {"n":1}\n\n');
    await clienteLeu;
    await esperar(80);
    ultimoEnviado = true;
    resposta.end('data: [DONE]\n\n');
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: primeiro.url + '/falso', destinoSeguinte: segundo.url + '/api/', pasta });

  const corpo = JSON.stringify({ model: 'S5', stream: true, messages: [{ role: 'user', content: 'ação' }] });
  const resposta = await fetch(gravador.url + '/chat/completions?origem=teste', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: SEGREDO, 'x-outro': 'visivel' },
    body: corpo,
  });
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get('content-type'), 'text/event-stream');
  assert.equal(resposta.headers.get('x-kit-fim-do-prefixo'), null);
  const leitor = resposta.body.getReader();
  const decodificador = new TextDecoder();
  const lido = await leitor.read();
  assert.equal(decodificador.decode(lido.value, { stream: true }), 'data: {"n":1}\n\n');
  assert.equal(ultimoEnviado, false, 'o primeiro pedaco chega antes de o destino novo mandar o ultimo');
  avisarQueOClienteLeu();
  let resto = '';
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    resto += decodificador.decode(value, { stream: true });
  }
  assert.equal(resto, 'data: [DONE]\n\n');

  assert.equal(primeiro.recebidos.length, 1);
  assert.equal(segundo.recebidos.length, 1);
  const [a] = primeiro.recebidos;
  const [b] = segundo.recebidos;
  assert.equal(a.caminho, '/falso/chat/completions?origem=teste');
  assert.equal(b.caminho, '/api/chat/completions?origem=teste');
  assert.deepEqual([b.metodo, b.corpo], [a.metodo, a.corpo]);
  assert.equal(b.corpo, corpo);
  // Os cabecalhos sao os mesmos, fora o host, que e o de cada destino.
  const semHost = ({ host, ...resto }) => resto;
  assert.deepEqual(semHost(b.cabecalhos), semHost(a.cabecalhos));
  assert.equal(b.cabecalhos.authorization, SEGREDO);
  assert.equal(b.cabecalhos['x-outro'], 'visivel');
  assert.equal(b.cabecalhos.host, `127.0.0.1:${segundo.porta}`);
  assert.equal(b.cabecalhos['content-length'], String(Buffer.byteLength(corpo)));

  const arquivo = lerArquivo(pasta, '0001.json');
  assert.deepEqual([arquivo.fase, arquivo.trocaDeDestino, arquivo.status, arquivo.erro], [2, true, 200, null]);
  assert.deepEqual(arquivo.pedacos.map((p) => p.texto), ['data: {"n":1}\n\n', 'data: [DONE]\n\n']);
  assert.equal(gravador.pedidosAntesDaTroca, 0);

  // Dali em diante o primeiro destino nao recebe mais nada.
  await (await fetch(gravador.url + '/chat/completions', { method: 'POST', body: '{}' })).text();
  assert.equal(primeiro.recebidos.length, 1);
  assert.equal(segundo.recebidos.length, 2);
  const seguinte = lerArquivo(pasta, '0002.json');
  assert.equal(seguinte.fase, 2);
  assert.equal('trocaDeDestino' in seguinte, false);
});

test('a troca acontece uma vez: o sinal vindo do destino novo passa adiante como qualquer cabecalho', async (t) => {
  const primeiro = await destinoQueSinaliza(t);
  const segundo = await destinoQueSinaliza(t);
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: primeiro.url, destinoSeguinte: segundo.url, pasta });
  for (let i = 0; i < 2; i++) {
    const resposta = await fetch(gravador.url + '/chat/completions', { method: 'POST', body: '{}' });
    assert.equal(resposta.status, 409);
    assert.equal(resposta.headers.get('x-kit-fim-do-prefixo'), '1');
    assert.equal(await resposta.text(), CORPO_DO_SINAL);
  }
  assert.equal(primeiro.recebidos.length, 1);
  assert.equal(segundo.recebidos.length, 2);
  assert.deepEqual(lerTodos(pasta).map((a) => [a.fase, a.trocaDeDestino === true, a.status]), [[2, true, 409], [2, false, 409]]);
  assert.equal(gravador.fase, 2);
});

test('sem destino seguinte o 409 com o cabecalho chega ao cliente e o arquivo nao ganha campo novo', async (t) => {
  const destino = await subirFalso(t, { modelo: 'cadeia', prefixo: { passos: 1, paradas: [] } });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: destino.url, pasta });
  const pastaTarefa = pastaNova(t);
  const { prompt } = gerarT1({ pasta: pastaTarefa, semente: 62, passos: 3 });
  await assert.rejects(dirigir({ url: gravador.url, api: 'chat', fluxo: true, pasta: pastaTarefa, mensagens: [prompt] }), /HTTP 409: .*fim do prefixo/);

  const arquivos = lerTodos(pasta);
  assert.equal(arquivos.length, 4);
  const ultimo = arquivos.at(-1);
  assert.equal(ultimo.status, 409);
  assert.equal(ultimo.cabecalhosResposta['x-kit-fim-do-prefixo'], '1');
  assert.match(ultimo.pedacos.map((p) => p.texto).join(''), /fim do prefixo: este servidor so atende os primeiros passos/);
  assert.ok(arquivos.every((a) => !('fase' in a) && !('trocaDeDestino' in a)));
  assert.deepEqual(Object.keys(ultimo), ['n', 'inicio', 'metodo', 'caminho', 'cabecalhosPedido', 'corpoPedido', 'status', 'cabecalhosResposta', 'pedacos', 'fimMs', 'erro']);
  assert.equal(gravador.fase, 1);
  assert.equal(gravador.pedidosAntesDaTroca, null);

  const resposta = await fetch(gravador.url + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(arquivos.at(-1).corpoPedido) });
  assert.equal(resposta.status, 409);
  assert.equal(resposta.headers.get('x-kit-fim-do-prefixo'), '1');
  await resposta.text();
});

test('ritmo com troca: o pedido reenviado conta uma vez so', async (t) => {
  const primeiro = await destinoQueSinaliza(t);
  const segundo = await subirDestino(t, responderOk('{}'));
  const pasta = pastaNova(t);
  // Cada corpo tem 350 bytes, 100 tokens pela estimativa. O limite de 250 deixa passar dois por janela:
  // se o pedido da troca contasse duas vezes, o segundo pedido teria de esperar a janela.
  const gravador = await subirGravador(t, { destino: primeiro.url, destinoSeguinte: segundo.url, pasta, ritmo: { tokensPorMinuto: 250, janelaMs: 1500 } });
  const corpo = JSON.stringify({ texto: 'x'.repeat(338) });
  assert.equal(Buffer.byteLength(corpo), 350);
  const pedir = () => fetch(gravador.url + '/chat/completions', { method: 'POST', body: corpo }).then((r) => r.text());

  const inicio = Date.now();
  assert.equal(await pedir(), '{}');
  assert.equal(await pedir(), '{}');
  assert.ok(Date.now() - inicio < 1000, `dois pedidos passam sem esperar: ${Date.now() - inicio} ms`);
  // O terceiro pedido ja nao cabe na janela e espera.
  assert.equal(await pedir(), '{}');
  assert.ok(Date.now() - inicio >= 1400, `o terceiro espera a janela: ${Date.now() - inicio} ms`);

  const arquivos = lerTodos(pasta);
  assert.deepEqual(arquivos.map((a) => [a.fase, a.trocaDeDestino === true]), [[2, true], [2, false], [2, false]]);
  assert.ok(arquivos[0].esperaMs < 500 && arquivos[1].esperaMs < 500, `esperas: ${arquivos.map((a) => a.esperaMs).join(', ')}`);
  assert.ok(arquivos[2].esperaMs >= 400, `esperas: ${arquivos.map((a) => a.esperaMs).join(', ')}`);
  assert.deepEqual(Object.keys(arquivos[0]).slice(0, 9), ['n', 'inicio', 'esperaMs', 'metodo', 'caminho', 'cabecalhosPedido', 'corpoPedido', 'fase', 'trocaDeDestino']);
  assert.equal(primeiro.recebidos.length, 1);
  assert.equal(segundo.recebidos.length, 3);
});

test('erro do destino novo no pedido da troca chega ao cliente como erro de destino, e a troca continua valendo', async (t) => {
  const primeiro = await destinoQueSinaliza(t);
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: primeiro.url, destinoSeguinte: `http://127.0.0.1:${await portaSemNinguem()}/api`, pasta });
  await assert.rejects(fetch(gravador.url + '/chat/completions', { method: 'POST', headers: { authorization: SEGREDO }, body: '{"a":1}' }));
  const troca = await esperarArquivo(pasta, '0001.json');
  assert.equal(troca.status, null);
  assert.match(troca.erro, /^falha-de-conexao: /);
  assert.deepEqual(troca.pedacos, []);
  assert.deepEqual([troca.fase, troca.trocaDeDestino], [2, true]);
  assert.deepEqual(troca.corpoPedido, { a: 1 });
  assert.equal(gravador.fase, 2);
  assert.equal(gravador.pedidosAntesDaTroca, 0);

  // O pedido seguinte ja vai direto ao destino novo, sem passar pelo primeiro.
  await assert.rejects(fetch(gravador.url + '/chat/completions', { method: 'POST', body: '{"a":2}' }));
  const seguinte = await esperarArquivo(pasta, '0002.json');
  assert.match(seguinte.erro, /^falha-de-conexao: /);
  assert.equal(seguinte.fase, 2);
  assert.equal('trocaDeDestino' in seguinte, false);
  assert.equal(primeiro.recebidos.length, 1);

  // Erro com status tambem passa como veio.
  const quebrado = await subirDestino(t, (pedido, resposta) => {
    resposta.writeHead(500, { 'content-type': 'application/json' });
    resposta.end('{"error":{"message":"erro interno"}}');
  });
  const pasta2 = pastaNova(t);
  const outro = await subirGravador(t, { destino: primeiro.url, destinoSeguinte: quebrado.url, pasta: pasta2 });
  const resposta = await fetch(outro.url + '/chat/completions', { method: 'POST', body: '{}' });
  assert.equal(resposta.status, 500);
  assert.equal(await resposta.text(), '{"error":{"message":"erro interno"}}');
  const arquivo = lerArquivo(pasta2, '0001.json');
  assert.deepEqual([arquivo.fase, arquivo.trocaDeDestino, arquivo.status, arquivo.erro], [2, true, 500, null]);
  assert.equal(outro.fase, 2);
});

test('queda do destino novo no meio da resposta da troca derruba o cliente e fica gravada', async (t) => {
  const primeiro = await destinoQueSinaliza(t);
  const segundo = await subirDestino(t, async (pedido, resposta) => {
    resposta.writeHead(200, { 'content-type': 'text/event-stream' });
    resposta.write('data: {"n":1}\n\n');
    await esperar(60);
    resposta.socket.destroy();
  });
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: primeiro.url, destinoSeguinte: segundo.url, pasta });
  const resposta = await fetch(gravador.url + '/chat/completions', { method: 'POST', body: '{"stream":true}' });
  assert.equal(resposta.status, 200);
  await assert.rejects(resposta.text());
  const arquivo = await esperarArquivo(pasta, '0001.json');
  assert.match(arquivo.erro, /^queda-do-destino: /);
  assert.deepEqual([arquivo.fase, arquivo.trocaDeDestino, arquivo.status], [2, true, 200]);
  assert.deepEqual(arquivo.pedacos.map((p) => p.texto), ['data: {"n":1}\n\n']);
});

test('o destino novo pode ser https', async (t) => {
  const { chave, certificado } = gerarCertificadoDeTeste();
  const primeiro = await destinoQueSinaliza(t);
  const segundo = await subirDestino(t, responderOk('{"seguro":true}'), { key: chave, cert: certificado });
  assert.match(segundo.url, /^https:/);
  const pasta = pastaNova(t);
  const gravador = await subirGravador(t, { destino: primeiro.url, destinoSeguinte: segundo.url + '/api', pasta, opcoesTls: { ca: certificado } });
  const resposta = await fetch(gravador.url + '/chat/completions', { method: 'POST', headers: { authorization: SEGREDO }, body: '{}' });
  assert.equal(resposta.status, 200);
  assert.equal(await resposta.text(), '{"seguro":true}');
  assert.equal(segundo.recebidos[0].caminho, '/api/chat/completions');
  assert.equal(segundo.recebidos[0].cabecalhos.authorization, SEGREDO);
  const arquivo = lerArquivo(pasta, '0001.json');
  assert.deepEqual([arquivo.fase, arquivo.trocaDeDestino, arquivo.status], [2, true, 200]);

  // Sem confiar no certificado, a conferencia continua ligada e o pedido da troca falha.
  const pasta2 = pastaNova(t);
  const desconfiado = await subirGravador(t, { destino: primeiro.url, destinoSeguinte: segundo.url + '/api', pasta: pasta2 });
  await assert.rejects(fetch(desconfiado.url + '/chat/completions', { method: 'POST', body: '{}' }));
  assert.match((await esperarArquivo(pasta2, '0001.json')).erro, /^falha-de-conexao: /);
  assert.equal(segundo.recebidos.length, 1);
});

test('destino seguinte invalido e recusado; a linha de comando aceita --destino-seguinte', async (t) => {
  const pasta = pastaNova(t);
  const destino = 'http://127.0.0.1:9/api';
  await assert.rejects(iniciarGravador({ destino, pasta, destinoSeguinte: 'nao e url' }), /destino seguinte nao e uma url valida/);
  await assert.rejects(iniciarGravador({ destino, pasta, destinoSeguinte: 'ftp://127.0.0.1/x' }), /destino seguinte tem de ser http ou https/);
  await assert.rejects(iniciarGravador({ destino, pasta, destinoSeguinte: 'http://usuario:senha@127.0.0.1/x' }), /destino seguinte nao pode trazer usuario e senha/);
  await assert.rejects(iniciarGravador({ destino, pasta, destinoSeguinte: 7 }), /destino seguinte tem de ser uma url/);

  // Com destino seguinte, a chave do cliente vai tambem ao primeiro destino: em http, so se for local.
  await assert.rejects(iniciarGravador({ destino: 'http://exemplo.invalid/api', pasta, destinoSeguinte: destino }), /com destino seguinte, o destino em http tem de ser local/);
  await assert.rejects(iniciarGravador({ destino: 'http://outra-maquina.invalid:8787', pasta, destinoSeguinte: 'https://exemplo.invalid/api' }), /com destino seguinte, o destino em http tem de ser local/);
  for (const local of ['http://localhost:9/api', 'http://[::1]:9/api', 'https://exemplo.invalid/api']) {
    const aceito = await iniciarGravador({ destino: local, pasta, destinoSeguinte: destino });
    await aceito.fechar();
  }
  // Sem destino seguinte nada muda: um destino em http fora desta maquina continua aceito.
  const semSeguinte = await iniciarGravador({ destino: 'http://exemplo.invalid/api', pasta });
  await semSeguinte.fechar();

  const ajuda = coletor();
  assert.equal((await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: coletor() })).codigo, 0);
  assert.match(ajuda.texto(), /--destino-seguinte <url>/);
  const erro = coletor();
  assert.notEqual((await executarLinhaDeComando(['--destino', destino, '--pasta', pasta, '--destino-seguinte'], { saida: coletor(), erro })).codigo, 0);
  assert.match(erro.texto(), /falta o valor de --destino-seguinte/);
  const erro2 = coletor();
  assert.equal((await executarLinhaDeComando(['--destino', destino, '--pasta', pasta, '--destino-seguinte', 'ftp://127.0.0.1'], { saida: coletor(), erro: erro2 })).codigo, 1);
  assert.match(erro2.texto(), /destino seguinte tem de ser http ou https/);

  const primeiro = await destinoQueSinaliza(t);
  const segundo = await subirDestino(t, responderOk());
  const saida = coletor();
  const resultado = await executarLinhaDeComando(['--destino', primeiro.url, '--pasta', pasta, '--destino-seguinte', segundo.url + '/api'], { saida, erro: coletor() });
  t.after(() => resultado.gravador?.fechar());
  assert.equal(resultado.codigo, 0);
  const { url } = JSON.parse(saida.texto().split('\n')[0]);
  const resposta = await fetch(url + '/v1/models', { headers: { authorization: SEGREDO } });
  assert.equal(await resposta.text(), '{"ok":true}');
  assert.equal(segundo.recebidos[0].caminho, '/api/v1/models');
  assert.deepEqual([lerArquivo(pasta, '0001.json').fase, lerArquivo(pasta, '0001.json').trocaDeDestino], [2, true]);
});
