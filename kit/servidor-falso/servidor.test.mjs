import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'falso-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

async function juntar(gerador) {
  const itens = [];
  for await (const item of gerador) itens.push(item);
  return itens;
}

const MENSAGENS = [{ role: 'user', content: 'Faça a tarefa.' }];

for (const api of ['chat', 'responses']) {
  for (const fluxo of [false, true]) {
    test(`cadeia conclui uma T1 de 12 passos: ${api}, ${fluxo ? 'com' : 'sem'} fluxo`, async (t) => {
      const servidor = await subir(t, { modelo: 'cadeia' });
      const pasta = pastaTemporaria(t);
      const { prompt, gabarito } = gerarT1({ pasta, semente: 31, passos: 12 });
      const r = await dirigir({ url: servidor.url, api, fluxo, pasta, mensagens: [prompt] });
      assert.deepEqual(r.textos, ['Tarefa concluída.']);
      // 1 leitura do INICIO, 12 leituras, 12 gravações, 1 gravação do FIM, 1 resposta final.
      assert.equal(r.pedidos, 27);
      assert.equal(servidor.pedidos.length, 27);
      const v = verificarT1({ pasta, gabarito });
      assert.equal(v.concluida, true);
      assert.equal(v.certos, 12);
      assert.ok(servidor.pedidos.every((p) => p.metodo === 'POST' && p.temAutorizacao === true));
      assert.ok(servidor.pedidos.every((p) => p.caminho === (api === 'chat' ? '/chat/completions' : '/v1/responses')));
    });
  }
}

test('cadeia conclui com preambulo e raciocinio, nas duas APIs em fluxo', async (t) => {
  for (const [api, raciocinio] of [['chat', 'texto'], ['responses', 'texto'], ['responses', 'cifrado']]) {
    const servidor = await subir(t, { modelo: 'cadeia', preambulo: true, raciocinio, fase: true });
    const pasta = pastaTemporaria(t);
    const { prompt, gabarito } = gerarT1({ pasta, semente: 32, passos: 4 });
    await dirigir({ url: servidor.url, api, fluxo: true, pasta, mensagens: [prompt] });
    assert.equal(verificarT1({ pasta, gabarito }).concluida, true, `${api} ${raciocinio}`);
  }
});

test('rotas: as quatro de modelo respondem, modelos lista, o resto da 404 no formato da OpenAI', async (t) => {
  const servidor = await subir(t, { modelo: 'eco' });
  for (const caminho of ['/chat/completions', '/v1/chat/completions']) {
    const r = await pedirJSON({ url: servidor.url + caminho, corpo: { model: 'S5', messages: MENSAGENS } });
    assert.equal(r.status, 200);
    assert.equal(r.json.object, 'chat.completion');
  }
  for (const caminho of ['/responses', '/v1/responses']) {
    const r = await pedirJSON({ url: servidor.url + caminho, corpo: { model: 'S5', input: 'Oi' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.object, 'response');
  }
  for (const caminho of ['/models', '/v1/models']) {
    const r = await pedirJSON({ url: servidor.url + caminho });
    assert.equal(r.status, 200);
    assert.equal(r.json.object, 'list');
    assert.deepEqual(r.json.data.map((m) => m.id), ['S5', 'S5-br-sp', 'S5-nano']);
  }
  for (const [metodo, caminho] of [['GET', '/'], ['POST', '/v1/completions'], ['GET', '/chat/completions'], ['POST', '/models']]) {
    const r = await pedirJSON({ url: servidor.url + caminho, metodo, corpo: metodo === 'POST' ? {} : undefined });
    assert.equal(r.status, 404, `${metodo} ${caminho}`);
    assert.equal(r.json.error.type, 'invalid_request_error');
    assert.equal(typeof r.json.error.message, 'string');
    assert.equal(r.json.error.code, 'not_found');
  }
});

test('corpo invalido ou sem o campo de entrada da 400', async (t) => {
  const servidor = await subir(t, { modelo: 'eco' });
  const ruim = await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo: '{"model":', cabecalhos: { 'content-type': 'application/json' } });
  assert.equal(ruim.status, 400);
  assert.equal(ruim.json.error.code, 'invalid_json');
  const semMensagens = await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo: { model: 'S5' } });
  assert.equal(semMensagens.status, 400);
  assert.match(semMensagens.json.error.message, /messages/);
  const semInput = await pedirJSON({ url: `${servidor.url}/v1/responses`, corpo: { model: 'S5' } });
  assert.equal(semInput.status, 400);
  assert.match(semInput.json.error.message, /input/);
});

test('pedidos guarda metodo, caminho, corpo e so o booleano da autorizacao', async (t) => {
  const servidor = await subir(t, { modelo: 'eco' });
  const segredo = 'Bearer chave-de-teste-que-nao-pode-aparecer';
  await pedirJSON({ url: `${servidor.url}/chat/completions`, cabecalhos: { authorization: segredo }, corpo: { model: 'S5', messages: MENSAGENS } });
  await pedirJSON({ url: `${servidor.url}/models` });
  assert.deepEqual(servidor.pedidos, [
    { metodo: 'POST', caminho: '/chat/completions', corpo: { model: 'S5', messages: MENSAGENS }, temAutorizacao: true },
    { metodo: 'GET', caminho: '/models', corpo: null, temAutorizacao: false },
  ]);
  assert.ok(!JSON.stringify(servidor.pedidos).includes('chave-de-teste-que-nao-pode-aparecer'));
});

test('Chat sem fluxo: formato da resposta com chamada de ferramenta e uso', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', preambulo: true, raciocinio: 'texto' });
  const corpo = { model: 'S5-nano', messages: MENSAGENS, tools: FERRAMENTAS_CHAT };
  const r = await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo });
  assert.equal(r.cabecalhos['x-request-id'], 'req_falso_0001');
  const j = r.json;
  assert.equal(j.id, 'chatcmpl-falso-0001');
  assert.equal(j.model, 'S5-nano');
  assert.ok(Number.isInteger(j.created));
  assert.equal(j.choices.length, 1);
  const escolha = j.choices[0];
  assert.equal(escolha.index, 0);
  assert.equal(escolha.finish_reason, 'tool_calls');
  assert.equal(escolha.message.role, 'assistant');
  assert.equal(escolha.message.content, 'Vou ler o arquivo INICIO.txt.');
  assert.ok(escolha.message.reasoning_content.length > 0);
  assert.deepEqual(escolha.message.tool_calls, [
    { id: 'call_falso_0001_0', type: 'function', function: { name: 'read', arguments: '{"path":"INICIO.txt"}' } },
  ]);
  const entrada = Math.ceil((JSON.stringify(MENSAGENS).length + JSON.stringify(FERRAMENTAS_CHAT).length) / 4);
  const raciocinio = Math.ceil(escolha.message.reasoning_content.length / 4);
  const saida = Math.ceil('Vou ler o arquivo INICIO.txt.'.length / 4) + Math.ceil('read'.length / 4) + Math.ceil('{"path":"INICIO.txt"}'.length / 4) + raciocinio;
  assert.deepEqual(j.usage, {
    prompt_tokens: entrada,
    completion_tokens: saida,
    total_tokens: entrada + saida,
    prompt_tokens_details: { cached_tokens: 0 },
    completion_tokens_details: { reasoning_tokens: raciocinio },
  });
});

test('Chat sem fluxo: sem preambulo o conteudo e null; resposta so de texto termina em stop', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia' });
  const comChamada = await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo: { model: 'S5', messages: MENSAGENS, tools: FERRAMENTAS_CHAT } });
  assert.equal(comChamada.json.choices[0].message.content, null);
  assert.equal('reasoning_content' in comChamada.json.choices[0].message, false);
  assert.equal(comChamada.json.usage.completion_tokens_details.reasoning_tokens, 0);
  const eco = await subir(t, { modelo: 'eco', texto: 'Olá.' });
  const soTexto = await pedirJSON({ url: `${eco.url}/chat/completions`, corpo: { model: 'S5', messages: MENSAGENS } });
  assert.deepEqual(soTexto.json.choices[0].message, { role: 'assistant', content: 'Olá.' });
  assert.equal(soTexto.json.choices[0].finish_reason, 'stop');
});

test('Chat em fluxo: ordem e formato dos pedacos', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', preambulo: true, raciocinio: 'texto' });
  const corpo = { model: 'S5', messages: MENSAGENS, tools: FERRAMENTAS_CHAT, stream: true, stream_options: { include_usage: true } };
  const r = await pedirFluxo({ url: `${servidor.url}/chat/completions`, corpo });
  assert.equal(r.status, 200);
  assert.match(r.cabecalhos['content-type'], /^text\/event-stream/);
  const itens = await juntar(r.itens);
  assert.equal(itens.at(-1).dados, '[DONE]');
  assert.ok(itens.every((i) => i.evento === null));
  const pedacos = itens.slice(0, -1).map((i) => JSON.parse(i.dados));
  assert.ok(pedacos.every((p) => p.object === 'chat.completion.chunk' && p.id === 'chatcmpl-falso-0001' && p.model === 'S5'));

  // Primeiro delta com role.
  assert.deepEqual(pedacos[0].choices[0].delta, { role: 'assistant', content: '' });
  assert.equal(pedacos[0].choices[0].finish_reason, null);
  assert.equal(pedacos[0].usage, null);

  // Raciocínio antes do texto, texto antes da chamada, tudo em pedaços pequenos.
  const tipos = pedacos.slice(1).map((p) => {
    const d = p.choices[0]?.delta;
    if (!d) return 'uso';
    if (d.reasoning_content) return 'raciocinio';
    if (d.content) return 'texto';
    if (d.tool_calls) return 'chamada';
    return 'fim';
  });
  const compacto = tipos.filter((tipo, i) => tipo !== tipos[i - 1]);
  assert.deepEqual(compacto, ['raciocinio', 'texto', 'chamada', 'fim', 'uso']);
  assert.ok(tipos.filter((x) => x === 'texto').length >= 2);
  assert.ok(pedacos.every((p) => (p.choices[0]?.delta?.content ?? '').length <= 12));

  // Chamada: o primeiro delta traz index, id, type e nome; os seguintes só fragmentos dos argumentos.
  const deltas = pedacos.flatMap((p) => p.choices[0]?.delta?.tool_calls ?? []);
  assert.deepEqual(deltas[0], { index: 0, id: 'call_falso_0001_0', type: 'function', function: { name: 'read', arguments: '' } });
  assert.ok(deltas.length >= 3);
  for (const d of deltas.slice(1)) {
    assert.deepEqual(Object.keys(d), ['index', 'function']);
    assert.deepEqual(Object.keys(d.function), ['arguments']);
  }
  assert.equal(deltas.map((d) => d.function.arguments).join(''), '{"path":"INICIO.txt"}');

  // Último pedaço de escolha com finish_reason e delta vazio; depois o pedaço de uso com choices vazio.
  const fim = pedacos.at(-2);
  assert.deepEqual(fim.choices[0].delta, {});
  assert.equal(fim.choices[0].finish_reason, 'tool_calls');
  assert.equal(pedacos.filter((p) => p.choices[0]?.finish_reason).length, 1);
  const uso = pedacos.at(-1);
  assert.deepEqual(uso.choices, []);
  assert.equal(uso.usage.total_tokens, uso.usage.prompt_tokens + uso.usage.completion_tokens);
  assert.ok(uso.usage.completion_tokens_details.reasoning_tokens > 0);

  const montado = montarChat(itens);
  assert.equal(montado.texto, 'Vou ler o arquivo INICIO.txt.');
  assert.equal(montado.fim, 'tool_calls');
  assert.equal(montado.terminou, true);
});

test('Chat em fluxo sem include_usage nao manda pedaco de uso; so texto termina em stop', async (t) => {
  const servidor = await subir(t, { modelo: 'eco', texto: 'Uma resposta com acentuação e mais de doze letras.' });
  const r = await pedirFluxo({ url: `${servidor.url}/v1/chat/completions`, corpo: { model: 'S5', messages: MENSAGENS, stream: true } });
  const itens = await juntar(r.itens);
  const pedacos = itens.slice(0, -1).map((i) => JSON.parse(i.dados));
  assert.ok(pedacos.every((p) => !('usage' in p) && p.choices.length === 1));
  assert.equal(pedacos.at(-1).choices[0].finish_reason, 'stop');
  assert.equal(montarChat(itens).texto, 'Uma resposta com acentuação e mais de doze letras.');
});

test('Chat em fluxo e sem fluxo dao o mesmo conteudo e o mesmo uso', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', preambulo: true, raciocinio: 'texto' });
  const corpo = { model: 'S5', messages: MENSAGENS, tools: FERRAMENTAS_CHAT };
  const inteiro = (await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo })).json;
  const r = await pedirFluxo({ url: `${servidor.url}/chat/completions`, corpo: { ...corpo, stream: true, stream_options: { include_usage: true } } });
  const montado = montarChat(await juntar(r.itens));
  assert.equal(montado.texto, inteiro.choices[0].message.content);
  assert.equal(montado.raciocinio, inteiro.choices[0].message.reasoning_content);
  assert.equal(montado.chamadas[0].argumentos, inteiro.choices[0].message.tool_calls[0].function.arguments);
  assert.deepEqual(montado.uso, inteiro.usage);
});

test('tokens em cache aparecem a partir do segundo pedido da conversa', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia' });
  const primeiro = (await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo: { model: 'S5', messages: MENSAGENS, tools: FERRAMENTAS_CHAT } })).json;
  const mensagens = [...MENSAGENS, primeiro.choices[0].message, { role: 'tool', tool_call_id: 'call_falso_0001_0', content: 'Erro: arquivo não encontrado' }];
  const segundo = (await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo: { model: 'S5', messages: mensagens, tools: FERRAMENTAS_CHAT } })).json;
  assert.equal(primeiro.usage.prompt_tokens_details.cached_tokens, 0);
  assert.equal(segundo.usage.prompt_tokens_details.cached_tokens, primeiro.usage.prompt_tokens);
  assert.ok(segundo.usage.prompt_tokens > segundo.usage.prompt_tokens_details.cached_tokens);
});

test('Responses sem fluxo: itens de saida, uso e raciocinio em texto ou cifrado', async (t) => {
  const corpo = { model: 'S5', instructions: 'Sistema.', input: 'Faça a tarefa.', tools: FERRAMENTAS_RESPONSES, store: false, reasoning: { effort: 'low' } };
  const texto = await subir(t, { modelo: 'cadeia', preambulo: true, raciocinio: 'texto' });
  const j = (await pedirJSON({ url: `${texto.url}/v1/responses`, corpo })).json;
  assert.equal(j.id, 'resp_falso_0001');
  assert.equal(j.object, 'response');
  assert.equal(j.status, 'completed');
  assert.equal(j.incomplete_details, null);
  assert.equal(j.error, null);
  assert.equal(j.store, false);
  assert.equal(j.instructions, 'Sistema.');
  assert.equal(j.reasoning.effort, 'low');
  assert.deepEqual(j.output.map((i) => i.type), ['reasoning', 'message', 'function_call']);
  const [raciocinio, mensagem, chamada] = j.output;
  assert.deepEqual(Object.keys(raciocinio).sort(), ['content', 'id', 'summary', 'type']);
  assert.equal(raciocinio.content[0].type, 'reasoning_text');
  assert.ok(raciocinio.content[0].text.length > 0);
  assert.deepEqual(raciocinio.summary, []);
  assert.deepEqual(mensagem, {
    id: 'msg_falso_0001', type: 'message', status: 'completed', role: 'assistant',
    content: [{ type: 'output_text', text: 'Vou ler o arquivo INICIO.txt.', annotations: [] }],
  });
  assert.deepEqual(chamada, {
    id: 'fc_falso_0001_0', type: 'function_call', status: 'completed', call_id: 'call_falso_0001_0', name: 'read', arguments: '{"path":"INICIO.txt"}',
  });
  const tokensDeRaciocinio = Math.ceil(raciocinio.content[0].text.length / 4);
  assert.equal(j.usage.output_tokens_details.reasoning_tokens, tokensDeRaciocinio);
  assert.equal(j.usage.input_tokens_details.cached_tokens, 0);
  assert.equal(j.usage.total_tokens, j.usage.input_tokens + j.usage.output_tokens);
  assert.equal(j.usage.input_tokens, Math.ceil((JSON.stringify(corpo.tools).length + JSON.stringify(corpo.instructions).length + JSON.stringify(corpo.input).length) / 4));

  const cifrado = await subir(t, { modelo: 'cadeia', raciocinio: 'cifrado', fase: true, preambulo: true });
  const c = (await pedirJSON({ url: `${cifrado.url}/responses`, corpo })).json;
  assert.deepEqual(c.output[0].content, []);
  assert.match(c.output[0].encrypted_content, /^gAAAAAB/);
  assert.ok(!c.output[0].encrypted_content.includes('INICIO'));
  assert.equal(c.output[1].phase, 'commentary');
  assert.equal(c.usage.output_tokens_details.reasoning_tokens, tokensDeRaciocinio);

  const nenhum = await subir(t, { modelo: 'cadeia' });
  const n = (await pedirJSON({ url: `${nenhum.url}/v1/responses`, corpo })).json;
  assert.deepEqual(n.output.map((i) => i.type), ['function_call']);
  assert.equal(n.usage.output_tokens_details.reasoning_tokens, 0);
});

test('Responses em fluxo: ordem e formato dos eventos', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', preambulo: true, raciocinio: 'cifrado' });
  const corpo = { model: 'S5', input: [{ role: 'user', content: 'Faça a tarefa.' }], tools: FERRAMENTAS_RESPONSES, stream: true, store: false };
  const r = await pedirFluxo({ url: `${servidor.url}/v1/responses`, corpo });
  assert.equal(r.status, 200);
  const itens = await juntar(r.itens);
  const eventos = itens.map((i) => JSON.parse(i.dados));
  // O nome do evento SSE repete o campo type, e a sequência conta de zero.
  itens.forEach((item, i) => {
    assert.equal(item.evento, eventos[i].type);
    assert.equal(eventos[i].sequence_number, i);
  });
  const tipos = eventos.map((e) => e.type);
  const compacto = tipos.filter((tipo, i) => tipo !== tipos[i - 1]);
  assert.deepEqual(compacto, [
    'response.created',
    'response.in_progress',
    'response.output_item.added', 'response.output_item.done',
    'response.output_item.added', 'response.content_part.added', 'response.output_text.delta',
    'response.output_text.done', 'response.content_part.done', 'response.output_item.done',
    'response.output_item.added', 'response.function_call_arguments.delta',
    'response.function_call_arguments.done', 'response.output_item.done',
    'response.completed',
  ]);
  assert.ok(!itens.some((i) => i.dados === '[DONE]'));

  const criado = eventos[0].response;
  assert.deepEqual([criado.id, criado.status, criado.output, criado.usage], ['resp_falso_0001', 'in_progress', [], null]);

  const adicionados = eventos.filter((e) => e.type === 'response.output_item.added');
  assert.deepEqual(adicionados.map((e) => [e.output_index, e.item.type]), [[0, 'reasoning'], [1, 'message'], [2, 'function_call']]);
  assert.match(adicionados[0].item.encrypted_content, /^gAAAAAB/);
  assert.deepEqual([adicionados[1].item.status, adicionados[1].item.content], ['in_progress', []]);
  assert.deepEqual(
    [adicionados[2].item.id, adicionados[2].item.call_id, adicionados[2].item.name, adicionados[2].item.arguments],
    ['fc_falso_0001_0', 'call_falso_0001_0', 'read', ''],
  );

  const deltasDeTexto = eventos.filter((e) => e.type === 'response.output_text.delta');
  assert.ok(deltasDeTexto.length >= 2);
  assert.ok(deltasDeTexto.every((e) => e.item_id === 'msg_falso_0001' && e.output_index === 1 && e.content_index === 0));
  assert.equal(deltasDeTexto.map((e) => e.delta).join(''), 'Vou ler o arquivo INICIO.txt.');
  assert.equal(eventos.find((e) => e.type === 'response.output_text.done').text, 'Vou ler o arquivo INICIO.txt.');

  const deltasDeArgumentos = eventos.filter((e) => e.type === 'response.function_call_arguments.delta');
  assert.ok(deltasDeArgumentos.length >= 2);
  assert.ok(deltasDeArgumentos.every((e) => e.item_id === 'fc_falso_0001_0' && e.output_index === 2));
  assert.equal(deltasDeArgumentos.map((e) => e.delta).join(''), '{"path":"INICIO.txt"}');
  assert.equal(eventos.find((e) => e.type === 'response.function_call_arguments.done').arguments, '{"path":"INICIO.txt"}');

  // O evento final traz o objeto inteiro, com os mesmos itens fechados antes e o uso.
  const montado = montarResponses(itens);
  assert.equal(montado.resposta.status, 'completed');
  assert.deepEqual(montado.resposta.output, montado.itens);
  assert.ok(montado.resposta.usage.output_tokens_details.reasoning_tokens > 0);
  assert.equal(montado.resposta.usage.total_tokens, montado.resposta.usage.input_tokens + montado.resposta.usage.output_tokens);
});

test('Responses em fluxo e sem fluxo dao a mesma saida; raciocinio em texto chega inteiro no output_item.done', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', preambulo: true, raciocinio: 'texto' });
  const corpo = { model: 'S5-nano', input: 'Faça a tarefa.', tools: FERRAMENTAS_RESPONSES };
  const inteiro = (await pedirJSON({ url: `${servidor.url}/v1/responses`, corpo })).json;
  const r = await pedirFluxo({ url: `${servidor.url}/v1/responses`, corpo: { ...corpo, stream: true } });
  const itens = await juntar(r.itens);
  const montado = montarResponses(itens);
  const semNumero = (texto) => texto.replaceAll('_0001', '_N').replaceAll('_0002', '_N');
  assert.equal(semNumero(JSON.stringify(montado.resposta.output)), semNumero(JSON.stringify(inteiro.output)));
  assert.deepEqual(montado.resposta.usage, inteiro.usage);
  const eventos = itens.map((i) => JSON.parse(i.dados));
  assert.ok(!eventos.some((e) => e.type.startsWith('response.reasoning')));
  assert.deepEqual(eventos.find((e) => e.type === 'response.output_item.added').item.content, []);
  assert.equal(eventos.find((e) => e.type === 'response.output_item.done').item.content[0].type, 'reasoning_text');
});

test('atrasoMs segura o primeiro byte e atrasoEntrePedacosMs espaca os pedacos', async (t) => {
  const servidor = await subir(t, { modelo: 'eco', texto: 'a'.repeat(60), atrasoMs: 150, atrasoEntrePedacosMs: 30 });
  const inicio = Date.now();
  const r = await pedirFluxo({ url: `${servidor.url}/chat/completions`, corpo: { model: 'S5', messages: MENSAGENS, stream: true } });
  assert.ok(Date.now() - inicio >= 140);
  const itens = await juntar(r.itens);
  assert.ok(itens.at(-1).tMs - itens[0].tMs >= 30 * 5);
});

test('fixo conta as respostas pelo numero de pedidos atendidos e recomeca', async (t) => {
  const servidor = await subir(t, { modelo: 'fixo', respostas: [{ texto: 'um' }, { texto: '', chamadas: [{ nome: 'ls', argumentos: {} }] }] });
  const pedir = async () => (await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo: { model: 'S5', messages: MENSAGENS } })).json.choices[0];
  const a = await pedir();
  const b = await pedir();
  const c = await pedir();
  assert.deepEqual([a.message.content, a.finish_reason], ['um', 'stop']);
  assert.deepEqual([b.message.content, b.finish_reason, b.message.tool_calls[0].function.name], [null, 'tool_calls', 'ls']);
  assert.equal(c.message.content, 'um');
});

test('servidor escuta so em 127.0.0.1 e fechar encerra', async () => {
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'eco' } });
  assert.match(servidor.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(servidor.url, `http://127.0.0.1:${servidor.porta}`);
  await servidor.fechar();
  await assert.rejects(pedirJSON({ url: `${servidor.url}/models`, prazoMs: 2000 }));
});

test('iniciarServidorFalso recusa roteiro invalido', async () => {
  await assert.rejects(iniciarServidorFalso({ roteiro: { modelo: 'inexistente' } }), /modelo desconhecido/);
});

const SCRIPT = fileURLToPath(new URL('./servidor.mjs', import.meta.url));

function rodar(argumentos) {
  return new Promise((resolver) => {
    const processo = spawn(process.execPath, [SCRIPT, ...argumentos], { stdio: ['ignore', 'pipe', 'pipe'] });
    let saida = '';
    let erro = '';
    processo.stdout.on('data', (d) => (saida += d));
    processo.stderr.on('data', (d) => (erro += d));
    processo.on('close', (codigo) => resolver({ codigo, saida, erro }));
  });
}

test('linha de comando: --ajuda sai com zero e opcao errada sai com erro', async () => {
  const ajuda = await rodar(['--ajuda']);
  assert.equal(ajuda.codigo, 0);
  assert.match(ajuda.saida, /--roteiro/);
  const errada = await rodar(['--nao-existe']);
  assert.notEqual(errada.codigo, 0);
  assert.match(errada.erro, /Opção desconhecida/);
  const semArquivo = await rodar(['--roteiro', path.join(os.tmpdir(), 'roteiro-que-nao-existe.json')]);
  assert.notEqual(semArquivo.codigo, 0);
  assert.match(semArquivo.erro, /roteiro/);
});

test('linha de comando: primeira linha traz porta e url, e o servidor responde com o roteiro dado', async (t) => {
  const roteiro = fileURLToPath(new URL('./roteiros/eco.json', import.meta.url));
  const processo = spawn(process.execPath, [SCRIPT, '--porta', '0', '--roteiro', roteiro], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => processo.kill());
  const linha = await new Promise((resolver, rejeitar) => {
    let saida = '';
    processo.stdout.on('data', (d) => {
      saida += d;
      if (saida.includes('\n')) resolver(saida.split('\n')[0]);
    });
    processo.on('close', () => rejeitar(new Error('o servidor saiu antes de imprimir a porta')));
  });
  const { porta, url } = JSON.parse(linha);
  assert.ok(Number.isInteger(porta) && porta > 0);
  assert.equal(url, `http://127.0.0.1:${porta}`);
  const r = await pedirJSON({ url: `${url}/chat/completions`, corpo: { model: 'S5', messages: MENSAGENS } });
  assert.equal(r.json.choices[0].message.content, 'Resposta de teste do servidor falso.');
});
