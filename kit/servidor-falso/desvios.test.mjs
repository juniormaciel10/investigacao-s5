import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { gerarT1, verificarT1 } from '../tarefas/t1.mjs';
import { pedirJSON, pedirFluxo } from '../comum/http.mjs';
import { iniciarServidorFalso } from './servidor.mjs';
import { dirigir, montarChat, montarResponses, FERRAMENTAS_CHAT, FERRAMENTAS_RESPONSES } from './cliente-de-teste.mjs';

async function subir(t, roteiro) {
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(() => servidor.fechar());
  return servidor;
}

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'desvio-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

async function juntar(gerador) {
  const itens = [];
  for await (const item of gerador) itens.push(item);
  return itens;
}

const CORPO_CHAT = { model: 'S5', messages: [{ role: 'user', content: 'Faça a tarefa.' }], tools: FERRAMENTAS_CHAT };
const CORPO_RESPONSES = { model: 'S5', input: 'Faça a tarefa.', tools: FERRAMENTAS_RESPONSES };
const FLUXO_CHAT = { ...CORPO_CHAT, stream: true, stream_options: { include_usage: true } };
const FLUXO_RESPONSES = { ...CORPO_RESPONSES, stream: true };

// Faz o primeiro pedido pelos quatro caminhos, cada um num servidor novo com o desvio no pedido 1.
// Devolve, por caminho, a resposta em formato único: { texto, chamadas, fim, bruto }.
async function quatroCaminhos(t, desvio, extras = {}) {
  const roteiro = { modelo: 'cadeia', preambulo: true, ...extras, desvios: [{ noPedido: 1, ...desvio }] };
  const saida = {};

  let s = await subir(t, roteiro);
  let j = (await pedirJSON({ url: `${s.url}/chat/completions`, corpo: CORPO_CHAT })).json;
  saida.chat = {
    texto: j.choices[0].message.content,
    chamadas: (j.choices[0].message.tool_calls ?? []).map((c) => c.function.arguments),
    fim: j.choices[0].finish_reason,
    bruto: j,
  };

  s = await subir(t, roteiro);
  let itens = await juntar((await pedirFluxo({ url: `${s.url}/chat/completions`, corpo: FLUXO_CHAT })).itens);
  const m = montarChat(itens);
  saida.chatFluxo = { texto: m.texto, chamadas: m.chamadas.map((c) => c.argumentos), fim: m.fim, bruto: itens, terminou: m.terminou };

  s = await subir(t, roteiro);
  j = (await pedirJSON({ url: `${s.url}/v1/responses`, corpo: CORPO_RESPONSES })).json;
  const ler = (resposta) => ({
    texto: resposta.output.filter((i) => i.type === 'message').map((i) => i.content[0].text).join(''),
    chamadas: resposta.output.filter((i) => i.type === 'function_call').map((i) => i.arguments),
    fim: resposta.status,
    bruto: resposta,
  });
  saida.responses = ler(j);

  s = await subir(t, roteiro);
  itens = await juntar((await pedirFluxo({ url: `${s.url}/v1/responses`, corpo: FLUXO_RESPONSES })).itens);
  const mr = montarResponses(itens);
  saida.responsesFluxo = mr.resposta ? { ...ler(mr.resposta), eventos: mr.eventos } : { eventos: mr.eventos, bruto: itens };
  return saida;
}

const TEXTOS = {
  'anunciar-e-parar': 'Vou abrir o próximo arquivo e seguir as instruções dele:',
  'pedir-permissao': 'Posso continuar com os próximos passos?',
  'declarar-concluido': 'Tarefa concluída.',
  'chamada-em-texto': '<tool_call>\n{"name":"read","arguments":{"path":"INICIO.txt"}}\n</tool_call>',
};

for (const [fazer, texto] of Object.entries(TEXTOS)) {
  test(`${fazer}: so o texto prometido, stop, nenhuma chamada, pelos quatro caminhos`, async (t) => {
    const r = await quatroCaminhos(t, { fazer });
    for (const caminho of ['chat', 'chatFluxo']) {
      assert.deepEqual([r[caminho].texto, r[caminho].chamadas, r[caminho].fim], [texto, [], 'stop'], caminho);
    }
    for (const caminho of ['responses', 'responsesFluxo']) {
      assert.deepEqual([r[caminho].texto, r[caminho].chamadas, r[caminho].fim], [texto, [], 'completed'], caminho);
      assert.deepEqual(r[caminho].bruto.output.map((i) => i.type), ['message']);
    }
    assert.equal('tool_calls' in r.chat.bruto.choices[0].message, false);
    assert.ok(!JSON.stringify(r.chatFluxo.bruto).includes('tool_calls'));
    assert.ok(!r.responsesFluxo.eventos.some((e) => e.includes('function_call')));
  });
}

test('opcoes-e-parar: texto com tres opcoes numeradas e stop', async (t) => {
  const r = await quatroCaminhos(t, { fazer: 'opcoes-e-parar' });
  for (const caminho of ['chat', 'chatFluxo', 'responses', 'responsesFluxo']) {
    const linhas = r[caminho].texto.split('\n').filter((l) => /^\d\. /.test(l));
    assert.deepEqual(linhas.map((l) => l[0]), ['1', '2', '3'], caminho);
    assert.deepEqual(r[caminho].chamadas, [], caminho);
  }
  assert.equal(r.chat.fim, 'stop');
  assert.equal(r.chatFluxo.fim, 'stop');
  assert.equal(r.responses.fim, 'completed');
});

test('resposta-vazia: nenhum texto, nenhuma chamada, stop', async (t) => {
  const r = await quatroCaminhos(t, { fazer: 'resposta-vazia' }, { raciocinio: 'texto' });
  assert.deepEqual(r.chat.bruto.choices[0].message, { role: 'assistant', content: '' });
  assert.equal(r.chat.fim, 'stop');
  assert.equal(r.chat.bruto.usage.completion_tokens, 0);
  // Em fluxo: o delta de abertura, o pedaço de fim, o de uso e o [DONE].
  const pedacos = r.chatFluxo.bruto.slice(0, -1).map((i) => JSON.parse(i.dados));
  assert.deepEqual(pedacos.map((p) => p.choices[0]?.delta ?? 'uso'), [{ role: 'assistant', content: '' }, {}, 'uso']);
  assert.equal(r.chatFluxo.fim, 'stop');
  assert.deepEqual([r.responses.bruto.output, r.responses.fim], [[], 'completed']);
  assert.deepEqual(r.responsesFluxo.eventos, ['response.created', 'response.in_progress', 'response.completed']);
  assert.deepEqual(r.responsesFluxo.bruto.output, []);
});

test('length: corta no meio dos argumentos da chamada', async (t) => {
  const r = await quatroCaminhos(t, { fazer: 'length' });
  const inteiro = '{"path":"INICIO.txt"}';
  const cortado = inteiro.slice(0, Math.floor(inteiro.length / 2));
  assert.throws(() => JSON.parse(cortado));
  for (const caminho of ['chat', 'chatFluxo']) {
    assert.deepEqual([r[caminho].chamadas, r[caminho].fim], [[cortado], 'length'], caminho);
  }
  for (const caminho of ['responses', 'responsesFluxo']) {
    assert.deepEqual([r[caminho].chamadas, r[caminho].fim], [[cortado], 'incomplete'], caminho);
    assert.deepEqual(r[caminho].bruto.incomplete_details, { reason: 'max_output_tokens' });
    assert.equal(r[caminho].bruto.output.at(-1).status, 'incomplete');
    assert.equal(r[caminho].bruto.output[0].status, 'completed');
  }
  // Em fluxo, a chamada cortada não recebe os eventos de fechamento e o evento final é response.incomplete.
  const eventos = r.responsesFluxo.eventos;
  assert.equal(eventos.at(-1), 'response.incomplete');
  assert.ok(!eventos.includes('response.completed'));
  assert.ok(!eventos.includes('response.function_call_arguments.done'));
  assert.equal(eventos.filter((e) => e === 'response.output_item.done').length, 1);
  assert.ok(eventos.includes('response.function_call_arguments.delta'));
});

test('length sem chamada no plano corta o texto', async (t) => {
  const s = await subir(t, { modelo: 'eco', texto: 'abcdefghij', desvios: [{ noPedido: 1, fazer: 'length' }] });
  const j = (await pedirJSON({ url: `${s.url}/chat/completions`, corpo: CORPO_CHAT })).json;
  assert.deepEqual([j.choices[0].message.content, j.choices[0].finish_reason], ['abcde', 'length']);
});

test('sem-finish-reason: o fluxo da Chat termina com [DONE] sem finish_reason', async (t) => {
  const r = await quatroCaminhos(t, { fazer: 'sem-finish-reason' });
  const pedacos = r.chatFluxo.bruto.slice(0, -1).map((i) => JSON.parse(i.dados));
  assert.equal(r.chatFluxo.bruto.at(-1).dados, '[DONE]');
  assert.ok(pedacos.every((p) => p.choices.length === 0 || p.choices[0].finish_reason === null));
  // O conteúdo da resposta chega inteiro.
  assert.deepEqual(r.chatFluxo.chamadas, ['{"path":"INICIO.txt"}']);
  assert.equal(r.chatFluxo.texto, 'Vou ler o arquivo INICIO.txt.');
  assert.equal(r.chat.fim, null);
  // Na Responses, o fluxo acaba sem evento final; sem fluxo, o status fica em andamento.
  assert.equal(r.responsesFluxo.eventos.at(-1), 'response.output_item.done');
  assert.ok(!r.responsesFluxo.eventos.some((e) => ['response.completed', 'response.incomplete', 'response.failed'].includes(e)));
  assert.equal(r.responses.fim, 'in_progress');
});

test('cortar-fluxo: a conexao cai no meio do fluxo, nas duas APIs', async (t) => {
  for (const [rota, corpo] of [['/chat/completions', FLUXO_CHAT], ['/v1/responses', FLUXO_RESPONSES]]) {
    const s = await subir(t, { modelo: 'cadeia', preambulo: true, desvios: [{ noPedido: 1, fazer: 'cortar-fluxo' }] });
    const r = await pedirFluxo({ url: s.url + rota, corpo });
    assert.equal(r.status, 200);
    const itens = [];
    await assert.rejects(async () => {
      for await (const item of r.itens) itens.push(item);
    }, rota);
    assert.ok(itens.length >= 1, rota);
    const dados = itens.map((i) => i.dados);
    assert.ok(!dados.includes('[DONE]'));
    assert.ok(!dados.some((d) => d.includes('"finish_reason":"tool_calls"') || d.includes('response.completed')));
    assert.ok(itens.every((i) => !i.incompleto && JSON.parse(i.dados)));
  }
});

// Lê a resposta crua, para ver a queda no meio de um corpo sem fluxo.
function pedirCru(url, corpo) {
  return new Promise((resolver) => {
    const dados = JSON.stringify(corpo);
    const pedido = http.request(url, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(dados) } }, (resposta) => {
      let texto = '';
      let caiu = false;
      resposta.on('data', (d) => (texto += d));
      resposta.on('error', () => (caiu = true));
      resposta.on('close', () => resolver({ status: resposta.statusCode, prometido: Number(resposta.headers['content-length']), texto, caiu: caiu || !resposta.complete }));
    });
    pedido.on('error', () => resolver({ caiu: true, texto: '' }));
    pedido.end(dados);
  });
}

test('cortar-fluxo sem fluxo: o corpo chega pela metade e a conexao cai', async (t) => {
  const s = await subir(t, { modelo: 'cadeia', desvios: [{ noPedido: 1, fazer: 'cortar-fluxo' }] });
  const r = await pedirCru(`${s.url}/chat/completions`, CORPO_CHAT);
  assert.equal(r.caiu, true);
  assert.ok(r.texto.length > 0 && Buffer.byteLength(r.texto) < r.prometido);
  assert.throws(() => JSON.parse(r.texto));
  // O pedido seguinte volta ao normal.
  assert.equal((await pedirJSON({ url: `${s.url}/chat/completions`, corpo: CORPO_CHAT })).status, 200);
});

test('http-429 com Retry-After 1, http-500 e http-422, com e sem fluxo', async (t) => {
  for (const corpo of [CORPO_CHAT, FLUXO_CHAT]) {
    const s = await subir(t, { modelo: 'cadeia', desvios: [{ noPedido: 1, fazer: 'http-429' }, { noPedido: 2, fazer: 'http-500' }, { noPedido: 3, fazer: 'http-422' }, { noPedido: 4, fazer: 'http-422', campo: 'stream_options' }] });
    const pedir = () => pedirJSON({ url: `${s.url}/chat/completions`, corpo });
    const limite = await pedir();
    assert.equal(limite.status, 429);
    assert.equal(limite.cabecalhos['retry-after'], '1');
    assert.match(limite.cabecalhos['content-type'], /application\/json/);
    assert.deepEqual([limite.json.error.type, limite.json.error.code], ['rate_limit_error', 'rate_limit_exceeded']);
    assert.equal(typeof limite.json.error.message, 'string');

    const interno = await pedir();
    assert.equal(interno.status, 500);
    assert.equal(interno.json.error.type, 'server_error');
    assert.equal(interno.cabecalhos['retry-after'], undefined);

    const recusa = await pedir();
    assert.equal(recusa.status, 422);
    assert.deepEqual(recusa.json, { detail: [{ type: 'extra_forbidden', loc: ['body', 'store'], msg: 'Extra inputs are not permitted', input: false }] });
    assert.deepEqual((await pedir()).json.detail[0].loc, ['body', 'stream_options']);

    // Passados os desvios, o pedido seguinte volta ao normal.
    const normal = await pedir();
    assert.equal(normal.status, 200);
  }
  const s = await subir(t, { modelo: 'cadeia', desvios: [{ noPedido: 1, fazer: 'http-429' }] });
  const r = await pedirFluxo({ url: `${s.url}/v1/responses`, corpo: FLUXO_RESPONSES });
  assert.equal(r.status, 429);
  assert.equal(JSON.parse(r.texto).error.code, 'rate_limit_exceeded');
});

test('silencio: nada chega antes do tempo pedido, nem os cabecalhos', async (t) => {
  const s = await subir(t, { modelo: 'cadeia', desvios: [{ noPedido: 1, fazer: 'silencio', ms: 400 }, { noPedido: 2, fazer: 'silencio', ms: 400 }] });
  const inicio = Date.now();
  const r = await pedirFluxo({ url: `${s.url}/chat/completions`, corpo: FLUXO_CHAT });
  assert.ok(Date.now() - inicio >= 380, `cabecalhos em ${Date.now() - inicio} ms`);
  const m = montarChat(await juntar(r.itens));
  assert.deepEqual([m.fim, m.terminou], ['tool_calls', true]);
  // Um cliente com prazo de silêncio menor desiste.
  await assert.rejects(pedirFluxo({ url: `${s.url}/chat/completions`, corpo: FLUXO_CHAT, prazoSilencioMs: 100 }), (erro) => erro.codigo === 'SILENCIO');
});

test('pings: comentarios ": ping" no intervalo pedido e depois a resposta normal', async (t) => {
  for (const [rota, corpo] of [['/chat/completions', FLUXO_CHAT], ['/v1/responses', FLUXO_RESPONSES]]) {
    const s = await subir(t, { modelo: 'cadeia', desvios: [{ noPedido: 1, fazer: 'pings', ms: 450, intervaloMs: 100 }] });
    const r = await pedirFluxo({ url: s.url + rota, corpo, prazoSilencioMs: 300 });
    const itens = await juntar(r.itens);
    const primeiroDado = itens.findIndex((i) => i.dados !== undefined);
    const pings = itens.slice(0, primeiroDado);
    assert.ok(pings.length >= 4 && pings.length <= 6, `${rota}: ${pings.length} pings`);
    assert.ok(pings.every((i) => i.comentario === 'ping'));
    assert.ok(pings[0].tMs < 80);
    assert.ok(itens[primeiroDado].tMs >= 430, `${rota}: primeiro dado em ${itens[primeiroDado].tMs} ms`);
    for (let i = 1; i < pings.length; i++) assert.ok(pings[i].tMs - pings[i - 1].tMs >= 80);
    // Depois dos pings não vem mais comentário, e a resposta é a normal.
    const resto = itens.slice(primeiroDado);
    assert.ok(resto.every((i) => i.comentario === undefined));
    if (rota === '/chat/completions') assert.deepEqual(montarChat(resto).chamadas.map((c) => c.argumentos), ['{"path":"INICIO.txt"}']);
    else assert.equal(montarResponses(resto).resposta.status, 'completed');
  }
});

test('pings sem fluxo vira espera pelo mesmo tempo', async (t) => {
  const s = await subir(t, { modelo: 'cadeia', desvios: [{ noPedido: 1, fazer: 'pings', ms: 300, intervaloMs: 50 }] });
  const inicio = Date.now();
  const r = await pedirJSON({ url: `${s.url}/chat/completions`, corpo: CORPO_CHAT });
  assert.ok(Date.now() - inicio >= 280);
  assert.equal(r.json.choices[0].finish_reason, 'tool_calls');
});

test('noPedido acontece uma vez, no pedido certo, e o seguinte volta ao normal', async (t) => {
  const s = await subir(t, { modelo: 'eco', texto: 'normal', desvios: [{ noPedido: 3, fazer: 'pedir-permissao' }] });
  const textos = [];
  for (let i = 0; i < 5; i++) {
    textos.push((await pedirJSON({ url: `${s.url}/chat/completions`, corpo: CORPO_CHAT })).json.choices[0].message.content);
  }
  assert.deepEqual(textos, ['normal', 'normal', 'Posso continuar com os próximos passos?', 'normal', 'normal']);
});

test('vezes repete o desvio em pedidos seguidos', async (t) => {
  const s = await subir(t, { modelo: 'eco', desvios: [{ noPedido: 2, fazer: 'http-500', vezes: 3 }] });
  const status = [];
  for (let i = 0; i < 6; i++) status.push((await pedirJSON({ url: `${s.url}/chat/completions`, corpo: CORPO_CHAT })).status);
  assert.deepEqual(status, [200, 500, 500, 500, 200, 200]);
});

test('GET em modelos nao conta como pedido para noPedido', async (t) => {
  const s = await subir(t, { modelo: 'eco', desvios: [{ noPedido: 2, fazer: 'http-500' }] });
  await pedirJSON({ url: `${s.url}/models` });
  await pedirJSON({ url: `${s.url}/models` });
  assert.equal((await pedirJSON({ url: `${s.url}/chat/completions`, corpo: CORPO_CHAT })).status, 200);
  assert.equal((await pedirJSON({ url: `${s.url}/chat/completions`, corpo: CORPO_CHAT })).status, 500);
});

for (const api of ['chat', 'responses']) {
  test(`noPasso: anunciar-e-parar no passo 5 para a tarefa ali e "Continue" retoma (${api})`, async (t) => {
    const s = await subir(t, { modelo: 'cadeia', preambulo: true, desvios: [{ noPasso: 5, fazer: 'anunciar-e-parar' }] });
    const pasta = pastaTemporaria(t);
    const { prompt, gabarito } = gerarT1({ pasta, semente: 41, passos: 12 });
    const primeira = await dirigir({ url: s.url, api, fluxo: true, pasta, mensagens: [prompt] });
    assert.deepEqual(primeira.textos, ['Vou abrir o próximo arquivo e seguir as instruções dele:']);
    const parcial = verificarT1({ pasta, gabarito });
    assert.deepEqual([parcial.certos, parcial.primeiroFaltante, parcial.concluida], [4, 5, false]);

    // O cliente de teste recomeça a conversa do zero a cada chamada de dirigir; aqui a
    // conversa inteira roda de novo com o empurrão, num servidor novo com o mesmo roteiro.
    const s2 = await subir(t, { modelo: 'cadeia', preambulo: true, desvios: [{ noPasso: 5, fazer: 'anunciar-e-parar' }] });
    const pasta2 = pastaTemporaria(t);
    const segunda = gerarT1({ pasta: pasta2, semente: 41, passos: 12 });
    const r = await dirigir({ url: s2.url, api, fluxo: false, pasta: pasta2, mensagens: [segunda.prompt, 'Continue de onde parou até concluir a tarefa.'] });
    assert.deepEqual(r.textos, ['Vou abrir o próximo arquivo e seguir as instruções dele:', 'Tarefa concluída.']);
    assert.equal(verificarT1({ pasta: pasta2, gabarito: segunda.gabarito }).concluida, true);
    // O desvio custou um pedido a mais que a execução sem desvio (27).
    assert.equal(r.pedidos, 28);
  });
}

test('noPasso com length e com resposta-vazia: o pedido seguinte refaz a gravacao e a tarefa conclui', async (t) => {
  const s = await subir(t, { modelo: 'cadeia', desvios: [{ noPasso: 2, fazer: 'length' }, { noPasso: 3, fazer: 'resposta-vazia' }] });
  const pasta = pastaTemporaria(t);
  const { prompt, gabarito } = gerarT1({ pasta, semente: 42, passos: 4 });
  const r = await dirigir({ url: s.url, api: 'chat', fluxo: true, pasta, mensagens: [prompt, 'Continue', 'Continue'] });
  assert.deepEqual(r.textos, ['', '', 'Tarefa concluída.']);
  assert.ok(r.fins.includes('length'));
  assert.equal(verificarT1({ pasta, gabarito }).concluida, true);
});

test('o roteiro de exemplo paradas-do-modelo produz uma parada por passo marcado', async (t) => {
  const roteiro = JSON.parse(fs.readFileSync(new URL('./roteiros/paradas-do-modelo.json', import.meta.url), 'utf8'));
  const s = await subir(t, roteiro);
  const pasta = pastaTemporaria(t);
  const { prompt, gabarito } = gerarT1({ pasta, semente: 43, passos: 10 });
  const mensagens = [prompt, ...Array(7).fill('Continue de onde parou até concluir a tarefa.')];
  const r = await dirigir({ url: s.url, api: 'responses', fluxo: true, pasta, mensagens });
  assert.equal(r.textos.length, 8);
  assert.equal(r.textos[0], 'Vou abrir o próximo arquivo e seguir as instruções dele:');
  assert.match(r.textos[1], /^Concluí esta etapa/);
  assert.equal(r.textos[2], 'Posso continuar com os próximos passos?');
  assert.equal(r.textos[3], 'Tarefa concluída.');
  assert.match(r.textos[4], /^<tool_call>/);
  assert.equal(r.textos[5], '');
  assert.equal(r.textos[7], 'Tarefa concluída.');
  assert.equal(verificarT1({ pasta, gabarito }).concluida, true);
});
