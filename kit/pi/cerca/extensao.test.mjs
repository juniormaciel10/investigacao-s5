// A extensão da cerca sem o Pi: o arquivo cerca.ts é carregado pelo próprio Node, com um objeto de mentira no
// lugar do Pi, e o tratador de tool_call é chamado direto. Num Node que não carrega TypeScript, os testes são pulados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TEXTO } from './decidir.mjs';

let extensao = null;
let motivoParaPular = false;
try {
  extensao = (await import('./cerca.ts')).default;
} catch (erro) {
  motivoParaPular = `este Node não carrega arquivo .ts (${erro.code ?? erro.message})`;
}
const opcoes = { skip: motivoParaPular };

const BARRADA = { block: true, reason: TEXTO };
const VARIAVEIS = ['KIT_CERCA_PASTA', 'KIT_CERCA_REGISTRO'];

// Carrega a extensão com as variáveis dadas e devolve os tratadores que ela registrou e o que ela tentou registrar além deles.
function carregar(t, variaveis) {
  const antes = Object.fromEntries(VARIAVEIS.map((nome) => [nome, process.env[nome]]));
  for (const nome of VARIAVEIS) delete process.env[nome];
  Object.assign(process.env, variaveis);
  t.after(() => {
    for (const nome of VARIAVEIS) {
      if (antes[nome] === undefined) delete process.env[nome];
      else process.env[nome] = antes[nome];
    }
  });
  const tratadores = {};
  const outros = [];
  const pi = new Proxy({}, {
    get: (_, nome) => (nome === 'on' ? (evento, tratador) => { tratadores[evento] = tratador; } : (...argumentos) => { outros.push([nome, argumentos]); }),
  });
  extensao(pi);
  return { tratadores, outros };
}

function montar(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'cerca-extensao-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const pasta = path.join(raiz, 'tarefa');
  fs.mkdirSync(pasta);
  fs.writeFileSync(path.join(raiz, 'gabarito.json'), '{}\n');
  return { raiz, pasta, registro: path.join(raiz, 'registro', 'cerca.jsonl') };
}

const linhasDe = (arquivo) => fs.readFileSync(arquivo, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l));

test('sem KIT_CERCA_PASTA a extensão não registra nada', opcoes, (t) => {
  for (const variaveis of [{}, { KIT_CERCA_PASTA: '' }, { KIT_CERCA_REGISTRO: path.join(os.tmpdir(), 'cerca-que-nao-existe.jsonl') }]) {
    const { tratadores, outros } = carregar(t, variaveis);
    assert.deepEqual([Object.keys(tratadores), outros], [[], []]);
  }
});

test('com a pasta, a extensão só escuta tool_call: barra o que sai, deixa passar o que fica e anota sem o caminho', opcoes, (t) => {
  const a = montar(t);
  const { tratadores, outros } = carregar(t, { KIT_CERCA_PASTA: a.pasta, KIT_CERCA_REGISTRO: a.registro });
  assert.deepEqual([Object.keys(tratadores), outros], [['tool_call'], []]);
  const chamar = (toolName, input) => tratadores.tool_call({ toolName, input }, { cwd: a.pasta });
  assert.equal(chamar('read', { path: 'LEIA.md' }), undefined);
  assert.equal(chamar('write', { path: 'saida/a.txt', content: '../gabarito.json' }), undefined);
  assert.equal(chamar('ls', {}), undefined);
  assert.equal(chamar('find', { pattern: '**/*.txt' }), undefined);
  assert.equal(fs.existsSync(a.registro), false, 'sem chamada barrada, o registro não é criado');
  assert.deepEqual(chamar('read', { path: '../gabarito.json' }), BARRADA);
  assert.deepEqual(chamar('write', { path: path.join(a.raiz, 'saida', 'FIM.txt'), content: 'x' }), BARRADA);
  assert.deepEqual(chamar('grep', { pattern: 'x', glob: '../*.json' }), BARRADA);
  assert.deepEqual(chamar('find', { pattern: '../*.json' }), BARRADA);
  assert.deepEqual(chamar('ls', 'texto'), BARRADA);
  // Ferramenta que a cerca não conhece passa, com qualquer argumento.
  assert.equal(chamar('rodar_testes', { fase: 1 }), undefined);
  assert.equal(chamar('bash', { command: 'cat ../gabarito.json' }), undefined);
  const linhas = linhasDe(a.registro);
  assert.deepEqual(linhas.map((l) => [l.ferramenta, l.campo]), [['read', 'path'], ['write', 'path'], ['grep', 'glob'], ['find', 'pattern'], ['ls', null]]);
  for (const linha of linhas) assert.deepEqual(Object.keys(linha), ['quando', 'ferramenta', 'campo']);
  const bruto = fs.readFileSync(a.registro, 'utf8');
  for (const trecho of ['gabarito', 'FIM.txt', path.basename(a.raiz)]) assert.equal(bruto.includes(trecho), false, trecho);
  // A resposta de uma chamada barrada só tem block e reason.
  assert.deepEqual(Object.keys(chamar('read', { path: '..' })), ['block', 'reason']);
});

test('falha fechada: decisão que lança, Pi aberto em outra pasta e registro que não pode ser gravado', opcoes, (t) => {
  const a = montar(t);
  // O registro aponta para dentro de um arquivo: gravar falha sempre.
  const { tratadores } = carregar(t, { KIT_CERCA_PASTA: a.pasta, KIT_CERCA_REGISTRO: path.join(a.raiz, 'gabarito.json', 'cerca.jsonl') });
  const queLanca = new Proxy({}, { get() { throw new Error('de propósito'); } });
  assert.deepEqual(tratadores.tool_call({ toolName: 'read', input: queLanca }, { cwd: a.pasta }), BARRADA);
  assert.deepEqual(tratadores.tool_call({ toolName: 'read', input: { path: '../gabarito.json' } }, { cwd: a.pasta }), BARRADA);
  assert.equal(tratadores.tool_call({ toolName: 'read', input: { path: 'LEIA.md' } }, { cwd: a.pasta }), undefined);
  assert.equal(fs.readFileSync(path.join(a.raiz, 'gabarito.json'), 'utf8'), '{}\n');

  // O Pi resolve caminho relativo a partir de outra pasta: as seis ferramentas ficam barradas, com um aviso só.
  const escritas = [];
  const original = process.stderr.write;
  process.stderr.write = (texto) => { escritas.push(String(texto)); return true; };
  try {
    for (const cwd of [a.raiz, undefined]) {
      assert.deepEqual(tratadores.tool_call({ toolName: 'read', input: { path: 'LEIA.md' } }, { cwd }), BARRADA);
      assert.deepEqual(tratadores.tool_call({ toolName: 'ls', input: {} }, { cwd }), BARRADA);
      assert.equal(tratadores.tool_call({ toolName: 'rodar_testes', input: {} }, { cwd }), undefined);
    }
    assert.deepEqual(tratadores.tool_call({ toolName: 'ls', input: {} }, undefined), BARRADA, 'sem contexto, barra');
    assert.equal(tratadores.tool_call({ toolName: 'rodar_testes', input: {} }, undefined), undefined);
  } finally {
    process.stderr.write = original;
  }
  assert.deepEqual(escritas, ['A cerca só vale para a pasta em que o Pi foi aberto. As ferramentas de arquivo ficam barradas.\n']);
});
