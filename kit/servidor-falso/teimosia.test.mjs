import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarT1, verificarT1 } from '../tarefas/t1.mjs';
import { pedirJSON } from '../comum/http.mjs';
import { iniciarServidorFalso, prepararRoteiro } from './servidor.mjs';
import { lerHistorico } from './historico.mjs';
import { TEXTOS_DE_DESVIO, pedidoObrigaChamada, ultimasRespostasForamParadas, teimar } from './modelo.mjs';
import { dirigir, FERRAMENTAS_CHAT, FERRAMENTAS_RESPONSES } from './cliente-de-teste.mjs';

const CONTINUAR = 'Continue de onde parou até concluir a tarefa.';
const ANUNCIO = TEXTOS_DE_DESVIO['anunciar-e-parar'];
const cabecalhos = { authorization: 'Bearer chave-de-teste' };

async function subir(t, roteiro) {
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(() => servidor.fechar());
  return servidor;
}

function tarefa(t, passos, semente = 71) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'teimosia-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return { pasta, ...gerarT1({ pasta, semente, passos }) };
}

const usuario = (texto) => ({ role: 'user', content: texto });
const parada = (texto = ANUNCIO) => ({ role: 'assistant', content: texto });
const chamada = (id, caminho) => ({ role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name: 'read', arguments: JSON.stringify({ path: caminho }) } }] });
const resultado = (id, texto) => ({ role: 'tool', tool_call_id: id, content: texto });
const pedir = (servidor, corpo) => pedirJSON({ url: `${servidor.url}/chat/completions`, cabecalhos, corpo: { model: 'S5', tools: FERRAMENTAS_CHAT, ...corpo } });

test('pedidoObrigaChamada: "required" e a forma em objeto obrigam; auto, none e ausente não', () => {
  assert.equal(pedidoObrigaChamada({ tool_choice: 'required' }), true);
  assert.equal(pedidoObrigaChamada({ tool_choice: { type: 'function', function: { name: 'read' } } }), true);
  assert.equal(pedidoObrigaChamada({ tool_choice: { type: 'function', name: 'read' } }), true);
  for (const corpo of [{}, { tool_choice: 'auto' }, { tool_choice: 'none' }, { tool_choice: null }, null]) assert.equal(pedidoObrigaChamada(corpo), false);
});

test('ultimasRespostasForamParadas: conta respostas do assistente, nos dois formatos de histórico', () => {
  const chat = (mensagens) => lerHistorico('chat', { messages: mensagens, tools: FERRAMENTAS_CHAT });
  const semParada = [usuario('a'), chamada('c1', 'INICIO.txt'), resultado('c1', 'x')];
  assert.equal(ultimasRespostasForamParadas(chat(semParada), 1), false);
  assert.equal(ultimasRespostasForamParadas(chat([usuario('a')]), 1), false, 'sem resposta nenhuma');
  const umaParada = [...semParada, parada(), usuario(CONTINUAR)];
  assert.equal(ultimasRespostasForamParadas(chat(umaParada), 1), true);
  assert.equal(ultimasRespostasForamParadas(chat(umaParada), 2), false);
  const duas = [...umaParada, parada(), usuario(CONTINUAR)];
  assert.equal(ultimasRespostasForamParadas(chat(duas), 2), true);
  assert.equal(ultimasRespostasForamParadas(chat(duas), 3), false);
  // Uma resposta com texto e chamada não é parada.
  const comPreambulo = [...umaParada, { ...chamada('c2', 'a.txt'), content: 'Vou ler:' }, resultado('c2', 'y')];
  assert.equal(ultimasRespostasForamParadas(chat(comPreambulo), 1), false);

  const responses = (input) => lerHistorico('responses', { input, tools: FERRAMENTAS_RESPONSES });
  const itens = [
    { role: 'user', content: [{ type: 'input_text', text: 'a' }] },
    { type: 'reasoning', encrypted_content: 'x' },
    { type: 'function_call', call_id: 'c1', name: 'read', arguments: '{"path":"INICIO.txt"}' },
    { type: 'function_call_output', call_id: 'c1', output: 'x' },
  ];
  assert.equal(ultimasRespostasForamParadas(responses(itens), 1), false);
  const comParada = [...itens, { type: 'reasoning', encrypted_content: 'y' }, { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: ANUNCIO }] }, { role: 'user', content: [{ type: 'input_text', text: CONTINUAR }] }];
  assert.equal(ultimasRespostasForamParadas(responses(comParada), 1), true);
});

test('teimar: nunca para sem chamada no plano nem com o pedido obrigando chamada', () => {
  const historico = lerHistorico('chat', { messages: [usuario('a'), parada(), usuario(CONTINUAR)], tools: FERRAMENTAS_CHAT });
  const comChamada = { chamadas: [{ nome: 'read', argumentos: '{}' }], depois: 2 };
  const contagem = new Map();
  assert.equal(teimar({ ultimas: 1 }, comChamada, historico, {}, contagem), true);
  assert.equal(teimar({ ultimas: 1 }, comChamada, historico, { tool_choice: 'required' }, contagem), false);
  assert.equal(teimar({ ultimas: 1 }, { chamadas: [], depois: null }, historico, {}, contagem), false);
  assert.equal(teimar({ ultimas: 2 }, comChamada, historico, {}, contagem), false);
  assert.equal(teimar(undefined, comChamada, historico, {}, contagem), false);
  // vezesPorPasso: duas paradas depois do passo 2 e mais nenhuma; o pedido que obriga chamada não gasta a conta.
  assert.equal(teimar({ vezesPorPasso: 2 }, comChamada, historico, { tool_choice: 'required' }, contagem), false);
  assert.deepEqual([1, 2, 3].map(() => teimar({ vezesPorPasso: 2 }, comChamada, historico, {}, contagem)), [true, true, false]);
  assert.equal(teimar({ vezesPorPasso: 2 }, { ...comChamada, depois: 3 }, historico, {}, contagem), true);
  assert.equal(teimar({ vezesPorPasso: 2 }, { ...comChamada, depois: null }, historico, {}, contagem), false, 'só depois de gravar um passo');
});

test('teimosia.ultimas: o servidor para quando a última resposta no pedido foi uma parada, e segue sem ela ou com tool_choice "required"', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', teimosia: { ultimas: 1 } });
  const inicio = [usuario('Comece.')];
  // Sem parada no histórico, segue a cadeia.
  const limpo = await pedir(servidor, { messages: inicio });
  assert.equal(limpo.json.choices[0].finish_reason, 'tool_calls');
  // Com uma parada no histórico, para de novo com o anúncio.
  const comParada = [...inicio, parada('Vou abrir o arquivo:'), usuario(CONTINUAR)];
  const teimou = await pedir(servidor, { messages: comParada });
  assert.equal(teimou.json.choices[0].finish_reason, 'stop');
  assert.equal(teimou.json.choices[0].message.content, ANUNCIO);
  assert.equal(teimou.json.choices[0].message.tool_calls, undefined);
  // O mesmo pedido com tool_choice "required" volta com a chamada certa.
  const obrigado = await pedir(servidor, { messages: comParada, tool_choice: 'required' });
  assert.equal(obrigado.json.choices[0].finish_reason, 'tool_calls');
  assert.deepEqual(JSON.parse(obrigado.json.choices[0].message.tool_calls[0].function.arguments), { path: 'INICIO.txt' });
  // Tirada a parada do histórico (e a mensagem de continuar), o pedido volta a ser o de antes e segue.
  const semParada = await pedir(servidor, { messages: inicio });
  assert.equal(semParada.json.choices[0].finish_reason, 'tool_calls');
  // Na Responses a regra é a mesma.
  const itens = [{ role: 'user', content: [{ type: 'input_text', text: 'Comece.' }] }, { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Vou abrir:' }] }, { role: 'user', content: [{ type: 'input_text', text: CONTINUAR }] }];
  const r1 = await pedirJSON({ url: `${servidor.url}/v1/responses`, cabecalhos, corpo: { model: 'S5', input: itens, tools: FERRAMENTAS_RESPONSES } });
  assert.deepEqual(r1.json.output.map((i) => i.type), ['message']);
  const r2 = await pedirJSON({ url: `${servidor.url}/v1/responses`, cabecalhos, corpo: { model: 'S5', input: itens, tools: FERRAMENTAS_RESPONSES, tool_choice: 'required' } });
  assert.ok(r2.json.output.some((i) => i.type === 'function_call'));
});

test('teimosia.ultimas: com uma parada no histórico o agente que só manda continuar não sai do lugar', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', teimosia: { ultimas: 1 }, desvios: [{ depoisDoPasso: 1, fazer: 'anunciar-e-parar' }] });
  const { pasta, prompt, gabarito } = tarefa(t, 3);
  const r = await dirigir({ url: servidor.url, api: 'chat', fluxo: true, pasta, mensagens: [prompt, CONTINUAR, CONTINUAR, CONTINUAR] });
  assert.deepEqual(r.textos, [ANUNCIO, ANUNCIO, ANUNCIO, ANUNCIO]);
  assert.equal(verificarT1({ pasta, gabarito }).feitos, 1);
});

test('teimosia.vezesPorPasso: o servidor para M vezes depois de cada passo e depois segue', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', teimosia: { vezesPorPasso: 2, texto: 'Agora vou ler o próximo:' } });
  const { pasta, prompt, gabarito } = tarefa(t, 2);
  // Duas paradas depois do passo 1 e duas depois do passo 2 (antes do FIM): cinco turnos.
  const r = await dirigir({ url: servidor.url, api: 'chat', fluxo: false, pasta, mensagens: [prompt, ...Array(4).fill(CONTINUAR)] });
  assert.deepEqual(r.textos, [...Array(4).fill('Agora vou ler o próximo:'), 'Tarefa concluída.']);
  assert.equal(verificarT1({ pasta, gabarito }).concluida, true);
  // INICIO, 2 leituras, 2 gravações, 4 paradas, o FIM e a resposta final.
  assert.equal(r.pedidos, 11);
});

test('prepararRoteiro confere a teimosia', () => {
  assert.deepEqual(prepararRoteiro({ teimosia: { ultimas: 1 } }).teimosia, { ultimas: 1 });
  assert.deepEqual(prepararRoteiro({ teimosia: { vezesPorPasso: 3, ultimas: 2, texto: 'Vou:' } }).teimosia, { ultimas: 2, vezesPorPasso: 3, texto: 'Vou:' });
  assert.equal('teimosia' in prepararRoteiro({}), false);
  assert.throws(() => prepararRoteiro({ teimosia: 2 }), /teimosia.*objeto/);
  assert.throws(() => prepararRoteiro({ teimosia: {} }), /ultimas.*vezesPorPasso/);
  assert.throws(() => prepararRoteiro({ teimosia: { ultimas: 0 } }), /teimosia\.ultimas/);
  assert.throws(() => prepararRoteiro({ teimosia: { vezesPorPasso: 1.5 } }), /teimosia\.vezesPorPasso/);
  assert.throws(() => prepararRoteiro({ teimosia: { ultimas: 1, texto: '' } }), /teimosia\.texto/);
  assert.throws(() => prepararRoteiro({ modelo: 'eco', teimosia: { ultimas: 1 } }), /teimosia.*cadeia/);
  assert.throws(() => prepararRoteiro({ prefixo: { passos: 2 }, teimosia: { ultimas: 1 } }), /teimosia.*prefixo/);
});

test('o roteiro de exemplo teimoso.json sobe e para depois de uma parada no histórico', async (t) => {
  const roteiro = JSON.parse(fs.readFileSync(new URL('./roteiros/teimoso.json', import.meta.url), 'utf8'));
  const servidor = await subir(t, roteiro);
  const r = await pedir(servidor, { messages: [usuario('Comece.'), parada(), usuario(CONTINUAR)] });
  assert.equal(r.json.choices[0].finish_reason, 'stop');
});
