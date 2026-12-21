import test from 'node:test';
import assert from 'node:assert/strict';
import { wilson, fisherExato, mediana, diferencaPareada, sobrevivencia } from './estatistica.mjs';

const perto = (a, b, folga = 1e-4) => assert.ok(Math.abs(a - b) < folga, `${a} != ${b}`);

test('wilson: valores conhecidos', () => {
  const meio = wilson(5, 10);
  assert.equal(meio.p, 0.5);
  perto(meio.inferior, 0.2366);
  perto(meio.superior, 0.7634);
  const zero = wilson(0, 3);
  assert.equal(zero.inferior, 0);
  perto(zero.superior, 0.5615);
  const todos = wilson(20, 20);
  assert.equal(todos.superior, 1);
  perto(todos.inferior, 0.8389);
  const um = wilson(1, 20);
  perto(um.inferior, 0.0089);
  perto(um.superior, 0.2361);
});

test('wilson: n zero devolve nulos e entrada errada lança erro', () => {
  assert.deepEqual(wilson(0, 0), { k: 0, n: 0, p: null, inferior: null, superior: null });
  assert.throws(() => wilson(3, 2), RangeError);
  assert.throws(() => wilson(-1, 2), RangeError);
  assert.throws(() => wilson(1.5, 2), RangeError);
});

test('fisherExato: valores conhecidos', () => {
  const extremo = fisherExato(0, 240, 21, 219);
  assert.ok(extremo > 0 && extremo < 1e-6, `p = ${extremo}`);
  assert.equal(fisherExato(3, 1, 1, 3).toFixed(4), '0.4857');
  assert.equal(fisherExato(1, 3, 3, 1).toFixed(4), '0.4857');
  assert.equal(fisherExato(5, 5, 5, 5), 1);
  perto(fisherExato(1, 9, 11, 3), 0.0027594, 1e-6);
  perto(fisherExato(0, 30, 3, 27), 0.2372881, 1e-6);
});

test('fisherExato: a ordem dos grupos e a troca de sucesso por fracasso não mudam o p', () => {
  const p = fisherExato(2, 28, 9, 21);
  perto(fisherExato(9, 21, 2, 28), p, 1e-12);
  perto(fisherExato(28, 2, 21, 9), p, 1e-12);
  perto(fisherExato(2, 9, 28, 21), p, 1e-12);
  assert.ok(p > 0 && p < 1);
});

test('fisherExato: linha ou coluna zerada dá 1, tabela grande não estoura e entrada errada lança erro', () => {
  assert.equal(fisherExato(0, 0, 3, 7), 1);
  assert.equal(fisherExato(3, 7, 0, 0), 1);
  assert.equal(fisherExato(0, 10, 0, 10), 1);
  assert.equal(fisherExato(10, 0, 10, 0), 1);
  assert.equal(fisherExato(0, 0, 0, 0), 1);
  const grande = fisherExato(1000, 9000, 1200, 8800);
  assert.ok(Number.isFinite(grande) && grande > 0 && grande < 1e-4, `p = ${grande}`);
  assert.equal(fisherExato(5000, 5000, 5000, 5000), 1);
  assert.throws(() => fisherExato(-1, 2, 3, 4), RangeError);
  assert.throws(() => fisherExato(1.5, 2, 3, 4), RangeError);
  assert.throws(() => fisherExato(1, 2, 3), RangeError);
  assert.throws(() => fisherExato('1', 2, 3, 4), RangeError);
});

test('mediana: ímpar, par, vazia e valores que não são números', () => {
  assert.equal(mediana([3, 1, 2]), 2);
  assert.equal(mediana([4, 1, 3, 2]), 2.5);
  assert.equal(mediana([]), null);
  assert.equal(mediana([null, 5, undefined, Number.NaN]), 5);
});

test('diferencaPareada: média certa, intervalo em volta dela e mesmo resultado com a mesma semente', () => {
  const pares = [
    { a: 0, b: 1 }, { a: 0, b: 1 }, { a: 0, b: 1 }, { a: 1, b: 1 }, { a: 0, b: 0 },
    { a: 0, b: 1 }, { a: 1, b: 0 }, { a: 0, b: 1 }, { a: 0, b: 1 }, { a: 0, b: 1 },
  ];
  const r = diferencaPareada(pares, { semente: 7, reamostras: 2000 });
  assert.equal(r.n, 10);
  perto(r.media, 0.6);
  assert.ok(r.inferior <= r.media && r.media <= r.superior);
  assert.ok(r.inferior > 0, 'com 7 pares a favor e 1 contra, o intervalo fica acima de zero');
  assert.ok(r.superior <= 1);
  assert.deepEqual(diferencaPareada(pares, { semente: 7, reamostras: 2000 }), r);
  const outra = diferencaPareada(pares, { semente: 8, reamostras: 2000 });
  assert.equal(outra.media, r.media);
});

test('diferencaPareada: aceita pares em lista, diferença constante dá intervalo de largura zero', () => {
  const r = diferencaPareada([[1, 3], [2, 4], [5, 7]], { reamostras: 500 });
  assert.equal(r.media, 2);
  assert.equal(r.inferior, 2);
  assert.equal(r.superior, 2);
});

test('diferencaPareada: lista vazia e par incompleto', () => {
  assert.equal(diferencaPareada([]).media, null);
  assert.throws(() => diferencaPareada([{ a: 1 }]), TypeError);
  assert.throws(() => diferencaPareada('x'), TypeError);
});

test('sobrevivencia: fração ainda trabalhando sem empurrão a cada passo', () => {
  const base = { config: { passos: 4 }, infraestrutura: { falhou: false } };
  const execucoes = [
    { ...base, concluiuSemEmpurrao: true, passosNaPrimeiraParada: null },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 2 },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 0 },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 3 },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 1, infraestrutura: { falhou: true } },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: null },
  ];
  const r = sobrevivencia(execucoes);
  assert.equal(r.n, 4);
  assert.equal(r.excluidas, 2);
  assert.equal(r.total, 4);
  assert.deepEqual(r.curva, [
    { passo: 1, trabalhando: 3, fracao: 0.75 },
    { passo: 2, trabalhando: 3, fracao: 0.75 },
    { passo: 3, trabalhando: 2, fracao: 0.5 },
    { passo: 4, trabalhando: 1, fracao: 0.25 },
  ]);
});

test('sobrevivencia: tarefas de comprimentos diferentes e lista vazia', () => {
  const r = sobrevivencia([
    { config: { passos: 2 }, concluiuSemEmpurrao: true },
    { config: { passos: 3 }, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 2 },
  ]);
  assert.deepEqual(r.curva.map((c) => c.fracao), [1, 1, 0]);
  assert.deepEqual(sobrevivencia([]), { n: 0, excluidas: 0, total: 0, curva: [] });
});
