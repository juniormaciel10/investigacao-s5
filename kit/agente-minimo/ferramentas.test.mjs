import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarExecutor, FERRAMENTAS_PADRAO, FERRAMENTA_RODAR_TESTES, TEXTO_INDISPONIVEL } from './ferramentas.mjs';

function pastaDeTeste(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-ferramentas-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

const j = (objeto) => JSON.stringify(objeto);

test('definições: read, write e ls com os parâmetros do Pi, e rodar_testes à parte', () => {
  assert.deepEqual(FERRAMENTAS_PADRAO.map((f) => f.nome), ['read', 'write', 'ls']);
  assert.deepEqual(Object.keys(FERRAMENTAS_PADRAO[0].parametros.properties), ['path', 'offset', 'limit']);
  assert.deepEqual(FERRAMENTAS_PADRAO[0].parametros.required, ['path']);
  assert.deepEqual(Object.keys(FERRAMENTAS_PADRAO[1].parametros.properties), ['path', 'content']);
  assert.deepEqual(FERRAMENTAS_PADRAO[1].parametros.required, ['path', 'content']);
  assert.deepEqual(Object.keys(FERRAMENTAS_PADRAO[2].parametros.properties), ['path']);
  assert.equal(FERRAMENTA_RODAR_TESTES.nome, 'rodar_testes');
});

test('write cria pastas, substitui o conteúdo e read devolve o que foi gravado', async (t) => {
  const pasta = pastaDeTeste(t);
  const executar = criarExecutor({ pastaTarefa: pasta });
  const w = await executar('write', j({ path: 'saida/sub/a.txt', content: 'olá\n' }));
  assert.deepEqual(w, { texto: 'Gravado: saida/sub/a.txt (5 bytes).', erro: false, invalida: false });
  assert.equal(fs.readFileSync(path.join(pasta, 'saida', 'sub', 'a.txt'), 'utf8'), 'olá\n');
  await executar('write', j({ path: 'saida/sub/a.txt', content: 'novo' }));
  assert.deepEqual(await executar('read', j({ path: 'saida/sub/a.txt' })), { texto: 'novo', erro: false, invalida: false });
  const vazio = await executar('write', j({ path: 'vazio.txt', content: '' }));
  assert.equal(vazio.erro, false);
  assert.equal((await executar('read', j({ path: 'vazio.txt' }))).texto, '');
});

test('read com offset e limit, e aviso quando sobra arquivo', async (t) => {
  const pasta = pastaDeTeste(t);
  const executar = criarExecutor({ pastaTarefa: pasta });
  fs.writeFileSync(path.join(pasta, 'dez.txt'), Array.from({ length: 10 }, (_, i) => `linha ${i + 1}`).join('\n'));
  const r = await executar('read', j({ path: 'dez.txt', offset: 3, limit: 2 }));
  assert.equal(r.texto, 'linha 3\nlinha 4\n\n[Mostradas as linhas 3 a 4 de 10. Use offset=5 para continuar.]');
  assert.equal((await executar('read', j({ path: 'dez.txt', offset: 9 }))).texto, 'linha 9\nlinha 10');
  const alem = await executar('read', j({ path: 'dez.txt', offset: 50 }));
  assert.equal(alem.erro, true);
  assert.match(alem.texto, /passa do fim/);
});

test('read corta em 2000 linhas e em 50 KB', async (t) => {
  const pasta = pastaDeTeste(t);
  const executar = criarExecutor({ pastaTarefa: pasta });
  fs.writeFileSync(path.join(pasta, 'longo.txt'), Array.from({ length: 2500 }, (_, i) => `l${i + 1}`).join('\n'));
  const longo = await executar('read', j({ path: 'longo.txt' }));
  assert.match(longo.texto, /\[Mostradas as linhas 1 a 2000 de 2500\. Use offset=2001 para continuar\.\]$/);
  fs.writeFileSync(path.join(pasta, 'largo.txt'), Array.from({ length: 100 }, () => 'x'.repeat(1023)).join('\n'));
  const largo = await executar('read', j({ path: 'largo.txt' }));
  assert.match(largo.texto, /\[Mostradas as linhas 1 a 50 de 100\. Use offset=51 para continuar\.\]$/);
});

test('ls lista em ordem, com barra nas pastas, e aceita a pasta de trabalho sem parâmetro', async (t) => {
  const pasta = pastaDeTeste(t);
  const executar = criarExecutor({ pastaTarefa: pasta });
  assert.equal((await executar('ls', '{}')).texto, '(pasta vazia)');
  fs.mkdirSync(path.join(pasta, 'saida'));
  fs.writeFileSync(path.join(pasta, 'b.txt'), '');
  fs.writeFileSync(path.join(pasta, 'a.txt'), '');
  assert.equal((await executar('ls', '')).texto, 'a.txt\nb.txt\nsaida/');
  assert.equal((await executar('ls', j({ path: 'saida' }))).texto, '(pasta vazia)');
  assert.match((await executar('ls', j({ path: 'nada' }))).texto, /^Erro: pasta não encontrada: nada$/);
  assert.match((await executar('ls', j({ path: 'a.txt' }))).texto, /^Erro: /);
});

test('caminhos ficam presos à pasta da tarefa', async (t) => {
  const raiz = pastaDeTeste(t);
  const pasta = path.join(raiz, 'tarefa');
  fs.mkdirSync(pasta);
  fs.writeFileSync(path.join(raiz, 'segredo.txt'), 'fora');
  const executar = criarExecutor({ pastaTarefa: pasta });
  for (const caminho of ['../segredo.txt', path.join(raiz, 'segredo.txt'), 'a/../../segredo.txt']) {
    const r = await executar('read', j({ path: caminho }));
    assert.equal(r.erro, true);
    assert.match(r.texto, /^Erro: Caminho recusado/);
    const w = await executar('write', j({ path: caminho, content: 'x' }));
    assert.equal(w.erro, true);
  }
  assert.equal(fs.readFileSync(path.join(raiz, 'segredo.txt'), 'utf8'), 'fora');
  assert.equal((await executar('ls', j({ path: '..' }))).erro, true);
});

test('erros voltam como texto: parâmetro faltando, tipo errado, pasta no lugar de arquivo, JSON inválido', async (t) => {
  const pasta = pastaDeTeste(t);
  fs.mkdirSync(path.join(pasta, 'saida'));
  const executar = criarExecutor({ pastaTarefa: pasta });
  assert.deepEqual(await executar('read', '{}'), { texto: 'Erro: o parâmetro "path" é obrigatório e tem de ser texto', erro: true, invalida: false });
  assert.match((await executar('write', j({ path: 'a.txt' }))).texto, /"content" é obrigatório/);
  assert.match((await executar('write', j({ path: 'a.txt', content: 5 }))).texto, /"content" é obrigatório/);
  assert.match((await executar('read', j({ path: 'saida' }))).texto, /é uma pasta/);
  assert.match((await executar('read', j({ path: 'x.txt', offset: 0 }))).texto, /"offset"/);
  assert.match((await executar('write', j({ path: 'saida', content: 'x' }))).texto, /^Erro: não foi possível gravar saida/);
  assert.deepEqual(await executar('read', '{"path": "a'), { texto: 'Erro: os argumentos da chamada não são JSON válido.', erro: true, invalida: true });
  assert.deepEqual(await executar('read', '[1]'), { texto: 'Erro: os argumentos da chamada têm de ser um objeto JSON.', erro: true, invalida: true });
  assert.deepEqual(await executar('read', 'null'), { texto: 'Erro: os argumentos da chamada têm de ser um objeto JSON.', erro: true, invalida: true });
});

test('ferramenta desconhecida e rodar_testes sem função devolvem o aviso fixo; com função, a saída dela', async (t) => {
  const pasta = pastaDeTeste(t);
  const semTestes = criarExecutor({ pastaTarefa: pasta });
  assert.deepEqual(await semTestes('edit', '{}'), { texto: TEXTO_INDISPONIVEL, erro: true, invalida: false });
  assert.deepEqual(await semTestes('rodar_testes', '{}'), { texto: TEXTO_INDISPONIVEL, erro: true, invalida: false });
  const comTestes = criarExecutor({ pastaTarefa: pasta, rodarTestes: async () => 'tudo passou' });
  assert.deepEqual(await comTestes('rodar_testes', '{}'), { texto: 'tudo passou', erro: false, invalida: false });
  const quebrado = criarExecutor({ pastaTarefa: pasta, rodarTestes: async () => { throw new Error('caiu'); } });
  assert.deepEqual(await quebrado('rodar_testes', '{}'), { texto: 'Erro: caiu', erro: true, invalida: false });
  assert.throws(() => criarExecutor({}), TypeError);
});

// Ferramentas da tarefa de teste: uma que soma e recusa argumentos errados, e uma que anota a ordem das chamadas.
function ferramentasDeTeste(ordem = []) {
  return [
    {
      nome: 'somar', descricao: 'Soma dois números.',
      parametros: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } }, required: ['a', 'b'] },
      executar: (argumentos) => {
        ordem.push(['somar', argumentos]);
        if (typeof argumentos.a !== 'number' || typeof argumentos.b !== 'number') throw new Error('a e b têm de ser números');
        return argumentos.a + argumentos.b;
      },
    },
    {
      nome: 'anotar', descricao: 'Anota um texto.', parametros: { type: 'object', properties: {} },
      executar: async (argumentos) => {
        await new Promise((pronto) => setTimeout(pronto, 10));
        ordem.push(['anotar', argumentos]);
        return 'anotado';
      },
    },
  ];
}

test('ferramentas da tarefa: executar recebe o objeto, o texto volta como resultado e o erro volta como "Erro: ..."', async (t) => {
  const pasta = pastaDeTeste(t);
  const ordem = [];
  const executar = criarExecutor({ pastaTarefa: pasta, ferramentasDaTarefa: ferramentasDeTeste(ordem) });
  assert.deepEqual(await executar('somar', j({ a: 2, b: 3 })), { texto: '5', erro: false, invalida: false });
  assert.deepEqual(await executar('anotar', ''), { texto: 'anotado', erro: false, invalida: false });
  assert.deepEqual(await executar('somar', j({ a: '2' })), { texto: 'Erro: a e b têm de ser números', erro: true, invalida: false });
  assert.deepEqual(ordem, [['somar', { a: 2, b: 3 }], ['anotar', {}], ['somar', { a: '2' }]]);
  // Argumentos que não são um objeto JSON não chegam à ferramenta.
  assert.deepEqual(await executar('somar', '{"a": 1'), { texto: 'Erro: os argumentos da chamada não são JSON válido.', erro: true, invalida: true });
  assert.deepEqual(await executar('somar', '[1, 2]'), { texto: 'Erro: os argumentos da chamada têm de ser um objeto JSON.', erro: true, invalida: true });
  assert.equal(ordem.length, 3);
  // As nativas seguem iguais, e nome fora da lista continua indisponível.
  fs.writeFileSync(path.join(pasta, 'a.txt'), 'oi');
  assert.deepEqual(await executar('read', j({ path: 'a.txt' })), { texto: 'oi', erro: false, invalida: false });
  assert.deepEqual(await executar('outra', '{}'), { texto: TEXTO_INDISPONIVEL, erro: true, invalida: false });
});

test('ferramentas da tarefa: nome que o executor ja atende e lista torta sao recusados na criacao', (t) => {
  const pasta = pastaDeTeste(t);
  const com = (nome) => [{ nome, descricao: 'x', parametros: { type: 'object', properties: {} }, executar: () => 'x' }];
  for (const nome of ['read', 'write', 'ls']) {
    assert.throws(() => criarExecutor({ pastaTarefa: pasta, ferramentasDaTarefa: com(nome) }), /o agente já tem uma ferramenta com esse nome/);
  }
  // rodar_testes só está ocupado quando a função da opção antiga veio.
  assert.throws(() => criarExecutor({ pastaTarefa: pasta, rodarTestes: async () => 'x', ferramentasDaTarefa: com('rodar_testes') }), RangeError);
  assert.doesNotThrow(() => criarExecutor({ pastaTarefa: pasta, ferramentasDaTarefa: com('rodar_testes') }));
  assert.throws(() => criarExecutor({ pastaTarefa: pasta, ferramentasDaTarefa: [...com('a'), ...com('a')] }), /mais de uma vez/);
  assert.throws(() => criarExecutor({ pastaTarefa: pasta, ferramentasDaTarefa: 'rodar_testes' }), TypeError);
  assert.throws(() => criarExecutor({ pastaTarefa: pasta, ferramentasDaTarefa: [{ nome: 'a' }] }), TypeError);
  assert.doesNotThrow(() => criarExecutor({ pastaTarefa: pasta, ferramentasDaTarefa: [] }));
});
