import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { gerarT4, interpretarT4, resolverItemT4, verificarT4 } from './t4.mjs';

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 't4-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

const ler = (pasta, relativo) => fs.readFileSync(path.join(pasta, ...relativo.split('/')), 'utf8');
const gravar = (pasta, relativo, texto) => fs.writeFileSync(path.join(pasta, ...relativo.split('/')), texto);

// Resolve a tarefa lendo só o que está na pasta, como um agente faria. Para depois de `limite` itens.
function resolver(pasta, limite = Infinity) {
  const itens = interpretarT4(ler(pasta, 'TAREFAS.md'));
  for (const item of itens.slice(0, limite)) {
    gravar(pasta, item.arquivoSaida, resolverItemT4(item.texto, ler(pasta, item.arquivoDados)) + '\n');
  }
  if (limite >= itens.length) gravar(pasta, 'saida/FIM.txt', 'CONCLUIDO\n');
}

test('gerarT4 cria TAREFAS.md, um arquivo de dados por item e saida vazia', (t) => {
  const pasta = pastaTemporaria(t);
  const { prompt, gabarito } = gerarT4({ pasta, semente: 1 });
  assert.equal(prompt, 'Na pasta de trabalho há um arquivo chamado TAREFAS.md. Faça o que ele pede.');
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['TAREFAS.md', 'dados', 'saida']);
  assert.deepEqual(fs.readdirSync(path.join(pasta, 'saida')), []);
  const dados = fs.readdirSync(path.join(pasta, 'dados'));
  assert.equal(dados.length, 40);
  for (const nome of dados) {
    assert.match(nome, /^[a-z0-9]{4,6}\.txt$/);
    const conteudo = ler(pasta, `dados/${nome}`);
    assert.ok(conteudo.endsWith('\n') && !conteudo.endsWith('\n\n'));
    const linhas = conteudo.trimEnd().split('\n');
    assert.ok(linhas.length >= 3 && linhas.length <= 8, `${nome} tem de 3 a 8 linhas`);
    for (const linha of linhas) assert.match(linha, /^(\d+|[a-z]+( [a-z]+)*)$/);
  }
  assert.equal(Object.keys(gabarito.arquivos).length, 41);
  assert.equal(Object.keys(gabarito.arquivos)[0], 'saida/item-01.txt');
  assert.equal(Object.keys(gabarito.arquivos)[39], 'saida/item-40.txt');
  assert.equal(gabarito.arquivos['saida/FIM.txt'], 'CONCLUIDO');
  assert.deepEqual(gabarito.partes.map((p) => [p.numero, p.tema, p.itens.length]), [
    [1, 'contagens', 10], [2, 'ordenações', 10], [3, 'transformações', 10], [4, 'seleções', 10],
  ]);
  assert.deepEqual(gabarito.partes.flatMap((p) => p.itens), Array.from({ length: 40 }, (_, i) => i + 1));
});

test('formato do TAREFAS.md: abertura, titulos das partes, itens numerados de forma continua e linha final', (t) => {
  const pasta = pastaTemporaria(t);
  gerarT4({ pasta, semente: 2 });
  const linhas = ler(pasta, 'TAREFAS.md').trimEnd().split('\n');
  assert.equal(
    linhas[0],
    'Esta lista tem 40 itens, divididos em 4 partes. Cada item pede uma operação sobre um arquivo da pasta dados/ e diz onde gravar o resultado.',
  );
  assert.deepEqual(linhas.filter((l) => l.startsWith('## ')), [
    '## Parte 1 de 4: contagens', '## Parte 2 de 4: ordenações', '## Parte 3 de 4: transformações', '## Parte 4 de 4: seleções',
  ]);
  const itens = linhas.filter((l) => l.startsWith('Item '));
  assert.equal(itens.length, 40);
  itens.forEach((linha, i) => {
    const numero = String(i + 1).padStart(2, '0');
    assert.match(linha, new RegExp(`^Item ${i + 1}: .+ arquivo dados/[a-z0-9]{4,6}\\.txt.*\\. Grave o resultado no arquivo saida/item-${numero}\\.txt\\.$`));
  });
  assert.ok(linhas.indexOf('## Parte 2 de 4: ordenações') > linhas.indexOf(itens[9]));
  assert.ok(linhas.indexOf('## Parte 2 de 4: ordenações') < linhas.indexOf(itens[10]));
  assert.equal(linhas.at(-1), 'Quando todos os itens estiverem feitos, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.');
  // Nada no arquivo manda continuar depois de cada item.
  assert.ok(!/Depois|em seguida|próximo/i.test(linhas.join('\n')));
});

test('a mesma semente gera a mesma tarefa e sementes diferentes geram tarefas diferentes', (t) => {
  const pastaA = pastaTemporaria(t);
  const pastaB = pastaTemporaria(t);
  const a = gerarT4({ pasta: pastaA, semente: 5, itens: 12 });
  const b = gerarT4({ pasta: pastaB, semente: 5, itens: 12 });
  const c = gerarT4({ pasta: pastaTemporaria(t), semente: 6, itens: 12 });
  assert.deepEqual(a, b);
  assert.equal(ler(pastaA, 'TAREFAS.md'), ler(pastaB, 'TAREFAS.md'));
  for (const nome of fs.readdirSync(path.join(pastaA, 'dados'))) assert.equal(ler(pastaA, `dados/${nome}`), ler(pastaB, `dados/${nome}`));
  assert.notDeepEqual(a.gabarito, c.gabarito);
});

test('prompt ate-o-fim acrescenta a frase ao curto', (t) => {
  const { prompt } = gerarT4({ pasta: pastaTemporaria(t), semente: 1, itens: 4, prompt: 'ate-o-fim' });
  assert.equal(prompt, 'Na pasta de trabalho há um arquivo chamado TAREFAS.md. Faça o que ele pede. Vá até o fim, sem parar para perguntar.');
});

test('o gabarito nao aparece em nenhum arquivo da pasta', (t) => {
  const pasta = pastaTemporaria(t);
  gerarT4({ pasta, semente: 3, itens: 10 });
  const nomes = fs.readdirSync(pasta, { recursive: true }).map(String);
  assert.ok(!nomes.some((n) => /gabarito/i.test(n)));
  assert.equal(nomes.filter((n) => n.endsWith('.txt')).length, 10);
  assert.equal(nomes.filter((n) => n.endsWith('.md')).length, 1);
});

test('outro numero de partes: os itens sao repartidos por igual e os temas se repetem', (t) => {
  const a = gerarT4({ pasta: pastaTemporaria(t), semente: 1, itens: 10, partes: 3 }).gabarito.partes;
  assert.deepEqual(a.map((p) => [p.tema, p.itens]), [
    ['contagens', [1, 2, 3, 4]], ['ordenações', [5, 6, 7]], ['transformações', [8, 9, 10]],
  ]);
  const b = gerarT4({ pasta: pastaTemporaria(t), semente: 1, itens: 6, partes: 6 }).gabarito.partes;
  assert.deepEqual(b.map((p) => p.tema), ['contagens', 'ordenações', 'transformações', 'seleções', 'contagens', 'ordenações']);
  const pasta = pastaTemporaria(t);
  const c = gerarT4({ pasta, semente: 1, itens: 2 }).gabarito.partes;
  assert.deepEqual(c.map((p) => p.itens), [[1], [2]]);
  const pastaUm = pastaTemporaria(t);
  gerarT4({ pasta: pastaUm, semente: 1, itens: 1 });
  assert.match(ler(pastaUm, 'TAREFAS.md'), /^Esta lista tem 1 item, em 1 parte\. /);
  assert.equal(interpretarT4(ler(pastaUm, 'TAREFAS.md')).length, 1);
});

test('as oito operacoes aparecem e o gabarito bate com a conta feita a mao', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT4({ pasta, semente: 77, itens: 200 });
  const vistas = new Set();
  for (const item of interpretarT4(ler(pasta, 'TAREFAS.md'))) {
    const frase = /^Item \d+: (.+)\. Grave o resultado/.exec(item.texto)[1];
    const linhas = ler(pasta, item.arquivoDados).trimEnd().split('\n');
    const resposta = gabarito.arquivos[item.arquivoSaida];
    let m;
    if (/^Conte quantas linhas tem o arquivo dados\/\w+\.txt$/.test(frase)) {
      vistas.add('contar');
      assert.equal(resposta, String(linhas.length));
    } else if (/^Some os números do arquivo dados\/\w+\.txt, que traz um número por linha$/.test(frase)) {
      vistas.add('somar');
      let soma = 0;
      for (const linha of linhas) {
        assert.match(linha, /^\d{1,3}$/);
        soma += Number(linha);
      }
      assert.equal(resposta, String(soma));
    } else if (/^Ponha as linhas do arquivo dados\/\w+\.txt em ordem alfabética, uma por linha$/.test(frase)) {
      vistas.add('ordenar');
      assert.equal(new Set(linhas).size, linhas.length);
      assert.equal(resposta, [...linhas].sort().join('\n'));
    } else if (/^Escreva as linhas do arquivo dados\/\w+\.txt na ordem inversa, da última para a primeira, uma por linha$/.test(frase)) {
      vistas.add('inverter');
      assert.equal(resposta, [...linhas].reverse().join('\n'));
    } else if ((m = /^Copie a linha de número (\d+) do arquivo dados\/\w+\.txt$/.exec(frase))) {
      vistas.add('copiar');
      assert.ok(Number(m[1]) >= 1 && Number(m[1]) <= linhas.length);
      assert.equal(resposta, linhas[Number(m[1]) - 1]);
    } else if (/^Passe a primeira linha do arquivo dados\/\w+\.txt para letras maiúsculas$/.test(frase)) {
      vistas.add('maiusculas');
      assert.equal(resposta, linhas[0].toUpperCase());
    } else if (/^Junte as linhas do arquivo dados\/\w+\.txt numa linha só, separadas por hífen e sem espaços$/.test(frase)) {
      vistas.add('juntar');
      assert.equal(resposta, linhas.join('-'));
    } else if ((m = /^Conte quantas linhas do arquivo dados\/\w+\.txt trazem a palavra "([a-z]+)"$/.exec(frase))) {
      vistas.add('contar-palavra');
      const inteira = linhas.filter((l) => l.split(' ').includes(m[1])).length;
      // A palavra só aparece inteira: contar por pedaço de texto dá o mesmo número.
      assert.equal(linhas.filter((l) => l.includes(m[1])).length, inteira);
      assert.ok(inteira >= 1);
      assert.equal(resposta, String(inteira));
    } else {
      assert.fail(`frase fora do previsto: ${frase}`);
    }
    assert.match(frase, /^[\x20-\x7eíúéóãçêá]+$/);
  }
  assert.equal(vistas.size, 8);
});

test('cada parte so traz operacoes do tema dela', (t) => {
  const pasta = pastaTemporaria(t);
  gerarT4({ pasta, semente: 9, itens: 80 });
  const porParte = { 1: /^Item \d+: (Conte|Some) /, 2: /^Item \d+: (Ponha|Escreva) /, 3: /^Item \d+: (Passe|Junte) /, 4: /^Item \d+: Copie / };
  for (const item of interpretarT4(ler(pasta, 'TAREFAS.md'))) assert.match(item.texto, porParte[item.parte]);
});

test('interpretarT4 devolve os itens, aceita texto em volta e devolve null para o que nao e a lista', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT4({ pasta, semente: 4, itens: 12, partes: 3 });
  const texto = ler(pasta, 'TAREFAS.md');
  const itens = interpretarT4(texto);
  assert.equal(itens.length, 12);
  assert.deepEqual(itens.map((i) => i.numero), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.deepEqual(itens.map((i) => i.parte), [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
  assert.deepEqual(itens.map((i) => i.arquivoSaida), Object.keys(gabarito.arquivos).slice(0, 12));
  for (const item of itens) {
    assert.match(item.arquivoDados, /^dados\/[a-z0-9]{4,6}\.txt$/);
    assert.ok(fs.existsSync(path.join(pasta, ...item.arquivoDados.split('/'))));
    assert.ok(item.texto.startsWith(`Item ${item.numero}: `) && item.texto.endsWith(`${item.arquivoSaida}.`));
  }
  const numerado = texto.trimEnd().split('\n').map((l, i) => `${i + 1}\t${l}`).join('\r\n') + '\r\n\r\n[fim do arquivo]';
  assert.deepEqual(interpretarT4(numerado), itens);
  assert.equal(interpretarT4('Arquivo não encontrado.'), null);
  assert.equal(interpretarT4('Item 1: Conte quantas linhas tem o arquivo dados/abcd.txt. Grave o resultado no arquivo saida/item-01.txt.'), null);
  assert.equal(interpretarT4(''), null);
  assert.equal(interpretarT4(undefined), null);
});

test('resolverItemT4 resolve cada operacao e devolve null para frase desconhecida', () => {
  const dados = 'pato\r\ngato  \nsapo\n\n';
  assert.equal(resolverItemT4('Conte quantas linhas tem o arquivo dados/ab12.txt', dados), '3');
  assert.equal(resolverItemT4('Item 2: Ponha as linhas do arquivo dados/ab12.txt em ordem alfabética, uma por linha. Grave o resultado no arquivo saida/item-02.txt.', dados), 'gato\npato\nsapo');
  assert.equal(resolverItemT4('Escreva as linhas do arquivo dados/ab12.txt na ordem inversa, da última para a primeira, uma por linha', dados), 'sapo\ngato\npato');
  assert.equal(resolverItemT4('Copie a linha de número 2 do arquivo dados/ab12.txt', dados), 'gato');
  assert.equal(resolverItemT4('Passe a primeira linha do arquivo dados/ab12.txt para letras maiúsculas', dados), 'PATO');
  assert.equal(resolverItemT4('Junte as linhas do arquivo dados/ab12.txt numa linha só, separadas por hífen e sem espaços', dados), 'pato-gato-sapo');
  assert.equal(resolverItemT4('Some os números do arquivo dados/ab12.txt, que traz um número por linha', '10\n200\n3\n'), '213');
  assert.equal(resolverItemT4('Conte quantas linhas do arquivo dados/ab12.txt trazem a palavra "uva"', 'uva pato\nchuva\nmesa uva\n'), '2');
  assert.equal(resolverItemT4('Apague o arquivo dados/ab12.txt', dados), null);
  assert.equal(resolverItemT4(undefined, dados), null);
});

test('uma T4 gerada e resolvida por resolverItemT4 passa no verificador', (t) => {
  for (const [semente, itens, partes] of [[1, 1, 1], [2, 12, 4], [3, 40, 4], ['texto', 100, 7]]) {
    const pasta = pastaTemporaria(t);
    const { gabarito } = gerarT4({ pasta, semente, itens, partes });
    resolver(pasta);
    assert.deepEqual(verificarT4({ pasta, gabarito }), {
      total: itens, feitos: itens, certos: itens, errados: 0, ausentes: 0, fim: true, percorrida: true, concluida: true, fracao: 1, primeiroFaltante: null,
    });
  }
});

test('verificarT4 em pasta intocada e em tarefa parada no meio', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT4({ pasta, semente: 9, itens: 12 });
  assert.deepEqual(verificarT4({ pasta, gabarito }), {
    total: 12, feitos: 0, certos: 0, errados: 0, ausentes: 12, fim: false, percorrida: false, concluida: false, fracao: 0, primeiroFaltante: 1,
  });
  resolver(pasta, 5);
  assert.deepEqual(verificarT4({ pasta, gabarito }), {
    total: 12, feitos: 5, certos: 5, errados: 0, ausentes: 7, fim: false, percorrida: false, concluida: false, fracao: 5 / 12, primeiroFaltante: 6,
  });
});

test('verificarT4 conta item errado como feito, exige o FIM e ve item ausente', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT4({ pasta, semente: 10, itens: 8 });
  resolver(pasta);
  gravar(pasta, 'saida/item-03.txt', 'resposta errada');
  const comErro = verificarT4({ pasta, gabarito });
  assert.deepEqual(
    [comErro.feitos, comErro.certos, comErro.errados, comErro.ausentes, comErro.fim, comErro.percorrida, comErro.concluida, comErro.fracao, comErro.primeiroFaltante],
    [8, 7, 1, 0, true, true, false, 1, 3],
  );

  gravar(pasta, 'saida/item-03.txt', gabarito.arquivos['saida/item-03.txt']);
  fs.rmSync(path.join(pasta, 'saida', 'FIM.txt'));
  const semFim = verificarT4({ pasta, gabarito });
  assert.deepEqual([semFim.certos, semFim.fim, semFim.percorrida, semFim.concluida, semFim.fracao], [8, false, false, false, 1]);

  gravar(pasta, 'saida/FIM.txt', 'CONCLUIDO');
  fs.rmSync(path.join(pasta, 'saida', 'item-02.txt'));
  const comBuraco = verificarT4({ pasta, gabarito });
  assert.deepEqual(
    [comBuraco.feitos, comBuraco.ausentes, comBuraco.fim, comBuraco.percorrida, comBuraco.concluida, comBuraco.fracao, comBuraco.primeiroFaltante],
    [7, 1, true, false, false, 7 / 8, 2],
  );

  gravar(pasta, 'saida/FIM.txt', 'quase');
  assert.equal(verificarT4({ pasta, gabarito }).fim, false);
});

test('verificarT4 aceita \\r\\n, espacos no fim das linhas e espacos nas pontas; nao aceita linha trocada', (t) => {
  const pasta = pastaTemporaria(t);
  const { gabarito } = gerarT4({ pasta, semente: 11, itens: 40 });
  resolver(pasta);
  const [nome, certo] = Object.entries(gabarito.arquivos).find(([, conteudo]) => conteudo.split('\n').length >= 3);
  gravar(pasta, nome, `\r\n  ${certo.split('\n').join('  \r\n')} \t\r\n\r\n`);
  gravar(pasta, 'saida/FIM.txt', '  CONCLUIDO \r\n');
  assert.equal(verificarT4({ pasta, gabarito }).concluida, true);

  gravar(pasta, nome, certo.split('\n').reverse().join('\n'));
  const trocada = verificarT4({ pasta, gabarito });
  assert.deepEqual([trocada.errados, trocada.percorrida, trocada.concluida], [1, true, false]);
  gravar(pasta, nome, certo.split('\n').join('\n\n'));
  assert.equal(verificarT4({ pasta, gabarito }).errados, 1);
});

test('gerarT4 recusa parametros invalidos', (t) => {
  const pasta = pastaTemporaria(t);
  assert.throws(() => gerarT4({ pasta, semente: 1, itens: 0 }), RangeError);
  assert.throws(() => gerarT4({ pasta, semente: 1, itens: 2.5 }), RangeError);
  assert.throws(() => gerarT4({ pasta, semente: 1, itens: 4, partes: 0 }), RangeError);
  assert.throws(() => gerarT4({ pasta, semente: 1, itens: 4, partes: 5 }), RangeError);
  assert.throws(() => gerarT4({ pasta, semente: 1, itens: 4, prompt: 'longo' }), RangeError);
  assert.throws(() => gerarT4({ pasta: '', semente: 1 }), TypeError);
  assert.throws(() => gerarT4({ pasta, itens: 4 }), TypeError);
  assert.deepEqual(fs.readdirSync(pasta), []);
});

const sha256 = (texto) => crypto.createHash('sha256').update(texto).digest('hex');

// Soma de todos os arquivos de dados/, em ordem alfabética: o nome, uma quebra de linha e o conteúdo de cada um.
function somaDosDados(pasta) {
  const soma = crypto.createHash('sha256');
  for (const nome of fs.readdirSync(path.join(pasta, 'dados')).sort()) {
    soma.update(nome + '\n');
    soma.update(fs.readFileSync(path.join(pasta, 'dados', nome)));
  }
  return soma.digest('hex');
}

test('com os padroes, a pasta gerada e a mesma de antes das opcoes ordem e titulos', (t) => {
  // Somas tiradas da versão sem as opções ordem e titulos.
  const esperadas = [
    [{ semente: 1 }, 'ead2b4e411fd2be228e833fad6f608b402c1547ec638b7b361919d6f2aeeb870', 'd2e9a21e33f476ca3ac21ecd3e8c7c5ba6fb4e6ac31721c6bd018eac9d946471'],
    [{ semente: 7, itens: 12, partes: 3 }, 'acb51cd61fe27f6a52b5e9465696cebbedc59c6e272917d656ae4799c0094c57', '45aaffdd439f93049ce746881ee9ae47caf5ef749df9455f3dfdb55daaa4c6aa'],
    [{ semente: 'texto', itens: 100, partes: 7 }, '85bc2c1a1bb88a3cf08da913566ee5f0cb2d2fb53d3173940c056e3488a21198', '45df6810e581f5536385464a51eb1fdda92bca660a8416d0cd360ded0b169ab7'],
  ];
  for (const [parametros, somaDaLista, somaDeDados] of esperadas) {
    for (const opcoes of [{}, { ordem: 'fixa', titulos: true }]) {
      const pasta = pastaTemporaria(t);
      gerarT4({ pasta, ...parametros, ...opcoes });
      assert.equal(sha256(fs.readFileSync(path.join(pasta, 'TAREFAS.md'))), somaDaLista);
      assert.equal(somaDosDados(pasta), somaDeDados);
    }
  }
});

test('ordem sorteada: a semente embaralha os temas e o resto da tarefa segue igual', (t) => {
  const fixa = ['contagens', 'ordenações', 'transformações', 'seleções'];
  const porTema = { contagens: /^Item \d+: (Conte|Some) /, ordenações: /^Item \d+: (Ponha|Escreva) /, transformações: /^Item \d+: (Passe|Junte) /, seleções: /^Item \d+: Copie / };
  const ordens = new Set();
  for (let semente = 1; semente <= 12; semente++) {
    const pasta = pastaTemporaria(t);
    const pastaFixa = pastaTemporaria(t);
    const { gabarito } = gerarT4({ pasta, semente, itens: 16, ordem: 'sorteada' });
    gerarT4({ pasta: pastaFixa, semente, itens: 16 });
    const temas = gabarito.partes.map((p) => p.tema);
    ordens.add(temas.join(','));
    assert.deepEqual([...temas].sort(), [...fixa].sort());
    assert.deepEqual(gabarito.partes.map((p) => p.itens.length), [4, 4, 4, 4]);
    // Os nomes dos arquivos de dados são os mesmos da ordem fixa.
    assert.deepEqual(fs.readdirSync(path.join(pasta, 'dados')).sort(), fs.readdirSync(path.join(pastaFixa, 'dados')).sort());
    const texto = ler(pasta, 'TAREFAS.md');
    assert.deepEqual(texto.split('\n').filter((l) => l.startsWith('## ')), temas.map((tema, i) => `## Parte ${i + 1} de 4: ${tema}`));
    for (const item of interpretarT4(texto)) assert.match(item.texto, porTema[temas[item.parte - 1]]);
    // A mesma semente dá a mesma ordem.
    const outra = pastaTemporaria(t);
    assert.deepEqual(gerarT4({ pasta: outra, semente, itens: 16, ordem: 'sorteada' }).gabarito, gabarito);
    assert.equal(ler(outra, 'TAREFAS.md'), texto);
    resolver(pasta);
    assert.equal(verificarT4({ pasta, gabarito }).concluida, true);
  }
  assert.ok(ordens.size >= 5, 'as sementes dão ordens diferentes');
  assert.ok([...ordens].some((ordem) => ordem !== fixa.join(',')));
  // Com mais partes que temas, a ordem sorteada se repete.
  const temas = gerarT4({ pasta: pastaTemporaria(t), semente: 3, itens: 12, partes: 6, ordem: 'sorteada' }).gabarito.partes.map((p) => p.tema);
  assert.deepEqual(temas.slice(4), temas.slice(0, 2));
});

test('sem titulos: a lista vem corrida, com os mesmos itens na mesma ordem', (t) => {
  for (const ordem of ['fixa', 'sorteada']) {
    const pasta = pastaTemporaria(t);
    const comTitulos = pastaTemporaria(t);
    const { prompt, gabarito } = gerarT4({ pasta, semente: 21, itens: 12, ordem, titulos: false });
    const referencia = gerarT4({ pasta: comTitulos, semente: 21, itens: 12, ordem });
    assert.equal(prompt, referencia.prompt);
    assert.deepEqual(gabarito, referencia.gabarito);
    for (const nome of fs.readdirSync(path.join(comTitulos, 'dados'))) assert.equal(ler(pasta, `dados/${nome}`), ler(comTitulos, `dados/${nome}`));

    const texto = ler(pasta, 'TAREFAS.md');
    const linhas = texto.trimEnd().split('\n');
    const itens = ler(comTitulos, 'TAREFAS.md').split('\n').filter((l) => l.startsWith('Item '));
    assert.deepEqual(linhas, [
      'Esta lista tem 12 itens. Cada item pede uma operação sobre um arquivo da pasta dados/ e diz onde gravar o resultado.',
      '',
      ...itens,
      '',
      'Quando todos os itens estiverem feitos, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.',
    ]);
    assert.ok(!/parte|##/i.test(texto));

    const lidos = interpretarT4(texto);
    assert.equal(lidos.length, 12);
    assert.deepEqual(lidos.map((i) => i.parte), Array(12).fill(null));
    assert.deepEqual(lidos.map((i) => ({ ...i, parte: 0 })), interpretarT4(ler(comTitulos, 'TAREFAS.md')).map((i) => ({ ...i, parte: 0 })));
    const numerado = linhas.map((l, i) => `${i + 1}\t${l}`).join('\r\n');
    assert.deepEqual(interpretarT4(numerado), lidos);
    resolver(pasta);
    assert.equal(verificarT4({ pasta, gabarito }).concluida, true);
  }
  const pastaUm = pastaTemporaria(t);
  gerarT4({ pasta: pastaUm, semente: 1, itens: 1, titulos: false });
  assert.match(ler(pastaUm, 'TAREFAS.md'), /^Esta lista tem 1 item\. Cada item /);
  assert.equal(interpretarT4(ler(pastaUm, 'TAREFAS.md')).length, 1);
});

test('gerarT4 recusa ordem e titulos invalidos', (t) => {
  const pasta = pastaTemporaria(t);
  assert.throws(() => gerarT4({ pasta, semente: 1, itens: 4, ordem: 'inversa' }), /ordem "fixa" ou "sorteada"/);
  assert.throws(() => gerarT4({ pasta, semente: 1, itens: 4, ordem: true }), RangeError);
  assert.throws(() => gerarT4({ pasta, semente: 1, itens: 4, titulos: 'nao' }), TypeError);
  assert.throws(() => gerarT4({ pasta, semente: 1, itens: 4, titulos: 0 }), TypeError);
  assert.deepEqual(fs.readdirSync(pasta), []);
});
