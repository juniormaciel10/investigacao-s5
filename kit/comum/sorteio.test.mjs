import test from 'node:test';
import assert from 'node:assert/strict';
import { criarSorteio } from './sorteio.mjs';

const sequencia = (semente) => {
  const s = criarSorteio(semente);
  return [s.inteiro(0, 1000), s.inteiro(0, 1000), s.palavra(6), s.escolher(['a', 'b', 'c']), s.embaralhar([1, 2, 3, 4, 5])];
};

test('a mesma semente da a mesma sequencia', () => {
  assert.deepEqual(sequencia(42), sequencia(42));
  assert.deepEqual(sequencia('texto'), sequencia('texto'));
});

test('sementes diferentes dao sequencias diferentes', () => {
  assert.notDeepEqual(sequencia(1), sequencia(2));
  assert.notDeepEqual(sequencia('a'), sequencia('b'));
});

test('inteiro fica dentro das pontas e alcanca as duas', () => {
  const s = criarSorteio(7);
  const vistos = new Set();
  for (let i = 0; i < 500; i++) {
    const n = s.inteiro(3, 6);
    assert.ok(Number.isInteger(n) && n >= 3 && n <= 6);
    vistos.add(n);
  }
  assert.deepEqual([...vistos].sort(), [3, 4, 5, 6]);
  assert.equal(s.inteiro(5, 5), 5);
  assert.throws(() => s.inteiro(2, 1), RangeError);
});

test('escolher devolve elemento da lista', () => {
  const s = criarSorteio(9);
  const lista = ['x', 'y', 'z'];
  for (let i = 0; i < 50; i++) assert.ok(lista.includes(s.escolher(lista)));
  assert.throws(() => s.escolher([]), RangeError);
});

test('embaralhar devolve permutacao sem mexer na original', () => {
  const s = criarSorteio(11);
  const original = [1, 2, 3, 4, 5, 6, 7, 8];
  const copia = [...original];
  const saida = s.embaralhar(original);
  assert.deepEqual(original, copia);
  assert.deepEqual([...saida].sort((a, b) => a - b), copia);
  assert.notDeepEqual(saida, copia);
});

test('palavra tem o tamanho pedido e so letras minusculas sem acento', () => {
  const s = criarSorteio(13);
  for (let t = 1; t <= 12; t++) {
    const p = s.palavra(t);
    assert.equal(p.length, t);
    assert.match(p, /^[a-z]+$/);
  }
  assert.throws(() => s.palavra(0), RangeError);
});
