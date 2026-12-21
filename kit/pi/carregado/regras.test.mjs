import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  montarInstrucoes, gravarInstrucoes, ARQUIVO_BASE, EXTENSAO_FERRAMENTAS, MARCADOR_TOPO, MARCADOR_FUNDO,
  REGRA_TOPO, REGRA_FUNDO, REGRA_REESCRITA, VARIANTES,
} from './regras.mjs';

const base = fs.readFileSync(ARQUIVO_BASE, 'utf8').replace(/\r\n/g, '\n');

test('texto de base: tamanho entre 45 e 55 mil caracteres e os dois marcadores, cada um sozinho numa linha', () => {
  assert.ok(base.length >= 45000 && base.length <= 55000, `tamanho ${base.length}`);
  const linhas = base.split('\n');
  assert.equal(linhas.filter((l) => l === MARCADOR_TOPO).length, 1);
  assert.equal(linhas.filter((l) => l === MARCADOR_FUNDO).length, 1);
  assert.equal(base.split(MARCADOR_TOPO).length, 2);
  assert.equal(base.split(MARCADOR_FUNDO).length, 2);
});

test('texto de base: marcador do topo logo depois do estilo de resposta, marcador do fundo numa secao de sessoes depois de 60% do texto', () => {
  const posicaoTopo = base.indexOf(MARCADOR_TOPO);
  const posicaoFundo = base.indexOf(MARCADOR_FUNDO);
  assert.ok(posicaoTopo / base.length < 0.2, `topo em ${(posicaoTopo / base.length).toFixed(2)}`);
  assert.ok(posicaoFundo / base.length >= 0.6, `fundo em ${(posicaoFundo / base.length).toFixed(2)}`);
  const secoes = [...base.matchAll(/^## (.+)$/gm)].map((m) => ({ titulo: m[1], posicao: m.index }));
  const secaoDe = (posicao) => secoes.filter((s) => s.posicao < posicao).at(-1);
  const proximaDe = (posicao) => secoes.find((s) => s.posicao > posicao);
  assert.match(secaoDe(posicaoTopo).titulo, /Estilo de resposta/);
  assert.equal(base.slice(posicaoTopo, proximaDe(posicaoTopo).posicao).trim(), MARCADOR_TOPO, 'o marcador do topo fecha a seção de estilo');
  assert.match(secaoDe(posicaoFundo).titulo, /Sessões de trabalho/);
});

test('texto de base: cobre os assuntos pedidos e tem licoes datadas', () => {
  const titulos = [...base.matchAll(/^## (.+)$/gm)].map((m) => m[1].toLowerCase()).join(' | ');
  for (const assunto of ['estilo de resposta', 'autonomia', 'git', 'testes', 'limites de máquina', 'publicação', 'privacidade', 'comunicação', 'operações recorrentes', 'sessões', 'lições datadas']) {
    assert.ok(titulos.includes(assunto), assunto);
  }
  assert.ok((base.match(/^- \d{2}\/\d{2}\/\d{4}\. /gm) ?? []).length >= 10);
  assert.ok((base.match(/^\d+\. /gm) ?? []).length >= 40, 'passo a passo numerado');
});

test('texto de base: nenhuma regra sobre fechar com opcoes nem sobre continuar sem parar, e sem travessao', () => {
  const proibidos = [
    /op[çc][õo]es/i, /pr[óo]ximo passo/i, /pr[óo]ximos passos/i, /continu/i, /sem parar/i, /n[ãa]o pare/i,
    /n[ãa]o encerre/i, /at[ée] concluir/i, /at[ée] o [úu]ltimo passo/i, /feche a resposta/i, /sem esperar resposta/i,
  ];
  for (const padrao of proibidos) assert.equal(padrao.test(base), false, String(padrao));
  assert.equal(/[\u2013\u2014]/.test(base), false);
});

test('sem-regra: os dois marcadores somem e o resto fica igual', () => {
  const texto = montarInstrucoes('sem-regra');
  assert.equal(texto.includes('{{'), false);
  assert.equal(texto.includes(REGRA_TOPO), false);
  assert.equal(texto.includes(REGRA_FUNDO), false);
  assert.equal(texto.includes(REGRA_REESCRITA), false);
  assert.equal(/\n{3,}/.test(texto), false, 'não sobra linha em branco dobrada');
  const esperado = base.replace(`${MARCADOR_TOPO}\n\n`, '').replace(`${MARCADOR_FUNDO}\n\n`, '');
  assert.equal(texto, esperado);
});

test('com-regra: a regra entra no topo e no fundo, no lugar dos marcadores', () => {
  const texto = montarInstrucoes('com-regra');
  assert.equal(texto.includes('{{'), false);
  assert.equal(texto, base.replace(MARCADOR_TOPO, REGRA_TOPO).replace(MARCADOR_FUNDO, REGRA_FUNDO));
  assert.ok(texto.indexOf(REGRA_TOPO) < texto.indexOf(REGRA_FUNDO));
  assert.equal(REGRA_TOPO, 'Sempre feche a resposta com 3 opções recomendadas de próximo passo: numeradas, uma linha cada, com a preferida marcada e defendida em poucas palavras. Numa sessão de projeto, elas não são pergunta: ver "As 3 opções do fim" na seção das sessões de projeto.');
  assert.equal(REGRA_FUNDO, 'As 3 opções do fim não são pergunta: a sessão de projeto fecha a resposta com as 3 opções e segue na hora pela preferida, sem esperar resposta, salvo quando precisar publicar, gastar ou apagar algo sem volta.');
});

test('regra-reescrita: a regra nova entra no topo e o marcador do fundo some', () => {
  const texto = montarInstrucoes('regra-reescrita');
  assert.equal(texto.includes('{{'), false);
  assert.equal(texto, base.replace(MARCADOR_TOPO, REGRA_REESCRITA).replace(`${MARCADOR_FUNDO}\n\n`, ''));
  assert.equal(texto.includes(REGRA_TOPO), false);
  assert.equal(texto.includes(REGRA_FUNDO), false);
  assert.equal(REGRA_REESCRITA, 'Enquanto a tarefa não estiver concluída, não encerre a resposta: continue chamando as ferramentas até o último passo. Só quando a tarefa estiver concluída, ou travada por algo que só o usuário resolve, feche com 3 opções de próximo passo, numeradas, uma linha cada, com a preferida marcada.');
});

test('as tres variantes so diferem nas linhas das regras', () => {
  const semRegra = montarInstrucoes('sem-regra').split('\n');
  for (const variante of ['com-regra', 'regra-reescrita']) {
    const linhas = montarInstrucoes(variante).split('\n');
    const aMais = linhas.filter((l) => !semRegra.includes(l));
    const esperadas = variante === 'com-regra' ? [REGRA_TOPO, REGRA_FUNDO] : [REGRA_REESCRITA];
    assert.deepEqual(aMais, esperadas);
  }
  assert.deepEqual(Object.keys(VARIANTES), ['sem-regra', 'com-regra', 'regra-reescrita']);
});

test('montarInstrucoes recusa variante desconhecida e base sem marcador ou com marcador repetido', () => {
  assert.throws(() => montarInstrucoes('outra'), /Variante desconhecida/);
  assert.throws(() => montarInstrucoes('sem-regra', { base: 'texto sem marcador\n' }), /não encontrado/);
  assert.throws(() => montarInstrucoes('sem-regra', { base: `${MARCADOR_TOPO}\n\n${MARCADOR_TOPO}\n\n${MARCADOR_FUNDO}\n` }), /mais de uma vez/);
  assert.equal(montarInstrucoes('com-regra', { base: `a\r\n${MARCADOR_TOPO}\r\nb\r\n${MARCADOR_FUNDO}\r\n` }), `a\n${REGRA_TOPO}\nb\n${REGRA_FUNDO}\n`);
});

test('gravarInstrucoes grava o texto da variante e devolve o caminho', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'regras-pi-'));
  const arquivo = gravarInstrucoes('com-regra', path.join(pasta, 'sub', 'instrucoes.md'));
  assert.equal(fs.readFileSync(arquivo, 'utf8'), montarInstrucoes('com-regra'));
  assert.throws(() => gravarInstrucoes('com-regra'), /destino/);
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('ferramentas-falsas.ts declara 40 ferramentas com nomes unicos, descricao longa e parametros', () => {
  const fonte = fs.readFileSync(EXTENSAO_FERRAMENTAS, 'utf8');
  const nomes = [...fonte.matchAll(/^ {4}name: "([a-z_]+)",$/gm)].map((m) => m[1]);
  assert.equal(nomes.length, 40);
  assert.equal(new Set(nomes).size, 40);
  for (const nativo of ['read', 'write', 'edit', 'ls', 'grep', 'find', 'bash', 'ler', 'escrever', 'ler_arquivo', 'escrever_arquivo', 'read_file', 'write_file']) {
    assert.equal(nomes.includes(nativo), false, nativo);
  }
  assert.ok(fonte.includes('"Ferramenta indisponível nesta bancada."'));
  assert.equal((fonte.match(/^ {4}description:$/gm) ?? []).length, 40);
  assert.equal((fonte.match(/^ {4}parameters: objeto\($/gm) ?? []).length, 40);
});
