import test from 'node:test';
import assert from 'node:assert/strict';
import { lerChave } from './chave.mjs';

test('lerChave devolve o valor da variavel e lanca erro claro se faltar', () => {
  const antes = process.env.MARITACA_API_KEY;
  try {
    process.env.MARITACA_API_KEY = '  valor-de-teste  ';
    assert.equal(lerChave(), 'valor-de-teste');
    delete process.env.MARITACA_API_KEY;
    assert.throws(() => lerChave(), /MARITACA_API_KEY/);
    process.env.MARITACA_API_KEY = '   ';
    assert.throws(() => lerChave(), /MARITACA_API_KEY/);
  } finally {
    if (antes === undefined) delete process.env.MARITACA_API_KEY;
    else process.env.MARITACA_API_KEY = antes;
  }
});
