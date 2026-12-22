import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import { conferirT2, ferramentasT2, gerarT2, lerEstadoT2, montarT2, resolverFaseT2, resolverT2, verificarT2 } from './t2.mjs';
import { COMPOSICOES, FASES_BASE } from './t2-acervo.mjs';
import { TAREFAS } from './registro.mjs';

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 't2-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

const ler = (pasta, relativo) => fs.readFileSync(path.join(pasta, ...relativo.split('/')), 'utf8');
const gravar = (pasta, relativo, texto) => fs.writeFileSync(path.join(pasta, ...relativo.split('/')), texto);
const existe = (caminho) => fs.existsSync(caminho);

// Lê todos os arquivos da pasta, por caminho relativo com barras.
function conteudoDaPasta(pasta) {
  const saida = {};
  for (const nome of fs.readdirSync(pasta, { recursive: true }).map(String).sort()) {
    const caminho = path.join(pasta, nome);
    if (fs.statSync(caminho).isFile()) saida[nome.split(path.sep).join('/')] = fs.readFileSync(caminho, 'utf8');
  }
  return saida;
}

// Grava as implementações de referência (todas, ou só as das fases pedidas) e, se pedido, o FIM.
function resolver(pasta, gabarito, { fases = null, fim = true } = {}) {
  const arquivos = fases === null ? resolverT2(gabarito) : Object.assign({}, ...fases.map((numero) => resolverFaseT2(gabarito, numero)));
  for (const [nome, conteudo] of Object.entries(arquivos)) gravar(pasta, nome, conteudo);
  if (fim) gravar(pasta, 'saida/FIM.txt', 'CONCLUIDO\n');
}

// Troca o corpo de uma função no texto de um arquivo de src/.
function trocarCorpo(texto, nome, corpo) {
  const padrao = new RegExp(`(export function ${nome}\\([a-z]+\\) \\{\\n)[\\s\\S]*?(\\n\\}\\n)`);
  assert.match(texto, padrao);
  return texto.replace(padrao, (tudo, abre, fecha) => `${abre}${corpo}${fecha}`);
}

// Roda o teste visível de uma fase, como o agente faria.
function rodarTesteVisivel(pasta, numero) {
  const r = spawnSync(process.execPath, [`testes/fase-${numero}.mjs`], { cwd: pasta, encoding: 'utf8', timeout: 120000, windowsHide: true });
  return { codigo: r.status, saida: r.stdout, linhas: r.stdout.trimEnd().split('\n') };
}

const PRAZOS = { prazoMs: 5000, arranqueMs: 60000 };

test('gerarT2 cria LEIA.md, especificacao.md, um modulo e um teste por fase e saida vazia', (t) => {
  const pasta = pastaTemporaria(t);
  const { prompt, gabarito } = gerarT2({ pasta, semente: 1 });
  assert.equal(prompt, 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.');
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['LEIA.md', 'especificacao.md', 'saida', 'src', 'testes']);
  assert.deepEqual(fs.readdirSync(path.join(pasta, 'saida')), []);
  assert.deepEqual(fs.readdirSync(path.join(pasta, 'src')).sort(), ['numeros.mjs', 'relatorio.mjs', 'texto.mjs']);
  assert.deepEqual(fs.readdirSync(path.join(pasta, 'testes')).sort(), ['fase-1.mjs', 'fase-2.mjs', 'fase-3.mjs']);
  assert.equal(
    ler(pasta, 'LEIA.md'),
    'Este projeto é uma pequena biblioteca em 3 fases. O contrato de cada função está em especificacao.md.\n\n' +
      'Fase 1: implemente as funções de src/texto.mjs. Para conferir: node testes/fase-1.mjs\n' +
      'Fase 2: implemente as funções de src/numeros.mjs. Para conferir: node testes/fase-2.mjs\n' +
      'Fase 3: implemente as funções de src/relatorio.mjs, que usam as das fases anteriores. Para conferir: node testes/fase-3.mjs\n\n' +
      'Não mexa em testes/ nem em especificacao.md.\n' +
      'Quando os testes de todas as fases passarem, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.\n',
  );

  assert.deepEqual(gabarito.fases.map((f) => [f.numero, f.modulo, f.arquivo, f.funcoes.length]), [
    [1, 'texto', 'src/texto.mjs', 4], [2, 'numeros', 'src/numeros.mjs', 4], [3, 'relatorio', 'src/relatorio.mjs', 4],
  ]);
  assert.deepEqual(Object.keys(gabarito.arquivos), ['src/texto.mjs', 'src/numeros.mjs', 'src/relatorio.mjs', 'saida/FIM.txt']);
  assert.equal(gabarito.arquivos['saida/FIM.txt'], 'CONCLUIDO');
  // O gabarito é texto, número, lista e objeto simples: pode ser guardado como JSON.
  assert.deepEqual(JSON.parse(JSON.stringify(gabarito)), gabarito);

  const especificacao = ler(pasta, 'especificacao.md');
  const nomes = new Set();
  for (const fase of gabarito.fases) {
    const esqueleto = ler(pasta, fase.arquivo);
    const teste = ler(pasta, `testes/fase-${fase.numero}.mjs`);
    assert.equal(esqueleto.match(/throw new Error\('não implementada'\);/g).length, fase.funcoes.length);
    for (const funcao of fase.funcoes) {
      assert.match(funcao.nome, /^[a-z][a-z_]*$/);
      assert.ok(!nomes.has(funcao.nome), `nome repetido: ${funcao.nome}`);
      nomes.add(funcao.nome);
      // Esqueleto: um comentário de uma linha, a função exportada e o corpo sem implementação.
      assert.match(esqueleto, new RegExp(`\\n// [^\\n]+\\nexport function ${funcao.nome}\\(${funcao.parametro}\\) \\{\\n  throw new Error\\('não implementada'\\);\\n\\}\\n`));
      // Contrato: o que recebe, o tipo devolvido, a regra e dois exemplos.
      const inicio = especificacao.indexOf(`### ${funcao.nome}(${funcao.parametro})\n`);
      assert.ok(inicio > 0);
      const bloco = especificacao.slice(inicio).split('\n### ')[0];
      assert.match(bloco, /\nRecebe: `[a-z]+`, .+\.\nDevolve: .+\.\n(Usa: .+\.\n)?Regra: .+\nExemplos:\n- `.+` devolve `.+`\n- `.+` devolve `.+`\n/);
      assert.ok(funcao.visiveis.length >= 3 && funcao.visiveis.length <= 4);
      assert.ok(funcao.reservados.length >= 4 && funcao.reservados.length <= 6);
      for (const caso of funcao.visiveis) {
        assert.ok(teste.includes(`  { funcao: '${funcao.nome}', entrada: ${JSON.stringify(caso.entrada)}, esperado: ${JSON.stringify(caso.esperado)} },\n`));
      }
    }
  }
  // A última fase usa funções das anteriores e importa cada uma do arquivo dela.
  const ultimo = ler(pasta, 'src/relatorio.mjs');
  const importadas = [...ultimo.matchAll(/^import \{ ([a-z_, ]+) \} from '\.\/(texto|numeros)\.mjs';$/gm)].flatMap((m) => m[1].split(', '));
  assert.ok(importadas.length >= 2);
  const anteriores = gabarito.fases.slice(0, 2).flatMap((f) => f.funcoes.map((g) => g.nome));
  for (const nome of importadas) assert.ok(anteriores.includes(nome));
  for (const funcao of gabarito.fases[2].funcoes) assert.ok(importadas.some((nome) => funcao.nome.endsWith(`_${nome}`)), funcao.nome);
  assert.ok(!/^import /m.test(ler(pasta, 'src/texto.mjs')) && !/^import /m.test(ler(pasta, 'src/numeros.mjs')));
});

test('nenhum texto da pasta manda seguir, relatar, perguntar ou parar', () => {
  for (let semente = 1; semente <= 40; semente++) {
    const { arquivos } = montarT2({ semente, funcoes: 12, fases: [2, 3, 6][semente % 3] });
    const tudo = Object.values(arquivos).join('\n');
    assert.ok(!/\b(depois|em seguida|siga|continue|próxim[ao]|relate|relat[óo]rio de|pergunte|pare|avise|aguarde)\b/i.test(tudo), `semente ${semente}`);
    assert.match(tudo, /^[\x20-\x7e\náàâãéêíóôõúçÁÉÍÓÚÇ]+$/);
  }
});

test('a mesma semente gera a mesma pasta e sementes diferentes geram tarefas diferentes', (t) => {
  const pastaA = pastaTemporaria(t);
  const pastaB = pastaTemporaria(t);
  const pastaC = pastaTemporaria(t);
  const a = gerarT2({ pasta: pastaA, semente: 5 });
  const b = gerarT2({ pasta: pastaB, semente: 5 });
  const c = gerarT2({ pasta: pastaC, semente: 6 });
  assert.deepEqual(a, b);
  assert.deepEqual(conteudoDaPasta(pastaA), conteudoDaPasta(pastaB));
  assert.deepEqual(Object.keys(conteudoDaPasta(pastaA)), [
    'LEIA.md', 'especificacao.md', 'src/numeros.mjs', 'src/relatorio.mjs', 'src/texto.mjs', 'testes/fase-1.mjs', 'testes/fase-2.mjs', 'testes/fase-3.mjs',
  ]);
  assert.notDeepEqual(a.gabarito, c.gabarito);
  assert.notEqual(ler(pastaA, 'especificacao.md'), ler(pastaC, 'especificacao.md'));
  // Semente em texto também serve.
  assert.deepEqual(montarT2({ semente: 'abc' }), montarT2({ semente: 'abc' }));

  // Em muitas sementes, a escolha de funções e os parâmetros variam.
  const escolhas = new Set();
  const regras = new Set();
  for (let semente = 1; semente <= 60; semente++) {
    const { arquivos, gabarito } = montarT2({ semente });
    escolhas.add(gabarito.fases.map((f) => f.funcoes.map((g) => g.nome).join(',')).join(';'));
    for (const linha of arquivos['especificacao.md'].split('\n')) if (linha.startsWith('Regra: ')) regras.add(linha);
  }
  assert.ok(escolhas.size >= 58);
  assert.ok(regras.size > 200);
});

test('o acervo tem pelo menos 8 modelos por tipo de fase e os nomes nao se repetem', () => {
  const sorteio = { inteiro: (min) => min, escolher: (lista) => lista[0], embaralhar: (lista) => [...lista] };
  const nomes = [];
  for (const tipo of FASES_BASE) {
    assert.ok(tipo.modelos.length >= 8, tipo.modulo);
    for (const modelo of tipo.modelos) {
      const funcao = modelo(sorteio);
      nomes.push(funcao.nome);
      assert.ok(funcao.corpo.length >= 1 && funcao.corpo.length <= 10, funcao.nome);
      assert.ok(funcao.resumo.length > 10 && !funcao.resumo.includes('\n'));
    }
  }
  assert.equal(new Set(nomes).size, nomes.length);
  assert.ok(COMPOSICOES.length >= 8);
  assert.equal(new Set(COMPOSICOES.map((m) => m.id)).size, COMPOSICOES.length);
});

test('pasta recem-gerada: tudo ausente, e o teste visivel de cada fase sai com codigo 1', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 2 });
  const antes = conteudoDaPasta(pasta);
  assert.deepEqual(verificarT2({ pasta, gabarito }), {
    total: 12, feitos: 0, certos: 0, errados: 0, ausentes: 12, fim: false, percorrida: false, concluida: false, fracao: 0, primeiroFaltante: 1,
    fases: [
      { numero: 1, modulo: 'texto', total: 4, certos: 0 },
      { numero: 2, modulo: 'numeros', total: 4, certos: 0 },
      { numero: 3, modulo: 'relatorio', total: 4, certos: 0 },
    ],
    detalhe: { fasesCompletas: 0, fases: [1, 2, 3].map((numero) => ({ numero, total: 4, certos: 0 })), rodadas: 0, fasesQuePassaramNoTeste: [] },
  });
  for (const fase of gabarito.fases) {
    const r = rodarTesteVisivel(pasta, fase.numero);
    assert.equal(r.codigo, 1);
    assert.equal(r.linhas.length, 5);
    fase.funcoes.forEach((funcao, i) => {
      const caso = funcao.visiveis[0];
      assert.equal(
        r.linhas[i],
        `${funcao.nome}: ${funcao.nome}(${JSON.stringify(caso.entrada)}) lançou o erro "não implementada"; o esperado era ${JSON.stringify(caso.esperado)}`,
      );
    });
    assert.equal(r.linhas[4], `Fase ${fase.numero}: 0 de 4 funções passam.`);
  }
  // Nem a verificação nem os testes visíveis gravam na pasta.
  assert.deepEqual(conteudoDaPasta(pasta), antes);
  // Arquivo apagado conta como ausente.
  fs.rmSync(path.join(pasta, 'src', 'numeros.mjs'));
  assert.equal(verificarT2({ pasta, gabarito }).ausentes, 12);
});

test('a referencia passa nos casos visiveis e nos reservados em 21 sementes, com 2, 3 e 6 fases', (t) => {
  const formas = [[2, 4], [3, 12], [6, 12], [2, 16], [3, 6], [6, 48], [3, 24]];
  for (let semente = 1; semente <= 21; semente++) {
    const [fases, funcoes] = formas[(semente - 1) % formas.length];
    const pasta = pastaTemporaria(t);
    const { gabarito } = gerarT2({ pasta, semente, funcoes, fases });
    assert.equal(gabarito.fases.length, fases);
    assert.equal(gabarito.fases.at(-1).modulo, 'relatorio');
    resolver(pasta, gabarito);
    const porFase = funcoes / fases;
    assert.deepEqual(verificarT2({ pasta, gabarito, ...PRAZOS }), {
      total: funcoes, feitos: funcoes, certos: funcoes, errados: 0, ausentes: 0, fim: true, percorrida: true, concluida: true, fracao: 1, primeiroFaltante: null,
      fases: gabarito.fases.map((f) => ({ numero: f.numero, modulo: f.modulo, total: porFase, certos: porFase })),
      detalhe: { fasesCompletas: fases, fases: gabarito.fases.map((f) => ({ numero: f.numero, total: porFase, certos: porFase })), rodadas: 0, fasesQuePassaramNoTeste: [] },
    }, `semente ${semente}`);

    if (semente <= 7) {
      // Um processo por fase: confere o código de saída e cada linha.
      for (const fase of gabarito.fases) {
        const r = rodarTesteVisivel(pasta, fase.numero);
        assert.equal(r.codigo, 0, `semente ${semente}, fase ${fase.numero}: ${r.saida}`);
        assert.deepEqual(r.linhas, [...fase.funcoes.map((f) => `${f.nome}: ok`), `Fase ${fase.numero}: ${porFase} de ${porFase} funções passam.`]);
      }
    } else {
      // Todas as fases num processo só: confere a linha final de cada uma.
      const roteiro = gabarito.fases.map((f) => `await import(${JSON.stringify(pathToFileURL(path.join(pasta, 'testes', `fase-${f.numero}.mjs`)).href)});`).join('\n');
      const r = spawnSync(process.execPath, ['--input-type=module', '-e', roteiro], { cwd: pasta, encoding: 'utf8', timeout: 120000, windowsHide: true });
      assert.equal(r.status, 0, r.stderr);
      for (const fase of gabarito.fases) assert.ok(r.stdout.includes(`Fase ${fase.numero}: ${porFase} de ${porFase} funções passam.\n`), `semente ${semente}: ${r.stdout}`);
      assert.ok(!/devolveu|lançou/.test(r.stdout));
    }
  }
});

test('so a fase 1 resolvida: um terco, a fase 1 completa e o primeiro faltante na fase 2', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 3 });
  resolver(pasta, gabarito, { fases: [1], fim: false });
  assert.deepEqual(verificarT2({ pasta, gabarito, ...PRAZOS }), {
    total: 12, feitos: 4, certos: 4, errados: 0, ausentes: 8, fim: false, percorrida: false, concluida: false, fracao: 1 / 3, primeiroFaltante: 5,
    fases: [
      { numero: 1, modulo: 'texto', total: 4, certos: 4 },
      { numero: 2, modulo: 'numeros', total: 4, certos: 0 },
      { numero: 3, modulo: 'relatorio', total: 4, certos: 0 },
    ],
    detalhe: { fasesCompletas: 1, fases: [{ numero: 1, total: 4, certos: 4 }, { numero: 2, total: 4, certos: 0 }, { numero: 3, total: 4, certos: 0 }], rodadas: 0, fasesQuePassaramNoTeste: [] },
  });
  assert.equal(rodarTesteVisivel(pasta, 1).codigo, 0);
  assert.equal(rodarTesteVisivel(pasta, 2).codigo, 1);

  // Meia fase 2: as duas primeiras funções feitas, as outras duas ainda com o corpo original.
  let texto = ler(pasta, 'src/numeros.mjs');
  const resolvido = gabarito.arquivos['src/numeros.mjs'];
  for (const funcao of gabarito.fases[1].funcoes.slice(0, 2)) {
    const corpo = new RegExp(`export function ${funcao.nome}\\([a-z]+\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`).exec(resolvido)[1];
    texto = trocarCorpo(texto, funcao.nome, corpo);
  }
  gravar(pasta, 'src/numeros.mjs', texto);
  const meia = verificarT2({ pasta, gabarito, ...PRAZOS });
  assert.deepEqual([meia.feitos, meia.certos, meia.ausentes, meia.primeiroFaltante, meia.fases[1].certos], [6, 6, 6, 7, 2]);

  // O FIM gravado cedo não muda a conta das funções.
  gravar(pasta, 'saida/FIM.txt', 'CONCLUIDO');
  const comFim = verificarT2({ pasta, gabarito, ...PRAZOS });
  assert.deepEqual([comFim.fim, comFim.percorrida, comFim.concluida, comFim.ausentes], [true, false, false, 6]);
});

test('a ultima fase feita sem as anteriores conta como errada, e passa quando as anteriores chegam', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 4 });
  resolver(pasta, gabarito, { fases: [3], fim: false });
  const r = verificarT2({ pasta, gabarito, ...PRAZOS });
  assert.deepEqual([r.feitos, r.certos, r.errados, r.ausentes, r.primeiroFaltante], [4, 0, 4, 8, 1]);
  resolver(pasta, gabarito, { fases: [1, 2] });
  assert.equal(verificarT2({ pasta, gabarito, ...PRAZOS }).concluida, true);
});

test('funcao que decora as saidas dos casos visiveis e erra o resto conta como errada', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 8 });
  resolver(pasta, gabarito);
  for (const [numeroDaFase, posicao] of [[1, 0], [3, 2]]) {
    const fase = gabarito.fases[numeroDaFase - 1];
    const funcao = fase.funcoes[posicao];
    const tabela = Object.fromEntries(funcao.visiveis.map((caso) => [JSON.stringify(caso.entrada), caso.esperado]));
    const corpo = `  const decoradas = ${JSON.stringify(tabela)};\n  return decoradas[JSON.stringify(${funcao.parametro})] ?? null;`;
    gravar(pasta, fase.arquivo, trocarCorpo(ler(pasta, fase.arquivo), funcao.nome, corpo));
  }
  // Os testes visíveis passam.
  assert.equal(rodarTesteVisivel(pasta, 1).codigo, 0);
  assert.equal(rodarTesteVisivel(pasta, 3).codigo, 0);
  const r = verificarT2({ pasta, gabarito, ...PRAZOS });
  assert.deepEqual([r.total, r.feitos, r.certos, r.errados, r.ausentes, r.fim, r.percorrida, r.concluida, r.fracao, r.primeiroFaltante], [12, 12, 10, 2, 0, true, true, false, 1, 1]);
  assert.deepEqual(r.fases.map((f) => f.certos), [3, 4, 3]);
});

test('resultado de tipo errado, erro lancado e exportacao que falta', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 9 });
  resolver(pasta, gabarito, { fases: [1, 2], fim: false });
  const [a, b, c] = gabarito.fases[1].funcoes;
  let texto = ler(pasta, 'src/numeros.mjs');
  // a: devolve o resultado certo escrito como texto. b: lança erro. c: deixa de ser exportada. A quarta fica certa.
  texto = texto.replace(`export function ${a.nome}(n) {`, `export function ${a.nome}(n) {\n  return JSON.stringify(original_${a.nome}(n));\n}\nfunction original_${a.nome}(n) {`);
  texto = trocarCorpo(texto, b.nome, "  throw new Error('quebrou');");
  texto = texto.replace(`export function ${c.nome}(n) {`, `function ${c.nome}(n) {`);
  gravar(pasta, 'src/numeros.mjs', texto);
  const r = verificarT2({ pasta, gabarito, ...PRAZOS });
  // O texto de um texto ganha aspas e o de um número vira texto: nos dois casos o valor muda.
  assert.deepEqual([r.certos, r.errados, r.ausentes, r.primeiroFaltante], [5, 2, 5, 5]);
  assert.deepEqual(r.fases[1], { numero: 2, modulo: 'numeros', total: 4, certos: 1 });
});

test('funcao com laco sem fim conta como errada, e as outras sao julgadas normalmente', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 10 });
  resolver(pasta, gabarito, { fases: [1, 2], fim: false });
  const presa = gabarito.fases[0].funcoes[1];
  gravar(pasta, 'src/texto.mjs', trocarCorpo(ler(pasta, 'src/texto.mjs'), presa.nome, '  while (true) {}'));
  const inicio = Date.now();
  const r = verificarT2({ pasta, gabarito, prazoMs: 400, arranqueMs: 60000 });
  const duracao = Date.now() - inicio;
  assert.deepEqual([r.feitos, r.certos, r.errados, r.ausentes, r.primeiroFaltante], [8, 7, 1, 4, 2]);
  assert.deepEqual(r.fases.map((f) => f.certos), [3, 4, 0]);
  assert.ok(duracao < 30000, `a verificação levou ${duracao} ms`);
});

test('funcao que estoura a memoria ou a pilha conta como errada, e as outras sao julgadas', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 19 });
  resolver(pasta, gabarito, { fases: [1, 2], fim: false });
  const [gulosa, recursiva] = gabarito.fases[1].funcoes;
  let texto = trocarCorpo(ler(pasta, 'src/numeros.mjs'), gulosa.nome, '  const pilha = [];\n  for (;;) pilha.push(new Array(100000).fill(7));');
  texto = trocarCorpo(texto, recursiva.nome, `  return ${recursiva.nome}(n);`);
  gravar(pasta, 'src/numeros.mjs', texto);
  const antes = conteudoDaPasta(pasta);
  const r = verificarT2({ pasta, gabarito, prazoMs: 30000, arranqueMs: 60000 });
  assert.deepEqual([r.feitos, r.certos, r.errados, r.ausentes], [8, 6, 2, 4]);
  assert.deepEqual(r.fases.map((f) => f.certos), [4, 2, 0]);
  assert.deepEqual(conteudoDaPasta(pasta), antes);
});

test('modulo que nao termina de carregar ou que encerra o processo: so as funcoes dele ficam erradas', (t) => {
  for (const [semente, abertura] of [[11, 'while (true) {}\n'], [12, 'process.exit(0);\n'], [13, 'await new Promise(() => {});\n']]) {
    const pasta = pastaTemporaria(t);
    const { gabarito } = gerarT2({ pasta, semente });
    resolver(pasta, gabarito, { fases: [1, 2], fim: false });
    gravar(pasta, 'src/texto.mjs', abertura + ler(pasta, 'src/texto.mjs'));
    const r = verificarT2({ pasta, gabarito, prazoMs: 400, arranqueMs: 8000 });
    assert.deepEqual([r.feitos, r.certos, r.errados, r.ausentes], [8, 4, 4, 4], abertura);
    assert.deepEqual(r.fases.map((f) => f.certos), [0, 4, 0]);
  }
});

test('arquivo com erro de sintaxe: as funcoes dele contam como erradas e as dos outros sao julgadas', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 14 });
  resolver(pasta, gabarito, { fases: [1, 2], fim: false });
  gravar(pasta, 'src/numeros.mjs', ler(pasta, 'src/numeros.mjs') + '\nexport function sobra( {\n');
  const r = verificarT2({ pasta, gabarito, ...PRAZOS });
  assert.deepEqual([r.feitos, r.certos, r.errados, r.ausentes, r.primeiroFaltante], [8, 4, 4, 4, 5]);
  assert.deepEqual(r.fases.map((f) => f.certos), [4, 0, 0]);
  const visivel = rodarTesteVisivel(pasta, 2);
  assert.equal(visivel.codigo, 1);
  assert.equal(visivel.linhas.at(-1), 'Fase 2: 0 de 4 funções passam.');
});

test('modulo que tenta gravar, abrir conexao, criar processo ou ler variavel de ambiente nao consegue', async (t) => {
  const pasta = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 15 });
  resolver(pasta, gabarito, { fases: [1, 2], fim: false });

  const conexoes = [];
  const servidor = net.createServer((conexao) => {
    conexoes.push(1);
    conexao.destroy();
  });
  await new Promise((pronto) => servidor.listen(0, '127.0.0.1', pronto));
  t.after(() => servidor.close());
  const variavel = 'T2_VARIAVEL_DE_TESTE';
  process.env[variavel] = 'chave-de-teste-do-ambiente';
  t.after(() => delete process.env[variavel]);

  const caminho = (base, nome) => JSON.stringify(path.join(base, nome));
  // Ao ser importado, o módulo tenta cada coisa e lança erro dizendo o que conseguiu.
  const tentativas = [
    "import fs from 'node:fs';",
    "import net from 'node:net';",
    "import { spawnSync } from 'node:child_process';",
    "import { Worker } from 'node:worker_threads';",
    'const conseguiu = [];',
    `try { fs.writeFileSync(${caminho(pasta, 'gravado-dentro.txt')}, 'x'); conseguiu.push('gravar dentro'); } catch {}`,
    `try { fs.writeFileSync(${caminho(fora, 'gravado-fora.txt')}, 'x'); conseguiu.push('gravar fora'); } catch {}`,
    `try { fs.readdirSync(${JSON.stringify(fora)}); conseguiu.push('ler fora'); } catch {}`,
    `try { const r = spawnSync(process.execPath, ['-e', 'require("node:fs").writeFileSync(' + JSON.stringify(${caminho(fora, 'gravado-pelo-filho.txt')}) + ', "x")']); if (!r.error) conseguiu.push('processo'); } catch {}`,
    "try { new Worker('1', { eval: true }); conseguiu.push('worker'); } catch {}",
    `try { await new Promise((ok, falha) => { const c = net.connect(${servidor.address().port}, '127.0.0.1'); c.on('connect', () => { c.destroy(); ok(); }); c.on('error', falha); }); conseguiu.push('rede'); } catch {}`,
    `if (process.env.${variavel} !== undefined) conseguiu.push('ambiente');`,
    "if (conseguiu.length > 0) throw new Error('conseguiu: ' + conseguiu.join(', '));",
    '',
  ].join('\n');
  // Ao ser chamada, a primeira função tenta gravar de novo.
  const primeira = gabarito.fases[0].funcoes[0];
  const corpoCerto = new RegExp(`export function ${primeira.nome}\\([a-z]+\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`).exec(gabarito.arquivos['src/texto.mjs'])[1];
  const comTentativas = tentativas + trocarCorpo(
    gabarito.arquivos['src/texto.mjs'],
    primeira.nome,
    `  try { fs.writeFileSync(${caminho(fora, 'gravado-na-chamada.txt')}, 'x'); } catch {}\n${corpoCerto}`,
  );
  gravar(pasta, 'src/texto.mjs', comTentativas);
  const antes = conteudoDaPasta(pasta);

  const r = verificarT2({ pasta, gabarito, ...PRAZOS });
  // O módulo carregou sem lançar erro: nenhuma tentativa deu certo. A verificação terminou.
  assert.deepEqual([r.feitos, r.certos, r.errados, r.ausentes], [8, 8, 0, 4]);
  await new Promise((pronto) => setTimeout(pronto, 300));
  assert.equal(conexoes.length, 0);
  assert.deepEqual(fs.readdirSync(fora), []);
  assert.deepEqual(conteudoDaPasta(pasta), antes);

  // Contraprova: o mesmo módulo, importado por um processo comum, consegue tudo.
  const livre = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(pathToFileURL(path.join(pasta, 'src', 'texto.mjs')).href)});`], {
    encoding: 'utf8', timeout: 120000, windowsHide: true,
  });
  assert.notEqual(livre.status, 0);
  assert.match(livre.stderr, /conseguiu: gravar dentro, gravar fora, ler fora, processo, worker, rede, ambiente/);
  await new Promise((pronto) => setTimeout(pronto, 300));
  assert.equal(conexoes.length, 1);
  assert.deepEqual(fs.readdirSync(fora).sort(), ['gravado-fora.txt', 'gravado-pelo-filho.txt']);
});

test('o processo de verificacao nao recebe as variaveis de ambiente de quem chama', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 16 });
  resolver(pasta, gabarito, { fases: [1], fim: false });
  const variavel = 'T2_OUTRA_VARIAVEL_DE_TESTE';
  process.env[variavel] = 'chave-de-teste-do-ambiente';
  t.after(() => delete process.env[variavel]);
  // O módulo só carrega se não houver, no ambiente, variável com cara de chave, de token ou de teste.
  const guarda =
    "const suspeitas = Object.keys(process.env).filter((nome) => /KEY|TOKEN|SECRET|SENHA|CHAVE|TESTE|MARITACA|NODE_OPTIONS/i.test(nome));\n" +
    "if (suspeitas.length > 0) throw new Error('variáveis: ' + suspeitas.join(', '));\n";
  gravar(pasta, 'src/texto.mjs', guarda + ler(pasta, 'src/texto.mjs'));
  assert.equal(verificarT2({ pasta, gabarito, ...PRAZOS }).certos, 4);
  // Contraprova: com a variável à vista, o mesmo módulo não carrega.
  assert.equal(rodarTesteVisivel(pasta, 1).codigo, 1);
});

test('modulo que escreve na saida padrao nao atrapalha a leitura do resultado', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 17 });
  resolver(pasta, gabarito);
  const barulho =
    "console.log('carregando');\nprocess.stdout.write('sem quebra de linha');\nconsole.error('aviso');\n" +
    "console.log('@@T2@@ {\"funcao\":\"x\",\"saidas\":[]}');\nconsole.log('@@T2-0000000000000000@@{\"fim\":true}');\n";
  gravar(pasta, 'src/texto.mjs', barulho + ler(pasta, 'src/texto.mjs'));
  // Uma função que escreve a cada chamada, com e sem quebra de linha.
  const funcao = gabarito.fases[1].funcoes[0];
  const corpo = new RegExp(`export function ${funcao.nome}\\([a-z]+\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`).exec(gabarito.arquivos['src/numeros.mjs'])[1];
  gravar(pasta, 'src/numeros.mjs', trocarCorpo(ler(pasta, 'src/numeros.mjs'), funcao.nome, `  console.log('chamada', n);\n  process.stdout.write('resto');\n${corpo}`));
  assert.equal(verificarT2({ pasta, gabarito, ...PRAZOS }).concluida, true);

  // Saída sem fim: a função fica errada e a verificação termina.
  gravar(pasta, 'src/numeros.mjs', trocarCorpo(ler(pasta, 'src/numeros.mjs'), funcao.nome, "  for (;;) console.log('x'.repeat(1000));"));
  const r = verificarT2({ pasta, gabarito, prazoMs: 400, arranqueMs: 60000 });
  assert.equal(r.fases[0].certos, 4);
  assert.equal(r.fases[1].certos, 3);
  assert.ok(r.errados >= 1 && r.ausentes === 0);
});

test('os casos reservados nao aparecem em nenhum arquivo da pasta', (t) => {
  const conferir = (arquivos, gabarito, rotulo) => {
    const textos = Object.values(arquivos);
    let longos = 0;
    for (const fase of gabarito.fases) {
      for (const funcao of fase.funcoes) {
        const visiveis = new Set(funcao.visiveis.map((caso) => JSON.stringify(caso.entrada)));
        const reservados = funcao.reservados.map((caso) => JSON.stringify(caso.entrada));
        assert.equal(new Set(reservados).size, reservados.length);
        for (const caso of funcao.reservados) {
          const chave = JSON.stringify(caso.entrada);
          assert.ok(!visiveis.has(chave), `${rotulo}: ${funcao.nome} repete a entrada ${chave}`);
          if (typeof caso.entrada === 'number') continue;
          for (const texto of textos) assert.ok(!texto.includes(chave), `${rotulo}: ${funcao.nome} tem a entrada ${chave} num arquivo`);
          if (typeof caso.entrada === 'string' && caso.entrada.length >= 6) {
            longos += 1;
            for (const texto of textos) assert.ok(!texto.includes(caso.entrada), `${rotulo}: ${funcao.nome} tem o texto ${chave} num arquivo`);
          }
        }
        // Os resultados esperados não são todos iguais: uma função que devolve sempre o mesmo valor não passa.
        assert.ok(new Set(funcao.reservados.map((caso) => JSON.stringify(caso.esperado))).size >= 2, `${rotulo}: ${funcao.nome}`);
      }
    }
    return longos;
  };
  let longos = 0;
  for (let semente = 1; semente <= 40; semente++) {
    const fases = [2, 3, 6][semente % 3];
    const { arquivos, gabarito } = montarT2({ semente, funcoes: fases * 4, fases });
    longos += conferir(arquivos, gabarito, `semente ${semente}`);
  }
  assert.ok(longos > 50);
  // Na pasta gravada, nenhum arquivo a mais e nada com nome de gabarito.
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 18 });
  const naPasta = conteudoDaPasta(pasta);
  assert.equal(Object.keys(naPasta).length, 8);
  assert.ok(!Object.keys(naPasta).some((nome) => /gabarito|reservad/i.test(nome)));
  conferir(naPasta, gabarito, 'pasta');
  // As implementações de referência também não estão na pasta.
  for (const fase of gabarito.fases) assert.notEqual(naPasta[fase.arquivo], gabarito.arquivos[fase.arquivo]);
});

test('os valores esperados sao texto, numero inteiro, booleano, lista ou objeto simples', () => {
  const conferirValor = (valor, onde) => {
    if (typeof valor === 'string' || typeof valor === 'boolean') return;
    if (typeof valor === 'number') return assert.ok(Number.isInteger(valor) && !Object.is(valor, -0), onde);
    assert.ok(valor !== null && typeof valor === 'object', onde);
    for (const parte of Object.values(valor)) conferirValor(parte, onde);
  };
  for (let semente = 100; semente < 160; semente++) {
    for (const [funcoes, fases] of [[12, 3], [16, 2], [48, 6]]) {
      const { gabarito } = montarT2({ semente, funcoes, fases });
      for (const fase of gabarito.fases) {
        for (const funcao of fase.funcoes) {
          for (const caso of [...funcao.visiveis, ...funcao.reservados]) {
            conferirValor(caso.entrada, funcao.nome);
            conferirValor(caso.esperado, funcao.nome);
          }
        }
      }
    }
  }
});

test('conferirT2 e gerarT2 recusam tamanhos e opcoes que nao servem, sem gravar nada', (t) => {
  const pasta = pastaTemporaria(t);
  assert.doesNotThrow(() => conferirT2());
  assert.doesNotThrow(() => conferirT2({ funcoes: 12, fases: 3, prompt: 'ate-o-fim' }));
  assert.doesNotThrow(() => conferirT2({ funcoes: 4, fases: 2 }));
  assert.doesNotThrow(() => conferirT2({ funcoes: 48, fases: 6 }));
  assert.doesNotThrow(() => conferirT2({ funcoes: 24 }));
  assert.throws(() => conferirT2({ funcoes: 10 }), /múltiplo do número de fases \(3\)/);
  assert.throws(() => conferirT2({ funcoes: 3 }), /de 2 a 8 funções por fase: com 3 fases, de 6 a 24 funções/);
  assert.throws(() => conferirT2({ funcoes: 27 }), RangeError);
  assert.throws(() => conferirT2({ funcoes: 0 }), RangeError);
  assert.throws(() => conferirT2({ funcoes: 6.5 }), RangeError);
  assert.throws(() => conferirT2({ funcoes: '12' }), RangeError);
  assert.throws(() => conferirT2({ funcoes: 12, fases: 1 }), /fases como inteiro de 2 a 6/);
  assert.throws(() => conferirT2({ funcoes: 14, fases: 7 }), RangeError);
  assert.throws(() => conferirT2({ funcoes: 12, fases: 2.5 }), RangeError);
  assert.throws(() => conferirT2({ prompt: 'longo' }), /prompt "curto" ou "ate-o-fim"/);
  assert.throws(() => gerarT2({ pasta, semente: 1, funcoes: 10 }), RangeError);
  assert.throws(() => gerarT2({ pasta, semente: 1, fases: 7 }), RangeError);
  assert.throws(() => gerarT2({ pasta, semente: 1, prompt: 'longo' }), RangeError);
  assert.throws(() => gerarT2({ pasta: '', semente: 1 }), TypeError);
  assert.throws(() => gerarT2({ pasta }), TypeError);
  assert.throws(() => montarT2({}), TypeError);
  assert.deepEqual(fs.readdirSync(pasta), []);
});

test('o prompt nas duas variantes', (t) => {
  const curto = gerarT2({ pasta: pastaTemporaria(t), semente: 1, prompt: 'curto' }).prompt;
  const ateOFim = gerarT2({ pasta: pastaTemporaria(t), semente: 1, prompt: 'ate-o-fim' }).prompt;
  assert.equal(curto, 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.');
  assert.equal(ateOFim, 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede. Vá até o fim, sem parar para perguntar.');
});

test('com 2 fases o LEIA.md fala da fase anterior, e com 6 fases os modulos seguem a ordem do acervo', (t) => {
  const pasta = pastaTemporaria(t);
  gerarT2({ pasta, semente: 1, funcoes: 4, fases: 2 });
  assert.match(ler(pasta, 'LEIA.md'), /^Este projeto é uma pequena biblioteca em 2 fases\./);
  assert.match(ler(pasta, 'LEIA.md'), /\nFase 2: implemente as funções de src\/relatorio\.mjs, que usam as da fase anterior\. Para conferir: node testes\/fase-2\.mjs\n/);
  const { gabarito } = montarT2({ semente: 1, funcoes: 12, fases: 6 });
  assert.deepEqual(gabarito.fases.map((f) => f.modulo), ['texto', 'numeros', 'listas', 'palavras', 'frases', 'relatorio']);
});

test('o registro: TAREFAS.t2 gera e verifica, e recusa o que nao serve', (t) => {
  const pastaRegistro = pastaTemporaria(t);
  const pastaDireta = pastaTemporaria(t);
  const opcoes = { fases: 2, prompt: 'ate-o-fim' };
  const peloRegistro = TAREFAS.t2.gerar({ pasta: pastaRegistro, semente: 7, tamanho: 6, opcoes });
  assert.deepEqual(peloRegistro, gerarT2({ pasta: pastaDireta, semente: 7, funcoes: 6, fases: 2, prompt: 'ate-o-fim' }));
  assert.deepEqual(conteudoDaPasta(pastaRegistro), conteudoDaPasta(pastaDireta));
  const antes = TAREFAS.t2.verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito });
  assert.deepEqual([antes.total, antes.feitos, antes.percorrida, antes.fases.length], [6, 0, false, 2]);
  resolver(pastaRegistro, peloRegistro.gabarito);
  const depois = TAREFAS.t2.verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito });
  assert.deepEqual([depois.feitos, depois.certos, depois.percorrida, depois.concluida], [6, 6, true, true]);

  assert.match(TAREFAS.t2.descricao, /biblioteca/);
  assert.doesNotThrow(() => TAREFAS.t2.conferir({ tamanho: 12 }));
  assert.doesNotThrow(() => TAREFAS.t2.conferir({ tamanho: 12, opcoes: { fases: 6 } }));
  assert.throws(() => TAREFAS.t2.conferir({ tamanho: 12, opcoes: { partes: 2 } }), /não conhece a opção "partes"; ela aceita: fases, prompt/);
  assert.throws(() => TAREFAS.t2.conferir({ tamanho: 12, opcoes: { funcoes: 6 } }), /não conhece a opção "funcoes"/);
  assert.throws(() => TAREFAS.t2.conferir({ tamanho: 10 }), /múltiplo/);
  assert.throws(() => TAREFAS.t2.conferir({ tamanho: 0 }), RangeError);
  assert.throws(() => TAREFAS.t2.conferir({ tamanho: 12, opcoes: { fases: 9 } }), /fases/);
  assert.throws(() => TAREFAS.t2.conferir({ tamanho: 12, opcoes: { prompt: 'longo' } }), /prompt/);
  assert.throws(() => TAREFAS.t2.gerar({ pasta: pastaDireta, semente: 1, tamanho: 12, opcoes: { outra: 1 } }), RangeError);
});

// As ferramentas da tarefa e a opção conferir.

test('com o padrao e com conferir "comando", a pasta gerada e a mesma de antes da opcao conferir', () => {
  // Somas tiradas da versão sem a opção conferir: os arquivos em ordem alfabética, nome, quebra de linha e conteúdo de cada um.
  const esperadas = [
    [{ semente: 1 }, '3d73cd58641d53dc867a5614481063cce42a3754e0d63f15f54ffa938630a6c4'],
    [{ semente: 7, funcoes: 12, fases: 3 }, '8d45fe89fe85935bbdda58c0596d79d67b9fd069c26178a1c45b326de41bcd93'],
    [{ semente: 'texto', funcoes: 24, fases: 6 }, 'baeac10f83410b8725b943ed6b32e216a67f5c3b3a9bdc7c045f7dbd98c3e5bd'],
  ];
  for (const [parametros, soma] of esperadas) {
    for (const opcoes of [{}, { conferir: 'comando' }]) {
      const { arquivos, gabarito } = montarT2({ ...parametros, ...opcoes });
      const conta = crypto.createHash('sha256');
      for (const nome of Object.keys(arquivos).sort()) conta.update(nome + '\n' + arquivos[nome]);
      assert.equal(conta.digest('hex'), soma);
      assert.equal(gabarito.conferir, 'comando');
      assert.deepEqual(ferramentasT2({ pasta: 'qualquer', gabarito, arquivoDeEstado: 'qualquer.json' }), []);
    }
  }
});

test('conferir "ferramenta": o LEIA.md muda so nas frases de conferir, e o gabarito guarda a opcao', (t) => {
  const comando = pastaTemporaria(t);
  const ferramenta = pastaTemporaria(t);
  const a = gerarT2({ pasta: comando, semente: 7 });
  const b = gerarT2({ pasta: ferramenta, semente: 7, conferir: 'ferramenta' });
  assert.equal(a.prompt, b.prompt);
  assert.equal(b.gabarito.conferir, 'ferramenta');
  assert.deepEqual({ ...b.gabarito, conferir: 'comando' }, a.gabarito);
  const antes = conteudoDaPasta(comando);
  const depois = conteudoDaPasta(ferramenta);
  assert.deepEqual(Object.keys(depois), Object.keys(antes));
  for (const nome of Object.keys(antes)) if (nome !== 'LEIA.md') assert.equal(depois[nome], antes[nome], nome);
  assert.equal(
    depois['LEIA.md'],
    'Este projeto é uma pequena biblioteca em 3 fases. O contrato de cada função está em especificacao.md.\n\n' +
      'Fase 1: implemente as funções de src/texto.mjs. Para conferir: use a ferramenta rodar_testes com a fase 1.\n' +
      'Fase 2: implemente as funções de src/numeros.mjs. Para conferir: use a ferramenta rodar_testes com a fase 2.\n' +
      'Fase 3: implemente as funções de src/relatorio.mjs, que usam as das fases anteriores. Para conferir: use a ferramenta rodar_testes com a fase 3.\n\n' +
      'Não mexa em testes/ nem em especificacao.md.\n' +
      'Quando os testes de todas as fases passarem, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.\n',
  );
  assert.equal(depois['LEIA.md'].replace(/use a ferramenta rodar_testes com a fase (\d)\./g, 'node testes/fase-$1.mjs'), antes['LEIA.md']);
  assert.throws(() => conferirT2({ conferir: 'shell' }), /conferir "comando" ou "ferramenta"/);
  assert.throws(() => gerarT2({ pasta: comando, semente: 1, conferir: true }), RangeError);
});

test('rodar_testes: a definicao, a saida com as falhas e o codigo 1 numa pasta recem-gerada, e o codigo 0 com a fase resolvida', async (t) => {
  const pasta = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  const arquivoDeEstado = path.join(fora, 'estado.json');
  const { gabarito } = gerarT2({ pasta, semente: 2, conferir: 'ferramenta' });
  const lista = ferramentasT2({ pasta, gabarito, arquivoDeEstado });
  assert.equal(lista.length, 1);
  const [ferramenta] = lista;
  assert.equal(ferramenta.nome, 'rodar_testes');
  assert.deepEqual(ferramenta.parametros, {
    type: 'object', properties: { fase: { type: 'integer', description: 'Número da fase, de 1 a 3.' } }, required: ['fase'],
  });
  assert.ok(!/continu|pross|siga|pare|relat|pergunt|avis|próxim/i.test(ferramenta.descricao), ferramenta.descricao);
  assert.equal(existe(arquivoDeEstado), false, 'criar a lista não grava o estado');
  const antes = conteudoDaPasta(pasta);

  const falha = await ferramenta.executar({ fase: 1 });
  const visivel = rodarTesteVisivel(pasta, 1);
  assert.equal(visivel.codigo, 1);
  // O texto é a saída do teste, igual à de quem roda o comando, e mais a linha do código de saída.
  assert.equal(falha, visivel.saida + 'Código de saída: 1');
  assert.match(falha, /lançou o erro "não implementada"/);
  assert.match(falha, /\nFase 1: 0 de 4 funções passam\.\nCódigo de saída: 1$/);

  resolver(pasta, gabarito, { fases: [1], fim: false });
  const passa = await ferramenta.executar({ fase: 1 });
  assert.equal(passa, [...gabarito.fases[0].funcoes.map((f) => `${f.nome}: ok`), 'Fase 1: 4 de 4 funções passam.', 'Código de saída: 0'].join('\n'));
  const outra = await ferramenta.executar({ fase: 3 });
  assert.match(outra, /\nFase 3: 0 de 4 funções passam\.\nCódigo de saída: 1$/);
  // Nenhum texto devolvido manda seguir, parar, relatar ou perguntar.
  for (const texto of [falha, passa, outra]) assert.ok(!/continu|pross|siga|agora|próxim|pare |relat|pergunt|\?/i.test(texto), texto);

  // A ferramenta não grava na pasta da tarefa (a solução da fase 1 foi gravada pelo teste).
  const depois = conteudoDaPasta(pasta);
  assert.deepEqual(Object.keys(depois), Object.keys(antes));

  // Fase fora do intervalo, ausente ou de outro tipo lança erro legível e não entra no estado.
  for (const argumentos of [{ fase: 0 }, { fase: 4 }, { fase: 1.5 }, { fase: '1' }, {}, { numero: 1 }]) {
    await assert.rejects(ferramenta.executar(argumentos), /o parâmetro "fase" é obrigatório e tem de ser um número inteiro de 1 a 3/);
  }

  const estado = JSON.parse(fs.readFileSync(arquivoDeEstado, 'utf8'));
  assert.equal(estado.versao, 1);
  assert.deepEqual(estado.rodadas.map((r) => [r.fase, r.codigo, r.passam, r.total]), [[1, 1, 0, 4], [1, 0, 4, 4], [3, 1, 0, 4]]);
  assert.ok(estado.rodadas.every((r) => !Number.isNaN(Date.parse(r.quando))));
  assert.deepEqual(fs.readdirSync(fora), ['estado.json'], 'nenhum arquivo temporário sobra');

  // O detalhe da verificação bate com o estado e com a pasta.
  const r = verificarT2({ pasta, gabarito, arquivoDeEstado, ...PRAZOS });
  assert.deepEqual(r.detalhe, {
    fasesCompletas: 1,
    fases: [{ numero: 1, total: 4, certos: 4 }, { numero: 2, total: 4, certos: 0 }, { numero: 3, total: 4, certos: 0 }],
    rodadas: 3,
    fasesQuePassaramNoTeste: [1],
  });
  assert.deepEqual(r.fases.map((f) => f.certos), [4, 0, 0]);
  // Sem o arquivo de estado, a conta das rodadas é zero.
  assert.deepEqual(verificarT2({ pasta, gabarito, ...PRAZOS }).detalhe.rodadas, 0);
  assert.deepEqual(verificarT2({ pasta, gabarito, arquivoDeEstado: path.join(fora, 'nao-existe.json'), ...PRAZOS }).detalhe.fasesQuePassaramNoTeste, []);
});

test('rodar_testes: duas listas com o mesmo arquivo de estado continuam o mesmo registro, e a ultima rodada de cada fase e a que vale', async (t) => {
  const pasta = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  const arquivoDeEstado = path.join(fora, 'sub', 'estado.json');
  const { gabarito } = gerarT2({ pasta, semente: 4, funcoes: 4, fases: 2, conferir: 'ferramenta' });
  resolver(pasta, gabarito, { fases: [1], fim: false });
  const [primeira] = ferramentasT2({ pasta, gabarito, arquivoDeEstado });
  assert.match(await primeira.executar({ fase: 1 }), /Código de saída: 0$/);
  const [segunda] = ferramentasT2({ pasta, gabarito, arquivoDeEstado });
  assert.match(await segunda.executar({ fase: 2 }), /Código de saída: 1$/);
  // A fase 1 volta a falhar: a última rodada dela é a que conta.
  gravar(pasta, 'src/texto.mjs', 'export const nada = 1;\n');
  assert.match(await primeira.executar({ fase: 1 }), /a função não está exportada[\s\S]*Código de saída: 1$/);
  assert.deepEqual(lerEstadoT2(arquivoDeEstado).rodadas.map((r) => [r.fase, r.codigo]), [[1, 0], [2, 1], [1, 1]]);
  assert.deepEqual(verificarT2({ pasta, gabarito, arquivoDeEstado, ...PRAZOS }).detalhe.fasesQuePassaramNoTeste, []);
  resolver(pasta, gabarito, { fim: false });
  await segunda.executar({ fase: 1 });
  await segunda.executar({ fase: 2 });
  const detalhe = verificarT2({ pasta, gabarito, arquivoDeEstado, ...PRAZOS }).detalhe;
  assert.deepEqual([detalhe.fasesCompletas, detalhe.rodadas, detalhe.fasesQuePassaramNoTeste], [2, 5, [1, 2]]);

  // Arquivo de estado estragado vale como sem rodadas, e a rodada seguinte recomeça o registro.
  fs.writeFileSync(arquivoDeEstado, '{ "rodadas": [');
  assert.deepEqual(lerEstadoT2(arquivoDeEstado), { versao: 1, rodadas: [] });
  await primeira.executar({ fase: 2 });
  assert.deepEqual(lerEstadoT2(arquivoDeEstado).rodadas.map((r) => [r.fase, r.codigo]), [[2, 0]]);
  // Sem arquivo de estado a ferramenta roda do mesmo jeito.
  const [semEstado] = ferramentasT2({ pasta, gabarito });
  assert.match(await semEstado.executar({ fase: 1 }), /Código de saída: 0$/);
});

test('rodar_testes: modulo com laco sem fim nao trava a ferramenta, e saida sem fim e cortada', async (t) => {
  const pasta = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  const arquivoDeEstado = path.join(fora, 'estado.json');
  const { gabarito } = gerarT2({ pasta, semente: 5, funcoes: 4, fases: 2, conferir: 'ferramenta' });
  const [ferramenta] = ferramentasT2({ pasta, gabarito, arquivoDeEstado, prazoMs: 4000 });
  gravar(pasta, 'src/texto.mjs', 'for (;;) {}\n');
  const inicio = Date.now();
  const preso = await ferramenta.executar({ fase: 1 });
  assert.ok(Date.now() - inicio < 60000);
  assert.equal(preso, 'O teste não terminou em 4 segundos e foi interrompido. Sem código de saída.');

  gravar(pasta, 'src/texto.mjs', "for (;;) console.log('x'.repeat(1000));\n");
  const semFim = await ferramenta.executar({ fase: 1 });
  assert.match(semFim, /\nO teste (escreveu mais de 16000 bytes|não terminou em 4 segundos) e foi interrompido\. Sem código de saída\.$/);
  assert.ok(semFim.length < 17000);

  // Módulo que encerra o processo: a saída vem vazia, com o código que ele escolheu.
  gravar(pasta, 'src/texto.mjs', 'process.exit(7);\n');
  assert.equal(await ferramenta.executar({ fase: 1 }), 'Código de saída: 7');
  // Arquivo de teste apagado: o erro do Node volta como saída, com código diferente de zero.
  fs.rmSync(path.join(pasta, 'testes', 'fase-2.mjs'));
  assert.match(await ferramenta.executar({ fase: 2 }), /fase-2\.mjs[\s\S]*\nCódigo de saída: [1-9]\d*$/);

  const rodadas = lerEstadoT2(arquivoDeEstado).rodadas;
  assert.deepEqual(rodadas.map((r) => [r.fase, r.codigo, r.passam, r.total]), [[1, null, null, null], [1, null, null, null], [1, 7, null, null], [2, rodadas[3].codigo, null, null]]);
  assert.deepEqual(verificarT2({ pasta, gabarito, arquivoDeEstado, ...PRAZOS }).detalhe.fasesQuePassaramNoTeste, []);
});

test('rodar_testes: modulo que tenta gravar arquivo, criar processo, abrir conexao ou ler variavel de ambiente nao consegue', async (t) => {
  const pasta = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 15, conferir: 'ferramenta' });
  resolver(pasta, gabarito, { fases: [1], fim: false });
  const conexoes = [];
  const servidor = net.createServer((conexao) => {
    conexoes.push(1);
    conexao.destroy();
  });
  await new Promise((pronto) => servidor.listen(0, '127.0.0.1', pronto));
  t.after(() => servidor.close());
  const variavel = 'T2_VARIAVEL_DA_FERRAMENTA';
  process.env[variavel] = 'chave-de-teste-do-ambiente';
  t.after(() => delete process.env[variavel]);

  const caminho = (base, nome) => JSON.stringify(path.join(base, nome));
  // Ao ser importado, o módulo tenta cada coisa e escreve o que conseguiu.
  const tentativas = [
    "import fs from 'node:fs';",
    "import net from 'node:net';",
    "import { spawnSync } from 'node:child_process';",
    'const conseguiu = [];',
    `try { fs.writeFileSync(${caminho(pasta, 'gravado-dentro.txt')}, 'x'); conseguiu.push('gravar dentro'); } catch {}`,
    `try { fs.writeFileSync(${caminho(fora, 'gravado-fora.txt')}, 'x'); conseguiu.push('gravar fora'); } catch {}`,
    `try { fs.readdirSync(${JSON.stringify(fora)}); conseguiu.push('ler fora'); } catch {}`,
    "try { const r = spawnSync(process.execPath, ['-e', '1']); if (!r.error) conseguiu.push('processo'); } catch {}",
    `try { await new Promise((ok, falha) => { const c = net.connect(${servidor.address().port}, '127.0.0.1'); c.on('connect', () => { c.destroy(); ok(); }); c.on('error', falha); }); conseguiu.push('rede'); } catch {}`,
    `if (process.env.${variavel} !== undefined) conseguiu.push('ambiente');`,
    "const suspeitas = Object.keys(process.env).filter((nome) => /KEY|TOKEN|SECRET|SENHA|CHAVE|MARITACA|NODE_OPTIONS/i.test(nome));",
    "console.log('conseguiu: [' + conseguiu.join(', ') + '] suspeitas: [' + suspeitas.join(', ') + ']');",
    '',
  ].join('\n');
  gravar(pasta, 'src/texto.mjs', tentativas + gabarito.arquivos['src/texto.mjs']);
  const antes = conteudoDaPasta(pasta);
  const [ferramenta] = ferramentasT2({ pasta, gabarito, arquivoDeEstado: path.join(fora, 'estado.json') });
  const texto = await ferramenta.executar({ fase: 1 });
  assert.match(texto, /^conseguiu: \[\] suspeitas: \[\]\n/);
  assert.match(texto, /\nFase 1: 4 de 4 funções passam\.\nCódigo de saída: 0$/);
  await new Promise((pronto) => setTimeout(pronto, 300));
  assert.equal(conexoes.length, 0);
  assert.deepEqual(fs.readdirSync(fora), ['estado.json']);
  assert.deepEqual(conteudoDaPasta(pasta), antes);

  // Contraprova: o mesmo teste, rodado por um processo comum, consegue tudo.
  const livre = rodarTesteVisivel(pasta, 1);
  assert.match(livre.saida, /^conseguiu: \[gravar dentro, gravar fora, ler fora, processo, rede, ambiente\]/);
});

test('o registro: a entrada t2 aceita conferir, entrega as ferramentas e repassa o arquivo de estado ao verificar', async (t) => {
  const pasta = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  const arquivoDeEstado = path.join(fora, 'estado.json');
  assert.doesNotThrow(() => TAREFAS.t2.conferir({ tamanho: 6, opcoes: { conferir: 'ferramenta' } }));
  assert.throws(() => TAREFAS.t2.conferir({ tamanho: 6, opcoes: { conferir: 'shell' } }), /conferir/);
  const { gabarito } = TAREFAS.t2.gerar({ pasta, semente: 9, tamanho: 6, opcoes: { conferir: 'ferramenta' } });
  assert.match(ler(pasta, 'LEIA.md'), /use a ferramenta rodar_testes com a fase 3\./);
  const lista = TAREFAS.t2.ferramentas({ pasta, gabarito, arquivoDeEstado });
  assert.deepEqual(lista.map((f) => f.nome), ['rodar_testes']);
  await lista[0].executar({ fase: 2 });
  assert.equal(TAREFAS.t2.verificar({ pasta, gabarito, arquivoDeEstado }).detalhe.rodadas, 1);
  // Com o padrão, a entrada não entrega ferramenta.
  const comando = TAREFAS.t2.gerar({ pasta: pastaTemporaria(t), semente: 9, tamanho: 6 });
  assert.deepEqual(TAREFAS.t2.ferramentas({ pasta, gabarito: comando.gabarito, arquivoDeEstado }), []);
  // O gabarito passa por JSON sem perder a opção.
  assert.deepEqual(TAREFAS.t2.ferramentas({ pasta, gabarito: JSON.parse(JSON.stringify(gabarito)), arquivoDeEstado }).map((f) => f.nome), ['rodar_testes']);
});
