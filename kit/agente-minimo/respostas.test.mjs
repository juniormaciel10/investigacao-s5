import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chaveParaBase, urlDaApi, usoDaChat, usoDaResponses, lerRespostaChat, lerFluxoChat,
  lerObjetoResponses, lerFluxoResponses, pedirUmaVez, ErroDePedido,
} from './respostas.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';

async function* fluxo(objetos) {
  for (const o of objetos) yield typeof o === 'string' ? { evento: null, dados: o } : { evento: o.type ?? null, dados: JSON.stringify(o) };
}

const pedaco = (delta, fim = null, extra = {}) => ({ id: 'chatcmpl-1', model: 'S5', choices: [{ index: 0, delta, finish_reason: fim }], ...extra });

test('chaveParaBase: usa a variável de ambiente; sem ela, só endereço local recebe a chave de teste', () => {
  const antes = process.env.MARITACA_API_KEY;
  try {
    process.env.MARITACA_API_KEY = 'chave-de-teste-abc';
    assert.equal(chaveParaBase('https://exemplo.invalid/api'), 'chave-de-teste-abc');
    assert.equal(chaveParaBase('http://127.0.0.1:8787'), 'chave-de-teste-abc');
    delete process.env.MARITACA_API_KEY;
    assert.equal(chaveParaBase('http://127.0.0.1:8787'), 'chave-de-teste-local');
    assert.equal(chaveParaBase('http://localhost:8787/api'), 'chave-de-teste-local');
    assert.throws(() => chaveParaBase('https://exemplo.invalid/api'), /MARITACA_API_KEY/);
    assert.throws(() => chaveParaBase('http://exemplo.invalid/api'), /https/);
    assert.throws(() => chaveParaBase('ftp://127.0.0.1'), /https/);
    assert.throws(() => chaveParaBase('nada'), /URL válida/);
  } finally {
    if (antes === undefined) delete process.env.MARITACA_API_KEY;
    else process.env.MARITACA_API_KEY = antes;
  }
});

test('urlDaApi monta /chat/completions e /v1/responses a partir da base', () => {
  assert.equal(urlDaApi('https://exemplo.invalid/api', 'chat'), 'https://exemplo.invalid/api/chat/completions');
  assert.equal(urlDaApi('https://exemplo.invalid/api/', 'responses'), 'https://exemplo.invalid/api/v1/responses');
  assert.throws(() => urlDaApi('https://exemplo.invalid', 'x'), RangeError);
});

test('uso: a entrada sai sem a parte em cache, nas duas APIs', () => {
  assert.deepEqual(
    usoDaChat({ prompt_tokens: 100, completion_tokens: 40, prompt_tokens_details: { cached_tokens: 60 }, completion_tokens_details: { reasoning_tokens: 30 } }),
    { entrada: 40, cache: 60, saida: 40, raciocinio: 30 },
  );
  assert.deepEqual(usoDaChat({ prompt_tokens: 10, completion_tokens: 2 }), { entrada: 10, cache: 0, saida: 2, raciocinio: 0 });
  assert.deepEqual(
    usoDaResponses({ input_tokens: 100, output_tokens: 40, input_tokens_details: { cached_tokens: 60 }, output_tokens_details: { reasoning_tokens: 30 } }),
    { entrada: 40, cache: 60, saida: 40, raciocinio: 30 },
  );
  assert.equal(usoDaChat(null), null);
  assert.equal(usoDaResponses(undefined), null);
});

test('lerRespostaChat: texto, chamadas, raciocínio nos dois nomes de campo e conteúdo em partes', () => {
  const r = lerRespostaChat({
    id: 'chatcmpl-9', model: 'S5-nano',
    choices: [{ finish_reason: 'tool_calls', message: {
      role: 'assistant', content: 'Vou ler.', reasoning_content: 'Penso.',
      tool_calls: [{ id: 'c1', type: 'function', function: { name: 'read', arguments: '{"path":"a"}' } }],
    } }],
    usage: { prompt_tokens: 5, completion_tokens: 7 },
  });
  assert.deepEqual(r, {
    api: 'chat',
    itens: [
      { tipo: 'raciocinio', api: 'chat', bruto: { campo: 'reasoning_content', valor: 'Penso.' } },
      { tipo: 'mensagem', texto: 'Vou ler.', fase: null, bruto: null },
      { tipo: 'chamada', id: 'c1', nome: 'read', argumentos: '{"path":"a"}' },
    ],
    texto: 'Vou ler.',
    chamadas: [{ id: 'c1', nome: 'read', argumentos: '{"path":"a"}' }],
    finishReason: 'tool_calls', finishReasonBruto: 'tool_calls',
    uso: { entrada: 5, cache: 0, saida: 7, raciocinio: 0 },
    idResposta: 'chatcmpl-9', modelo: 'S5-nano',
  });
  const outro = lerRespostaChat({ choices: [{ finish_reason: 'stop', message: { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }], reasoning: 'R.' } }] });
  assert.equal(outro.texto, 'ab');
  assert.deepEqual(outro.itens[0].bruto, { campo: 'reasoning', valor: 'R.' });
  assert.equal(outro.uso, null);
  const nulo = lerRespostaChat({ choices: [{ finish_reason: 'stop', message: { content: null } }] });
  assert.equal(nulo.texto, '');
  assert.deepEqual(nulo.itens, []);
});

test('lerRespostaChat: sem finish_reason ou sem mensagem lança erro', () => {
  assert.throws(() => lerRespostaChat({ choices: [{ finish_reason: null, message: { content: 'x' } }] }), (e) => e instanceof ErroDePedido && e.tipo === 'fluxo-incompleto' && e.repetivel);
  assert.throws(() => lerRespostaChat({ choices: [] }), (e) => e.tipo === 'api');
});

test('lerFluxoChat: junta texto, raciocínio, duas chamadas em deltas e o uso do último pedaço', async () => {
  const r = await lerFluxoChat(fluxo([
    pedaco({ role: 'assistant', content: '' }),
    pedaco({ reasoning_content: 'Pen' }),
    pedaco({ reasoning_content: 'so.' }),
    pedaco({ content: 'Vou ' }),
    pedaco({ content: 'ler.' }),
    pedaco({ tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name: 'read', arguments: '' } }] }),
    pedaco({ tool_calls: [{ index: 0, function: { arguments: '{"path":' } }] }),
    pedaco({ tool_calls: [{ index: 1, id: 'c2', type: 'function', function: { name: 'ls', arguments: '{}' } }] }),
    pedaco({ tool_calls: [{ index: 0, function: { arguments: '"a"}' } }] }),
    pedaco({}, 'tool_calls'),
    { id: 'chatcmpl-1', model: 'S5', choices: [], usage: { prompt_tokens: 9, completion_tokens: 4, prompt_tokens_details: { cached_tokens: 3 } } },
    '[DONE]',
  ]));
  assert.equal(r.texto, 'Vou ler.');
  assert.deepEqual(r.chamadas, [{ id: 'c1', nome: 'read', argumentos: '{"path":"a"}' }, { id: 'c2', nome: 'ls', argumentos: '{}' }]);
  assert.deepEqual(r.itens.map((i) => i.tipo), ['raciocinio', 'mensagem', 'chamada', 'chamada']);
  assert.deepEqual(r.itens[0].bruto, { campo: 'reasoning_content', valor: 'Penso.' });
  assert.equal(r.finishReason, 'tool_calls');
  assert.deepEqual(r.uso, { entrada: 6, cache: 3, saida: 4, raciocinio: 0 });
  assert.equal(r.idResposta, 'chatcmpl-1');
});

test('lerFluxoChat: comentários e linhas que não são JSON são ignorados; stop com chamada fica como veio', async () => {
  async function* comRuido() {
    yield { comentario: ' ping' };
    yield { evento: null, dados: 'isto não é json' };
    yield* fluxo([
      pedaco({ tool_calls: [{ index: 0, id: 'c1', function: { name: 'read', arguments: '{}' } }] }),
      pedaco({}, 'stop'),
      '[DONE]',
    ]);
  }
  const r = await lerFluxoChat(comRuido());
  assert.equal(r.finishReason, 'stop');
  assert.equal(r.chamadas.length, 1);
});

test('lerFluxoChat: fluxo sem finish_reason e erro dentro do fluxo lançam erro que pode ser repetido', async () => {
  await assert.rejects(lerFluxoChat(fluxo([pedaco({ content: 'x' }), '[DONE]'])), (e) => e.tipo === 'fluxo-incompleto' && e.repetivel);
  await assert.rejects(lerFluxoChat(fluxo([pedaco({ content: 'x' })])), (e) => e.tipo === 'fluxo-incompleto');
  await assert.rejects(lerFluxoChat(fluxo([{ error: { message: 'sobrecarga' } }])), (e) => e.tipo === 'api' && /sobrecarga/.test(e.message));
});

const SAIDA = [
  { id: 'rs_1', type: 'reasoning', summary: [], content: [], encrypted_content: 'gAAA' },
  { id: 'msg_1', type: 'message', role: 'assistant', phase: 'commentary', content: [{ type: 'output_text', text: 'Vou ler.' }] },
  { id: 'fc_1', type: 'function_call', status: 'completed', call_id: 'c1', name: 'read', arguments: '{"path":"a"}' },
];
const USO = { input_tokens: 20, output_tokens: 8, input_tokens_details: { cached_tokens: 5 }, output_tokens_details: { reasoning_tokens: 6 } };

test('lerObjetoResponses: itens como vieram, fase da mensagem e finish_reason derivado do status', () => {
  const r = lerObjetoResponses({ id: 'resp_1', model: 'S5', status: 'completed', output: SAIDA, usage: USO });
  assert.deepEqual(r.itens, [
    { tipo: 'raciocinio', api: 'responses', bruto: SAIDA[0] },
    { tipo: 'mensagem', texto: 'Vou ler.', fase: 'commentary', bruto: SAIDA[1] },
    { tipo: 'chamada', id: 'c1', nome: 'read', argumentos: '{"path":"a"}', bruto: SAIDA[2] },
  ]);
  assert.equal(r.finishReason, 'tool_calls');
  assert.equal(r.finishReasonBruto, 'completed');
  assert.deepEqual(r.uso, { entrada: 15, cache: 5, saida: 8, raciocinio: 6 });
  assert.equal(r.idResposta, 'resp_1');

  const soTexto = lerObjetoResponses({ status: 'completed', output: [SAIDA[1], { type: 'web_search_call', id: 'ws_1' }] });
  assert.equal(soTexto.finishReason, 'stop');
  assert.deepEqual(soTexto.itens[1], { tipo: 'outro', api: 'responses', bruto: { type: 'web_search_call', id: 'ws_1' } });
  assert.equal(soTexto.itens[0].fase, 'commentary');

  const vazia = lerObjetoResponses({ status: 'completed', output: [] });
  assert.equal(vazia.texto, '');
  assert.equal(vazia.finishReason, 'stop');
});

test('lerObjetoResponses: incomplete vira length; failed e in_progress lançam erro', () => {
  const cortada = lerObjetoResponses({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [SAIDA[2]] });
  assert.equal(cortada.finishReason, 'length');
  assert.equal(cortada.finishReasonBruto, 'incomplete:max_output_tokens');
  const filtro = lerObjetoResponses({ status: 'incomplete', incomplete_details: { reason: 'content_filter' }, output: [] });
  assert.equal(filtro.finishReason, 'content_filter');
  assert.throws(() => lerObjetoResponses({ status: 'failed', error: { message: 'quebrou' } }), (e) => e.tipo === 'api' && /quebrou/.test(e.message));
  assert.throws(() => lerObjetoResponses({ status: 'in_progress', output: [] }), (e) => e.tipo === 'fluxo-incompleto');
  assert.throws(() => lerObjetoResponses(null), (e) => e.tipo === 'api');
});

test('lerFluxoResponses: usa o objeto do evento final; sem saída nele, vale o que fechou no fluxo', async () => {
  const completo = await lerFluxoResponses(fluxo([
    { type: 'response.created', response: { status: 'in_progress' } },
    { type: 'response.output_item.done', item: SAIDA[0] },
    { type: 'response.output_item.done', item: SAIDA[1] },
    { type: 'response.output_item.done', item: SAIDA[2] },
    { type: 'response.completed', response: { id: 'resp_1', status: 'completed', output: SAIDA, usage: USO } },
  ]));
  assert.equal(completo.itens.length, 3);
  assert.equal(completo.finishReason, 'tool_calls');

  const semSaida = await lerFluxoResponses(fluxo([
    { type: 'response.output_item.done', item: SAIDA[1] },
    { type: 'response.completed', response: { id: 'resp_2', status: 'completed', output: [] } },
  ]));
  assert.equal(semSaida.texto, 'Vou ler.');
});

test('lerFluxoResponses: sem evento final, com response.failed ou com evento error, lança erro', async () => {
  await assert.rejects(lerFluxoResponses(fluxo([{ type: 'response.output_item.done', item: SAIDA[1] }])), (e) => e.tipo === 'fluxo-incompleto' && e.repetivel);
  await assert.rejects(lerFluxoResponses(fluxo([{ type: 'response.failed', response: { status: 'failed', error: { message: 'x' } } }])), (e) => e.tipo === 'api');
  await assert.rejects(lerFluxoResponses(fluxo([{ type: 'error', message: 'limite' }])), (e) => e.tipo === 'api' && /limite/.test(e.message));
});

test('pedirUmaVez: resposta boa, erro HTTP com Retry-After e falha de rede, sem a chave na mensagem', async (t) => {
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'eco', desvios: [{ noPedido: 2, fazer: 'http-429' }, { noPedido: 3, fazer: 'http-422' }] } });
  t.after(() => servidor.fechar());
  const comuns = { baseUrl: servidor.url, chave: 'chave-de-teste-xyz', prazoMs: 5000 };
  const boa = await pedirUmaVez({ ...comuns, api: 'chat', corpo: { model: 'S5', stream: true, messages: [{ role: 'user', content: 'Oi' }] } });
  assert.equal(boa.status, 200);
  assert.equal(boa.idPedido, 'req_falso_0001');
  assert.equal(boa.resposta.texto, 'Resposta de teste do servidor falso.');
  assert.ok(boa.duracaoMs >= 0);

  await assert.rejects(
    pedirUmaVez({ ...comuns, api: 'chat', corpo: { model: 'S5', messages: [{ role: 'user', content: 'Oi' }] } }),
    (e) => e instanceof ErroDePedido && e.tipo === 'http' && e.status === 429 && e.repetivel && e.esperaMs === 1000 && e.idPedido === 'req_falso_0002' && /^http-429: Limite de pedidos/.test(e.message),
  );
  await assert.rejects(
    pedirUmaVez({ ...comuns, api: 'responses', corpo: { model: 'S5', stream: true, input: 'Oi' } }),
    (e) => e.tipo === 'http' && e.status === 422 && !e.repetivel && /extra_forbidden/.test(e.message),
  );
  const semFluxo = await pedirUmaVez({ ...comuns, api: 'responses', corpo: { model: 'S5', input: 'Oi' } });
  assert.equal(semFluxo.resposta.finishReason, 'stop');

  await servidor.fechar();
  await assert.rejects(
    pedirUmaVez({ ...comuns, api: 'chat', corpo: { model: 'S5', messages: [] } }),
    (e) => e.tipo === 'rede' && e.repetivel && !e.message.includes('chave-de-teste') && typeof e.duracaoMs === 'number',
  );
});
