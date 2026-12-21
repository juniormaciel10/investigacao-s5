import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { juntarRodadas, compararPontos, paraMarkdown, escreverP, executarLinhaDeComando } from './tabela.mjs';

function pastaDeTeste(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-tabela-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  return raiz;
}

// Grava a pasta de uma rodada só com o linhas.jsonl. contagens: { ponto: { forma: quantas } }.
function gravarRodada(raiz, nome, contagens) {
  const pasta = path.join(raiz, nome);
  fs.mkdirSync(pasta, { recursive: true });
  const linhas = [];
  for (const [ponto, formas] of Object.entries(contagens)) {
    for (const [forma, quantas] of Object.entries(formas)) {
      for (let i = 0; i < quantas; i++) linhas.push({ ponto, i: linhas.length + 1, forma, chamadas: forma.includes('chamada') ? ['read'] : [], texto: '', erro: forma === 'erro' ? 'http 500: falha' : null });
    }
  }
  fs.writeFileSync(path.join(pasta, 'linhas.jsonl'), linhas.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return pasta;
}

function fluxoDeTexto() {
  const partes = [];
  return { write: (texto) => partes.push(String(texto)), texto: () => partes.join('') };
}

function duasRodadas(raiz) {
  const primeira = gravarRodada(raiz, 'rodada-1', {
    limpo: { 'mensagem-e-chamada': 28, 'so-chamada': 2 },
    semeado: { 'mensagem-e-chamada': 25, 'so-mensagem': 3, vazia: 1, erro: 1 },
  });
  const segunda = gravarRodada(raiz, 'rodada-2', {
    semeado: { 'mensagem-e-chamada': 62, 'so-mensagem': 7, erro: 1 },
    outro: { erro: 2 },
  });
  return [primeira, segunda];
}

test('juntarRodadas: soma o mesmo ponto de duas rodadas e deixa os erros fora do n', (t) => {
  const pontos = juntarRodadas(duasRodadas(pastaDeTeste(t)));
  assert.deepEqual(pontos.map((p) => p.ponto), ['limpo', 'semeado', 'outro']);
  const [limpo, semeado, outro] = pontos;
  assert.deepEqual(Object.keys(limpo), ['ponto', 'n', 'erros', 'formas', 'semChamada']);
  assert.equal(limpo.n, 30);
  assert.equal(limpo.erros, 0);
  assert.deepEqual(limpo.formas, { 'mensagem-e-chamada': 28, 'so-chamada': 2 });
  assert.deepEqual(limpo.semChamada, { k: 0, n: 30, fracao: 0, inferior: 0, superior: limpo.semChamada.superior });
  assert.ok(Math.abs(limpo.semChamada.superior - 0.1135) < 1e-4);

  assert.equal(semeado.n, 98);
  assert.equal(semeado.erros, 2);
  assert.deepEqual(semeado.formas, { 'mensagem-e-chamada': 87, 'so-mensagem': 10, vazia: 1 });
  assert.equal(semeado.semChamada.k, 11);
  assert.equal(semeado.semChamada.n, 98);
  assert.equal(semeado.semChamada.fracao, 11 / 98);
  assert.ok(semeado.semChamada.inferior > 0.06 && semeado.semChamada.inferior < 0.07);
  assert.ok(semeado.semChamada.superior > 0.18 && semeado.semChamada.superior < 0.2);

  // Ponto só com erros: n zero e fração sem dado.
  assert.deepEqual(outro, { ponto: 'outro', n: 0, erros: 2, formas: {}, semChamada: { k: 0, n: 0, fracao: null, inferior: null, superior: null } });
});

test('juntarRodadas: uma pasta só, linhas em branco, e os erros de leitura', (t) => {
  const raiz = pastaDeTeste(t);
  const [primeira] = duasRodadas(raiz);
  fs.appendFileSync(path.join(primeira, 'linhas.jsonl'), '\n\n');
  assert.equal(juntarRodadas(primeira).length, 2);
  assert.equal(juntarRodadas([primeira])[1].semChamada.k, 4);
  assert.throws(() => juntarRodadas([]), RangeError);
  assert.throws(() => juntarRodadas([path.join(raiz, 'nao-existe')]), /não consegui ler/);
  const ruim = path.join(raiz, 'ruim');
  fs.mkdirSync(ruim);
  fs.writeFileSync(path.join(ruim, 'linhas.jsonl'), '{"ponto":"a","forma":"vazia"}\nisto não é json\n');
  assert.throws(() => juntarRodadas([ruim]), /a linha 2 de .* não é JSON/);
  fs.writeFileSync(path.join(ruim, 'linhas.jsonl'), '{"forma":"vazia"}\n');
  assert.throws(() => juntarRodadas([ruim]), /não tem "ponto" e "forma"/);
});

test('compararPontos: Fisher bilateral entre dois pontos somados', (t) => {
  const r = compararPontos({ k: 0, n: 240 }, { k: 21, n: 240 });
  assert.deepEqual(r.a, { k: 0, n: 240, fracao: 0 });
  assert.deepEqual(r.b, { k: 21, n: 240, fracao: 21 / 240 });
  assert.ok(r.p > 0 && r.p < 1e-6);
  assert.equal(compararPontos({ k: 3, n: 4 }, { k: 1, n: 4 }).p.toFixed(4), '0.4857');
  assert.equal(compararPontos({ k: 5, n: 10 }, { k: 5, n: 10 }).p, 1);
  assert.deepEqual(compararPontos({ k: 0, n: 0 }, { k: 2, n: 9 }), { a: { k: 0, n: 0, fracao: null }, b: { k: 2, n: 9, fracao: 2 / 9 }, p: 1 });

  // Aceita os pontos de juntarRodadas e leva o nome junto.
  const [limpo, semeado] = juntarRodadas(duasRodadas(pastaDeTeste(t)));
  const c = compararPontos(limpo, semeado);
  assert.deepEqual(c.a, { ponto: 'limpo', k: 0, n: 30, fracao: 0 });
  assert.deepEqual(c.b, { ponto: 'semeado', k: 11, n: 98, fracao: 11 / 98 });
  assert.equal(c.p, compararPontos({ k: 0, n: 30 }, { k: 11, n: 98 }).p);
  assert.ok(c.p > 0.05 && c.p < 0.08, `p = ${c.p}`);

  assert.throws(() => compararPontos({ k: 3, n: 2 }, { k: 0, n: 1 }), RangeError);
  assert.throws(() => compararPontos({ k: 1 }, { k: 0, n: 1 }), RangeError);
  assert.throws(() => compararPontos(null, { k: 0, n: 1 }), RangeError);
});

test('escreverP: quatro casas, ou notação científica para p pequeno', () => {
  assert.equal(escreverP(1), '1,0000');
  assert.equal(escreverP(0.48571), '0,4857');
  assert.equal(escreverP(0.0001), '0,0001');
  assert.equal(escreverP(6.04e-7), '6,0e-7');
});

test('linha de comando: tabela em Markdown com as comparações', (t) => {
  const pastas = duasRodadas(pastaDeTeste(t));
  const saida = fluxoDeTexto();
  const erro = fluxoDeTexto();
  assert.equal(executarLinhaDeComando([...pastas, '--comparar', 'limpo,semeado'], { saida, erro }), 0);
  assert.equal(erro.texto(), '');
  const p = escreverP(compararPontos({ k: 0, n: 30 }, { k: 11, n: 98 }).p);
  assert.equal(saida.texto(), [
    '| Ponto | Reenvios | Sem chamada | Fração | Intervalo de 95% |',
    '|---|---|---|---|---|',
    '| limpo | 30 | 0 | 0,0% | 0,0% a 11,4% |',
    '| semeado | 98 | 11 | 11,2% | 6,4% a 19,0% |',
    '| outro | 0 | 0 | sem dado | sem dado |',
    '',
    `limpo: 0 de 30 (0,0%). semeado: 11 de 98 (11,2%). p = ${p} (Fisher exato, bilateral).`,
    '',
    'Erros fora da conta: semeado 2, outro 2.',
    '',
  ].join('\n'));
  assert.equal(paraMarkdown(juntarRodadas(pastas)), saida.texto().split('\n').slice(0, 5).join('\n') + '\n\nErros fora da conta: semeado 2, outro 2.\n');
});

test('linha de comando: saída em JSON, duas comparações e os erros de uso', (t) => {
  const pastas = duasRodadas(pastaDeTeste(t));
  const saida = fluxoDeTexto();
  assert.equal(executarLinhaDeComando(['--json', pastas[0], '--comparar', 'limpo,semeado', pastas[1], '--comparar', 'semeado,limpo'], { saida, erro: fluxoDeTexto() }), 0);
  const lido = JSON.parse(saida.texto());
  assert.deepEqual(Object.keys(lido), ['pontos', 'comparacoes']);
  assert.deepEqual(lido.pontos, juntarRodadas(pastas));
  assert.equal(lido.comparacoes.length, 2);
  assert.equal(lido.comparacoes[0].a.ponto, 'limpo');
  assert.equal(lido.comparacoes[1].a.ponto, 'semeado');
  assert.ok(Math.abs(lido.comparacoes[0].p - lido.comparacoes[1].p) < 1e-12);

  const ajuda = fluxoDeTexto();
  assert.equal(executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: fluxoDeTexto() }), 0);
  assert.match(ajuda.texto(), /--comparar A,B/);
  const casos = [
    [[], /Falta a pasta/],
    [['--json'], /Falta a pasta/],
    [[pastas[0], '--comparar'], /Opção desconhecida ou sem valor: --comparar/],
    [[pastas[0], '--comparar', 'limpo'], /dois nomes de ponto/],
    [[pastas[0], '--comparar', 'limpo,nenhum'], /não há ponto chamado "nenhum"/],
    [[pastas[0], '--nada'], /Opção desconhecida/],
    [[path.join(pastas[0], 'nao-existe')], /não consegui ler/],
  ];
  for (const [argumentos, padrao] of casos) {
    const erro = fluxoDeTexto();
    const saidaDoCaso = fluxoDeTexto();
    assert.equal(executarLinhaDeComando(argumentos, { saida: saidaDoCaso, erro }), 2, argumentos.join(' '));
    assert.match(erro.texto(), padrao);
    assert.equal(saidaDoCaso.texto(), '');
  }
});

test('o arquivo roda como programa', (t) => {
  const pastas = duasRodadas(pastaDeTeste(t));
  const programa = fileURLToPath(new URL('./tabela.mjs', import.meta.url));
  const r = spawnSync(process.execPath, [programa, ...pastas, '--comparar', 'limpo,semeado'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /\| semeado \| 98 \| 11 \| 11,2% \|/);
  assert.match(r.stdout, /Fisher exato, bilateral/);
  assert.equal(spawnSync(process.execPath, [programa], { encoding: 'utf8' }).status, 2);
});
