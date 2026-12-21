import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolverDentro } from './caixa.mjs';

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'caixa-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

test('caminho relativo dentro da base resolve para absoluto', (t) => {
  const base = pastaTemporaria(t);
  assert.equal(resolverDentro(base, 'a/b.txt'), path.join(base, 'a', 'b.txt'));
  assert.equal(resolverDentro(base, './a/../c.txt'), path.join(base, 'c.txt'));
  assert.equal(resolverDentro(base, '.'), path.resolve(base));
});

test('caminho absoluto dentro da base e aceito', (t) => {
  const base = pastaTemporaria(t);
  const alvo = path.join(base, 'saida', 'x.txt');
  assert.equal(resolverDentro(base, alvo), alvo);
});

test('recusa saida por dois pontos', (t) => {
  const base = pastaTemporaria(t);
  assert.throws(() => resolverDentro(base, '../fora.txt'), /fora da pasta/);
  assert.throws(() => resolverDentro(base, 'a/../../fora.txt'), /fora da pasta/);
  assert.throws(() => resolverDentro(base, '..'), /fora da pasta/);
});

test('recusa caminho absoluto fora da base', (t) => {
  const base = pastaTemporaria(t);
  assert.throws(() => resolverDentro(base, path.join(os.tmpdir(), 'outro.txt')), /fora da pasta/);
  assert.throws(() => resolverDentro(base, path.parse(base).root), /fora da pasta/);
});

test('recusa pasta vizinha com o mesmo prefixo no nome', (t) => {
  const base = pastaTemporaria(t);
  assert.throws(() => resolverDentro(base, `../${path.basename(base)}-vizinha/x.txt`), /fora da pasta/);
});

test('recusa texto vazio, caractere nulo e tipos errados', (t) => {
  const base = pastaTemporaria(t);
  assert.throws(() => resolverDentro(base, ''), TypeError);
  assert.throws(() => resolverDentro(base, 5), TypeError);
  assert.throws(() => resolverDentro('', 'a'), TypeError);
  assert.throws(() => resolverDentro(base, 'a\0b'), /nulo/);
});

test('recusa link simbolico que leva para fora', (t) => {
  const base = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  fs.writeFileSync(path.join(fora, 'segredo.txt'), 'x');
  try {
    fs.symlinkSync(fora, path.join(base, 'atalho'), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  assert.throws(() => resolverDentro(base, 'atalho/segredo.txt'), /por um link/);
  assert.throws(() => resolverDentro(base, 'atalho/novo/arquivo.txt'), /por um link/);
});

test('aceita link simbolico que fica dentro da base', (t) => {
  const base = pastaTemporaria(t);
  fs.mkdirSync(path.join(base, 'real'));
  try {
    fs.symlinkSync(path.join(base, 'real'), path.join(base, 'atalho'), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  assert.equal(resolverDentro(base, 'atalho/x.txt'), path.join(base, 'atalho', 'x.txt'));
});
