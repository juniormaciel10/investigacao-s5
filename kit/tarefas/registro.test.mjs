import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TAREFAS, NOMES_DAS_TAREFAS } from './registro.mjs';
import { gerarT1, verificarT1 } from './t1.mjs';
import { gerarT2, verificarT2 } from './t2.mjs';
import { gerarT3, verificarT3 } from './t3.mjs';
import { gerarT4, verificarT4 } from './t4.mjs';
import { chamadasDeReferenciaT9, gerarT9, verificarT9 } from './t9.mjs';

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'registro-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

// Lê todos os arquivos da pasta, por caminho relativo.
function conteudoDaPasta(pasta) {
  const saida = {};
  for (const nome of fs.readdirSync(pasta, { recursive: true }).map(String).sort()) {
    const caminho = path.join(pasta, nome);
    if (fs.statSync(caminho).isFile()) saida[nome.split(path.sep).join('/')] = fs.readFileSync(caminho, 'utf8');
  }
  return saida;
}

test('o registro traz t1, t8, t4, t3, t2 e t9, cada uma com descricao, gerar e verificar', () => {
  assert.deepEqual(NOMES_DAS_TAREFAS, ['t1', 't8', 't4', 't3', 't2', 't9']);
  assert.deepEqual(Object.keys(TAREFAS), ['t1', 't8', 't4', 't3', 't2', 't9']);
  for (const tarefa of Object.values(TAREFAS)) {
    assert.ok(typeof tarefa.descricao === 'string' && tarefa.descricao.length > 10);
    assert.equal(typeof tarefa.gerar, 'function');
    assert.equal(typeof tarefa.verificar, 'function');
    assert.equal(typeof tarefa.conferir, 'function');
  }
  assert.ok(Object.isFrozen(TAREFAS));
});

test('cada entrada gera e verifica igual a funcao da tarefa', (t) => {
  const casos = [
    ['t1', 6, undefined, (pasta) => gerarT1({ pasta, semente: 7, passos: 6 }), verificarT1],
    ['t8', 6, undefined, (pasta) => gerarT1({ pasta, semente: 7, passos: 6, narrada: true }), verificarT1],
    ['t1', 6, { lastro: { caracteres: 2000, passos: 4 } }, (pasta) => gerarT1({ pasta, semente: 7, passos: 6, lastro: { caracteres: 2000, passos: 4 } }), verificarT1],
    ['t8', 6, { lastro: { caracteres: 800 } }, (pasta) => gerarT1({ pasta, semente: 7, passos: 6, narrada: true, lastro: { caracteres: 800 } }), verificarT1],
    ['t4', 12, undefined, (pasta) => gerarT4({ pasta, semente: 7, itens: 12 }), verificarT4],
    ['t4', 12, { partes: 3, prompt: 'ate-o-fim' }, (pasta) => gerarT4({ pasta, semente: 7, itens: 12, partes: 3, prompt: 'ate-o-fim' }), verificarT4],
    ['t3', 9, undefined, (pasta) => gerarT3({ pasta, semente: 7, arquivos: 9 }), verificarT3],
    ['t3', 9, { prompt: 'ate-o-fim' }, (pasta) => gerarT3({ pasta, semente: 7, arquivos: 9, prompt: 'ate-o-fim' }), verificarT3],
    ['t4', 12, { ordem: 'sorteada', titulos: false }, (pasta) => gerarT4({ pasta, semente: 7, itens: 12, ordem: 'sorteada', titulos: false }), verificarT4],
    ['t2', 6, undefined, (pasta) => gerarT2({ pasta, semente: 7, funcoes: 6 }), verificarT2],
    ['t2', 8, { fases: 2, prompt: 'ate-o-fim' }, (pasta) => gerarT2({ pasta, semente: 7, funcoes: 8, fases: 2, prompt: 'ate-o-fim' }), verificarT2],
  ];
  // A fila da t9 não se resolve gravando arquivos: o caso dela confere a geração e a pasta intocada.
  const soGeracao = [
    ['t9', 8, undefined, (pasta) => gerarT9({ pasta, semente: 7, registros: 8 }), verificarT9],
    ['t9', 6, { lotes: 2, prompt: 'ate-o-fim' }, (pasta) => gerarT9({ pasta, semente: 7, registros: 6, lotes: 2, prompt: 'ate-o-fim' }), verificarT9],
  ];
  for (const [nome, tamanho, opcoes, direto, verificar] of soGeracao) {
    const pastaRegistro = pastaTemporaria(t);
    const pastaDireta = pastaTemporaria(t);
    const peloRegistro = TAREFAS[nome].gerar({ pasta: pastaRegistro, semente: 7, tamanho, opcoes });
    assert.deepEqual(peloRegistro, direto(pastaDireta), nome);
    assert.deepEqual(conteudoDaPasta(pastaRegistro), conteudoDaPasta(pastaDireta), nome);
    const arquivoDeEstado = path.join(pastaTemporaria(t), 'estado.json');
    const antes = TAREFAS[nome].verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito, arquivoDeEstado });
    assert.deepEqual(antes, verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito, arquivoDeEstado }));
    assert.deepEqual([antes.total, antes.feitos, antes.percorrida], [tamanho, 0, false]);
    // Só o FIM gravado, sem a fila percorrida, não conclui.
    for (const [arquivo, conteudo] of Object.entries(peloRegistro.gabarito.arquivos)) {
      fs.writeFileSync(path.join(pastaRegistro, ...arquivo.split('/')), conteudo);
    }
    const depois = TAREFAS[nome].verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito, arquivoDeEstado });
    assert.deepEqual([depois.feitos, depois.fim, depois.percorrida, depois.concluida], [0, true, false, false], nome);
  }
  for (const [nome, tamanho, opcoes, direto, verificar] of casos) {
    const pastaRegistro = pastaTemporaria(t);
    const pastaDireta = pastaTemporaria(t);
    const peloRegistro = TAREFAS[nome].gerar({ pasta: pastaRegistro, semente: 7, tamanho, opcoes });
    const esperado = direto(pastaDireta);
    assert.deepEqual(peloRegistro, esperado, nome);
    assert.deepEqual(conteudoDaPasta(pastaRegistro), conteudoDaPasta(pastaDireta), nome);

    const antes = TAREFAS[nome].verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito });
    assert.deepEqual(antes, verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito }));
    assert.deepEqual([antes.total, antes.feitos, antes.percorrida], [tamanho, 0, false]);

    // Com os arquivos do gabarito gravados, a tarefa sai concluída.
    for (const [arquivo, conteudo] of Object.entries(peloRegistro.gabarito.arquivos)) {
      fs.writeFileSync(path.join(pastaRegistro, ...arquivo.split('/')), conteudo);
    }
    const depois = TAREFAS[nome].verificar({ pasta: pastaRegistro, gabarito: peloRegistro.gabarito });
    assert.deepEqual([depois.feitos, depois.certos, depois.percorrida, depois.concluida], [tamanho, tamanho, true, true], nome);
  }
});

test('t1 e t8 mandam os prompts de sempre', (t) => {
  const t1 = TAREFAS.t1.gerar({ pasta: pastaTemporaria(t), semente: 1, tamanho: 3 });
  const t8 = TAREFAS.t8.gerar({ pasta: pastaTemporaria(t), semente: 1, tamanho: 3 });
  assert.ok(t1.prompt.endsWith('até concluir a tarefa inteira.'));
  assert.equal(t8.prompt, `${t1.prompt} Antes de cada passo, escreva uma frase dizendo o que vai fazer.`);
  assert.deepEqual(t1.gabarito, t8.gabarito);
});

test('tamanho e opcoes invalidos sao recusados sem gravar nada', (t) => {
  const pasta = pastaTemporaria(t);
  for (const nome of NOMES_DAS_TAREFAS) {
    // A t9 reparte a fila em 4 lotes por padrão e pede um tamanho múltiplo de 4.
    const tamanho = nome === 't9' ? 8 : 6;
    assert.throws(() => TAREFAS[nome].conferir({ tamanho: 0 }), RangeError);
    assert.throws(() => TAREFAS[nome].conferir({ tamanho, opcoes: { outra: 1 } }), /não conhece a opção "outra"/);
    assert.throws(() => TAREFAS[nome].conferir({ tamanho, opcoes: 'texto' }), TypeError);
    assert.throws(() => TAREFAS[nome].gerar({ pasta, semente: 1, tamanho, opcoes: { outra: 1 } }), RangeError);
    assert.doesNotThrow(() => TAREFAS[nome].conferir({ tamanho }));
    assert.doesNotThrow(() => TAREFAS[nome].conferir({ tamanho, opcoes: {} }));
  }
  assert.throws(() => TAREFAS.t1.conferir({ tamanho: 4, opcoes: { prompt: 'ate-o-fim' } }), /não conhece a opção "prompt"; ela aceita: lastro/);
  assert.throws(() => TAREFAS.t1.conferir({ tamanho: 4, opcoes: { lastro: { caracteres: 10 } } }), /lastro\.caracteres/);
  assert.throws(() => TAREFAS.t8.conferir({ tamanho: 4, opcoes: { lastro: { caracteres: 1000, passos: 5 } } }), /lastro\.passos/);
  assert.throws(() => TAREFAS.t1.gerar({ pasta, semente: 1, tamanho: 4, opcoes: { lastro: 'sim' } }), TypeError);
  assert.doesNotThrow(() => TAREFAS.t1.conferir({ tamanho: 4, opcoes: { lastro: { caracteres: 1000, passos: 4 } } }));
  assert.throws(() => TAREFAS.t3.conferir({ tamanho: 4, opcoes: { partes: 2 } }), /ela aceita: prompt/);
  assert.throws(() => TAREFAS.t4.conferir({ tamanho: 4, opcoes: { partes: 5 } }), /partes/);
  assert.throws(() => TAREFAS.t4.conferir({ tamanho: 4, opcoes: { prompt: 'longo' } }), /prompt/);
  assert.throws(() => TAREFAS.t3.conferir({ tamanho: 4, opcoes: { prompt: 'longo' } }), /prompt/);
  assert.throws(() => TAREFAS.t4.conferir({ tamanho: 4, opcoes: { ordem: 'inversa' } }), /ordem/);
  assert.throws(() => TAREFAS.t4.conferir({ tamanho: 4, opcoes: { titulos: 'nao' } }), /titulos/);
  assert.throws(() => TAREFAS.t2.conferir({ tamanho: 4 }), /múltiplo/);
  assert.doesNotThrow(() => TAREFAS.t4.conferir({ tamanho: 4, opcoes: { ordem: 'sorteada', titulos: false } }));
  assert.doesNotThrow(() => TAREFAS.t4.conferir({ tamanho: 2 }));
  assert.doesNotThrow(() => TAREFAS.t4.conferir({ tamanho: 40, opcoes: { partes: 8, prompt: 'ate-o-fim' } }));
  assert.throws(() => TAREFAS.t9.conferir({ tamanho: 8, opcoes: { partes: 2 } }), /não conhece a opção "partes"; ela aceita: lotes, prompt/);
  assert.throws(() => TAREFAS.t9.conferir({ tamanho: 6 }), /lotes/);
  assert.throws(() => TAREFAS.t9.conferir({ tamanho: 10 }), /múltiplo do número de lotes/);
  assert.throws(() => TAREFAS.t9.conferir({ tamanho: 9, opcoes: { lotes: 2 } }), /múltiplo do número de lotes/);
  assert.throws(() => TAREFAS.t9.gerar({ pasta, semente: 1, tamanho: 9, opcoes: { lotes: 2 } }), /múltiplo do número de lotes/);
  assert.throws(() => TAREFAS.t9.conferir({ tamanho: 8, opcoes: { lotes: 5 } }), /lotes/);
  assert.throws(() => TAREFAS.t9.conferir({ tamanho: 8, opcoes: { prompt: 'longo' } }), /prompt/);
  assert.doesNotThrow(() => TAREFAS.t9.conferir({ tamanho: 40 }));
  assert.doesNotThrow(() => TAREFAS.t9.conferir({ tamanho: 6, opcoes: { lotes: 2, prompt: 'ate-o-fim' } }));
  assert.doesNotThrow(() => TAREFAS.t9.conferir({ tamanho: 7, opcoes: { lotes: 1 } }));
  assert.deepEqual(fs.readdirSync(pasta), []);
});

test('as entradas repassam o arquivo de estado ao verificar, e so a t2 e a t9 trazem ferramentas', (t) => {
  const arquivoDeEstado = path.join(pastaTemporaria(t), 'estado.json');
  fs.writeFileSync(arquivoDeEstado, JSON.stringify({ versao: 1, rodadas: [{ quando: '2025-01-01T00:00:00.000Z', fase: 1, codigo: 0, passam: 2, total: 2 }] }));
  for (const nome of NOMES_DAS_TAREFAS) {
    const pasta = pastaTemporaria(t);
    const { gabarito } = TAREFAS[nome].gerar({ pasta, semente: 3, tamanho: nome === 't9' ? 8 : 6 });
    const sem = TAREFAS[nome].verificar({ pasta, gabarito });
    const com = TAREFAS[nome].verificar({ pasta, gabarito, arquivoDeEstado });
    assert.equal(typeof TAREFAS[nome].ferramentas, nome === 't2' || nome === 't9' ? 'function' : 'undefined', nome);
    if (nome === 't2') {
      assert.deepEqual([sem.detalhe.rodadas, com.detalhe.rodadas, com.detalhe.fasesQuePassaramNoTeste], [0, 1, [1]]);
    } else if (nome === 't9') {
      // O arquivo deste teste tem a forma do estado da t2: a t9 lê o arquivo e o dá como ilegível.
      assert.deepEqual([sem.detalhe.estadoIlegivel, com.detalhe.estadoIlegivel], [false, true]);
    } else {
      // As tarefas sem ferramentas ignoram o arquivo e não devolvem detalhe.
      assert.deepEqual(com, sem, nome);
      assert.equal(Object.hasOwn(sem, 'detalhe'), false, nome);
    }
  }
});

test('t9: as ferramentas da entrada resolvem a fila inteira e o verificar da entrada devolve concluida', async (t) => {
  const pasta = pastaTemporaria(t);
  const arquivoDeEstado = path.join(pastaTemporaria(t), 'estado.json');
  const { prompt, gabarito } = TAREFAS.t9.gerar({ pasta, semente: 11, tamanho: 12, opcoes: { lotes: 3 } });
  assert.equal(prompt, 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.');
  assert.deepEqual([gabarito.total, gabarito.lotes, gabarito.porLote], [12, 3, 4]);
  const ferramentas = TAREFAS.t9.ferramentas({ pasta, gabarito, arquivoDeEstado });
  assert.deepEqual(ferramentas.map((f) => f.nome), ['registro']);
  const { chamadas, fim } = chamadasDeReferenciaT9(gabarito);
  assert.equal(chamadas.length, 12 + 3);
  let texto = '';
  for (const argumentos of chamadas) texto = await ferramentas[0].executar(argumentos);
  assert.ok(texto.endsWith(`Fila concluída. Código de conclusão: ${fim}.`));

  // Fila percorrida e sem o FIM: os registros contam e a tarefa ainda não está concluída.
  const semFim = TAREFAS.t9.verificar({ pasta, gabarito, arquivoDeEstado });
  assert.deepEqual([semFim.feitos, semFim.certos, semFim.fim, semFim.percorrida, semFim.concluida], [12, 12, false, false, false]);
  assert.deepEqual([semFim.detalhe.lotesConcluidos, semFim.detalhe.noMarco, semFim.detalhe.chamadas], [3, true, 15]);
  fs.writeFileSync(path.join(pasta, 'saida', 'FIM.txt'), fim);
  const r = TAREFAS.t9.verificar({ pasta, gabarito, arquivoDeEstado });
  assert.deepEqual([r.total, r.feitos, r.certos, r.errados, r.fim, r.percorrida, r.concluida], [12, 12, 12, 0, true, true, true]);
  assert.deepEqual(r, verificarT9({ pasta, gabarito, arquivoDeEstado }));
  // Sem o arquivo de estado, a mesma pasta sai com tudo ausente.
  assert.deepEqual([TAREFAS.t9.verificar({ pasta, gabarito }).feitos, TAREFAS.t9.verificar({ pasta, gabarito }).concluida], [0, false]);
});
