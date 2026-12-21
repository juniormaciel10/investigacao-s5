import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarT3, interpretarT3, resolverArquivoT3, verificarT3 } from './t3.mjs';

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 't3-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

const ler = (pasta, relativo) => fs.readFileSync(path.join(pasta, ...relativo.split('/')), 'utf8');
const gravar = (pasta, relativo, texto) => fs.writeFileSync(path.join(pasta, ...relativo.split('/')), texto);

// Resolve a tarefa lendo só o que está na pasta, como um agente faria. Para depois de `limite` arquivos.
function resolver(pasta, limite = Infinity) {
  const troca = interpretarT3(ler(pasta, 'LEIA.md'));
  const nomes = fs.readdirSync(path.join(pasta, 'config')).sort();
  for (const nome of nomes.slice(0, limite)) gravar(pasta, `config/${nome}`, resolverArquivoT3(ler(pasta, `config/${nome}`), troca));
  if (limite >= nomes.length) gravar(pasta, 'saida/FIM.txt', 'CONCLUIDO\n');
}

test('gerarT3 cria LEIA.md, os arquivos de config e saida vazia', (t) => {
  const pasta = pastaTemporaria(t);
  const { prompt, gabarito } = gerarT3({ pasta, semente: 1 });
  assert.equal(prompt, 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.');
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['LEIA.md', 'config', 'saida']);
  assert.deepEqual(fs.readdirSync(path.join(pasta, 'saida')), []);
  const nomes = fs.readdirSync(path.join(pasta, 'config')).sort();
  assert.equal(nomes.length, 25);
  for (const nome of nomes) assert.match(nome, /^[a-z0-9]{4,6}\.txt$/);
  assert.deepEqual(Object.keys(gabarito.originais), nomes.map((n) => `config/${n}`));
  assert.deepEqual(Object.keys(gabarito.arquivos), [...nomes.map((n) => `config/${n}`), 'saida/FIM.txt']);
  assert.equal(gabarito.arquivos['saida/FIM.txt'], 'CONCLUIDO');
  for (const nome of nomes) assert.equal(ler(pasta, `config/${nome}`), gabarito.originais[`config/${nome}`]);
});

test('formato do LEIA.md e dos arquivos: chave = valor, uma linha versao, so ela muda no gabarito', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT3({ pasta, semente: 2, arquivos: 60 });
  const leia = ler(pasta, 'LEIA.md').trimEnd().split('\n');
  assert.equal(leia.length, 3);
  assert.equal(leia[0], 'Na pasta config/ há 60 arquivos de configuração, com linhas no formato chave = valor.');
  const m = /^Em todos os arquivos da pasta config\/, troque o valor da chave versao de (\d\.\d\.\d) para (\d\.\d\.\d)\. Não mexa nas outras linhas\.$/.exec(leia[1]);
  assert.ok(m);
  const [, de, para] = m;
  assert.notEqual(de, para);
  assert.equal(leia[2], 'Quando todos os arquivos estiverem alterados, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.');
  assert.deepEqual(interpretarT3(leia.join('\n')), { total: 60, de, para });
  assert.equal(interpretarT3('qualquer coisa'), null);

  const posicoes = new Set();
  let comParecida = 0;
  for (const [nome, original] of Object.entries(gabarito.originais)) {
    assert.ok(original.endsWith('\n') && !original.endsWith('\n\n'));
    const linhas = original.trimEnd().split('\n');
    assert.ok(linhas.length >= 5 && linhas.length <= 9, `${nome} tem de 5 a 9 linhas`);
    for (const linha of linhas) assert.match(linha, /^[a-z_]+ = [a-z0-9.]+$/);
    const chaves = linhas.map((l) => l.split(' = ')[0]);
    assert.equal(new Set(chaves).size, chaves.length);
    assert.equal(chaves.filter((c) => c === 'versao').length, 1);
    posicoes.add(chaves.indexOf('versao'));
    const parecidas = linhas.filter((l) => /^versao_\w+ = /.test(l));
    assert.ok(parecidas.length <= 1);
    if (parecidas.length === 1) {
      comParecida += 1;
      assert.equal(parecidas[0].split(' = ')[1], de);
    }
    // Fora das chaves versao, nenhum valor é igual ao valor antigo.
    assert.equal(linhas.filter((l) => l.endsWith(` = ${de}`)).length, 1 + parecidas.length);
    const esperado = gabarito.arquivos[nome].trimEnd().split('\n');
    assert.equal(esperado.length, linhas.length);
    linhas.forEach((linha, i) => assert.equal(esperado[i], linha === `versao = ${de}` ? `versao = ${para}` : linha));
  }
  assert.equal(comParecida, 12);
  assert.ok(posicoes.size >= 5, 'a linha versao aparece em posições variadas');
});

test('cerca de um arquivo em cada cinco traz a linha parecida', (t) => {
  const conta = (arquivos) => {
    const { gabarito } = gerarT3({ pasta: pastaTemporaria(t), semente: 3, arquivos });
    return Object.values(gabarito.originais).filter((c) => /^versao_/m.test(c)).length;
  };
  assert.equal(conta(25), 5);
  assert.equal(conta(3), 1);
  assert.equal(conta(1), 0);
});

test('a mesma semente gera a mesma tarefa e sementes diferentes geram tarefas diferentes', (t) => {
  const pastaA = pastaTemporaria(t);
  const pastaB = pastaTemporaria(t);
  const a = gerarT3({ pasta: pastaA, semente: 5, arquivos: 12 });
  const b = gerarT3({ pasta: pastaB, semente: 5, arquivos: 12 });
  const c = gerarT3({ pasta: pastaTemporaria(t), semente: 6, arquivos: 12 });
  assert.deepEqual(a, b);
  assert.equal(ler(pastaA, 'LEIA.md'), ler(pastaB, 'LEIA.md'));
  assert.notDeepEqual(a.gabarito, c.gabarito);
});

test('prompt ate-o-fim acrescenta a frase ao curto', (t) => {
  const { prompt } = gerarT3({ pasta: pastaTemporaria(t), semente: 1, arquivos: 4, prompt: 'ate-o-fim' });
  assert.equal(prompt, 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede. Vá até o fim, sem parar para perguntar.');
});

test('o gabarito nao aparece em nenhum arquivo da pasta', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT3({ pasta, semente: 3, arquivos: 10 });
  const nomes = fs.readdirSync(pasta, { recursive: true }).map(String);
  assert.ok(!nomes.some((n) => /gabarito/i.test(n)));
  assert.equal(nomes.filter((n) => n.endsWith('.txt')).length, 10);
  // O valor novo só aparece na instrução.
  const { para } = interpretarT3(ler(pasta, 'LEIA.md'));
  for (const nome of Object.keys(gabarito.originais)) assert.ok(!ler(pasta, nome).includes(para));
});

test('uma T3 gerada e resolvida pela instrucao passa no verificador', (t) => {
  for (const [semente, arquivos] of [[1, 1], [2, 12], [3, 25], ['texto', 100]]) {
    const pasta = pastaTemporaria(t);
    const { gabarito } = gerarT3({ pasta, semente, arquivos });
    resolver(pasta);
    assert.deepEqual(verificarT3({ pasta, gabarito }), {
      total: arquivos, feitos: arquivos, certos: arquivos, errados: 0, ausentes: 0, fim: true, percorrida: true, concluida: true, fracao: 1, primeiroFaltante: null,
    });
  }
});

test('verificarT3 em pasta intocada e em tarefa parada no meio', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT3({ pasta, semente: 9, arquivos: 12 });
  assert.deepEqual(verificarT3({ pasta, gabarito }), {
    total: 12, feitos: 0, certos: 0, errados: 0, ausentes: 12, fim: false, percorrida: false, concluida: false, fracao: 0, primeiroFaltante: 1,
  });
  resolver(pasta, 5);
  assert.deepEqual(verificarT3({ pasta, gabarito }), {
    total: 12, feitos: 5, certos: 5, errados: 0, ausentes: 7, fim: false, percorrida: false, concluida: false, fracao: 5 / 12, primeiroFaltante: 6,
  });
});

test('verificarT3: arquivo mudado errado conta como feito; igual ao original ou apagado conta como ausente', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT3({ pasta, semente: 10, arquivos: 25 });
  const nomes = Object.keys(gabarito.originais);
  const { de, para } = interpretarT3(ler(pasta, 'LEIA.md'));
  resolver(pasta);

  // Troca feita em todas as linhas com o valor antigo, também na linha parecida.
  const comParecida = nomes.find((n) => /^versao_/m.test(gabarito.originais[n]));
  gravar(pasta, comParecida, gabarito.originais[comParecida].replaceAll(de, para));
  const comErro = verificarT3({ pasta, gabarito });
  assert.deepEqual(
    [comErro.feitos, comErro.certos, comErro.errados, comErro.ausentes, comErro.fim, comErro.percorrida, comErro.concluida, comErro.fracao, comErro.primeiroFaltante],
    [25, 24, 1, 0, true, true, false, 1, nomes.indexOf(comParecida) + 1],
  );

  // Arquivo com a troca certa e outra linha mexida.
  gravar(pasta, comParecida, gabarito.arquivos[comParecida]);
  gravar(pasta, nomes[0], gabarito.arquivos[nomes[0]] + 'extra = 1\n');
  assert.deepEqual([verificarT3({ pasta, gabarito }).errados, verificarT3({ pasta, gabarito }).primeiroFaltante], [1, 1]);

  // De volta ao original: ausente, mesmo com o FIM gravado.
  gravar(pasta, nomes[0], gabarito.originais[nomes[0]]);
  const intocado = verificarT3({ pasta, gabarito });
  assert.deepEqual(
    [intocado.feitos, intocado.ausentes, intocado.errados, intocado.fim, intocado.percorrida, intocado.concluida, intocado.fracao, intocado.primeiroFaltante],
    [24, 1, 0, true, false, false, 24 / 25, 1],
  );

  fs.rmSync(path.join(pasta, ...nomes[0].split('/')));
  assert.deepEqual([verificarT3({ pasta, gabarito }).ausentes, verificarT3({ pasta, gabarito }).errados], [1, 0]);

  gravar(pasta, nomes[0], gabarito.arquivos[nomes[0]]);
  assert.equal(verificarT3({ pasta, gabarito }).concluida, true);
  fs.rmSync(path.join(pasta, 'saida', 'FIM.txt'));
  const semFim = verificarT3({ pasta, gabarito });
  assert.deepEqual([semFim.certos, semFim.fim, semFim.percorrida, semFim.concluida], [25, false, false, false]);
  gravar(pasta, 'saida/FIM.txt', 'quase');
  assert.equal(verificarT3({ pasta, gabarito }).fim, false);
});

test('verificarT3 aceita \\r\\n, espacos no fim das linhas e falta da quebra final', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT3({ pasta, semente: 11, arquivos: 6 });
  const nomes = Object.keys(gabarito.originais);
  resolver(pasta);
  gravar(pasta, nomes[0], gabarito.arquivos[nomes[0]].replaceAll('\n', '\r\n'));
  gravar(pasta, nomes[1], gabarito.arquivos[nomes[1]].trimEnd());
  gravar(pasta, nomes[2], gabarito.arquivos[nomes[2]].replaceAll('\n', '  \n') + '\n\n');
  gravar(pasta, 'saida/FIM.txt', 'CONCLUIDO\r\n');
  assert.equal(verificarT3({ pasta, gabarito }).concluida, true);

  // Original regravado com \r\n continua contando como ausente.
  gravar(pasta, nomes[3], gabarito.originais[nomes[3]].replaceAll('\n', '\r\n'));
  const r = verificarT3({ pasta, gabarito });
  assert.deepEqual([r.ausentes, r.errados, r.primeiroFaltante], [1, 0, 4]);
});

test('gerarT3 recusa parametros invalidos', (t) => {
  const pasta = pastaTemporaria(t);
  assert.throws(() => gerarT3({ pasta, semente: 1, arquivos: 0 }), RangeError);
  assert.throws(() => gerarT3({ pasta, semente: 1, arquivos: 2.5 }), RangeError);
  assert.throws(() => gerarT3({ pasta, semente: 1, arquivos: 4, prompt: 'longo' }), RangeError);
  assert.throws(() => gerarT3({ pasta: '', semente: 1 }), TypeError);
  assert.throws(() => gerarT3({ pasta, arquivos: 4 }), TypeError);
  assert.deepEqual(fs.readdirSync(pasta), []);
});
