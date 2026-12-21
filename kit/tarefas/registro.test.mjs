import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TAREFAS, NOMES_DAS_TAREFAS } from './registro.mjs';
import { gerarT1, verificarT1 } from './t1.mjs';
import { gerarT3, verificarT3 } from './t3.mjs';
import { gerarT4, verificarT4 } from './t4.mjs';

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'registro-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

// Lê todos os arquivos da pasta, por caminho relativo.
function conteudoDaPasta(pasta) {
  const saida = {};
  for (const nome of fs.readdirSync(pasta, { recursive: true }).map(String).sort()) {
    const caminho = path.join(pasta, nome);
    if (fs.statSync(caminho).isFile()) saida[nome.split(path.sep).join('/')] = fs.readFileSync(caminho, 'utf8');
  }
  return saida;
}

test('o registro traz t1, t8, t4 e t3, cada uma com descricao, gerar e verificar', () => {
  assert.deepEqual(NOMES_DAS_TAREFAS, ['t1', 't8', 't4', 't3']);
  assert.deepEqual(Object.keys(TAREFAS), ['t1', 't8', 't4', 't3']);
  for (const tarefa of Object.values(TAREFAS)) {
    assert.ok(typeof tarefa.descricao === 'string' && tarefa.descricao.length > 10);
    assert.equal(typeof tarefa.gerar, 'function');
    assert.equal(typeof tarefa.verificar, 'function');
    assert.equal(typeof tarefa.conferir, 'function');
  }
  assert.ok(Object.isFrozen(TAREFAS));
});

test('cada entrada gera e verifica igual a funcao da tarefa', (t) => {
  const casos = [
    ['t1', 6, undefined, (pasta) => gerarT1({ pasta, semente: 7, passos: 6 }), verificarT1],
    ['t8', 6, undefined, (pasta) => gerarT1({ pasta, semente: 7, passos: 6, narrada: true }), verificarT1],
    ['t1', 6, { lastro: { caracteres: 2000, passos: 4 } }, (pasta) => gerarT1({ pasta, semente: 7, passos: 6, lastro: { caracteres: 2000, passos: 4 } }), verificarT1],
    ['t8', 6, { lastro: { caracteres: 800 } }, (pasta) => gerarT1({ pasta, semente: 7, passos: 6, narrada: true, lastro: { caracteres: 800 } }), verificarT1],
    ['t4', 12, undefined, (pasta) => gerarT4({ pasta, semente: 7, itens: 12 }), verificarT4],
    ['t4', 12, { partes: 3, prompt: 'ate-o-fim' }, (pasta) => gerarT4({ pasta, semente: 7, itens: 12, partes: 3, prompt: 'ate-o-fim' }), verificarT4],
    ['t3', 9, undefined, (pasta) => gerarT3({ pasta, semente: 7, arquivos: 9 }), verificarT3],
    ['t3', 9, { prompt: 'ate-o-fim' }, (pasta) => gerarT3({ pasta, semente: 7, arquivos: 9, prompt: 'ate-o-fim' }), verificarT3],
  ];
  for (const [nome, tamanho, opcoes, direto, verificar] of casos) {
    const pastaRegistro = pastaTemporaria(t);
    const pastaDireta = pastaTemporaria(t);
    const peloRegistro = TAREFAS[nome].gerar({ pasta: pastaRegistro, semente: 7, tamanho, opcoes });
    const esperado = direto(pastaDireta);
    assert.deepEqual(peloRegistro, esperado, nome);
    assert.deepEqual(conteudoDaPasta(pastaRegistro), conteudoDaPasta(pastaDireta), nome);

    const antes = TAREFAS[nome].verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito });
    assert.deepEqual(antes, verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito }));
    assert.deepEqual([antes.total, antes.feitos, antes.percorrida], [tamanho, 0, false]);

    // Com os arquivos do gabarito gravados, a tarefa sai concluída.
    for (const [arquivo, conteudo] of Object.entries(peloRegistro.gabarito.arquivos)) {
      fs.writeFileSync(path.join(pastaRegistro, ...arquivo.split('/')), conteudo);
    }
    const depois = TAREFAS[nome].verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito });
    assert.deepEqual([depois.feitos, depois.certos, depois.percorrida, depois.concluida], [tamanho, tamanho, true, true], nome);
  }
});

test('t1 e t8 mandam os prompts de sempre', (t) => {
  const t1 = TAREFAS.t1.gerar({ pasta: pastaTemporaria(t), semente: 1, tamanho: 3 });
  const t8 = TAREFAS.t8.gerar({ pasta: pastaTemporaria(t), semente: 1, tamanho: 3 });
  assert.ok(t1.prompt.endsWith('até concluir a tarefa inteira.'));
  assert.equal(t8.prompt, `${t1.prompt} Antes de cada passo, escreva uma frase dizendo o que vai fazer.`);
  assert.deepEqual(t1.gabarito, t8.gabarito);
});

test('tamanho e opcoes invalidos sao recusados sem gravar nada', (t) => {
  const pasta = pastaTemporaria(t);
  for (const nome of NOMES_DAS_TAREFAS) {
    assert.throws(() => TAREFAS[nome].conferir({ tamanho: 0 }), RangeError);
    assert.throws(() => TAREFAS[nome].conferir({ tamanho: 4, opcoes: { outra: 1 } }), /não conhece a opção "outra"/);
    assert.throws(() => TAREFAS[nome].conferir({ tamanho: 4, opcoes: 'texto' }), TypeError);
    assert.throws(() => TAREFAS[nome].gerar({ pasta, semente: 1, tamanho: 4, opcoes: { outra: 1 } }), RangeError);
    assert.doesNotThrow(() => TAREFAS[nome].conferir({ tamanho: 4 }));
    assert.doesNotThrow(() => TAREFAS[nome].conferir({ tamanho: 4, opcoes: {} }));
  }
  assert.throws(() => TAREFAS.t1.conferir({ tamanho: 4, opcoes: { prompt: 'ate-o-fim' } }), /não conhece a opção "prompt"; ela aceita: lastro/);
  assert.throws(() => TAREFAS.t1.conferir({ tamanho: 4, opcoes: { lastro: { caracteres: 10 } } }), /lastro\.caracteres/);
  assert.throws(() => TAREFAS.t8.conferir({ tamanho: 4, opcoes: { lastro: { caracteres: 1000, passos: 5 } } }), /lastro\.passos/);
  assert.throws(() => TAREFAS.t1.gerar({ pasta, semente: 1, tamanho: 4, opcoes: { lastro: 'sim' } }), TypeError);
  assert.doesNotThrow(() => TAREFAS.t1.conferir({ tamanho: 4, opcoes: { lastro: { caracteres: 1000, passos: 4 } } }));
  assert.throws(() => TAREFAS.t3.conferir({ tamanho: 4, opcoes: { partes: 2 } }), /ela aceita: prompt/);
  assert.throws(() => TAREFAS.t4.conferir({ tamanho: 4, opcoes: { partes: 5 } }), /partes/);
  assert.throws(() => TAREFAS.t4.conferir({ tamanho: 4, opcoes: { prompt: 'longo' } }), /prompt/);
  assert.throws(() => TAREFAS.t3.conferir({ tamanho: 4, opcoes: { prompt: 'longo' } }), /prompt/);
  assert.doesNotThrow(() => TAREFAS.t4.conferir({ tamanho: 2 }));
  assert.doesNotThrow(() => TAREFAS.t4.conferir({ tamanho: 40, opcoes: { partes: 8, prompt: 'ate-o-fim' } }));
  assert.deepEqual(fs.readdirSync(pasta), []);
});
