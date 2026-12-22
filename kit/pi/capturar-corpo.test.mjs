import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { limparCorpo, montarTrocas, montarLeiaMe, executarLinhaDeComando, PASTA_CAPTURAS, SONDAS } from './capturar-corpo.mjs';

function coletor() {
  const pedacos = [];
  return { write: (texto) => pedacos.push(texto), texto: () => pedacos.join('') };
}

test('limparCorpo troca a pasta de trabalho, a pasta do pacote, a pasta do usuario e a data, em qualquer profundidade', () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'limpar-pi-'));
  const pastaTarefa = path.join(raiz, 'tarefa');
  const pastaPacote = path.join(raiz, 'pacote', 'pi');
  fs.mkdirSync(pastaTarefa);
  fs.mkdirSync(pastaPacote, { recursive: true });
  const agora = new Date(2031, 2, 4, 12, 0, 0);
  const trocas = montarTrocas({ pastaTarefa, pastaPacote, pastasTemporarias: [raiz], agora });
  const barras = (p) => p.replace(/\\/g, '/');
  const corpo = {
    model: 'S5',
    numero: 3,
    nulo: null,
    messages: [
      { role: 'system', content: `cwd: ${barras(pastaTarefa)}\ndocs: ${pastaPacote}${path.sep}docs\nHoje: 2031-03-04. Agora: 2031-03-04T15:00:00.000Z. Outra data: 2029-01-01.` },
      { role: 'user', content: [{ type: 'text', text: `registro em ${path.join(raiz, 'registro')} e casa em ${path.join(os.homedir(), 'x')}` }] },
    ],
  };
  const limpo = limparCorpo(corpo, trocas);
  assert.equal(limpo.model, 'S5');
  assert.equal(limpo.numero, 3);
  assert.equal(limpo.nulo, null);
  assert.equal(limpo.messages[0].content, `cwd: <pasta>\ndocs: <pacote-do-pi>${path.sep}docs\nHoje: <data>. Agora: <data>. Outra data: 2029-01-01.`);
  assert.equal(limpo.messages[1].content[0].text, `registro em <temporario>${path.sep}registro e casa em <casa>${path.sep}x`);
  assert.equal(JSON.stringify(limpo).includes(barras(raiz)), false);
  assert.notEqual(corpo.messages[0].content, limpo.messages[0].content, 'o original não muda');
  fs.rmSync(raiz, { recursive: true, force: true });
});

test('linha de comando: --ajuda sai com zero; opcao errada e valor faltando saem com erro', async () => {
  const saida = coletor();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida, erro: coletor() }), 0);
  assert.match(saida.texto(), /Uso: node pi\/capturar-corpo\.mjs/);
  const erro = coletor();
  assert.equal(await executarLinhaDeComando(['--nao-existe'], { saida: coletor(), erro }), 2);
  assert.match(erro.texto(), /Opção desconhecida/);
  assert.equal(await executarLinhaDeComando(['--saida'], { saida: coletor(), erro: coletor() }), 2);
});

test('as sondas do levantamento tem identificadores unicos e comecam pela referencia de cada API', () => {
  assert.equal(new Set(SONDAS.map((s) => s.id)).size, SONDAS.length);
  assert.equal(SONDAS.find((s) => s.api === 'responses').id, 'R0');
  assert.equal(SONDAS.find((s) => s.api === 'chat').id, 'C0');
  for (const s of SONDAS) assert.ok(['chat', 'responses'].includes(s.api));
});

test('as sondas R21 a R25e levam o nível, as entradas do campo por nível e o mapa de níveis esperados', () => {
  const esperado = {
    R21: ['low', 'minimal,low,medium,high,xhigh', false],
    R22: ['medium', 'minimal,low,medium,high,xhigh', false],
    R23: ['xhigh', 'minimal,low,medium,high,xhigh', false],
    R24: ['xhigh', 'minimal,low,medium,high', false],
    R25a: ['max', '', false],
    R25b: ['max', 'minimal,low,medium,high,xhigh,max', false],
    R25c: ['max', '', true],
    R25d: ['max', 'minimal,low,medium,high,xhigh,max', true],
    R25e: ['max', 'minimal,low,medium,high,xhigh', true],
  };
  const ids = SONDAS.map((s) => s.id);
  assert.deepEqual(ids.slice(ids.indexOf('R20') + 1, ids.indexOf('C0')), Object.keys(esperado));
  for (const [id, [nivel, entradas, comMax]] of Object.entries(esperado)) {
    const item = SONDAS.find((s) => s.id === id);
    const modelo = item.opcoesMotor.modelos?.[0] ?? {};
    assert.equal(item.api, 'responses', id);
    assert.equal(item.opcoesMotor.nivel, nivel, id);
    assert.equal(Object.keys(modelo.samplingParamsByThinkingLevel ?? {}).join(','), entradas, id);
    for (const [chave, valor] of Object.entries(modelo.samplingParamsByThinkingLevel ?? {})) assert.deepEqual(valor, { reasoning: { effort: chave } }, id);
    assert.equal(modelo.thinkingLevelMap?.max, comMax ? 'max' : undefined, id);
    assert.ok(Object.values(item.opcoesMotor.compat).every((valor) => valor === null), id);
  }
});

test('montarLeiaMe lista campos e cabecalhos sem mostrar valor de segredo', () => {
  const pedido = (caminho, corpo, extra = {}) => ({ caminho, corpo, cabecalhos: { host: '127.0.0.1:4321', authorization: '<mascarado>', 'user-agent': 'pi/9.9.9 (teste)', 'content-length': '10', ...extra } });
  const id = '01a297b4-1e38-72b6-b1d0-d1942c971d0e';
  const capturas = {
    chat: { pedidos: [pedido('/chat/completions', { model: 'S5', messages: [1, 2], stream: true }), {}, pedido('/chat/completions', { model: 'S5', messages: [1, 2, 3, 4, 5, 6], stream: true })] },
    responses: { pedidos: [pedido('/v1/responses', { model: 'S5', input: [1, 2], store: false }, { 'session-id': id, 'x-client-request-id': id }), pedido('/v1/responses', {}, { 'session-id': id, 'x-client-request-id': id }), pedido('/v1/responses', { model: 'S5', input: [1, 2, 3], store: false }, { 'session-id': id, 'x-client-request-id': id })] },
  };
  const texto = montarLeiaMe({ capturas, levantamento: null });
  assert.match(texto, /Pi 9\.9\.9/);
  assert.ok(texto.includes('| `messages` | `[1,2]` | `[1,2,3,4,5,6]` |'));
  assert.match(texto, /\| `store` \| `false` \| `false` \|/);
  assert.match(texto, /\| `authorization` \| vai \(segredo, valor não mostrado\) \| vai \(segredo, valor não mostrado\) \|/);
  assert.match(texto, /\| `host` \| `127\.0\.0\.1:<porta>` \|/);
  assert.match(texto, /\| `session-id` \| não vai \| `<id da sessão>` \|/);
  assert.match(texto, /levaram o mesmo identificador nos 3 pedidos/);
  assert.equal(texto.includes(id), false);
  assert.equal(texto.includes('4321'), false);
});

test('capturas guardadas: quatro corpos com os campos esperados, sem caminho de maquina, e o LEIA-ME com o levantamento', () => {
  const ler = (nome) => JSON.parse(fs.readFileSync(path.join(PASTA_CAPTURAS, nome), 'utf8'));
  const chat1 = ler('corpo-chat-1.json');
  const chat3 = ler('corpo-chat-3.json');
  const resp1 = ler('corpo-responses-1.json');
  const resp3 = ler('corpo-responses-3.json');
  assert.deepEqual(Object.keys(chat1), ['model', 'messages', 'stream', 'stream_options', 'max_completion_tokens', 'tools', 'reasoning_effort']);
  assert.deepEqual(Object.keys(chat3), Object.keys(chat1));
  assert.deepEqual(Object.keys(resp1), ['model', 'input', 'stream', 'store', 'max_output_tokens', 'tools', 'reasoning', 'include']);
  assert.deepEqual(Object.keys(resp3), Object.keys(resp1));
  assert.deepEqual(chat1.messages.map((m) => m.role), ['system', 'user']);
  assert.deepEqual(chat3.messages.map((m) => m.role), ['system', 'user', 'assistant', 'tool', 'assistant', 'tool']);
  assert.equal(resp1.input.length, 2);
  assert.equal(resp1.input[0].role, 'system');
  assert.equal(resp1.store, false);
  assert.deepEqual(resp3.input.slice(2).map((i) => i.type), ['message', 'function_call', 'function_call_output', 'message', 'function_call', 'function_call_output']);
  for (const corpo of [chat1, chat3]) assert.deepEqual(corpo.tools.map((t) => t.function.name), ['read', 'write', 'edit', 'ls', 'grep', 'find']);
  for (const corpo of [resp1, resp3]) assert.deepEqual(corpo.tools.map((t) => t.name), ['read', 'write', 'edit', 'ls', 'grep', 'find']);

  const leiaMe = fs.readFileSync(path.join(PASTA_CAPTURAS, 'LEIA-ME.md'), 'utf8');
  for (const id of ['R21', 'R22', 'R23', 'R24', 'R25a', 'R25b', 'R25c', 'R25d', 'R25e']) assert.ok(leiaMe.includes(`| ${id} | `), id);
  for (const trecho of ['/v1/responses', 'Levantamento da variante `responses`', 'promptCacheKeyMode', 'supportsDeveloperRole', 'sessionAffinityFormat', 'x-client-request-id', 'Cabeçalhos enviados']) {
    assert.ok(leiaMe.includes(trecho), trecho);
  }
  for (const nome of fs.readdirSync(PASTA_CAPTURAS)) {
    const texto = fs.readFileSync(path.join(PASTA_CAPTURAS, nome), 'utf8');
    assert.equal(/[A-Za-z]:[\\/]{1,2}Users/i.test(texto), false, `${nome}: caminho de usuário no Windows`);
    assert.equal(/\/(home|Users)\/[A-Za-z0-9._-]+\//.test(texto), false, `${nome}: caminho de usuário`);
    assert.equal(/AppData|\\\\Temp\\\\|\/tmp\//.test(texto), false, `${nome}: pasta temporária`);
    assert.equal(/bea[r]er/i.test(texto), false, `${nome}: cabeçalho de autorização`);
    assert.equal(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(texto), false, `${nome}: identificador de sessão`);
  }
  assert.ok(JSON.stringify(chat1).includes('<pasta>'));
  assert.ok(JSON.stringify(chat1).includes('<pacote-do-pi>'));
});
