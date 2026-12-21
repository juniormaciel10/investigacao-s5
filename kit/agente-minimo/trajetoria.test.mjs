import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  paraChat, paraResponses, lerTrajetoria, normalizarFerramentas, ferramentasParaChat,
  ferramentasParaResponses, motivoDePrefixoInvalido, TIPOS,
} from './trajetoria.mjs';

const FERRAMENTAS = [{ nome: 'read', descricao: 'Lê.', parametros: { type: 'object', properties: { path: { type: 'string' } } } }];

// Uma conversa gravada pela Chat: duas respostas com chamada, uma parada e um empurrão.
const DA_CHAT = [
  { tipo: 'sistema', texto: 'Sistema.' },
  { tipo: 'ferramentas', lista: FERRAMENTAS },
  { tipo: 'usuario', texto: 'Comece.' },
  { tipo: 'raciocinio', api: 'chat', bruto: { campo: 'reasoning_content', valor: 'Penso em ler.' } },
  { tipo: 'mensagem', texto: 'Vou ler.', fase: null, bruto: null },
  { tipo: 'chamada', id: 'c1', nome: 'read', argumentos: '{"path":"a.txt"}' },
  { tipo: 'fim_de_resposta', api: 'chat', modelo: 'S5', finishReason: 'tool_calls', uso: null, idResposta: 'r1', duracaoMs: 1 },
  { tipo: 'resultado', id: 'c1', texto: 'conteúdo de a', erro: false },
  { tipo: 'chamada', id: 'c2', nome: 'read', argumentos: '{"path":"b.txt"}' },
  { tipo: 'fim_de_resposta', api: 'chat', modelo: 'S5', finishReason: 'tool_calls', uso: null, idResposta: 'r2', duracaoMs: 1 },
  { tipo: 'resultado', id: 'c2', texto: 'Erro: arquivo não encontrado: b.txt', erro: true },
  { tipo: 'mensagem', texto: 'Vou abrir o próximo:', fase: null, bruto: null },
  { tipo: 'fim_de_resposta', api: 'chat', modelo: 'S5', finishReason: 'stop', uso: null, idResposta: 'r3', duracaoMs: 1 },
  { tipo: 'usuario', texto: 'Continue.' },
];

const RACIOCINIO_CIFRADO = { id: 'rs_1', type: 'reasoning', summary: [], content: [], encrypted_content: 'gAAAA-cifra' };
const MENSAGEM = { id: 'msg_1', type: 'message', status: 'completed', role: 'assistant', phase: 'commentary', content: [{ type: 'output_text', text: 'Vou ler.', annotations: [] }] };
const CHAMADA = { id: 'fc_1', type: 'function_call', status: 'completed', call_id: 'c1', name: 'read', arguments: '{"path":"a.txt"}' };

// A mesma conversa, até o primeiro resultado, gravada pela Responses.
const DA_RESPONSES = [
  { tipo: 'sistema', texto: 'Sistema.' },
  { tipo: 'ferramentas', lista: FERRAMENTAS },
  { tipo: 'usuario', texto: 'Comece.' },
  { tipo: 'raciocinio', api: 'responses', bruto: RACIOCINIO_CIFRADO },
  { tipo: 'mensagem', texto: 'Vou ler.', fase: 'commentary', bruto: MENSAGEM },
  { tipo: 'chamada', id: 'c1', nome: 'read', argumentos: '{"path":"a.txt"}', bruto: CHAMADA },
  { tipo: 'fim_de_resposta', api: 'responses', modelo: 'S5', finishReason: 'tool_calls', uso: null, idResposta: 'resp_1', duracaoMs: 1 },
  { tipo: 'resultado', id: 'c1', texto: 'conteúdo de a', erro: false },
];

test('paraChat: monta as mensagens de uma trajetória da Chat, devolvendo o raciocínio', () => {
  const corpo = paraChat(DA_CHAT, { raciocinio: 'devolver', modelo: 'S5', esforco: 'high', fluxo: true });
  assert.deepEqual(corpo, {
    model: 'S5',
    messages: [
      { role: 'system', content: 'Sistema.' },
      { role: 'user', content: 'Comece.' },
      {
        role: 'assistant', content: 'Vou ler.', reasoning_content: 'Penso em ler.',
        tool_calls: [{ id: 'c1', type: 'function', function: { name: 'read', arguments: '{"path":"a.txt"}' } }],
      },
      { role: 'tool', tool_call_id: 'c1', content: 'conteúdo de a' },
      { role: 'assistant', content: null, tool_calls: [{ id: 'c2', type: 'function', function: { name: 'read', arguments: '{"path":"b.txt"}' } }] },
      { role: 'tool', tool_call_id: 'c2', content: 'Erro: arquivo não encontrado: b.txt' },
      { role: 'assistant', content: 'Vou abrir o próximo:' },
      { role: 'user', content: 'Continue.' },
    ],
    tools: [{ type: 'function', function: { name: 'read', description: 'Lê.', parameters: FERRAMENTAS[0].parametros } }],
    stream: true,
    stream_options: { include_usage: true },
    reasoning_effort: 'high',
  });
});

test('paraChat: com "omitir" o campo de raciocínio não volta; o campo "reasoning" volta com o próprio nome', () => {
  const omitido = paraChat(DA_CHAT, { raciocinio: 'omitir' });
  assert.equal(Object.hasOwn(omitido.messages[2], 'reasoning_content'), false);
  assert.deepEqual(Object.keys(omitido), ['messages', 'tools']);
  const outroCampo = DA_CHAT.map((i) => (i.tipo === 'raciocinio' ? { ...i, bruto: { campo: 'reasoning', valor: 'Penso.' } } : i));
  const corpo = paraChat(outroCampo, { raciocinio: 'devolver' });
  assert.equal(corpo.messages[2].reasoning, 'Penso.');
  assert.equal(Object.hasOwn(corpo.messages[2], 'reasoning_content'), false);
});

test('paraChat: prefixo que acaba num resultado serve de ponto de reenvio', () => {
  const prefixo = DA_CHAT.slice(0, 8);
  const corpo = paraChat(prefixo, { raciocinio: 'omitir', modelo: 'S5-nano', maxSaida: 100, extras: { seed: 3 } });
  assert.deepEqual(corpo.messages.map((m) => m.role), ['system', 'user', 'assistant', 'tool']);
  assert.equal(corpo.max_completion_tokens, 100);
  assert.equal(corpo.seed, 3);
  assert.equal(corpo.stream, undefined);
});

test('paraChat: trajetória da Responses vira mensagens; raciocínio cifrado fica de fora e raciocínio em texto volta', () => {
  const corpo = paraChat(DA_RESPONSES, { raciocinio: 'devolver' });
  assert.deepEqual(corpo.messages.slice(2), [
    { role: 'assistant', content: 'Vou ler.', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'read', arguments: '{"path":"a.txt"}' } }] },
    { role: 'tool', tool_call_id: 'c1', content: 'conteúdo de a' },
  ]);
  const emTexto = DA_RESPONSES.map((i) =>
    i.tipo === 'raciocinio' ? { ...i, bruto: { id: 'rs_1', type: 'reasoning', summary: [], content: [{ type: 'reasoning_text', text: 'Penso em ler.' }] } } : i);
  assert.equal(paraChat(emTexto, { raciocinio: 'devolver' }).messages[2].reasoning_content, 'Penso em ler.');
  assert.equal(Object.hasOwn(paraChat(emTexto, { raciocinio: 'omitir' }).messages[2], 'reasoning_content'), false);
});

test('paraResponses: devolve os itens como vieram, com instructions, store false e include', () => {
  const corpo = paraResponses(DA_RESPONSES, { raciocinio: 'devolver', modelo: 'S5', esforco: 'medium', contextoRaciocinio: 'all_turns', fluxo: false, maxSaida: 500 });
  assert.deepEqual(corpo, {
    model: 'S5',
    instructions: 'Sistema.',
    input: [
      { role: 'user', content: 'Comece.' },
      RACIOCINIO_CIFRADO,
      MENSAGEM,
      CHAMADA,
      { type: 'function_call_output', call_id: 'c1', output: 'conteúdo de a' },
    ],
    tools: [{ type: 'function', name: 'read', description: 'Lê.', parameters: FERRAMENTAS[0].parametros }],
    store: false,
    include: ['reasoning.encrypted_content'],
    reasoning: { effort: 'medium', context: 'all_turns' },
    stream: false,
    max_output_tokens: 500,
  });
});

test('paraResponses: com "omitir" só os itens reasoning ficam de fora', () => {
  const corpo = paraResponses(DA_RESPONSES, { raciocinio: 'omitir' });
  assert.deepEqual(corpo.input.map((i) => i.type ?? i.role), ['user', 'message', 'function_call', 'function_call_output']);
  assert.equal(corpo.reasoning, undefined);
  assert.equal(corpo.store, false);
});

test('paraResponses: trajetória da Chat vira itens; o raciocínio em texto volta como item reasoning', () => {
  const corpo = paraResponses(DA_CHAT, { raciocinio: 'devolver' });
  assert.deepEqual(corpo.input, [
    { role: 'user', content: 'Comece.' },
    { type: 'reasoning', summary: [], content: [{ type: 'reasoning_text', text: 'Penso em ler.' }] },
    { role: 'assistant', content: 'Vou ler.' },
    { type: 'function_call', call_id: 'c1', name: 'read', arguments: '{"path":"a.txt"}' },
    { type: 'function_call_output', call_id: 'c1', output: 'conteúdo de a' },
    { type: 'function_call', call_id: 'c2', name: 'read', arguments: '{"path":"b.txt"}' },
    { type: 'function_call_output', call_id: 'c2', output: 'Erro: arquivo não encontrado: b.txt' },
    { role: 'assistant', content: 'Vou abrir o próximo:' },
    { role: 'user', content: 'Continue.' },
  ]);
  assert.equal(paraResponses(DA_CHAT, { raciocinio: 'omitir' }).input.some((i) => i.type === 'reasoning'), false);
});

test('chamada cortada fica fora dos dois corpos; resposta vazia entra na Chat como mensagem vazia; resposta com erro não entra', () => {
  const itens = [
    { tipo: 'usuario', texto: 'Comece.' },
    { tipo: 'chamada', id: 'c9', nome: 'write', argumentos: '{"path":"sa', cortada: true },
    { tipo: 'fim_de_resposta', api: 'chat', finishReason: 'length' },
    { tipo: 'usuario', texto: 'Continue.' },
    { tipo: 'fim_de_resposta', api: 'chat', finishReason: 'stop' },
    { tipo: 'usuario', texto: 'Continue.' },
    { tipo: 'fim_de_resposta', api: 'chat', finishReason: null, erro: 'http-500: x' },
    { tipo: 'usuario', texto: 'De novo.' },
  ];
  assert.deepEqual(paraChat(itens).messages, [
    { role: 'user', content: 'Comece.' },
    { role: 'assistant', content: '' },
    { role: 'user', content: 'Continue.' },
    { role: 'assistant', content: '' },
    { role: 'user', content: 'Continue.' },
    { role: 'user', content: 'De novo.' },
  ]);
  assert.deepEqual(paraResponses(itens).input.map((i) => i.role), ['user', 'user', 'user', 'user']);
});

test('ferramentas: a opção ganha das da trajetória; sem nenhuma, o corpo não leva tools', () => {
  const outras = [{ type: 'function', function: { name: 'ls', description: 'Lista.', parameters: { type: 'object', properties: {} } } }];
  assert.deepEqual(paraChat(DA_CHAT, { ferramentas: outras }).tools.map((f) => f.function.name), ['ls']);
  assert.deepEqual(paraResponses(DA_CHAT, { ferramentas: outras }).tools.map((f) => f.name), ['ls']);
  const semLista = DA_CHAT.filter((i) => i.tipo !== 'ferramentas');
  assert.equal(paraChat(semLista).tools, undefined);
  assert.equal(paraResponses(semLista).tools, undefined);
});

test('normalizarFerramentas aceita os três formatos e os conversores devolvem o formato de cada API', () => {
  const p = { type: 'object', properties: {} };
  const lista = [
    { nome: 'a', descricao: 'A.', parametros: p },
    { type: 'function', function: { name: 'b', description: 'B.', parameters: p } },
    { type: 'function', name: 'c', description: 'C.', parameters: p },
  ];
  assert.deepEqual(normalizarFerramentas(lista), [
    { nome: 'a', descricao: 'A.', parametros: p }, { nome: 'b', descricao: 'B.', parametros: p }, { nome: 'c', descricao: 'C.', parametros: p },
  ]);
  assert.deepEqual(ferramentasParaChat(lista).map((f) => f.function.name), ['a', 'b', 'c']);
  assert.deepEqual(ferramentasParaResponses(lista).map((f) => f.name), ['a', 'b', 'c']);
  assert.throws(() => normalizarFerramentas([{ type: 'function' }]), /sem nome/);
  assert.throws(() => normalizarFerramentas('x'), TypeError);
});

test('modo de raciocínio desconhecido lança erro', () => {
  assert.throws(() => paraChat([], { raciocinio: 'x' }), RangeError);
  assert.throws(() => paraResponses([], { raciocinio: 'x' }), RangeError);
});

test('motivoDePrefixoInvalido: aceita resultado e usuário no fim; recusa o resto e chamada sem resultado', () => {
  assert.equal(motivoDePrefixoInvalido(DA_CHAT.slice(0, 8)), null);
  assert.equal(motivoDePrefixoInvalido(DA_CHAT), null);
  assert.equal(motivoDePrefixoInvalido(DA_CHAT.slice(0, 3)), null);
  assert.match(motivoDePrefixoInvalido(DA_CHAT.slice(0, 7)), /fim_de_resposta/);
  assert.match(motivoDePrefixoInvalido([]), /vazio/);
  const duas = [
    { tipo: 'usuario', texto: 'x' },
    { tipo: 'chamada', id: 'a', nome: 'read', argumentos: '{}' },
    { tipo: 'chamada', id: 'b', nome: 'read', argumentos: '{}' },
    { tipo: 'fim_de_resposta' },
    { tipo: 'resultado', id: 'a', texto: 'x', erro: false },
  ];
  assert.match(motivoDePrefixoInvalido(duas), /1 chamada\(s\) sem resultado/);
});

test('lerTrajetoria lê o arquivo linha a linha e aponta a linha que não é JSON', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-trajetoria-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const arquivo = path.join(pasta, 'trajetoria.jsonl');
  fs.writeFileSync(arquivo, DA_CHAT.map((i) => JSON.stringify(i)).join('\n') + '\n\n');
  assert.deepEqual(lerTrajetoria(arquivo), DA_CHAT);
  for (const item of DA_CHAT) assert.ok(TIPOS.includes(item.tipo));
  fs.writeFileSync(arquivo, '{"tipo":"usuario","texto":"x"}\nisto não é json\n');
  assert.throws(() => lerTrajetoria(arquivo), /linha 2/);
});
