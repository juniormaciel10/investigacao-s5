import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lerLista, executarLinhaDeComando } from './permutar.mjs';
import { permutacaoExata } from './estatistica.mjs';

function fluxoDeTexto() {
  const partes = [];
  return { write: (texto) => partes.push(String(texto)), texto: () => partes.join('') };
}

function rodar(argumentos) {
  const saida = fluxoDeTexto();
  const erro = fluxoDeTexto();
  const codigo = executarLinhaDeComando(argumentos, { saida, erro });
  return { codigo, saida: saida.texto(), erro: erro.texto() };
}

test('lerLista: inteiros separados por vírgula, com espaços e lista vazia', () => {
  assert.deepEqual(lerLista('0,1,0,2'), [0, 1, 0, 2]);
  assert.deepEqual(lerLista(' 3, 10 ,0 '), [3, 10, 0]);
  assert.deepEqual(lerLista(''), []);
  assert.deepEqual(lerLista('7'), [7]);
  for (const ruim of ['1,,2', '1,', 'a', '1.5', '-1', '1e3', '0x10', '1 2', '99999999999999999999']) {
    assert.equal(lerLista(ruim), null, ruim);
  }
  assert.equal(lerLista(undefined), null);
});

test('linha de comando: escreve uma linha JSON com o resultado', () => {
  const r = rodar(['--a', '0,1,0,2', '--b', '3,1,4,2']);
  assert.equal(r.codigo, 0);
  assert.equal(r.erro, '');
  assert.ok(r.saida.endsWith('\n'));
  assert.equal(r.saida.trim().split('\n').length, 1);
  const lido = JSON.parse(r.saida);
  assert.deepEqual(Object.keys(lido), ['p', 'somaA', 'somaB', 'nA', 'nB', 'maneiras']);
  assert.deepEqual(lido, permutacaoExata([0, 1, 0, 2], [3, 1, 4, 2]));
  assert.deepEqual({ somaA: lido.somaA, somaB: lido.somaB, nA: lido.nA, nB: lido.nB, maneiras: lido.maneiras }, { somaA: 3, somaB: 10, nA: 4, nB: 4, maneiras: '70' });

  // A ordem das opções não importa, e um grupo vazio dá p igual a 1.
  assert.deepEqual(JSON.parse(rodar(['--b', '1,1,1', '--a', '0,0,0']).saida), { p: 0.1, somaA: 0, somaB: 3, nA: 3, nB: 3, maneiras: '20' });
  assert.deepEqual(JSON.parse(rodar(['--a', '', '--b', '1,2']).saida), { p: 1, somaA: 0, somaB: 3, nA: 0, nB: 2, maneiras: '1' });
});

test('linha de comando: --ajuda', () => {
  for (const opcao of ['--ajuda', '-h']) {
    const r = rodar([opcao]);
    assert.equal(r.codigo, 0);
    assert.match(r.saida, /node analise\/permutar\.mjs --a 0,1,0,2 --b 3,1,4,2/);
    assert.match(r.saida, /Código de saída/);
    assert.equal(r.erro, '');
  }
});

test('linha de comando: erros de uso dão código 2 e nada na saída', () => {
  const casos = [
    [[], /Faltam as opções --a e --b/],
    [['--a', '1,2'], /Faltam as opções --a e --b/],
    [['--a', '1,2', '--b'], /sem valor: --b/],
    [['--a', '1,x', '--b', '1'], /--a pede inteiros/],
    [['--a', '1', '--b', '-1'], /--b pede inteiros/],
    [['--a', '1', '--b', '2.5'], /--b pede inteiros/],
    [['--a', '1', '--a', '2', '--b', '1'], /--a veio mais de uma vez/],
    [['--a', '1', '--b', '1', '--c', '1'], /Opção desconhecida ou sem valor: --c/],
    [['1,2', '3,4'], /Opção desconhecida ou sem valor: 1,2/],
  ];
  for (const [argumentos, mensagem] of casos) {
    const r = rodar(argumentos);
    assert.equal(r.codigo, 2, argumentos.join(' '));
    assert.equal(r.saida, '');
    assert.match(r.erro, mensagem);
    assert.match(r.erro, /Use --ajuda/);
  }
});

test('linha de comando: chamada como programa', () => {
  const roteiro = fileURLToPath(new URL('./permutar.mjs', import.meta.url));
  const bom = spawnSync(process.execPath, [roteiro, '--a', '0,0,0', '--b', '1,1,1'], { encoding: 'utf8' });
  assert.equal(bom.status, 0);
  assert.deepEqual(JSON.parse(bom.stdout), { p: 0.1, somaA: 0, somaB: 3, nA: 3, nB: 3, maneiras: '20' });
  const ruim = spawnSync(process.execPath, [roteiro, '--a', '0,0,0'], { encoding: 'utf8' });
  assert.equal(ruim.status, 2);
  assert.equal(ruim.stdout, '');
  assert.match(ruim.stderr, /Faltam/);
});
