import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { newcombe, compararTaxas, lerGrupo, executarLinhaDeComando } from './diferenca.mjs';
import { wilson, fisherExato } from './estatistica.mjs';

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

const perto = (valor, esperado, folga = 5e-5) => assert.ok(Math.abs(valor - esperado) <= folga, `${valor} longe de ${esperado}`);

test('newcombe: o exemplo publicado por Newcombe (56 em 70 contra 48 em 80)', () => {
  // Newcombe, Statistics in Medicine 17 (1998), método 10: diferença 0,2000, intervalo de 0,0524 a 0,3339.
  const r = newcombe(56, 70, 48, 80);
  perto(r.diferenca, 0.2, 1e-12);
  perto(r.inferior, 0.0524);
  perto(r.superior, 0.3339);
  assert.deepEqual(r.a, wilson(56, 70));
  assert.deepEqual(r.b, wilson(48, 80));
});

test('newcombe: taxas iguais dão intervalo em volta de zero, com a largura feita à mão', () => {
  // 72 em 300: Wilson de 0,19515 a 0,29142. Limite de cima: raiz(0,05142² + 0,04485²) = 0,0682.
  const soma = newcombe(72, 300, 72, 300);
  assert.equal(soma.diferenca, 0);
  perto(soma.superior, 0.0682, 1e-4);
  perto(soma.inferior, -0.0682, 1e-4);
  // 36 em 150: Wilson de 0,17869 a 0,31429. Limite de cima: raiz(0,07429² + 0,06131²) = 0,0963.
  const porModelo = newcombe(36, 150, 36, 150);
  perto(porModelo.superior, 0.0963, 1e-4);
  perto(porModelo.inferior, -0.0963, 1e-4);
});

test('newcombe: trocar os grupos espelha o intervalo', () => {
  const ida = newcombe(10, 150, 31, 140);
  const volta = newcombe(31, 140, 10, 150);
  perto(ida.diferenca, -volta.diferenca, 1e-12);
  perto(ida.inferior, -volta.superior, 1e-12);
  perto(ida.superior, -volta.inferior, 1e-12);
});

test('newcombe: extremos ficam entre -1 e 1, e grupo vazio não tem diferença', () => {
  const tudo = newcombe(5, 5, 0, 5);
  assert.equal(tudo.diferenca, 1);
  assert.equal(tudo.superior, 1);
  assert.ok(tudo.inferior > 0 && tudo.inferior < 1);
  const nada = newcombe(0, 40, 0, 40);
  assert.equal(nada.diferenca, 0);
  assert.ok(nada.superior > 0 && nada.superior < 0.1);
  assert.deepEqual(newcombe(0, 0, 3, 10), { a: wilson(0, 0), b: wilson(3, 10), diferenca: null, inferior: null, superior: null });
  assert.throws(() => newcombe(3, 2, 1, 2), RangeError);
});

test('compararTaxas: os quatro casos', () => {
  // Diferença grande a favor do segundo: p pequeno, primeiro acima.
  const acima = compararTaxas(63, 100, 24, 100);
  assert.equal(acima.caso, 'acima');
  assert.equal(acima.p, fisherExato(63, 37, 24, 76));
  assert.ok(acima.p < 0.001);
  assert.equal(compararTaxas(24, 100, 63, 100).caso, 'abaixo');
  // Taxas iguais com 300 por grupo: o limite de cima (6,8 pontos) fica abaixo da margem de 10.
  const dentro = compararTaxas(72, 300, 72, 300);
  assert.equal(dentro.caso, 'dentro da margem');
  assert.equal(dentro.p, 1);
  assert.equal(dentro.margem, 0.1);
  // As mesmas taxas com 40 por grupo: o intervalo passa da margem.
  assert.equal(compararTaxas(10, 40, 10, 40).caso, 'inconclusivo');
  // A margem muda a leitura, não o intervalo nem o p.
  const estreita = compararTaxas(72, 300, 72, 300, { margem: 0.05 });
  assert.equal(estreita.caso, 'inconclusivo');
  assert.equal(estreita.superior, dentro.superior);
  assert.equal(estreita.p, dentro.p);
});

test('compararTaxas: o limite de cima igual à margem não cabe na margem', () => {
  const r = compararTaxas(72, 300, 72, 300);
  assert.equal(compararTaxas(72, 300, 72, 300, { margem: r.superior }).caso, 'inconclusivo');
  assert.equal(compararTaxas(72, 300, 72, 300, { margem: r.superior + 1e-9 }).caso, 'dentro da margem');
});

test('compararTaxas: grupo vazio e margem inválida', () => {
  const vazio = compararTaxas(0, 0, 3, 10);
  assert.equal(vazio.caso, 'sem dados');
  assert.equal(vazio.p, null);
  for (const margem of [0, -0.1, 1.5, NaN, '0.1']) assert.throws(() => compararTaxas(1, 10, 2, 10, { margem }), RangeError);
});

test('lerGrupo: k/n com inteiros, k até n', () => {
  assert.deepEqual(lerGrupo('36/150'), { k: 36, n: 150 });
  assert.deepEqual(lerGrupo(' 0 / 0 '), { k: 0, n: 0 });
  for (const ruim of ['36', '36/', '/150', '151/150', '3.5/10', '-1/10', '1/10/2', 'a/b', '', '99999999999999999999/99999999999999999999']) {
    assert.equal(lerGrupo(ruim), null, ruim);
  }
  assert.equal(lerGrupo(undefined), null);
});

test('linha de comando: escreve uma linha JSON com a comparação', () => {
  const r = rodar(['--a', '72/300', '--b', '60/300']);
  assert.equal(r.codigo, 0);
  assert.equal(r.erro, '');
  assert.equal(r.saida.trim().split('\n').length, 1);
  const lido = JSON.parse(r.saida);
  assert.deepEqual(Object.keys(lido), ['a', 'b', 'diferenca', 'inferior', 'superior', 'p', 'margem', 'caso']);
  assert.deepEqual(lido, JSON.parse(JSON.stringify(compararTaxas(72, 300, 60, 300))));
  const comMargem = JSON.parse(rodar(['--b', '60/300', '--margem', '5', '--a', '72/300']).saida);
  assert.equal(comMargem.margem, 0.05);
  assert.equal(comMargem.superior, lido.superior);
});

test('linha de comando: erros de uso saem com código 2 e sem nada na saída', () => {
  const casos = [
    [],
    ['--a', '1/10'],
    ['--a', '1/10', '--b'],
    ['--a', '1/10', '--b', '11/10'],
    ['--a', '1/10', '--a', '2/10', '--b', '3/10'],
    ['--a', '1/10', '--b', '3/10', '--margem', '0'],
    ['--a', '1/10', '--b', '3/10', '--margem', '101'],
    ['--a', '1/10', '--b', '3/10', '--margem', 'dez'],
    ['--a', '1/10', '--b', '3/10', '--outra', '1'],
    ['1/10', '3/10'],
  ];
  for (const argumentos of casos) {
    const r = rodar(argumentos);
    assert.equal(r.codigo, 2, argumentos.join(' '));
    assert.equal(r.saida, '');
    assert.match(r.erro, /--ajuda/);
  }
});

test('linha de comando: --ajuda mostra o uso', () => {
  const r = rodar(['--ajuda']);
  assert.equal(r.codigo, 0);
  assert.match(r.saida, /Newcombe/);
  assert.match(r.saida, /dentro da margem/);
});

test('linha de comando: roda como programa', () => {
  const programa = fileURLToPath(new URL('./diferenca.mjs', import.meta.url));
  const certo = spawnSync(process.execPath, [programa, '--a', '36/150', '--b', '36/150'], { encoding: 'utf8' });
  assert.equal(certo.status, 0);
  assert.equal(JSON.parse(certo.stdout).caso, 'dentro da margem');
  const errado = spawnSync(process.execPath, [programa, '--a', 'x'], { encoding: 'utf8' });
  assert.equal(errado.status, 2);
  assert.equal(errado.stdout, '');
});
