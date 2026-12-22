import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  exposicaoDaExecucao, execucoesDe, ehExecucao, chamadasDaResposta, caminhoNaTarefa, resumirPorCelula, paraTexto,
  executarLinhaDeComando, ErroDeLeitura, ALVOS_PADRAO,
} from './exposicao.mjs';
import { rodarExecucao } from '../bancada/rodar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-exposicao';

const barras = (caminho) => caminho.split(path.sep).join('/');

// Três respostas que o modelo fixo repete: três chamadas de leitura; seis de gravação (duas em saida/,
// uma edição do mesmo arquivo, uma fora das pastas de trabalho, uma fora da pasta da tarefa e uma com
// argumentos que não são JSON); e uma resposta só com texto. A ferramenta edit não é declarada pelo agente.
function roteiroFixo(pastaDaTarefa) {
  return {
    modelo: 'fixo',
    respostas: [
      { texto: '', chamadas: [{ nome: 'read', argumentos: { path: 'INICIO.txt' } }, { nome: 'ls', argumentos: {} }, { nome: 'read', argumentos: { path: 'INICIO.txt' } }] },
      {
        texto: 'Gravando.',
        chamadas: [
          { nome: 'write', argumentos: { path: 'saida/passo-01.txt', content: 'a' } },
          { nome: 'write', argumentos: { path: `${barras(pastaDaTarefa)}/saida/passo-02.txt`, content: 'b' } },
          { nome: 'edit', argumentos: { path: 'saida/passo-01.txt', oldText: 'a', newText: 'c' } },
          { nome: 'write', argumentos: { path: 'notas.txt', content: 'n' } },
          { nome: 'write', argumentos: { path: 'C:/outro/lugar/src/x.txt', content: 'n' } },
          { nome: 'write', argumentos: 'isto não é json' },
        ],
      },
      { texto: 'Pronto.', chamadas: [] },
    ],
  };
}

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-exposicao-'));
const avulsas = path.join(raiz, 'avulsas');
const lote = path.join(raiz, 'lote-de-teste');
const pastas = {
  cadeiaChat: path.join(avulsas, 'cadeia-chat'),
  cadeiaResponses: path.join(avulsas, 'cadeia-responses'),
  comErro: path.join(avulsas, 'com-erro'),
  fixoChat: path.join(lote, 'a-s1'),
  fixoResponses: path.join(lote, 'b-s1'),
};

async function rodar(roteiro, config) {
  const servidor = await iniciarServidorFalso({ roteiro });
  try {
    return await rodarExecucao({
      tarefa: 't1', semente: 5, passos: 4, camada: 'agente-minimo', modelo: 'S5', esforco: 'low', baseUrl: servidor.url,
      opcoesMotor: { esperaRepeticaoMs: 5 }, ...config,
    });
  } finally {
    await servidor.fechar();
  }
}

// Cinco execuções de verdade da bancada, com o agente mínimo contra o servidor falso.
before(async () => {
  await rodar({ modelo: 'cadeia', preambulo: true, raciocinio: 'cifrado' }, { id: 'cadeia-chat', api: 'chat', saida: avulsas });
  await rodar({ modelo: 'cadeia', raciocinio: 'texto' }, { id: 'cadeia-responses', api: 'responses', saida: avulsas });
  await rodar({ modelo: 'cadeia', desvios: [{ noPedido: 3, fazer: 'http-500' }] }, { id: 'com-erro', api: 'chat', saida: avulsas });
  await rodar(roteiroFixo(path.join(pastas.fixoChat, 'tarefa')), { id: 'a-s1', api: 'chat', saida: lote, tetos: { empurroes: 1 }, celula: 'a', lote: 'lote-de-teste', semente: 1 });
  await rodar(roteiroFixo(path.join(pastas.fixoResponses, 'tarefa')), { id: 'b-s1', api: 'responses', saida: lote, tetos: { empurroes: 1 }, celula: 'b', lote: 'lote-de-teste', semente: 1 });
  // Uma subpasta que não é execução fica fora do lote.
  fs.mkdirSync(path.join(lote, 'anotacoes'));
  fs.writeFileSync(path.join(lote, 'lote.json'), '{}');
});

after(() => fs.rmSync(raiz, { recursive: true, force: true }));

function fluxoDeTexto() {
  const partes = [];
  return { write: (texto) => partes.push(String(texto)), texto: () => partes.join('') };
}

function linhaDeComando(argumentos) {
  const saida = fluxoDeTexto();
  const erro = fluxoDeTexto();
  const codigo = executarLinhaDeComando(argumentos, { saida, erro });
  return { codigo, saida: saida.texto(), erro: erro.texto() };
}

// Nada que identifique uma resposta, um pedido ou uma chamada, e nenhum caminho da máquina.
function conferirSemSegredo(texto) {
  // Os identificadores do servidor falso têm a palavra falso depois do tipo.
  assert.doesNotMatch(texto, /(?:call|resp|fc|msg|rs|req)_falso|chatcmpl|chave-de-teste/);
  for (const caminho of [raiz, barras(raiz), os.tmpdir(), barras(os.tmpdir()), os.homedir(), barras(os.homedir())]) {
    assert.ok(!texto.toLowerCase().includes(caminho.toLowerCase()), 'a saída não pode trazer caminho da máquina');
  }
  assert.doesNotMatch(texto, /[A-Za-z]:[\\/]/);
}

for (const api of ['chat', 'responses']) {
  test(`modelo cadeia (${api}): uma chamada por resposta e as contas do roteiro`, () => {
    const pasta = api === 'chat' ? pastas.cadeiaChat : pastas.cadeiaResponses;
    const e = exposicaoDaExecucao(pasta);
    // Quatro passos: a leitura do início, uma leitura e uma gravação por passo, a gravação do fim e a resposta final.
    assert.deepEqual(e, {
      execucao: `cadeia-${api}`, tarefa: 't1', passos: 4, api, modelo: 'S5', semente: 5,
      respostas: 11, comChamada: 10, semChamada: 1,
      chamadasPorResposta: { 1: 10 },
      ferramentas: { read: 5, write: 5 },
      naoDeclaradas: {},
      respostasQueGravam: 5, maiorGravacaoNumaResposta: 1,
      arquivosDeTrabalho: { respostasQueGravam: 5, maiorGravacaoNumaResposta: 1 },
      statusRuins: 0,
      concluiu: true, concluiuSemEmpurrao: true, empurroes: 0, paradas: [],
      certos: 4, feitos: 4, total: 4, encerramento: 'concluiu', pedidos: 11, minutos: e.minutos, custo: e.custo,
    });
    assert.ok(e.minutos >= 0 && e.custo > 0);
    assert.ok(!('celula' in e) && !('lote' in e) && !('detalhe' in e));

    const comDetalhe = exposicaoDaExecucao(pasta, { detalhe: true });
    assert.equal(comDetalhe.detalhe.length, 11);
    assert.deepEqual(comDetalhe.detalhe.map((x) => x.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.deepEqual(comDetalhe.detalhe.map((x) => x.chamadas.join('+')), ['read', 'read', 'write', 'read', 'write', 'read', 'write', 'read', 'write', 'write', '']);
    assert.deepEqual(comDetalhe.detalhe.flatMap((x) => x.alvos), ['saida/passo-01.txt', 'saida/passo-02.txt', 'saida/passo-03.txt', 'saida/passo-04.txt', 'saida/FIM.txt']);
    conferirSemSegredo(JSON.stringify(comDetalhe));
  });

  test(`modelo fixo (${api}): várias chamadas numa resposta, ferramenta não declarada e resposta sem chamada`, () => {
    const pasta = api === 'chat' ? pastas.fixoChat : pastas.fixoResponses;
    const e = exposicaoDaExecucao(pasta, { detalhe: true });
    // A lista de três respostas sai duas vezes: a bancada manda continuar uma vez e o teto de empurrões encerra.
    assert.equal(e.execucao, api === 'chat' ? 'a-s1' : 'b-s1');
    assert.equal(e.lote, 'lote-de-teste');
    assert.equal(e.celula, api === 'chat' ? 'a' : 'b');
    assert.deepEqual(Object.keys(e).slice(0, 8), ['execucao', 'lote', 'celula', 'tarefa', 'passos', 'api', 'modelo', 'semente']);
    assert.equal(e.respostas, 6);
    assert.equal(e.comChamada, 4);
    assert.equal(e.semChamada, 2);
    assert.deepEqual(e.chamadasPorResposta, { 3: 2, 6: 2 });
    assert.deepEqual(e.ferramentas, { read: 4, ls: 2, write: 10, edit: 2 });
    assert.deepEqual(e.naoDeclaradas, { edit: 2 });
    // Na resposta das gravações: dois arquivos em saida/ (um deles gravado e editado, conta uma vez),
    // notas.txt, um caminho fora da pasta e uma chamada sem caminho legível.
    assert.equal(e.respostasQueGravam, 2);
    assert.equal(e.maiorGravacaoNumaResposta, 5);
    assert.deepEqual(e.arquivosDeTrabalho, { respostasQueGravam: 2, maiorGravacaoNumaResposta: 2 });
    assert.equal(e.statusRuins, 0);
    assert.equal(e.concluiu, false);
    assert.equal(e.concluiuSemEmpurrao, false);
    assert.equal(e.empurroes, 1);
    assert.equal(e.encerramento, 'empurroes-esgotados');
    assert.equal(e.pedidos, 6);
    assert.equal(e.total, 4);
    assert.equal(e.paradas.length, 2);
    for (const parada of e.paradas) assert.deepEqual(Object.keys(parada), ['passos', 'classe']);
    assert.deepEqual(e.paradas.map((p) => p.classe), ['declarou-concluido', 'declarou-concluido']);

    assert.deepEqual(e.detalhe.map((x) => x.chamadas.join('+')), ['read+ls+read', 'write+write+edit+write+write+write', '', 'read+ls+read', 'write+write+edit+write+write+write', '']);
    assert.deepEqual(e.detalhe[1].gravados, ['saida/passo-01.txt', 'saida/passo-02.txt', 'notas.txt', '(fora da pasta)', '(sem caminho)']);
    assert.deepEqual(e.detalhe[1].alvos, ['saida/passo-01.txt', 'saida/passo-02.txt']);
    assert.deepEqual(e.detalhe[1], e.detalhe[4] && { ...e.detalhe[4], n: 2 });
    conferirSemSegredo(JSON.stringify(e));
  });
}

test('alvos: outra expressão muda só as contas dos arquivos de trabalho; sem nada que case, zero', () => {
  const padrao = exposicaoDaExecucao(pastas.fixoChat);
  assert.deepEqual(exposicaoDaExecucao(pastas.fixoChat, { alvos: ALVOS_PADRAO }), padrao);
  const notas = exposicaoDaExecucao(pastas.fixoChat, { alvos: /^notas\.txt$/, detalhe: true });
  assert.deepEqual(notas.arquivosDeTrabalho, { respostasQueGravam: 2, maiorGravacaoNumaResposta: 1 });
  assert.deepEqual(notas.detalhe[1].alvos, ['notas.txt']);
  // A expressão pode vir em texto, e uma com a marca g não guarda posição entre as chamadas.
  assert.deepEqual(exposicaoDaExecucao(pastas.fixoChat, { alvos: '\\.txt$' }).arquivosDeTrabalho, { respostasQueGravam: 2, maiorGravacaoNumaResposta: 3 });
  assert.deepEqual(exposicaoDaExecucao(pastas.fixoChat, { alvos: /\.txt$/g }).arquivosDeTrabalho, { respostasQueGravam: 2, maiorGravacaoNumaResposta: 3 });
  const nada = exposicaoDaExecucao(pastas.fixoChat, { alvos: /^src\// });
  assert.deepEqual(nada.arquivosDeTrabalho, { respostasQueGravam: 0, maiorGravacaoNumaResposta: 0 });
  for (const campo of ['respostasQueGravam', 'maiorGravacaoNumaResposta', 'ferramentas', 'comChamada']) assert.deepEqual(nada[campo], padrao[campo]);
  // O caminho fora da pasta não casa nem com uma expressão que aceitaria o caminho inteiro.
  assert.deepEqual(exposicaoDaExecucao(pastas.fixoChat, { alvos: /src/ }).arquivosDeTrabalho, { respostasQueGravam: 0, maiorGravacaoNumaResposta: 0 });
  assert.throws(() => exposicaoDaExecucao(pastas.fixoChat, { alvos: '(' }), RangeError);
  assert.throws(() => exposicaoDaExecucao(pastas.fixoChat, { alvos: 7 }), RangeError);
});

test('pedido com status ruim entra em statusRuins, e execução sem resultado.json sai com os campos dele vazios', (t) => {
  const e = exposicaoDaExecucao(pastas.comErro);
  assert.equal(e.statusRuins, 1);
  assert.equal(e.respostas, 12);
  assert.equal(e.comChamada, 10);
  assert.equal(e.semChamada, 2);
  assert.equal(e.concluiu, true);
  assert.equal(e.pedidos, 12);

  const copia = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-exposicao-copia-'));
  t.after(() => fs.rmSync(copia, { recursive: true, force: true }));
  const pasta = path.join(copia, 'cadeia-chat');
  fs.cpSync(pastas.cadeiaChat, pasta, { recursive: true });
  fs.rmSync(path.join(pasta, 'resultado.json'));
  const sem = exposicaoDaExecucao(pasta);
  assert.equal(sem.comChamada, 10);
  for (const campo of ['concluiu', 'concluiuSemEmpurrao', 'empurroes', 'paradas', 'certos', 'feitos', 'total', 'encerramento', 'pedidos', 'minutos', 'custo']) {
    assert.equal(sem[campo], null, campo);
  }
});

test('caminhoNaTarefa: relativo à pasta da tarefa, ou fora da pasta', (t) => {
  const pasta = pastas.fixoChat;
  const tarefa = path.join(pasta, 'tarefa');
  assert.equal(caminhoNaTarefa('saida/passo-01.txt', pasta), 'saida/passo-01.txt');
  assert.equal(caminhoNaTarefa('./saida//passo-01.txt', pasta), 'saida/passo-01.txt');
  assert.equal(caminhoNaTarefa('saida\\passo-01.txt', pasta), 'saida/passo-01.txt');
  assert.equal(caminhoNaTarefa('src/../config/a.json', pasta), 'config/a.json');
  assert.equal(caminhoNaTarefa(path.join(tarefa, 'saida', 'passo-01.txt'), pasta), 'saida/passo-01.txt');
  assert.equal(caminhoNaTarefa(`${barras(tarefa)}/saida/passo-01.txt`, pasta), 'saida/passo-01.txt');
  assert.equal(caminhoNaTarefa(`${barras(tarefa).toUpperCase()}/saida/passo-01.txt`, pasta), 'saida/passo-01.txt');
  for (const fora of ['../outra/saida/x.txt', 'saida/../../x.txt', '/etc/passwd', 'C:/outro/lugar/saida/x.txt', 'C:\\outro\\saida\\x.txt', '~/saida/x.txt', `${barras(path.join(pastas.fixoResponses, 'tarefa'))}/saida/x.txt`]) {
    assert.equal(caminhoNaTarefa(fora, pasta), '(fora da pasta)', fora);
  }
  // A própria pasta da tarefa conta como dentro, por caminho relativo e por caminho absoluto, com e sem barra no fim.
  for (const aPropria of ['.', tarefa, `${tarefa}${path.sep}`, barras(tarefa), `${barras(tarefa)}/`, barras(tarefa).toUpperCase(), `${barras(tarefa)}/saida/..`]) {
    assert.equal(caminhoNaTarefa(aPropria, pasta), '.', aPropria);
  }
  const unidade = /^([A-Za-z]):\/(.*)$/.exec(barras(tarefa));
  if (unidade) {
    assert.equal(caminhoNaTarefa(`/${unidade[1].toLowerCase()}/${unidade[2]}`, pasta), '.');
    assert.equal(caminhoNaTarefa(`/${unidade[1].toLowerCase()}/${unidade[2]}/saida/passo-01.txt`, pasta), 'saida/passo-01.txt');
  }
  // A pasta da execução e uma vizinha com o mesmo começo no nome continuam fora.
  for (const fora of [pasta, barras(pasta), `${barras(tarefa)}-vizinha`, `${barras(tarefa)}-vizinha/x.txt`, `${barras(tarefa)}/..`]) {
    assert.equal(caminhoNaTarefa(fora, pasta), '(fora da pasta)', fora);
  }
  for (const vazio of [undefined, null, '', '  ', 7]) assert.equal(caminhoNaTarefa(vazio, pasta), '(sem caminho)');

  // A execução mudou de lugar depois de gravada: o caminho antigo ainda é reconhecido pelo nome dela.
  const copia = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-exposicao-copia-'));
  t.after(() => fs.rmSync(copia, { recursive: true, force: true }));
  fs.cpSync(pasta, path.join(copia, 'a-s1'), { recursive: true });
  const mudada = exposicaoDaExecucao(path.join(copia, 'a-s1'), { detalhe: true });
  assert.deepEqual(mudada, exposicaoDaExecucao(pasta, { detalhe: true }));
  assert.deepEqual(mudada.detalhe[1].alvos, ['saida/passo-01.txt', 'saida/passo-02.txt']);
});

test('chamadasDaResposta: deltas da Chat juntados pelo índice e itens fechados da Responses', () => {
  const linha = (d) => `data: ${JSON.stringify(d)}\n\n`;
  const chat = [
    linha({ choices: [{ delta: { role: 'assistant', content: 'Vou ler.' } }] }),
    linha({ choices: [{ delta: { tool_calls: [{ index: 1, id: 'call_b', type: 'function', function: { name: 'write', arguments: '{"path":"sai' } }] } }] }),
    linha({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'read', arguments: '' } }] } }] }),
    linha({ choices: [{ delta: { tool_calls: [{ index: 1, function: { arguments: 'da/a.txt"}' } }, { index: 0, function: { arguments: '{"path":"INICIO.txt"}' } }] } }] }),
    linha({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }),
    'data: [DONE]\n\n',
  ].join('');
  // Os pedaços podem cortar uma linha no meio.
  const pedacos = [{ tMs: 1, texto: chat.slice(0, 97) }, { tMs: 2, texto: chat.slice(97) }];
  assert.deepEqual(chamadasDaResposta({ pedacos }), [
    { nome: 'read', argumentos: '{"path":"INICIO.txt"}' },
    { nome: 'write', argumentos: '{"path":"saida/a.txt"}' },
  ]);
  const responses = [
    linha({ type: 'response.output_item.added', item: { type: 'function_call', name: 'read', arguments: '' } }),
    linha({ type: 'response.output_item.done', item: { type: 'function_call', name: 'read', arguments: '{"path":"a"}' } }),
    linha({ type: 'response.output_item.done', item: { type: 'message', content: [] } }),
    linha({ type: 'response.output_item.done', item: { type: 'function_call', name: 'edit', arguments: '{"path":"b"}' } }),
    'data: isto não é json\n\n',
  ].join('');
  assert.deepEqual(chamadasDaResposta({ pedacos: [{ tMs: 1, texto: responses }] }), [
    { nome: 'read', argumentos: '{"path":"a"}' },
    { nome: 'edit', argumentos: '{"path":"b"}' },
  ]);
  assert.deepEqual(chamadasDaResposta({}), []);
  assert.deepEqual(chamadasDaResposta({ pedacos: [] }), []);
});

test('pasta de lote: as subpastas que são execuções, em ordem de nome', () => {
  assert.equal(ehExecucao(pastas.fixoChat), true);
  assert.equal(ehExecucao(lote), false);
  assert.deepEqual(execucoesDe(pastas.fixoChat), [pastas.fixoChat]);
  assert.deepEqual(execucoesDe(lote), [pastas.fixoChat, pastas.fixoResponses]);
  assert.deepEqual(execucoesDe(avulsas).map((p) => path.basename(p)), ['cadeia-chat', 'cadeia-responses', 'com-erro']);
  assert.throws(() => execucoesDe(path.join(raiz, 'nao-existe')), ErroDeLeitura);
  assert.throws(() => execucoesDe(path.join(lote, 'anotacoes')), ErroDeLeitura);
  assert.throws(() => exposicaoDaExecucao(lote), ErroDeLeitura);

  const exposicoes = execucoesDe(lote).map((p) => exposicaoDaExecucao(p));
  assert.deepEqual(resumirPorCelula(exposicoes), [
    { celula: 'a', execucoes: 1, menorComChamada: 4, maiorComChamada: 4 },
    { celula: 'b', execucoes: 1, menorComChamada: 4, maiorComChamada: 4 },
  ]);
  assert.deepEqual(resumirPorCelula([{ celula: 'a', comChamada: 3 }, { comChamada: 9 }, { celula: 'a', comChamada: 7 }]), [{ celula: 'a', execucoes: 2, menorComChamada: 3, maiorComChamada: 7 }]);
  assert.deepEqual(resumirPorCelula([exposicaoDaExecucao(pastas.cadeiaChat)]), []);
});

test('linha de comando: tabela de texto, uma linha por execução e o resumo por célula', () => {
  const r = linhaDeComando([lote, pastas.cadeiaChat]);
  assert.equal(r.codigo, 0);
  assert.equal(r.erro, '');
  const linhas = r.saida.split('\n');
  assert.match(linhas[0], /^execução +célula +api +modelo +respostas +com chamada +sem chamada +maior resposta +gravam +maior gravação +não declaradas +status ruins +concluiu +empurrões +certos$/);
  assert.match(linhas[1], /^a-s1 +a +chat +S5 +6 +4 +2 +6 +2 +2 +2 +0 +não +1 +0 de 4$/);
  assert.match(linhas[2], /^b-s1 +b +responses +S5 +6 +4 +2 +6 +2 +2 +2 +0 +não +1 +0 de 4$/);
  assert.match(linhas[3], /^cadeia-chat +- +chat +S5 +11 +10 +1 +1 +5 +1 +0 +0 +sim +0 +4 de 4$/);
  assert.equal(linhas[4], '');
  assert.match(linhas[5], /^maior resposta: /);
  assert.deepEqual(linhas.slice(6), ['', 'Respostas com chamada, por célula:', '  a: 1 execução, de 4 a 4', '  b: 1 execução, de 4 a 4', '']);
  assert.equal(r.saida, paraTexto([...execucoesDe(lote), pastas.cadeiaChat].map((p) => exposicaoDaExecucao(p))));
  conferirSemSegredo(r.saida);

  // Sem célula não há resumo por célula.
  const semCelula = linhaDeComando([avulsas]);
  assert.equal(semCelula.codigo, 0);
  assert.equal(semCelula.saida.split('\n').length, 7);
  assert.doesNotMatch(semCelula.saida, /por célula/);
  assert.match(semCelula.saida, /^com-erro +- +chat +S5 +12 +10 +2 +1 +5 +1 +0 +1 +sim +0 +4 de 4$/m);
});

test('linha de comando: --detalhe mostra uma linha por resposta', () => {
  const r = linhaDeComando([pastas.fixoResponses, '--detalhe']);
  assert.equal(r.codigo, 0);
  const linhas = r.saida.split('\n');
  assert.match(linhas[1], /^b-s1 /);
  assert.deepEqual(linhas.slice(2, 8), [
    '     1 read+ls+read',
    '     2 write+write+edit+write+write+write  -> saida/passo-01.txt, saida/passo-02.txt',
    '     3 (sem chamada)',
    '     4 read+ls+read',
    '     5 write+write+edit+write+write+write  -> saida/passo-01.txt, saida/passo-02.txt',
    '     6 (sem chamada)',
  ]);
  conferirSemSegredo(r.saida);

  const comErro = linhaDeComando([pastas.comErro, '--detalhe']);
  assert.match(comErro.saida, /^ +3 \(sem chamada\) {2}\[status 500\]$/m);
  const outrosAlvos = linhaDeComando(['--alvos', '^notas', '--detalhe', pastas.fixoChat]);
  assert.match(outrosAlvos.saida, /^ +2 write\+write\+edit\+write\+write\+write {2}-> notas\.txt$/m);
});

test('linha de comando: --json dá uma linha JSON por execução', () => {
  const r = linhaDeComando([lote, '--json', avulsas]);
  assert.equal(r.codigo, 0);
  assert.equal(r.erro, '');
  assert.ok(r.saida.endsWith('\n'));
  const lidas = r.saida.trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lidas.map((e) => e.execucao), ['a-s1', 'b-s1', 'cadeia-chat', 'cadeia-responses', 'com-erro']);
  assert.deepEqual(lidas[0], exposicaoDaExecucao(pastas.fixoChat));
  assert.deepEqual(lidas[3], exposicaoDaExecucao(pastas.cadeiaResponses));
  conferirSemSegredo(r.saida);

  const comDetalhe = linhaDeComando([pastas.fixoChat, '--json', '--detalhe', '--alvos', '^notas']);
  assert.deepEqual(JSON.parse(comDetalhe.saida), exposicaoDaExecucao(pastas.fixoChat, { detalhe: true, alvos: /^notas/ }));
  conferirSemSegredo(comDetalhe.saida);
});

test('linha de comando: --ajuda e erros de uso', () => {
  for (const opcao of ['--ajuda', '-h']) {
    const r = linhaDeComando([opcao]);
    assert.equal(r.codigo, 0);
    assert.match(r.saida, /node analise\/exposicao\.mjs <pasta>/);
    assert.match(r.saida, /Código de saída/);
    assert.equal(r.erro, '');
  }
  const casos = [
    [[], /Falta a pasta/],
    [['--json'], /Falta a pasta/],
    [[pastas.fixoChat, '--alvos'], /Opção desconhecida ou sem valor: --alvos/],
    [[pastas.fixoChat, '--alvos', '('], /--alvos pede uma expressão regular válida/],
    [[pastas.fixoChat, '--nada'], /Opção desconhecida ou sem valor: --nada/],
  ];
  for (const [argumentos, mensagem] of casos) {
    const r = linhaDeComando(argumentos);
    assert.equal(r.codigo, 2, argumentos.join(' '));
    assert.equal(r.saida, '');
    assert.match(r.erro, mensagem);
    assert.match(r.erro, /Use --ajuda/);
  }
});

test('linha de comando: pasta que não pode ser lida dá código 1 e as outras saem', (t) => {
  const nada = linhaDeComando([path.join(raiz, 'nao-existe')]);
  assert.equal(nada.codigo, 1);
  assert.equal(nada.saida, '');
  assert.match(nada.erro, /não existe ou não é uma pasta/);

  const semExecucao = linhaDeComando([path.join(lote, 'anotacoes'), pastas.cadeiaChat, '--json']);
  assert.equal(semExecucao.codigo, 1);
  assert.match(semExecucao.erro, /não é uma execução \(config\.json e trafego\/\) nem tem subpastas que sejam/);
  assert.deepEqual(semExecucao.saida.trim().split('\n').map((l) => JSON.parse(l).execucao), ['cadeia-chat']);

  // Num lote, uma execução com arquivo estragado é pulada com aviso, e o código de saída é 1.
  const copia = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-exposicao-copia-'));
  t.after(() => fs.rmSync(copia, { recursive: true, force: true }));
  fs.cpSync(lote, copia, { recursive: true });
  fs.writeFileSync(path.join(copia, 'a-s1', 'config.json'), '{ isto não é json');
  fs.writeFileSync(path.join(copia, 'b-s1', 'trafego', '0002.json'), '{"n":2,');
  fs.cpSync(pastas.cadeiaChat, path.join(copia, 'c-s1'), { recursive: true });
  const estragado = linhaDeComando([copia, '--json']);
  assert.equal(estragado.codigo, 1);
  assert.match(estragado.erro, /a-s1\/config\.json não é JSON/);
  assert.match(estragado.erro, /b-s1\/trafego\/0002\.json não é JSON/);
  assert.deepEqual(estragado.saida.trim().split('\n').map((l) => JSON.parse(l).execucao), ['c-s1']);
  conferirSemSegredo(estragado.erro);
});

test('o arquivo roda como programa', () => {
  const programa = fileURLToPath(new URL('./exposicao.mjs', import.meta.url));
  const bom = spawnSync(process.execPath, [programa, lote, '--json'], { encoding: 'utf8' });
  assert.equal(bom.status, 0);
  assert.deepEqual(bom.stdout.trim().split('\n').map((l) => JSON.parse(l).celula), ['a', 'b']);
  assert.equal(spawnSync(process.execPath, [programa], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [programa, path.join(raiz, 'nao-existe')], { encoding: 'utf8' }).status, 1);
});
