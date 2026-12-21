import test from 'node:test';
import assert from 'node:assert/strict';
import { custo, custoDetalhado, ehNoturno, precoDe, TABELA } from './custo.mjs';

const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} != ${b}`);
const MILHAO = { entrada: 1_000_000, cache: 1_000_000, saida: 1_000_000, raciocinio: 250_000 };
// 15:00 em Brasília.
const DE_DIA = '2025-03-10T18:00:00.000Z';

test('tabela: S5, S5-br-sp 30% acima e S5-nano', () => {
  assert.deepEqual(TABELA.s5, { entrada: 0.5, cache: 0.05, saida: 2.5 });
  perto(TABELA['s5-br-sp'].entrada, 0.65);
  perto(TABELA['s5-br-sp'].cache, 0.065);
  perto(TABELA['s5-br-sp'].saida, 3.25);
  assert.deepEqual(TABELA['s5-nano'], { entrada: 0.1, cache: 0.01, saida: 0.6 });
});

test('custo de um milhão de cada tipo, de dia, nos três modelos', () => {
  perto(custo({ modelo: 'S5', uso: MILHAO, quando: DE_DIA }), 0.5 + 0.05 + 2.5);
  perto(custo({ modelo: 'S5-br-sp', uso: MILHAO, quando: DE_DIA }), (0.5 + 0.05 + 2.5) * 1.3);
  perto(custo({ modelo: 'S5-nano', uso: MILHAO, quando: DE_DIA }), 0.1 + 0.01 + 0.6);
});

test('o nome do modelo vale em minúsculas e com espaços nas pontas', () => {
  perto(custo({ modelo: ' s5 ', uso: MILHAO, quando: DE_DIA }), 3.05);
  assert.equal(precoDe('S5-NANO'), TABELA['s5-nano']);
  assert.equal(precoDe('outro-modelo'), null);
});

test('os tokens de raciocínio já estão na saída e não são cobrados duas vezes', () => {
  const semRaciocinio = custo({ modelo: 'S5', uso: { entrada: 0, cache: 0, saida: 1000, raciocinio: 0 }, quando: DE_DIA });
  const comRaciocinio = custo({ modelo: 'S5', uso: { entrada: 0, cache: 0, saida: 1000, raciocinio: 900 }, quando: DE_DIA });
  perto(semRaciocinio, comRaciocinio);
  perto(semRaciocinio, 0.0025);
});

test('desconto noturno de 30% só na entrada fora do cache e na saída', () => {
  // 23:00 em Brasília.
  const d = custoDetalhado({ modelo: 'S5', uso: MILHAO, quando: '2025-03-11T02:00:00.000Z' });
  assert.equal(d.noturno, true);
  perto(d.entrada, 0.35);
  perto(d.cache, 0.05);
  perto(d.saida, 1.75);
  perto(d.total, 0.35 + 0.05 + 1.75);
});

test('limites do horário noturno: começa às 22:00 e acaba às 06:00 de Brasília', () => {
  assert.equal(ehNoturno('2025-03-11T00:59:59.000Z'), false); // 21:59:59
  assert.equal(ehNoturno('2025-03-11T01:00:00.000Z'), true); // 22:00
  assert.equal(ehNoturno('2025-03-11T08:59:59.000Z'), true); // 05:59:59
  assert.equal(ehNoturno('2025-03-11T09:00:00.000Z'), false); // 06:00
  assert.equal(ehNoturno(new Date('2025-03-11T03:00:00.000Z')), true); // meia-noite
  assert.equal(ehNoturno('2025-03-10T21:00:00-03:00'), false);
  assert.equal(ehNoturno('2025-03-10T22:30:00-03:00'), true);
});

test('sem quando vale o preço cheio; uso ausente ou inválido conta zero', () => {
  perto(custo({ modelo: 'S5', uso: MILHAO }), 3.05);
  assert.equal(custoDetalhado({ modelo: 'S5', uso: MILHAO }).noturno, false);
  assert.equal(custo({ modelo: 'S5', uso: null }), 0);
  assert.equal(custo({ modelo: 'S5', uso: { entrada: -5, cache: Number.NaN, saida: undefined } }), 0);
});

test('modelo fora da tabela e data inválida lançam erro', () => {
  assert.throws(() => custo({ modelo: 'gpt-x', uso: MILHAO }), /sem preço/);
  assert.throws(() => custo({ modelo: 'S5', uso: MILHAO, quando: 'ontem' }), /data válida/);
});
