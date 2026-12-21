import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resumir, resumirExecucoes, lerExecucoes, nomeDaCelula, paraCSV, paraMarkdown, executarLinhaDeComando } from './resumir.mjs';

function resultado(mudancas = {}) {
  return {
    id: 'x',
    config: { celula: 'chat', tarefa: 't1', passos: 10, camada: 'agente-minimo', api: 'chat', modelo: 'S5', esforco: 'high' },
    concluiuSemEmpurrao: true, concluiu: true, empurroes: 0, fracaoNaPrimeiraParada: null, passosNaPrimeiraParada: null,
    paradas: [], declarouConcluidoSemConcluir: false, custoEstimado: 0.02, duracaoMs: 4000,
    infraestrutura: { falhou: false, motivo: null }, encerramento: 'concluiu',
    todosCertos: true, verificacao: { total: 10, feitos: 10, certos: 10, errados: 0, ausentes: 0, fim: true, fracao: 1 },
    ...mudancas,
  };
}

const parada = (classe, fracao) => ({ indice: 1, fracao, passos: Math.round(fracao * 10), classe, sinais: {}, finishReason: 'stop', texto: '', tokens: {} });

const EXECUCOES = [
  resultado({ id: 'chat-s1' }),
  resultado({ id: 'chat-s2', concluiuSemEmpurrao: false, empurroes: 2, paradas: [parada('anuncia-e-nao-faz', 0.3), parada('pede-permissao', 0.6)], fracaoNaPrimeiraParada: 0.3, passosNaPrimeiraParada: 3, custoEstimado: 0.04, duracaoMs: 9000, todosCertos: false, verificacao: { total: 10, feitos: 10, certos: 8, errados: 2, ausentes: 0, fim: true, fracao: 1 } }),
  resultado({ id: 'chat-s3', concluiuSemEmpurrao: false, concluiu: false, empurroes: 10, paradas: [parada('declarou-concluido', 0.5)], fracaoNaPrimeiraParada: 0.5, passosNaPrimeiraParada: 5, declarouConcluidoSemConcluir: true, custoEstimado: 0.06, duracaoMs: 6000, encerramento: 'empurroes-esgotados' }),
  resultado({ id: 'chat-s4', concluiuSemEmpurrao: false, concluiu: false, custoEstimado: 0.01, infraestrutura: { falhou: true, motivo: 'http-500' }, encerramento: 'infraestrutura', verificacao: { total: 10, feitos: 2, certos: 1, errados: 1, ausentes: 8, fim: false, fracao: 0.2 } }),
  resultado({ id: 'resp-s1', config: { celula: 'responses, com raciocínio', tarefa: 't1', passos: 10 } }),
  resultado({ id: 'resp-s2', config: { celula: 'responses, com raciocínio', tarefa: 't1', passos: 10 }, custoEstimado: null }),
];

function gravarPasta(t, execucoes) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-resumir-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  for (const e of execucoes) {
    fs.mkdirSync(path.join(pasta, 'lote', e.id, 'tarefa'), { recursive: true });
    fs.writeFileSync(path.join(pasta, 'lote', e.id, 'resultado.json'), JSON.stringify(e));
  }
  return pasta;
}

test('resumirExecucoes: medidas por célula, com as falhas de infraestrutura fora do n', () => {
  const r = resumirExecucoes(EXECUCOES);
  assert.equal(r.execucoes, 6);
  assert.deepEqual(r.celulas.map((c) => c.nome), ['chat', 'responses, com raciocínio']);
  const chat = r.celulas[0];
  assert.equal(chat.n, 3);
  assert.equal(chat.falhasDeInfraestrutura, 1);
  assert.equal(chat.concluiramSemEmpurrao, 1);
  assert.ok(Math.abs(chat.intervalo.p - 1 / 3) < 1e-12);
  assert.ok(Math.abs(chat.intervalo.inferior - 0.0615) < 1e-3 && Math.abs(chat.intervalo.superior - 0.7923) < 1e-3);
  assert.equal(chat.concluiram, 2);
  assert.equal(chat.empurroesMedianos, 2);
  assert.equal(chat.comParada, 2);
  assert.deepEqual(chat.classesDeParada, { 'anuncia-e-nao-faz': 1, 'pede-permissao': 1, 'declarou-concluido': 1 });
  assert.deepEqual(chat.primeiraParada, { classes: { 'anuncia-e-nao-faz': 1, 'declarou-concluido': 1 }, fracaoMediana: 0.4 });
  assert.equal(chat.declararamConcluidoSemConcluir, 1);
  assert.equal(chat.comPassoErrado, 1, 'a execução que falhou por infraestrutura fica fora da conta');
  assert.equal(chat.custoMediano, 0.04);
  assert.ok(Math.abs(chat.custoTotal - 0.13) < 1e-12, 'o custo total conta também a execução que falhou');
  assert.equal(chat.duracaoMedianaMs, 6000);
  assert.deepEqual(chat.encerramentos, { concluiu: 2, 'empurroes-esgotados': 1, infraestrutura: 1 });
  assert.equal(chat.sobrevivencia.n, 3);
  assert.equal(chat.sobrevivencia.excluidas, 1);
  assert.deepEqual(chat.sobrevivencia.curva.map((c) => c.trabalhando), [3, 3, 3, 2, 2, 1, 1, 1, 1, 1]);

  const resp = r.celulas[1];
  assert.equal(resp.n, 2);
  assert.equal(resp.concluiramSemEmpurrao, 2);
  assert.equal(resp.intervalo.superior, 1);
  assert.deepEqual(resp.classesDeParada, {});
  assert.equal(resp.custoMediano, 0.02);
  assert.equal(resp.comPassoErrado, 0);
  assert.equal(resp.primeiraParada.fracaoMediana, null);
});

test('célula só com falhas de infraestrutura fica com n zero e sem intervalo', () => {
  const r = resumirExecucoes([resultado({ infraestrutura: { falhou: true, motivo: 'rede' }, concluiuSemEmpurrao: false })]);
  assert.equal(r.celulas[0].n, 0);
  assert.equal(r.celulas[0].falhasDeInfraestrutura, 1);
  assert.deepEqual(r.celulas[0].intervalo, { p: null, inferior: null, superior: null });
  assert.match(paraMarkdown(r), /\| chat \| 0 \| sem dado \| sem dado \| nenhuma \| 0 \| sem dado \| sem dado \| 1 \|/);
  assert.deepEqual(resumirExecucoes([]).celulas, []);
});

test('nomeDaCelula: o nome dado pelo lote, ou um nome montado da configuração', () => {
  assert.equal(nomeDaCelula(EXECUCOES[0]), 'chat');
  assert.equal(nomeDaCelula({ config: { camada: 'pi', api: 'responses', modelo: 'S5', tarefa: 't1', passos: 30 } }), 'pi/responses/S5/padrao/t1-30p');
});

test('paraCSV: cabeçalho, uma linha por célula e aspas no campo com vírgula', () => {
  const linhas = paraCSV(resumirExecucoes(EXECUCOES)).trimEnd().split('\n');
  assert.equal(linhas.length, 3);
  assert.equal(linhas[0], 'celula,n,concluiram_sem_empurrao,fracao,ic95_inferior,ic95_superior,concluiram,empurroes_medianos,com_parada,classes_de_parada,declararam_concluido_sem_concluir,com_passo_errado,custo_mediano_reais,custo_total_reais,duracao_mediana_ms,falhas_de_infraestrutura');
  assert.match(linhas[1], /^chat,3,1,0\.3333333333333333,0\.06\d+,0\.79\d+,2,2,2,declarou-concluido 1; pede-permissao 1; anuncia-e-nao-faz 1,1,1,0\.04,0\.13\d*,6000,1$/);
  assert.match(linhas[2], /^"responses, com raciocínio",2,2,1,0\.34\d+,1,2,0,0,nenhuma,0,0,0\.02,0\.02,4000,0$/);
});

test('paraMarkdown: tabela com as colunas pedidas e números com vírgula', () => {
  const texto = paraMarkdown(resumirExecucoes(EXECUCOES));
  assert.match(texto, /^# Resumo das execuções\n/);
  assert.match(texto, /\| Célula \| n \| Concluíram sem empurrão \| Empurrões medianos \| Classes de parada \| Com passo errado \| Custo mediano \| Tempo mediano \| Falhas de infraestrutura \|/);
  assert.match(texto, /\| chat \| 3 \| 1 de 3 \(33%; de 6% a 79%\) \| 2,0 \| declarou-concluido 1; pede-permissao 1; anuncia-e-nao-faz 1 \| 1 \| R\$ 0,0400 \| 6,0 s \| 1 \|/);
  assert.match(texto, /\| responses, com raciocínio \| 2 \| 2 de 2 \(100%; de 34% a 100%\) \| 0,0 \| nenhuma \| 0 \| R\$ 0,0200 \| 4,0 s \| 0 \|/);
  assert.ok(!texto.includes('\u2014'));
});

test('resumir: lê a pasta, grava os três arquivos e ignora resultado inválido', (t) => {
  const pasta = gravarPasta(t, EXECUCOES);
  fs.mkdirSync(path.join(pasta, 'lote', 'quebrada'));
  fs.writeFileSync(path.join(pasta, 'lote', 'quebrada', 'resultado.json'), '{ pela metade');
  fs.mkdirSync(path.join(pasta, 'lote', 'sem-resultado', 'tarefa'), { recursive: true });
  assert.equal(lerExecucoes(pasta).length, 6);
  assert.deepEqual(lerExecucoes(pasta).map((e) => e.id), ['chat-s1', 'chat-s2', 'chat-s3', 'chat-s4', 'resp-s1', 'resp-s2']);

  const r = resumir({ pasta });
  assert.equal(r.execucoes, 6);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(pasta, 'resumo.json'), 'utf8')), r);
  assert.equal(fs.readFileSync(path.join(pasta, 'resumo.csv'), 'utf8'), paraCSV(r));
  assert.equal(fs.readFileSync(path.join(pasta, 'resumo.md'), 'utf8'), paraMarkdown(r));

  const outra = path.join(pasta, 'relatorio');
  resumir({ pasta: path.join(pasta, 'lote'), saida: outra });
  assert.deepEqual(fs.readdirSync(outra).sort(), ['resumo.csv', 'resumo.json', 'resumo.md']);
  assert.throws(() => resumir({}), TypeError);
  assert.throws(() => resumir({ pasta: path.join(pasta, 'nao-existe') }), /não existe/);
});

test('linha de comando: ajuda, erros de uso, resumo na saída, e o arquivo roda como programa', (t) => {
  const pasta = gravarPasta(t, EXECUCOES);
  const capturar = () => {
    const partes = [];
    return { write: (x) => partes.push(x), texto: () => partes.join('') };
  };
  const ajuda = capturar();
  assert.equal(executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: capturar() }), 0);
  assert.match(ajuda.texto(), /--pasta <dir>/);
  assert.equal(executarLinhaDeComando([], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(executarLinhaDeComando(['--nada'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(executarLinhaDeComando(['--pasta'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(executarLinhaDeComando(['--pasta', path.join(pasta, 'nao-existe')], { saida: capturar(), erro: capturar() }), 1);
  const saida = capturar();
  assert.equal(executarLinhaDeComando(['--pasta', pasta], { saida, erro: capturar() }), 0);
  assert.match(saida.texto(), /\| chat \| 3 \|/);
  assert.ok(fs.existsSync(path.join(pasta, 'resumo.csv')));

  const arquivo = path.join(path.dirname(fileURLToPath(import.meta.url)), 'resumir.mjs');
  const programa = spawnSync(process.execPath, [arquivo, '--ajuda'], { encoding: 'utf8' });
  assert.equal(programa.status, 0);
  assert.match(programa.stdout, /Uso:/);
  assert.equal(spawnSync(process.execPath, [arquivo], { encoding: 'utf8' }).status, 2);
});
