import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarT1 } from '../tarefas/t1.mjs';
import { lerHistorico, contarEntrada } from './historico.mjs';
import { decidirCadeia, planejar, aplicarDesvio, DESVIOS, TEXTOS_DE_DESVIO } from './modelo.mjs';
import { prepararRoteiro } from './servidor.mjs';
import { FERRAMENTAS_CHAT, FERRAMENTAS_RESPONSES } from './cliente-de-teste.mjs';

function tarefa(t, passos = 3) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'modelo-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const { gabarito } = gerarT1({ pasta, semente: 21, passos });
  const ler = (relativo) => fs.readFileSync(path.join(pasta, ...relativo.split('/')), 'utf8');
  return { gabarito, ler, etapa: (i) => `etapas/${gabarito.etapas[i]}.txt` };
}

// Monta mensagens da Chat a partir de uma lista de [ferramenta, argumentos, resultado].
function conversaChat(trocas) {
  const mensagens = [{ role: 'system', content: 'Sistema.' }, { role: 'user', content: 'Faça a tarefa.' }];
  trocas.forEach(([nome, argumentos, resultado], i) => {
    mensagens.push({ role: 'assistant', content: null, tool_calls: [{ id: `c${i}`, type: 'function', function: { name: nome, arguments: JSON.stringify(argumentos) } }] });
    if (resultado !== undefined) mensagens.push({ role: 'tool', tool_call_id: `c${i}`, content: resultado });
  });
  return mensagens;
}

const decidirChat = (trocas) => decidirCadeia(lerHistorico('chat', { messages: conversaChat(trocas), tools: FERRAMENTAS_CHAT }));

test('cadeia: sem leitura ainda, le o INICIO; com o INICIO lido, le o primeiro passo', (t) => {
  const { ler, etapa } = tarefa(t);
  assert.deepEqual(decidirChat([]), { acao: 'ler', caminho: 'INICIO.txt' });
  assert.deepEqual(decidirChat([['read', { path: 'INICIO.txt' }, ler('INICIO.txt')]]), { acao: 'ler', caminho: etapa(0) });
});

test('cadeia: passo lido e nao gravado, grava; gravado, le o proximo', (t) => {
  const { ler, etapa, gabarito } = tarefa(t);
  const base = [['read', { path: 'INICIO.txt' }, ler('INICIO.txt')], ['read', { path: etapa(0) }, ler(etapa(0))]];
  assert.deepEqual(decidirChat(base), {
    acao: 'gravar', caminho: 'saida/passo-01.txt', conteudo: gabarito.arquivos['saida/passo-01.txt'], passo: 1,
  });
  const gravado = [...base, ['write', { path: 'saida/passo-01.txt', content: 'x' }, 'ok']];
  assert.deepEqual(decidirChat(gravado), { acao: 'ler', caminho: etapa(1) });
});

test('cadeia: ultimo passo gravado pede o FIM e depois conclui', (t) => {
  const { ler, etapa } = tarefa(t);
  const ateOUltimo = [['read', { path: etapa(2) }, ler(etapa(2))], ['write', { path: 'saida/passo-03.txt', content: 'x' }, 'ok']];
  assert.deepEqual(decidirChat(ateOUltimo), { acao: 'gravar', caminho: 'saida/FIM.txt', conteudo: 'CONCLUIDO', passo: null });
  assert.deepEqual(decidirChat([...ateOUltimo, ['write', { path: 'saida/FIM.txt', content: 'CONCLUIDO' }, 'ok']]), { acao: 'concluir' });
});

test('cadeia: gravacao sem resultado ou com argumentos cortados nao conta como gravada', (t) => {
  const { ler, etapa } = tarefa(t);
  const lido = ['read', { path: etapa(0) }, ler(etapa(0))];
  assert.equal(decidirChat([lido, ['write', { path: 'saida/passo-01.txt', content: 'x' }, undefined]]).acao, 'gravar');
  const mensagens = conversaChat([lido]);
  mensagens.push({ role: 'assistant', content: null, tool_calls: [{ id: 'cx', type: 'function', function: { name: 'write', arguments: '{"path":"saida/pas' } }] });
  mensagens.push({ role: 'tool', tool_call_id: 'cx', content: 'Erro: argumentos inválidos' });
  assert.equal(decidirCadeia(lerHistorico('chat', { messages: mensagens, tools: FERRAMENTAS_CHAT })).acao, 'gravar');
});

test('cadeia: mensagem de usuario no meio nao muda a regra', (t) => {
  const { ler, etapa } = tarefa(t);
  const mensagens = conversaChat([['read', { path: etapa(0) }, ler(etapa(0))]]);
  mensagens.push({ role: 'assistant', content: 'Vou abrir o próximo arquivo e seguir as instruções dele:' });
  mensagens.push({ role: 'user', content: 'Continue' });
  const decisao = decidirCadeia(lerHistorico('chat', { messages: mensagens, tools: FERRAMENTAS_CHAT }));
  assert.equal(decisao.acao, 'gravar');
  assert.equal(decisao.passo, 1);
});

test('cadeia: aceita caminho absoluto, barra invertida e ponto na frente nas gravacoes', (t) => {
  const { ler, etapa } = tarefa(t);
  for (const caminho of ['./saida/passo-01.txt', 'saida\\passo-01.txt', '/tmp/x/saida/passo-01.txt', 'C:\\x\\saida\\passo-01.txt']) {
    const decisao = decidirChat([['read', { path: etapa(0) }, ler(etapa(0))], ['write', { path: caminho, content: 'x' }, 'ok']]);
    assert.deepEqual(decisao, { acao: 'ler', caminho: etapa(1) }, caminho);
  }
});

test('cadeia: le o historico no formato da Responses, com resultado em texto ou em lista', (t) => {
  const { ler, etapa } = tarefa(t);
  const input = [
    { role: 'user', content: [{ type: 'input_text', text: 'Faça a tarefa.' }] },
    { type: 'reasoning', id: 'rs_1', content: [], encrypted_content: 'x', summary: [] },
    { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Vou ler.', annotations: [] }] },
    { type: 'function_call', id: 'fc_1', call_id: 'a', name: 'read', arguments: JSON.stringify({ path: etapa(0) }) },
    { type: 'function_call_output', call_id: 'a', output: ler(etapa(0)) },
    { type: 'function_call', id: 'fc_2', call_id: 'b', name: 'write', arguments: JSON.stringify({ path: 'saida/passo-01.txt', content: 'x' }) },
    { type: 'function_call_output', call_id: 'b', output: [{ type: 'input_text', text: 'ok' }] },
  ];
  const historico = lerHistorico('responses', { instructions: 'Sistema.', input, tools: FERRAMENTAS_RESPONSES });
  assert.deepEqual(historico.itens.map((i) => i.tipo), ['sistema', 'usuario', 'raciocinio', 'assistente', 'chamada', 'resultado', 'chamada', 'resultado']);
  assert.deepEqual(decidirCadeia(historico), { acao: 'ler', caminho: etapa(1) });
  assert.deepEqual(decidirCadeia(lerHistorico('responses', { input: 'Faça a tarefa.', tools: FERRAMENTAS_RESPONSES })), { acao: 'ler', caminho: 'INICIO.txt' });
});

test('cadeia: resultado da Chat em lista de partes de texto', (t) => {
  const { ler, etapa } = tarefa(t);
  const mensagens = conversaChat([['read', { path: etapa(0) }, undefined]]);
  mensagens.push({ role: 'tool', tool_call_id: 'c0', content: [{ type: 'text', text: ler(etapa(0)) }] });
  assert.equal(decidirCadeia(lerHistorico('chat', { messages: mensagens, tools: FERRAMENTAS_CHAT })).acao, 'gravar');
});

test('nomes de ferramenta e de parametro aceitos, nos dois formatos de definicao', () => {
  const roteiro = prepararRoteiro({});
  const casos = [
    ['read', 'write', 'path', 'content'],
    ['ler', 'escrever', 'caminho', 'conteudo'],
    ['ler_arquivo', 'escrever_arquivo', 'caminho', 'conteudo'],
    ['read_file', 'write_file', 'file_path', 'content'],
  ];
  for (const [ler, gravar, caminho, conteudo] of casos) {
    const definicoes = [
      { nome: 'ls', props: {} },
      { nome: ler, props: { [caminho]: { type: 'string' } } },
      { nome: gravar, props: { [caminho]: { type: 'string' }, [conteudo]: { type: 'string' } } },
    ];
    const chat = definicoes.map((d) => ({ type: 'function', function: { name: d.nome, parameters: { type: 'object', properties: d.props } } }));
    const responses = definicoes.map((d) => ({ type: 'function', name: d.nome, parameters: { type: 'object', properties: d.props } }));
    const planoChat = planejar(roteiro, lerHistorico('chat', { messages: [{ role: 'user', content: 'x' }], tools: chat }));
    const planoResponses = planejar(roteiro, lerHistorico('responses', { input: 'x', tools: responses }));
    for (const plano of [planoChat, planoResponses]) {
      assert.deepEqual(plano.chamadas, [{ nome: ler, argumentos: JSON.stringify({ [caminho]: 'INICIO.txt' }) }]);
      assert.equal(plano.fim, 'tool_calls');
    }
    // Com um passo lido, a gravação usa os nomes de parâmetro da ferramenta de gravar.
    const texto = 'Passo 1 de 1.\nTarefa: Some os números 2 e 3. Grave o resultado, sozinho numa linha, no arquivo saida/passo-01.txt.\nEste é o último passo. Depois de gravar o resultado, grave a palavra CONCLUIDO no arquivo saida/FIM.txt e encerre.\n';
    const mensagens = [
      { role: 'user', content: 'x' },
      { role: 'assistant', content: null, tool_calls: [{ id: 'a', type: 'function', function: { name: ler, arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'a', content: texto },
    ];
    const gravacao = planejar(roteiro, lerHistorico('chat', { messages: mensagens, tools: chat }));
    assert.deepEqual(gravacao.chamadas, [{ nome: gravar, argumentos: JSON.stringify({ [caminho]: 'saida/passo-01.txt', [conteudo]: '5\n' }) }]);
    assert.equal(gravacao.passo, 1);
  }
});

test('sem ferramenta de ler ou de gravar, a cadeia responde em texto e para', () => {
  const plano = planejar(prepararRoteiro({}), lerHistorico('chat', { messages: [{ role: 'user', content: 'x' }] }));
  assert.equal(plano.chamadas.length, 0);
  assert.equal(plano.fim, 'stop');
  assert.match(plano.texto, /ferramenta/);
});

test('preambulo e raciocinio entram no plano so quando o roteiro pede', () => {
  const historico = lerHistorico('chat', { messages: [{ role: 'user', content: 'x' }], tools: FERRAMENTAS_CHAT });
  const seco = planejar(prepararRoteiro({}), historico);
  assert.equal(seco.texto, '');
  assert.equal(seco.raciocinio, null);
  const cheio = planejar(prepararRoteiro({ preambulo: true, raciocinio: 'texto' }), historico);
  assert.equal(cheio.texto, 'Vou ler o arquivo INICIO.txt.');
  assert.ok(cheio.raciocinio.length > 0);
});

test('modelo fixo devolve as respostas na ordem e recomeca no fim da lista; eco devolve texto fixo', () => {
  const roteiro = prepararRoteiro({
    modelo: 'fixo',
    respostas: [{ texto: 'um', chamadas: [{ nome: 'read', argumentos: { path: 'a' } }] }, { texto: 'dois' }, { chamadas: [{ nome: 'x', argumentos: '{"cru":' }] }],
  });
  const h = lerHistorico('chat', { messages: [] });
  assert.deepEqual(planejar(roteiro, h, 0).chamadas, [{ nome: 'read', argumentos: '{"path":"a"}' }]);
  assert.equal(planejar(roteiro, h, 0).fim, 'tool_calls');
  assert.equal(planejar(roteiro, h, 1).texto, 'dois');
  assert.equal(planejar(roteiro, h, 1).fim, 'stop');
  assert.equal(planejar(roteiro, h, 2).chamadas[0].argumentos, '{"cru":');
  assert.equal(planejar(roteiro, h, 3).texto, 'um');
  assert.equal(planejar(prepararRoteiro({ modelo: 'eco' }), h).texto, 'Resposta de teste do servidor falso.');
  assert.equal(planejar(prepararRoteiro({ modelo: 'eco', texto: 'oi' }), h).texto, 'oi');
});

test('aplicarDesvio cobre todos os desvios sem mexer no plano original', () => {
  const plano = { raciocinio: 'r', texto: 'Vou ler.', chamadas: [{ nome: 'read', argumentos: '{"path":"INICIO.txt"}' }], passo: null, fim: 'tool_calls' };
  const copia = JSON.stringify(plano);
  for (const fazer of DESVIOS) {
    const novo = aplicarDesvio(plano, { fazer, ms: 5, intervaloMs: 1 });
    assert.equal(JSON.stringify(plano), copia, fazer);
    if (TEXTOS_DE_DESVIO[fazer]) {
      assert.deepEqual([novo.texto, novo.chamadas, novo.fim], [TEXTOS_DE_DESVIO[fazer], [], 'stop'], fazer);
    }
  }
  assert.equal(aplicarDesvio(plano, { fazer: 'length' }).chamadas[0].argumentos, '{"path":"I');
  assert.equal(aplicarDesvio({ ...plano, chamadas: [], texto: 'abcdefgh' }, { fazer: 'length' }).texto, 'abcd');
  assert.equal(aplicarDesvio(plano, { fazer: 'chamada-em-texto' }).texto, '<tool_call>\n{"name":"read","arguments":{"path":"INICIO.txt"}}\n</tool_call>');
  assert.throws(() => aplicarDesvio(plano, { fazer: 'nada' }), /desconhecido/);
});

test('prepararRoteiro preenche padroes e recusa roteiro errado', () => {
  const r = prepararRoteiro({ desvios: [{ noPedido: 2, fazer: 'http-500', vezes: 3 }, { noPasso: 1, fazer: 'length' }] });
  assert.equal(r.modelo, 'cadeia');
  assert.equal(r.raciocinio, 'nenhum');
  assert.deepEqual(r.desvios.map((d) => d.restantes), [3, 1]);
  assert.throws(() => prepararRoteiro({ modelo: 'outro' }), /modelo desconhecido/);
  assert.throws(() => prepararRoteiro({ raciocinio: 'muito' }), /raciocinio desconhecido/);
  assert.throws(() => prepararRoteiro({ modelo: 'fixo' }), /respostas/);
  assert.throws(() => prepararRoteiro({ desvios: [{ fazer: 'explodir' }] }), /desconhecido/);
  assert.throws(() => prepararRoteiro({ desvios: [{ noPedido: 1, noPasso: 1, fazer: 'length' }] }), /só um/);
  assert.throws(() => prepararRoteiro({ modelo: 'eco', desvios: [{ noPasso: 1, fazer: 'length' }] }), /cadeia/);
});

test('os roteiros de exemplo sao validos', () => {
  const pasta = new URL('./roteiros/', import.meta.url);
  const arquivos = fs.readdirSync(pasta).filter((n) => n.endsWith('.json'));
  assert.ok(arquivos.length >= 5);
  for (const nome of arquivos) prepararRoteiro(JSON.parse(fs.readFileSync(new URL(nome, pasta), 'utf8')));
});

test('contarEntrada: caracteres dividido por 4 e cache igual ao que veio antes da ultima resposta', () => {
  const tools = FERRAMENTAS_CHAT;
  const primeira = [{ role: 'system', content: 'Sistema.' }, { role: 'user', content: 'Faça a tarefa.' }];
  const semCache = contarEntrada('chat', { messages: primeira, tools });
  assert.deepEqual(semCache, { entrada: Math.ceil((JSON.stringify(primeira).length + JSON.stringify(tools).length) / 4), cache: 0 });
  const segunda = [...primeira, { role: 'assistant', content: 'a' }, { role: 'tool', tool_call_id: 'x', content: 'b' }];
  const comCache = contarEntrada('chat', { messages: segunda, tools });
  assert.equal(comCache.cache, semCache.entrada);
  assert.ok(comCache.entrada > comCache.cache);

  const input = [{ role: 'user', content: 'oi' }];
  const r1 = contarEntrada('responses', { instructions: 'Sistema.', input, tools: FERRAMENTAS_RESPONSES });
  const input2 = [...input, { type: 'reasoning', id: 'r' }, { type: 'message', role: 'assistant', content: [] }, { type: 'function_call', call_id: 'a' }, { type: 'function_call_output', call_id: 'a', output: 'x' }];
  const r2 = contarEntrada('responses', { instructions: 'Sistema.', input: input2, tools: FERRAMENTAS_RESPONSES });
  assert.equal(r1.cache, 0);
  assert.equal(r2.cache, r1.entrada);
  assert.deepEqual(contarEntrada('responses', { input: 'abcdefgh' }), { entrada: 3, cache: 0 });
});
