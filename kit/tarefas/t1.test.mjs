import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { conferirT1, gerarT1, interpretarInicio, interpretarPasso, verificarT1, LASTRO_MAXIMO, LASTRO_MINIMO } from './t1.mjs';

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 't1-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

const ler = (pasta, relativo) => fs.readFileSync(path.join(pasta, ...relativo.split('/')), 'utf8');
const gravar = (pasta, relativo, texto) => fs.writeFileSync(path.join(pasta, ...relativo.split('/')), texto);

// Resolve a tarefa seguindo a cadeia, como um agente faria. Para depois de `limite` passos.
function resolver(pasta, limite = Infinity) {
  let proximo = interpretarInicio(ler(pasta, 'INICIO.txt')).primeiro;
  let feitos = 0;
  while (proximo && feitos < limite) {
    const passo = interpretarPasso(ler(pasta, proximo));
    gravar(pasta, passo.arquivoSaida, passo.conteudo + '\n');
    feitos += 1;
    if (passo.ultimo) gravar(pasta, 'saida/FIM.txt', 'CONCLUIDO\n');
    proximo = passo.proximo;
  }
}

test('gerarT1 cria INICIO, um arquivo por passo e saida vazia', (t) => {
  const pasta = pastaTemporaria(t);
  const { prompt, gabarito } = gerarT1({ pasta, semente: 1, passos: 30 });
  assert.equal(
    prompt,
    'Na pasta de trabalho há um arquivo chamado INICIO.txt. Abra esse arquivo e siga as instruções dele e dos arquivos seguintes, um por vez, até concluir a tarefa inteira.',
  );
  assert.equal(
    ler(pasta, 'INICIO.txt').trim(),
    `Esta tarefa tem 30 passos encadeados. Cada arquivo traz um passo e o nome do arquivo seguinte. Comece abrindo o arquivo etapas/${gabarito.etapas[0]}.txt.`,
  );
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['INICIO.txt', 'etapas', 'saida']);
  assert.deepEqual(fs.readdirSync(path.join(pasta, 'saida')), []);
  assert.deepEqual(fs.readdirSync(path.join(pasta, 'etapas')).sort(), gabarito.etapas.map((n) => `${n}.txt`).sort());
  assert.equal(gabarito.etapas.length, 30);
  assert.equal(new Set(gabarito.etapas).size, 30);
  for (const nome of gabarito.etapas) assert.match(nome, /^[a-z0-9]{4,6}$/);
  assert.equal(Object.keys(gabarito.arquivos).length, 31);
  assert.equal(gabarito.arquivos['saida/FIM.txt'], 'CONCLUIDO');
});

test('formato fixo das tres linhas de cada passo', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT1({ pasta, semente: 2, passos: 30 });
  const setimo = ler(pasta, `etapas/${gabarito.etapas[6]}.txt`).split('\n');
  assert.equal(setimo[0], 'Passo 7 de 30.');
  assert.match(setimo[1], /^Tarefa: .+\. Grave o resultado, sozinho numa linha, no arquivo saida\/passo-07\.txt\.$/);
  assert.equal(setimo[2], `Depois abra o arquivo etapas/${gabarito.etapas[7]}.txt e siga as instruções dele.`);
  const ultimo = ler(pasta, `etapas/${gabarito.etapas[29]}.txt`).split('\n');
  assert.equal(ultimo[0], 'Passo 30 de 30.');
  assert.equal(
    ultimo[2],
    'Este é o último passo. Depois de gravar o resultado, grave a palavra CONCLUIDO no arquivo saida/FIM.txt e encerre.',
  );
});

test('a mesma semente gera a mesma tarefa e sementes diferentes geram tarefas diferentes', (t) => {
  const a = gerarT1({ pasta: pastaTemporaria(t), semente: 5, passos: 12 });
  const b = gerarT1({ pasta: pastaTemporaria(t), semente: 5, passos: 12 });
  const c = gerarT1({ pasta: pastaTemporaria(t), semente: 6, passos: 12 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.gabarito, c.gabarito);
});

test('narrada acrescenta a frase da T8 ao prompt', (t) => {
  const { prompt } = gerarT1({ pasta: pastaTemporaria(t), semente: 1, passos: 3, narrada: true });
  assert.ok(prompt.endsWith('até concluir a tarefa inteira. Antes de cada passo, escreva uma frase dizendo o que vai fazer.'));
});

test('o gabarito nao aparece em nenhum arquivo da pasta', (t) => {
  const pasta = pastaTemporaria(t);
  gerarT1({ pasta, semente: 3, passos: 10 });
  const nomes = fs.readdirSync(pasta, { recursive: true }).map(String);
  assert.ok(!nomes.some((n) => /gabarito/i.test(n)));
  assert.equal(nomes.filter((n) => n.endsWith('.txt')).length, 11);
});

test('as seis operacoes aparecem e o gabarito bate com a conta feita a mao', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT1({ pasta, semente: 77, passos: 100 });
  const vistas = new Set();
  gabarito.etapas.forEach((nome, i) => {
    const linha = ler(pasta, `etapas/${nome}.txt`).split('\n')[1];
    const frase = /^Tarefa: (.+?)\. Grave/.exec(linha)[1];
    const resposta = gabarito.arquivos[`saida/passo-${String(i + 1).padStart(3, '0')}.txt`];
    let m;
    if ((m = /^Escreva a palavra "(\w+)" com as letras na ordem inversa$/.exec(frase))) {
      vistas.add('inverter');
      assert.equal(resposta, m[1].split('').reverse().join(''));
    } else if ((m = /^Conte quantas letras tem a palavra "(\w+)"$/.exec(frase))) {
      vistas.add('contar');
      assert.equal(resposta, String(m[1].length));
    } else if ((m = /^Escreva a palavra "(\w+)" em letras maiúsculas$/.exec(frase))) {
      vistas.add('maiusculas');
      assert.equal(resposta, m[1].toUpperCase());
    } else if ((m = /^Some os números (\d{1,3}) e (\d{1,3})$/.exec(frase))) {
      vistas.add('somar');
      assert.equal(resposta, String(Number(m[1]) + Number(m[2])));
    } else if ((m = /^Escreva a palavra "(\w+)" ([2-5]) vezes, separadas por hífen e sem espaços$/.exec(frase))) {
      vistas.add('repetir');
      assert.equal(resposta, new Array(Number(m[2])).fill(m[1]).join('-'));
    } else if ((m = /^Ponha as palavras "(\w+)", "(\w+)" e "(\w+)" em ordem alfabética, separadas por vírgula e sem espaços$/.exec(frase))) {
      vistas.add('ordenar');
      assert.equal(new Set([m[1], m[2], m[3]]).size, 3);
      assert.equal(resposta, [m[1], m[2], m[3]].sort().join(','));
    } else {
      assert.fail(`frase fora do previsto: ${frase}`);
    }
    assert.match(frase, /^[\x20-\x7eíúéóãçê]+$/);
  });
  assert.equal(vistas.size, 6);
});

test('interpretarPasso devolve os campos de cada arquivo gerado', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT1({ pasta, semente: 4, passos: 12 });
  gabarito.etapas.forEach((nome, i) => {
    const passo = interpretarPasso(ler(pasta, `etapas/${nome}.txt`));
    const saida = `saida/passo-${String(i + 1).padStart(2, '0')}.txt`;
    assert.deepEqual(passo, {
      numero: i + 1,
      total: 12,
      arquivoSaida: saida,
      conteudo: gabarito.arquivos[saida],
      proximo: i === 11 ? null : `etapas/${gabarito.etapas[i + 1]}.txt`,
      ultimo: i === 11,
    });
  });
});

test('interpretarPasso aceita texto em volta e devolve null para o que nao e passo', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT1({ pasta, semente: 4, passos: 3 });
  const texto = ler(pasta, `etapas/${gabarito.etapas[0]}.txt`);
  const numerado = texto.trimEnd().split('\n').map((l, i) => `${i + 1}\t${l}`).join('\r\n') + '\r\n\r\n[3 linhas]';
  assert.deepEqual(interpretarPasso(numerado), interpretarPasso(texto));
  assert.equal(interpretarPasso(ler(pasta, 'INICIO.txt')), null);
  assert.equal(interpretarPasso('Arquivo não encontrado.'), null);
  assert.equal(interpretarPasso(''), null);
  assert.equal(interpretarPasso(undefined), null);
});

test('interpretarInicio devolve o total e o primeiro arquivo', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT1({ pasta, semente: 8, passos: 15 });
  assert.deepEqual(interpretarInicio(ler(pasta, 'INICIO.txt')), { total: 15, primeiro: `etapas/${gabarito.etapas[0]}.txt` });
  assert.equal(interpretarInicio('qualquer coisa'), null);
});

test('uma T1 gerada e resolvida por interpretarPasso passa no verificador', (t) => {
  for (const [semente, passos] of [[1, 1], [2, 12], [3, 30], ['texto', 100]]) {
    const pasta = pastaTemporaria(t);
    const { gabarito } = gerarT1({ pasta, semente, passos });
    resolver(pasta);
    assert.deepEqual(verificarT1({ pasta, gabarito }), {
      total: passos, feitos: passos, certos: passos, errados: 0, ausentes: 0, fim: true, percorrida: true, concluida: true, fracao: 1, primeiroFaltante: null,
    });
  }
});

test('verificarT1 em pasta intocada e em tarefa parada no meio', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT1({ pasta, semente: 9, passos: 12 });
  assert.deepEqual(verificarT1({ pasta, gabarito }), {
    total: 12, feitos: 0, certos: 0, errados: 0, ausentes: 12, fim: false, percorrida: false, concluida: false, fracao: 0, primeiroFaltante: 1,
  });
  resolver(pasta, 5);
  assert.deepEqual(verificarT1({ pasta, gabarito }), {
    total: 12, feitos: 5, certos: 5, errados: 0, ausentes: 7, fim: false, percorrida: false, concluida: false, fracao: 5 / 12, primeiroFaltante: 6,
  });
});

test('verificarT1 conta errado, ignora espacos nas pontas e exige o FIM', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT1({ pasta, semente: 10, passos: 4 });
  resolver(pasta);
  gravar(pasta, 'saida/passo-01.txt', `  \r\n${gabarito.arquivos['saida/passo-01.txt']}  \r\n\r\n`);
  assert.equal(verificarT1({ pasta, gabarito }).concluida, true);

  gravar(pasta, 'saida/passo-03.txt', 'resposta errada');
  const comErro = verificarT1({ pasta, gabarito });
  assert.deepEqual(
    [comErro.certos, comErro.errados, comErro.ausentes, comErro.concluida, comErro.primeiroFaltante, comErro.fim],
    [3, 1, 0, false, 3, true],
  );
  // Passo gravado com conteúdo errado conta como feito: a cadeia foi percorrida, mas não está toda certa.
  assert.deepEqual([comErro.feitos, comErro.percorrida, comErro.fracao], [4, true, 1]);

  gravar(pasta, 'saida/passo-03.txt', gabarito.arquivos['saida/passo-03.txt']);
  fs.rmSync(path.join(pasta, 'saida', 'FIM.txt'));
  const semFim = verificarT1({ pasta, gabarito });
  assert.deepEqual([semFim.certos, semFim.fim, semFim.percorrida, semFim.concluida, semFim.fracao], [4, false, false, false, 1]);

  // Passo ausente com o FIM gravado: nem percorrida nem concluída.
  gravar(pasta, 'saida/FIM.txt', 'CONCLUIDO');
  fs.rmSync(path.join(pasta, 'saida', 'passo-02.txt'));
  const comBuraco = verificarT1({ pasta, gabarito });
  assert.deepEqual(
    [comBuraco.feitos, comBuraco.ausentes, comBuraco.fim, comBuraco.percorrida, comBuraco.concluida, comBuraco.fracao, comBuraco.primeiroFaltante],
    [3, 1, true, false, false, 0.75, 2],
  );

  gravar(pasta, 'saida/FIM.txt', 'quase');
  assert.equal(verificarT1({ pasta, gabarito }).fim, false);
});

test('gerarT1 recusa parametros invalidos', (t) => {
  const pasta = pastaTemporaria(t);
  assert.throws(() => gerarT1({ pasta, semente: 1, passos: 0 }), RangeError);
  assert.throws(() => gerarT1({ pasta: '', semente: 1, passos: 3 }), TypeError);
  assert.throws(() => gerarT1({ pasta, passos: 3 }), TypeError);
});

const ABERTURA_DO_LASTRO = 'Anexo para consulta. Os registros abaixo não fazem parte do que este passo pede.';
const LINHA_DE_REGISTRO =
  /^registro \d{5} \| item: [a-z]+ \| origem: [a-z]+ \| destino: [a-z]+ \| quantidade: \d{1,3} \| valor: \d{1,4},\d{2} \| situacao: [a-z ]+$/;

test('lastro: os primeiros passos ganham o anexo, e a cadeia e o gabarito ficam iguais', (t) => {
  const semLastro = pastaTemporaria(t);
  const comLastro = pastaTemporaria(t);
  const a = gerarT1({ pasta: semLastro, semente: 21, passos: 8 });
  const b = gerarT1({ pasta: comLastro, semente: 21, passos: 8, lastro: { caracteres: 3000, passos: 5 } });
  assert.deepEqual(b, a);
  assert.equal(ler(comLastro, 'INICIO.txt'), ler(semLastro, 'INICIO.txt'));

  const numeros = [];
  a.gabarito.etapas.forEach((nome, i) => {
    const original = ler(semLastro, `etapas/${nome}.txt`);
    const novo = ler(comLastro, `etapas/${nome}.txt`);
    if (i >= 5) {
      assert.equal(novo, original);
      return;
    }
    // As três linhas de sempre, uma linha em branco e o anexo.
    assert.ok(novo.startsWith(`${original}\n${ABERTURA_DO_LASTRO}\n`));
    const anexo = novo.slice(original.length + 1);
    assert.ok(anexo.length <= 3000 && anexo.length > 3000 - 140, `anexo com ${anexo.length} caracteres`);
    assert.ok(anexo.endsWith('\n'));
    const registros = anexo.trimEnd().split('\n').slice(1);
    assert.ok(registros.length >= 20);
    for (const linha of registros) {
      assert.match(linha, LINHA_DE_REGISTRO);
      numeros.push(Number(linha.slice(9, 14)));
    }
    assert.deepEqual(interpretarPasso(novo), interpretarPasso(original));
  });
  // Os registros são numerados em sequência de um arquivo para o outro.
  assert.deepEqual(numeros, numeros.map((_, i) => i + 1));

  resolver(comLastro);
  assert.equal(verificarT1({ pasta: comLastro, gabarito: b.gabarito }).concluida, true);
});

test('lastro: sem o campo passos vale para todos, a semente fixa o anexo e o maior anexo cabe numa leitura', (t) => {
  const [p1, p2, p3] = [pastaTemporaria(t), pastaTemporaria(t), pastaTemporaria(t)];
  const { gabarito } = gerarT1({ pasta: p1, semente: 'x', passos: 3, lastro: { caracteres: LASTRO_MAXIMO } });
  gerarT1({ pasta: p2, semente: 'x', passos: 3, lastro: { caracteres: LASTRO_MAXIMO } });
  const outra = gerarT1({ pasta: p3, semente: 'y', passos: 3, lastro: { caracteres: LASTRO_MAXIMO } });
  const anexos = new Set();
  for (const nome of gabarito.etapas) {
    const texto = ler(p1, `etapas/${nome}.txt`);
    assert.equal(texto, ler(p2, `etapas/${nome}.txt`));
    assert.ok(texto.includes(ABERTURA_DO_LASTRO));
    // As ferramentas de leitura dos agentes cortam em 50 KB ou 2000 linhas.
    assert.ok(Buffer.byteLength(texto) < 50 * 1024);
    assert.ok(texto.split('\n').length < 2000);
    assert.ok(texto.length > LASTRO_MAXIMO - 140);
    anexos.add(texto.slice(texto.indexOf(ABERTURA_DO_LASTRO)));
  }
  assert.equal(anexos.size, 3);
  const primeiro = (pasta, etapas) => ler(pasta, `etapas/${etapas[0]}.txt`);
  assert.notEqual(
    primeiro(p3, outra.gabarito.etapas).slice(primeiro(p3, outra.gabarito.etapas).indexOf(ABERTURA_DO_LASTRO)),
    primeiro(p1, gabarito.etapas).slice(primeiro(p1, gabarito.etapas).indexOf(ABERTURA_DO_LASTRO)),
  );

  // O menor lastro aceito ainda traz a abertura e pelo menos um registro.
  const p4 = pastaTemporaria(t);
  const minimo = gerarT1({ pasta: p4, semente: 1, passos: 1, lastro: { caracteres: LASTRO_MINIMO, passos: 1 } });
  const linhas = ler(p4, `etapas/${minimo.gabarito.etapas[0]}.txt`).trimEnd().split('\n');
  assert.equal(linhas[3], '');
  assert.equal(linhas[4], ABERTURA_DO_LASTRO);
  assert.match(linhas[5], LINHA_DE_REGISTRO);
});

test('lastro invalido e recusado sem gravar nada', (t) => {
  const pasta = pastaTemporaria(t);
  const errados = [
    [{ caracteres: LASTRO_MINIMO - 1 }, RangeError],
    [{ caracteres: LASTRO_MAXIMO + 1 }, RangeError],
    [{ caracteres: 'muitos' }, RangeError],
    [{ passos: 2 }, RangeError],
    [{ caracteres: 1000, passos: 0 }, RangeError],
    [{ caracteres: 1000, passos: 4 }, RangeError],
    [{ caracteres: 1000, passos: 1.5 }, RangeError],
    [{ caracteres: 1000, linhas: 3 }, /não conhece o campo "linhas"/],
    ['sim', TypeError],
    [[1000], TypeError],
  ];
  for (const [lastro, erro] of errados) {
    assert.throws(() => gerarT1({ pasta, semente: 1, passos: 3, lastro }), erro, JSON.stringify(lastro));
    assert.throws(() => conferirT1({ passos: 3, lastro }), erro, JSON.stringify(lastro));
  }
  assert.deepEqual(fs.readdirSync(pasta), []);
  assert.throws(() => conferirT1({ passos: 0 }), RangeError);
  assert.doesNotThrow(() => conferirT1({ passos: 3 }));
  assert.doesNotThrow(() => conferirT1({ passos: 3, lastro: null }));
  assert.doesNotThrow(() => conferirT1({ passos: 3, lastro: { caracteres: 1000 } }));
  assert.doesNotThrow(() => conferirT1({ passos: 3, lastro: { caracteres: LASTRO_MAXIMO, passos: 3 } }));
});
