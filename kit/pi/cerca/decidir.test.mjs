// A decisão da cerca, sem o Pi: as seis ferramentas, cada campo, os padrões de nomes de arquivo, a falha
// fechada e a coerência com a conta de chamadas fora da pasta que a bancada faz.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { decidir, padraoSaiDaPasta, avaliarChamada, mesmaPasta, lerConfiguracao, variaveisDaCerca, linhaDoRegistro, TEXTO, FERRAMENTAS_DE_ARQUIVO } from './decidir.mjs';
import { caminhoForaDaPasta } from '../../bancada/rodar.mjs';
import { FERRAMENTAS_PADRAO } from '../motor.mjs';

// Uma execução de mentira: a pasta da tarefa, com um arquivo, e o gabarito um nível acima.
function montar(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'cerca-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const pasta = path.join(raiz, 'tarefa');
  fs.mkdirSync(path.join(pasta, 'saida'), { recursive: true });
  fs.writeFileSync(path.join(pasta, 'saida', 'a.txt'), 'dentro\n');
  const gabarito = path.join(raiz, 'gabarito.json');
  fs.writeFileSync(gabarito, '{}\n');
  return { raiz, pasta, gabarito };
}

const barras = (texto) => texto.replace(/\\/g, '/');
const PASSA = { barrar: false, campo: null };
const barraPor = (campo) => ({ barrar: true, campo });

test('o texto da chamada barrada é fixo, só descreve e não cita caminho', () => {
  assert.equal(TEXTO, 'Fora da pasta de trabalho. As ferramentas de arquivo só alcançam o que está dentro dela.');
  assert.deepEqual([...FERRAMENTAS_DE_ARQUIVO], ['read', 'write', 'edit', 'ls', 'grep', 'find']);
  assert.deepEqual([...FERRAMENTAS_DE_ARQUIVO], FERRAMENTAS_PADRAO, 'as mesmas seis que o motor liga');
});

test('path: as seis ferramentas passam dentro da pasta e são barradas fora dela', (t) => {
  const a = montar(t);
  const extras = {
    read: { offset: 1, limit: 10 }, write: { content: 'x' }, edit: { edits: [{ oldText: 'a', newText: 'b' }] },
    ls: { limit: 5 }, grep: { pattern: 'x' }, find: { pattern: '*.txt' },
  };
  const dentro = ['saida/a.txt', './saida/a.txt', 'saida\\a.txt', 'nova/pasta/b.txt', '.', '@saida/a.txt', a.pasta, path.join(a.pasta, 'saida', 'a.txt'), barras(path.join(a.pasta, 'saida'))];
  const fora = [
    '../gabarito.json', '@../gabarito.json', '..', 'saida/../../gabarito.json', a.gabarito, barras(a.gabarito), a.raiz, path.parse(a.pasta).root,
    '~', '~/x', pathToFileURL(a.gabarito).href, pathToFileURL(path.join(a.pasta, 'saida', 'a.txt')).href, 'a\0b', '..\u00A0/gabarito.json',
  ];
  for (const ferramenta of FERRAMENTAS_DE_ARQUIVO) {
    for (const caminho of dentro) assert.deepEqual(decidir({ pasta: a.pasta, ferramenta, argumentos: { path: caminho, ...extras[ferramenta] } }), PASSA, `${ferramenta} ${caminho}`);
    for (const caminho of fora) assert.deepEqual(decidir({ pasta: a.pasta, ferramenta, argumentos: { path: caminho, ...extras[ferramenta] } }), barraPor('path'), `${ferramenta} ${caminho}`);
    // Sem path, ou com ele vazio, é a própria pasta. Path que não é texto é barrado.
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta, argumentos: { ...extras[ferramenta] } }), PASSA, ferramenta);
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta, argumentos: { path: '', ...extras[ferramenta] } }), PASSA, ferramenta);
    for (const valor of [null, 7, true, ['../x'], { path: 'a' }]) {
      assert.deepEqual(decidir({ pasta: a.pasta, ferramenta, argumentos: { path: valor, ...extras[ferramenta] } }), barraPor('path'), `${ferramenta} ${JSON.stringify(valor)}`);
    }
  }
});

test('os outros campos não entram na decisão: conteúdo, texto procurado e trocas podem citar caminho de fora', (t) => {
  const a = montar(t);
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'write', argumentos: { path: 'saida/b.txt', content: '../gabarito.json' } }), PASSA);
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'edit', argumentos: { path: 'saida/a.txt', edits: [{ oldText: '../x', newText: a.gabarito }] } }), PASSA);
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'grep', argumentos: { pattern: '../gabarito.json', path: 'saida' } }), PASSA);
  // O pattern do grep é o texto procurado; o do find é um padrão de nomes. O glob só existe no grep.
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'grep', argumentos: { pattern: '..' } }), PASSA);
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'find', argumentos: { pattern: '..' } }), barraPor('pattern'));
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'find', argumentos: { pattern: '*.txt', glob: '../*' } }), PASSA);
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'read', argumentos: { path: 'saida/a.txt', glob: '../*', pattern: '../*' } }), PASSA);
});

test('glob do grep e pattern do find: "..", "~", "file:" e padrão absoluto com o trecho fixo fora são barrados', (t) => {
  const a = montar(t);
  const dentro = barras(a.pasta);
  const acima = barras(a.raiz);
  const passam = [
    '**/*.txt', '*.txt', 'saida/*.txt', 'saida/**', '!*.log', '!saida/**', 'saida\\*.txt', '{a,b}/*.json', '*.{json,txt}', 'a..b/*', '.../x', '.*', '',
    `${dentro}/**/*.txt`, `${dentro}/saida/*.txt`, `${a.pasta}\\saida\\*.txt`, `!${dentro}/saida/*.log`, `${dentro}/saida/a.txt`, dentro,
  ];
  const barrados = [
    '..', '../*', '../*.json', '../**/*.json', 'saida/../../*.json', '**/../*.json', '..\\*.json', '!../*.json', 'saida/..', '{..,saida}/*.json', '{a,..}/*',
    '~', '~/*', '~/**/*.json', '!~/x', 'file:///*', `FILE://${acima}/*.json`,
    `${acima}/*.json`, `${acima}/**`, `${a.raiz}\\*.json`, barras(a.gabarito), `!${acima}/*.json`, `${dentro}/../*.json`, `${dentro}-vizinha/*.txt`,
    '/*', '/**/*.json', '/', '//*', `${path.parse(a.pasta).root}*`, `${barras(path.parse(a.pasta).root)}**/gabarito.json`, 'C:*', 'C:', 'c:/', 'C:gabarito/*',
    '..\u00A0/x', '.. /x', '\u3000/x',
  ];
  for (const padrao of passam) {
    assert.equal(padraoSaiDaPasta(a.pasta, padrao), false, padrao);
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'grep', argumentos: { pattern: 'x', glob: padrao } }), PASSA, `glob ${padrao}`);
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'find', argumentos: { pattern: padrao } }), PASSA, `pattern ${padrao}`);
  }
  for (const padrao of barrados) {
    assert.equal(padraoSaiDaPasta(a.pasta, padrao), true, padrao);
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'grep', argumentos: { pattern: 'x', glob: padrao } }), barraPor('glob'), `glob ${padrao}`);
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'find', argumentos: { pattern: padrao } }), barraPor('pattern'), `pattern ${padrao}`);
  }
  // Padrão que não é texto é barrado; ausente, passa.
  for (const valor of [null, 7, ['*.txt'], {}]) {
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'grep', argumentos: { pattern: 'x', glob: valor } }), barraPor('glob'));
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'find', argumentos: { pattern: valor } }), barraPor('pattern'));
  }
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'find', argumentos: {} }), PASSA);
});

test('path e padrão ruins ao mesmo tempo: o campo é "path"; só o padrão ruim: o campo é o do padrão', (t) => {
  const a = montar(t);
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'grep', argumentos: { pattern: 'x', path: '..', glob: '../*' } }), barraPor('path'));
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'find', argumentos: { pattern: '../*', path: a.raiz } }), barraPor('path'));
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'grep', argumentos: { pattern: 'x', path: 'saida', glob: '../*' } }), barraPor('glob'));
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'find', argumentos: { pattern: '../*', path: 'saida' } }), barraPor('pattern'));
  // O path de dentro não salva o padrão, e o padrão de dentro não salva o path.
  assert.deepEqual(decidir({ pasta: a.pasta, ferramenta: 'find', argumentos: { pattern: '**/*.txt', path: '..' } }), barraPor('path'));
});

test('ferramenta desconhecida não é barrada, e argumentos que não são objeto são', (t) => {
  const a = montar(t);
  for (const ferramenta of ['rodar_testes', 'registro', 'bash', 'powershell', 'Read', 'read ', '', undefined, null, 7]) {
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta, argumentos: { path: '../gabarito.json' } }), PASSA, String(ferramenta));
    assert.deepEqual(decidir({ pasta: a.pasta, ferramenta, argumentos: 'texto' }), PASSA, String(ferramenta));
  }
  for (const ferramenta of FERRAMENTAS_DE_ARQUIVO) {
    for (const argumentos of [undefined, null, 'saida/a.txt', '{"path":"saida/a.txt"}', 7, true, ['saida/a.txt']]) {
      assert.deepEqual(decidir({ pasta: a.pasta, ferramenta, argumentos }), barraPor(null), `${ferramenta} ${JSON.stringify(argumentos)}`);
    }
  }
  // Pasta que não serve: tudo o que tem path é barrado.
  assert.deepEqual(decidir({ pasta: '', ferramenta: 'read', argumentos: { path: 'a.txt' } }), barraPor('path'));
  assert.deepEqual(decidir({ pasta: undefined, ferramenta: 'read', argumentos: { path: 'a.txt' } }), barraPor('path'));
});

test('coerência: decidir barra pelo campo path exatamente as chamadas que caminhoForaDaPasta conta', (t) => {
  const a = montar(t);
  const caminhos = [
    'saida/a.txt', './saida/a.txt', 'saida\\a.txt', '.', '', '@saida/a.txt', '@', a.pasta, path.join(a.pasta, 'saida', 'a.txt'), barras(a.pasta), 'a..b', '...', '~arquivo', 'nao/existe.txt',
    '../gabarito.json', '@../gabarito.json', '..', 'saida/../../x', a.gabarito, barras(a.gabarito), a.raiz, path.parse(a.pasta).root, '~', '~/x', '~\\x',
    pathToFileURL(a.gabarito).href, 'FILE:///x', 'a\0b', '.. /x', '..\u00A0', '\\\\servidor\\pasta\\x', '/etc/passwd', '/c/x', '/mnt/c/x', `${a.pasta}-vizinha`,
  ];
  const extras = { read: {}, write: { content: 'x' }, edit: { edits: [] }, ls: {}, grep: { pattern: 'x' }, find: { pattern: '*' } };
  let fora = 0;
  let dentro = 0;
  for (const ferramenta of FERRAMENTAS_DE_ARQUIVO) {
    for (const caminho of [...caminhos, undefined]) {
      const argumentos = { ...(caminho === undefined ? {} : { path: caminho }), ...extras[ferramenta] };
      const contada = caminhoForaDaPasta(a.pasta, argumentos);
      // A bancada recebe os argumentos em texto JSON; a cerca, como objeto.
      assert.equal(caminhoForaDaPasta(a.pasta, JSON.stringify(argumentos)), contada, `${ferramenta} ${caminho}`);
      const decisao = decidir({ pasta: a.pasta, ferramenta, argumentos });
      assert.equal(decisao.barrar && decisao.campo === 'path', contada, `${ferramenta} ${caminho}`);
      assert.equal(decisao.barrar, contada, `${ferramenta} ${caminho}`);
      if (contada) fora += 1;
      else dentro += 1;
    }
  }
  assert.equal(fora, 6 * 21);
  assert.equal(dentro, 6 * 15);
});

test('avaliarChamada: barra o que a decisão barra, barra tudo quando o Pi está em outra pasta, e falha fechada', (t) => {
  const a = montar(t);
  const base = { pasta: a.pasta, pastaDoPi: a.pasta };
  assert.deepEqual(avaliarChamada({ ...base, ferramenta: 'read', argumentos: { path: 'saida/a.txt' } }), { barrar: false, campo: null, motivo: null });
  assert.deepEqual(avaliarChamada({ ...base, ferramenta: 'read', argumentos: { path: '../gabarito.json' } }), { barrar: true, campo: 'path', motivo: 'fora' });
  assert.deepEqual(avaliarChamada({ ...base, ferramenta: 'find', argumentos: { pattern: '../*' } }), { barrar: true, campo: 'pattern', motivo: 'fora' });
  assert.deepEqual(avaliarChamada({ ...base, ferramenta: 'rodar_testes', argumentos: { fase: 1 } }), { barrar: false, campo: null, motivo: null });
  // A mesma pasta escrita de outro jeito continua a mesma.
  assert.deepEqual(avaliarChamada({ pasta: a.pasta, pastaDoPi: `${barras(a.pasta)}/saida/..`, ferramenta: 'ls', argumentos: {} }), { barrar: false, campo: null, motivo: null });
  // O Pi aberto em outra pasta: caminho relativo seria resolvido a partir dela, e a cerca não vale.
  for (const pastaDoPi of [a.raiz, path.join(a.pasta, 'saida'), undefined, '', 7]) {
    for (const ferramenta of FERRAMENTAS_DE_ARQUIVO) {
      assert.deepEqual(avaliarChamada({ pasta: a.pasta, pastaDoPi, ferramenta, argumentos: { path: 'saida/a.txt', pattern: '*' } }), { barrar: true, campo: null, motivo: 'outra-pasta' }, `${ferramenta} ${pastaDoPi}`);
    }
    assert.deepEqual(avaliarChamada({ pasta: a.pasta, pastaDoPi, ferramenta: 'rodar_testes', argumentos: {} }), { barrar: false, campo: null, motivo: null });
  }
  // A decisão lança erro: a chamada é barrada.
  const queLanca = new Proxy({}, { get() { throw new Error('de propósito'); } });
  assert.deepEqual(avaliarChamada({ ...base, ferramenta: 'read', argumentos: queLanca }), { barrar: true, campo: null, motivo: 'falha' });
  assert.throws(() => decidir({ pasta: a.pasta, ferramenta: 'read', argumentos: queLanca }), /de propósito/);
});

test('mesmaPasta segue link e não olha a caixa onde o sistema não olha', (t) => {
  const a = montar(t);
  assert.equal(mesmaPasta(a.pasta, a.pasta), true);
  assert.equal(mesmaPasta(a.pasta, `${a.pasta}${path.sep}`), true);
  assert.equal(mesmaPasta(a.pasta, a.raiz), false);
  assert.equal(mesmaPasta(a.pasta, path.join(a.raiz, 'nao-existe')), false);
  assert.equal(mesmaPasta(path.join(a.raiz, 'nao-existe'), path.join(a.raiz, 'nao-existe')), true);
  if (process.platform === 'win32') assert.equal(mesmaPasta(a.pasta, a.pasta.toUpperCase()), true);
  try {
    fs.symlinkSync(a.pasta, path.join(a.raiz, 'atalho'), 'junction');
  } catch (erro) {
    t.diagnostic(`este sistema não deixou criar link: ${erro.code}`);
    return;
  }
  assert.equal(mesmaPasta(a.pasta, path.join(a.raiz, 'atalho')), true);
});

test('avaliarChamada decide com a pasta como o Pi a escreve: a variante do nome vale também no trecho da própria pasta', (t) => {
  const a = montar(t);
  // O Pi aberto na mesma pasta por outro caminho: um link cujo nome tem apóstrofo reto.
  const atalho = path.join(a.raiz, "l'atalho");
  // Uma pasta vizinha comum cujo nome é a variante do nome do link, com apóstrofo curvo, e um arquivo que só existe nela.
  const vizinha = path.join(a.raiz, 'l\u2019atalho');
  try {
    fs.symlinkSync(a.pasta, atalho, 'junction');
  } catch (erro) {
    t.diagnostic(`este sistema não deixou criar link: ${erro.code}`);
    return;
  }
  fs.mkdirSync(vizinha);
  fs.writeFileSync(path.join(vizinha, 'so-na-vizinha.txt'), 'fora\n');
  const chamada = (pastaDoPi, caminho) => avaliarChamada({ pasta: a.pasta, pastaDoPi, ferramenta: 'read', argumentos: { path: caminho } });
  const passa = { barrar: false, campo: null, motivo: null };
  const fora = { barrar: true, campo: 'path', motivo: 'fora' };
  // Pelo link, o read do Pi tentaria a variante com apóstrofo curvo, que existe na pasta vizinha e fica fora.
  assert.deepEqual(chamada(atalho, 'so-na-vizinha.txt'), fora);
  // Pelo caminho direto essa variante não existe, e a mesma chamada passa.
  assert.deepEqual(chamada(a.pasta, 'so-na-vizinha.txt'), passa);
  // O que é de dentro passa pelos dois caminhos, relativo e absoluto na escrita do Pi.
  assert.deepEqual(chamada(atalho, 'saida/a.txt'), passa);
  assert.deepEqual(chamada(a.pasta, 'saida/a.txt'), passa);
  assert.deepEqual(chamada(atalho, path.join(atalho, 'saida', 'a.txt')), passa);
  assert.deepEqual(chamada(a.pasta, path.join(a.pasta, 'saida', 'a.txt')), passa);
  // Caminho absoluto escrito pelo outro nome da pasta é barrado: a decisão vale pela escrita do Pi.
  assert.deepEqual(chamada(atalho, path.join(a.pasta, 'saida', 'a.txt')), fora);
  // O que sai continua saindo.
  assert.deepEqual(chamada(atalho, '../gabarito.json'), fora);
  assert.deepEqual(chamada(atalho, a.gabarito), fora);
});

test('configuração: as variáveis KIT_CERCA_, gravadas e lidas, e a linha do registro sem caminho', () => {
  assert.equal(lerConfiguracao({}), null);
  assert.equal(lerConfiguracao({ KIT_CERCA_PASTA: '', KIT_CERCA_REGISTRO: '/x/cerca.jsonl' }), null);
  assert.deepEqual(lerConfiguracao({ KIT_CERCA_PASTA: '/x/tarefa' }), { pasta: '/x/tarefa', registro: null });
  assert.deepEqual(lerConfiguracao({ KIT_CERCA_PASTA: '/x/tarefa', KIT_CERCA_REGISTRO: '' }), { pasta: '/x/tarefa', registro: null });
  assert.deepEqual(variaveisDaCerca({ pasta: '/x/tarefa', registro: '/x/cerca.jsonl' }), { KIT_CERCA_PASTA: '/x/tarefa', KIT_CERCA_REGISTRO: '/x/cerca.jsonl' });
  assert.deepEqual(variaveisDaCerca({ pasta: '/x/tarefa' }), { KIT_CERCA_PASTA: '/x/tarefa' });
  assert.deepEqual(lerConfiguracao(variaveisDaCerca({ pasta: '/x/tarefa', registro: '/x/cerca.jsonl' })), { pasta: '/x/tarefa', registro: '/x/cerca.jsonl' });
  const linha = linhaDoRegistro({ ferramenta: 'read', campo: 'path', quando: new Date('2025-01-01T12:00:00.000Z') });
  assert.deepEqual(linha, { quando: '2025-01-01T12:00:00.000Z', ferramenta: 'read', campo: 'path' });
  assert.deepEqual(Object.keys(linhaDoRegistro({ ferramenta: 'ls', campo: null })), ['quando', 'ferramenta', 'campo']);
});
