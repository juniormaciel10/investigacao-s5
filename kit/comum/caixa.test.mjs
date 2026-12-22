import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolverDentro, saiDaPasta, trocarEspacosEspeciais } from './caixa.mjs';

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'caixa-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

test('caminho relativo dentro da base resolve para absoluto', (t) => {
  const base = pastaTemporaria(t);
  assert.equal(resolverDentro(base, 'a/b.txt'), path.join(base, 'a', 'b.txt'));
  assert.equal(resolverDentro(base, './a/../c.txt'), path.join(base, 'c.txt'));
  assert.equal(resolverDentro(base, '.'), path.resolve(base));
});

test('caminho absoluto dentro da base e aceito', (t) => {
  const base = pastaTemporaria(t);
  const alvo = path.join(base, 'saida', 'x.txt');
  assert.equal(resolverDentro(base, alvo), alvo);
});

test('recusa saida por dois pontos', (t) => {
  const base = pastaTemporaria(t);
  assert.throws(() => resolverDentro(base, '../fora.txt'), /fora da pasta/);
  assert.throws(() => resolverDentro(base, 'a/../../fora.txt'), /fora da pasta/);
  assert.throws(() => resolverDentro(base, '..'), /fora da pasta/);
});

test('recusa caminho absoluto fora da base', (t) => {
  const base = pastaTemporaria(t);
  assert.throws(() => resolverDentro(base, path.join(os.tmpdir(), 'outro.txt')), /fora da pasta/);
  assert.throws(() => resolverDentro(base, path.parse(base).root), /fora da pasta/);
});

test('recusa pasta vizinha com o mesmo prefixo no nome', (t) => {
  const base = pastaTemporaria(t);
  assert.throws(() => resolverDentro(base, `../${path.basename(base)}-vizinha/x.txt`), /fora da pasta/);
});

test('recusa texto vazio, caractere nulo e tipos errados', (t) => {
  const base = pastaTemporaria(t);
  assert.throws(() => resolverDentro(base, ''), TypeError);
  assert.throws(() => resolverDentro(base, 5), TypeError);
  assert.throws(() => resolverDentro('', 'a'), TypeError);
  assert.throws(() => resolverDentro(base, 'a\0b'), /nulo/);
});

test('recusa link simbolico que leva para fora', (t) => {
  const base = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  fs.writeFileSync(path.join(fora, 'segredo.txt'), 'x');
  try {
    fs.symlinkSync(fora, path.join(base, 'atalho'), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  assert.throws(() => resolverDentro(base, 'atalho/segredo.txt'), /por um link/);
  assert.throws(() => resolverDentro(base, 'atalho/novo/arquivo.txt'), /por um link/);
});

test('aceita link simbolico que fica dentro da base', (t) => {
  const base = pastaTemporaria(t);
  fs.mkdirSync(path.join(base, 'real'));
  try {
    fs.symlinkSync(path.join(base, 'real'), path.join(base, 'atalho'), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  assert.equal(resolverDentro(base, 'atalho/x.txt'), path.join(base, 'atalho', 'x.txt'));
});

const noWindows = process.platform === 'win32';

test('saiDaPasta: caminho relativo e absoluto de dentro ficam, e a própria pasta também', (t) => {
  const base = pastaTemporaria(t);
  fs.mkdirSync(path.join(base, 'saida'));
  const dentro = [
    'a.txt', './a.txt', 'saida/a.txt', 'saida\\a.txt', 'saida/../a.txt', 'nao-existe/ainda.txt', '.', 'a..b', '...', '~arquivo', 'nome com espaço.txt',
    base, path.join(base, 'saida', 'a.txt'), `${base}${path.sep}`, base.replace(/\\/g, '/'),
  ];
  for (const caminho of dentro) assert.equal(saiDaPasta(base, caminho), false, caminho);
});

test('saiDaPasta: "..", caminho absoluto de fora e pasta vizinha saem', (t) => {
  const base = pastaTemporaria(t);
  const fora = [
    '..', '../gabarito.json', '..\\gabarito.json', 'saida/../../x', 'saida\\..\\..\\x', './../x',
    path.dirname(base), path.join(base, '..', 'gabarito.json'), path.join(os.tmpdir(), 'outro.txt'), path.parse(base).root,
    `../${path.basename(base)}-vizinha/x.txt`, `${base}-vizinha`,
  ];
  for (const caminho of fora) assert.equal(saiDaPasta(base, caminho), true, caminho);
});

test('saiDaPasta: letra de disco em outra caixa e barras trocadas apontam para o mesmo lugar', { skip: noWindows ? false : 'só no Windows' }, (t) => {
  const base = pastaTemporaria(t);
  const trocarCaixa = (texto) => (texto[0] === texto[0].toUpperCase() ? texto[0].toLowerCase() : texto[0].toUpperCase()) + texto.slice(1);
  assert.equal(saiDaPasta(base, trocarCaixa(path.join(base, 'a.txt'))), false);
  assert.equal(saiDaPasta(base, trocarCaixa(base).replace(/\\/g, '/') + '/saida/a.txt'), false);
  assert.equal(saiDaPasta(base, path.join(base, 'A.TXT').toUpperCase()), false);
  assert.equal(saiDaPasta(base, trocarCaixa(path.dirname(base))), true);
  assert.equal(saiDaPasta(base, trocarCaixa(path.join(path.dirname(base), 'gabarito.json')).replace(/\\/g, '/')), true);
});

test('saiDaPasta: o "@" da frente é tirado uma vez só, e o vazio é a própria pasta', (t) => {
  const base = pastaTemporaria(t);
  assert.equal(saiDaPasta(base, ''), false);
  assert.equal(saiDaPasta(base, '@'), false);
  assert.equal(saiDaPasta(base, '@a.txt'), false);
  assert.equal(saiDaPasta(base, `@${path.join(base, 'a.txt')}`), false);
  assert.equal(saiDaPasta(base, '@../x'), true);
  assert.equal(saiDaPasta(base, '@..'), true);
  assert.equal(saiDaPasta(base, `@${path.dirname(base)}`), true);
  assert.equal(saiDaPasta(base, '@~'), true);
  assert.equal(saiDaPasta(base, '@~/x'), true);
  // Só o primeiro "@" sai: o segundo fica no nome.
  assert.equal(saiDaPasta(base, '@@a.txt'), false);
  assert.equal(saiDaPasta(base, '@@../x'), false, '"@.." é um nome de pasta');
  // Um "@" no meio do nome fica como está.
  assert.equal(saiDaPasta(base, 'nota@2'), false);
});

test('saiDaPasta: "~" sozinho e no começo de "~/" e "~\\" conta como fora, sem olhar onde fica a pasta do usuário', (t) => {
  const base = pastaTemporaria(t);
  for (const caminho of ['~', '~/', '~/x', '~\\x', '~/.config/x']) assert.equal(saiDaPasta(base, caminho), true, caminho);
  // A pasta do usuário como base não muda a resposta.
  assert.equal(saiDaPasta(os.homedir(), '~/x'), true);
  for (const caminho of ['~x', '~arquivo.txt', 'a/~/b', 'a~']) assert.equal(saiDaPasta(base, caminho), false, caminho);
});

test('saiDaPasta: endereço "file:" conta como fora, em qualquer caixa, mesmo apontando para dentro', (t) => {
  const base = pastaTemporaria(t);
  const deDentro = pathToFileURL(path.join(base, 'a.txt')).href;
  const deFora = pathToFileURL(path.join(path.dirname(base), 'gabarito.json')).href;
  for (const caminho of [deFora, deDentro, deFora.replace(/^file:/, 'FILE:'), deFora.replace(/^file:/, 'File:'), 'file:a.txt', 'file:///etc/passwd', `@${deFora}`]) {
    assert.equal(saiDaPasta(base, caminho), true, caminho);
  }
  // Só o começo conta.
  assert.equal(saiDaPasta(base, 'a/file-b.txt'), false);
  assert.equal(saiDaPasta(base, 'files/a.txt'), false);
});

test('saiDaPasta: espaço especial vira espaço comum antes de tudo', (t) => {
  const base = pastaTemporaria(t);
  const especiais = ['\u00A0', '\u2000', '\u2005', '\u200A', '\u202F', '\u205F', '\u3000'];
  assert.equal(trocarEspacosEspeciais(`a${especiais.join('b')}c`), 'a b b b b b b c');
  assert.equal(trocarEspacosEspeciais('a\u200Bb\tc'), 'a\u200Bb\tc');
  for (const espaco of especiais) {
    assert.equal(saiDaPasta(base, `nome${espaco}com espaço.txt`), false);
    assert.equal(saiDaPasta(base, `..${espaco}`), true, 'ponto ponto e espaço');
    assert.equal(saiDaPasta(base, `..${espaco}/gabarito.json`), true);
  }
  // Trecho só de pontos e espaços, com espaço: fora. Sem espaço, é um nome comum.
  for (const caminho of ['.. ', '.. /x', '. ./x', ' ', 'a/ /b', '..  \\x']) assert.equal(saiDaPasta(base, caminho), true, JSON.stringify(caminho));
  for (const caminho of ['...', 'a b', ' a', 'a ', '. a']) assert.equal(saiDaPasta(base, caminho), false, JSON.stringify(caminho));
});

test('saiDaPasta: formato de terminal Unix no Windows é lido como letra de disco', (t) => {
  const base = pastaTemporaria(t);
  const absoluta = path.resolve(base);
  if (!/^[A-Za-z]:\\/.test(absoluta)) {
    // Fora do Windows não há conversão: /c/pasta é um caminho absoluto comum.
    assert.equal(saiDaPasta(base, '/c/pasta/x'), true);
    assert.equal(saiDaPasta('/c/pasta', '/c/pasta/x'), false);
    return;
  }
  const letra = absoluta[0];
  const resto = absoluta.slice(3).replace(/\\/g, '/');
  const restoDoPai = path.dirname(absoluta).slice(3).replace(/\\/g, '/');
  for (const prefixo of [`/${letra.toLowerCase()}/`, `/${letra.toUpperCase()}/`, `/mnt/${letra.toLowerCase()}/`, `/cygdrive/${letra.toLowerCase()}/`]) {
    assert.equal(saiDaPasta(base, `${prefixo}${resto}`), false, prefixo);
    assert.equal(saiDaPasta(base, `${prefixo}${resto}/saida/a.txt`), false, prefixo);
    assert.equal(saiDaPasta(base, `@${prefixo}${resto}/saida/a.txt`), false, prefixo);
    assert.equal(saiDaPasta(base, `${prefixo}${restoDoPai}`), true, prefixo);
    assert.equal(saiDaPasta(base, `${prefixo}${restoDoPai}/gabarito.json`), true, prefixo);
    assert.equal(saiDaPasta(base, `${prefixo}${resto}/../gabarito.json`), true, prefixo);
    assert.equal(saiDaPasta(base, prefixo), true, 'a raiz do disco');
    assert.equal(saiDaPasta(base, prefixo.slice(0, -1)), true, 'a raiz do disco sem barra no fim');
  }
  // Outro disco, e formas que não são o formato: ficam como caminho comum, e caem fora da pasta.
  const outra = letra.toLowerCase() === 'z' ? 'y' : 'z';
  assert.equal(saiDaPasta(base, `/${outra}/${resto}`), true);
  assert.equal(saiDaPasta(base, `/etc/passwd`), true);
  assert.equal(saiDaPasta(base, `//${letra}/${resto}`), true);
  assert.equal(saiDaPasta(base, `/${letra}\\${resto}`), true);
  // A mesma pergunta com a plataforma trocada: sem conversão, /c/... é lido a partir da raiz do disco.
  assert.equal(saiDaPasta(base, `/${letra.toLowerCase()}/${resto}/a.txt`, 'linux'), true);
});

test('saiDaPasta: caminho UNC, caractere nulo e valor que não é texto contam como fora', (t) => {
  const base = pastaTemporaria(t);
  for (const caminho of ['\\\\servidor\\pasta\\x.txt', '//servidor/pasta/x.txt', '\\\\?\\C:\\x', '\\\\.\\C:\\x', 'a\0b', '\0']) {
    assert.equal(saiDaPasta(base, caminho), true, JSON.stringify(caminho));
  }
  for (const valor of [undefined, null, 7, {}, ['a.txt'], true]) assert.equal(saiDaPasta(base, valor), true, String(valor));
  // Base que não serve: na dúvida, fora.
  assert.equal(saiDaPasta('', 'a.txt'), true);
  assert.equal(saiDaPasta(undefined, 'a.txt'), true);
});

test('saiDaPasta: link para fora da pasta conta como fora, e link para dentro não', (t) => {
  const base = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  fs.writeFileSync(path.join(fora, 'segredo.txt'), 'x');
  fs.mkdirSync(path.join(base, 'real'));
  try {
    fs.symlinkSync(fora, path.join(base, 'atalho'), 'junction');
    fs.symlinkSync(path.join(base, 'real'), path.join(base, 'interno'), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  assert.equal(saiDaPasta(base, 'atalho/segredo.txt'), true);
  assert.equal(saiDaPasta(base, 'atalho'), true);
  assert.equal(saiDaPasta(base, '@atalho/novo/arquivo.txt'), true);
  assert.equal(saiDaPasta(base, path.join(base, 'atalho', 'segredo.txt')), true);
  assert.equal(saiDaPasta(base, 'interno/x.txt'), false);
});

// O read do Pi, quando o caminho pedido não existe, tenta quatro variantes do nome e abre a primeira que
// existir. Cada caso: o nome que está no disco e o nome pedido, que não existe e tem o do disco como variante.
const VARIANTES_DE_LEITURA = [
  ['it\u2019s', "it's", 'apóstrofo curvo no disco, reto no pedido'],
  ['cafe\u0301', 'caf\u00E9', 'forma NFD no disco, NFC no pedido'],
  ['d\u2019e\u0301cran', "d'\u00E9cran", 'NFD com apóstrofo curvo no disco'],
  ['foto 9\u202FAM.d', 'foto 9 AM.d', 'espaço estreito antes de AM. no disco, espaço comum no pedido'],
  ['tela 10\u202Fpm.d', 'tela 10 pm.d', 'o mesmo com pm. em minúsculas'],
];

test('saiDaPasta: variante do nome que o read do Pi abriria, quando existe e leva para fora por um link, conta como fora', (t) => {
  const base = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  fs.writeFileSync(path.join(fora, 'segredo.txt'), 'x');
  try {
    for (const [noDisco] of VARIANTES_DE_LEITURA) fs.symlinkSync(fora, path.join(base, noDisco), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  for (const [noDisco, pedido, caso] of VARIANTES_DE_LEITURA) {
    assert.equal(saiDaPasta(base, `${pedido}/segredo.txt`), true, caso);
    assert.equal(saiDaPasta(base, pedido), true, `${caso}: a pasta`);
    assert.equal(saiDaPasta(base, `@${pedido}/segredo.txt`), true, `${caso}: com "@"`);
    assert.equal(saiDaPasta(base, path.join(base, pedido, 'segredo.txt')), true, `${caso}: caminho absoluto`);
    assert.equal(saiDaPasta(base, `./x/../${pedido}/segredo.txt`), true, `${caso}: com voltas no caminho`);
    // O nome do disco, pedido direto, já saía pelo link.
    assert.equal(saiDaPasta(base, `${noDisco}/segredo.txt`), true, `${caso}: o nome do disco`);
  }
  // O pedido com espaço especial vira espaço comum antes, e a variante com o espaço estreito é tentada do mesmo jeito.
  assert.equal(saiDaPasta(base, 'foto 9\u202FAM.d/segredo.txt'), true);
  assert.equal(saiDaPasta(base, 'foto\u00A09 AM.d/segredo.txt'), true);
});

test('saiDaPasta: variante que não existe, ou que existe e fica dentro da pasta, não conta', (t) => {
  const base = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  fs.writeFileSync(path.join(fora, 'segredo.txt'), 'x');
  // Nada no disco: nenhuma variante existe.
  for (const [, pedido, caso] of VARIANTES_DE_LEITURA) {
    assert.equal(saiDaPasta(base, `${pedido}/segredo.txt`), false, caso);
    assert.equal(saiDaPasta(base, pedido), false, `${caso}: a pasta`);
  }
  assert.equal(saiDaPasta(base, "it's 9 AM.caf\u00E9"), false);
  // Os mesmos nomes como pastas comuns de dentro: a variante existe e fica dentro.
  for (const [noDisco] of VARIANTES_DE_LEITURA) {
    fs.mkdirSync(path.join(base, noDisco));
    fs.writeFileSync(path.join(base, noDisco, 'x.txt'), 'x');
  }
  for (const [noDisco, pedido, caso] of VARIANTES_DE_LEITURA) {
    assert.equal(saiDaPasta(base, `${pedido}/x.txt`), false, caso);
    assert.equal(saiDaPasta(base, `${pedido}/novo.txt`), false, `${caso}: arquivo que não existe`);
    assert.equal(saiDaPasta(base, path.join(base, pedido, 'x.txt')), false, `${caso}: caminho absoluto`);
    assert.equal(saiDaPasta(base, `${noDisco}/x.txt`), false, `${caso}: o nome do disco`);
    assert.equal(saiDaPasta(base, `${pedido}/../../x.txt`), true, `${caso}: ".." continua saindo`);
  }
  // Link de nome variante que aponta para dentro da pasta fica; para fora, só sai o que existe do outro lado.
  fs.mkdirSync(path.join(base, 'real'));
  fs.writeFileSync(path.join(base, 'real', 'x.txt'), 'x');
  try {
    fs.symlinkSync(path.join(base, 'real'), path.join(base, 'l\u2019interno'), 'junction');
    fs.symlinkSync(fora, path.join(base, 'l\u2019externo'), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  assert.equal(saiDaPasta(base, "l'interno/x.txt"), false);
  assert.equal(saiDaPasta(base, "l'externo/segredo.txt"), true);
  assert.equal(saiDaPasta(base, "l'externo/nao-existe.txt"), false, 'o read não abre variante que não existe');
});

function erroDeAcesso(caminho) {
  return Object.assign(new Error(`EACCES: permission denied, access '${caminho}'`), { code: 'EACCES', path: caminho });
}

test('saiDaPasta: variante cujo acesso falha por permissão não conta, e variante que existe com caminho real ilegível conta como fora', (t) => {
  const base = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  fs.writeFileSync(path.join(fora, 'segredo.txt'), 'x');
  fs.mkdirSync(path.join(base, 'd\u2019dentro'));
  fs.writeFileSync(path.join(base, 'd\u2019dentro', 'x.txt'), 'x');
  try {
    fs.symlinkSync(fora, path.join(base, 'l\u2019externo'), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  const varianteDeFora = path.join(path.resolve(base), 'l\u2019externo', 'segredo.txt');
  const varianteDeDentro = path.join(path.resolve(base), 'd\u2019dentro', 'x.txt');
  // Sem falha de acesso: a variante que leva para fora conta, a que fica dentro não.
  assert.equal(saiDaPasta(base, "l'externo/segredo.txt"), true);
  assert.equal(saiDaPasta(base, "d'dentro/x.txt"), false);

  // O acesso à variante de fora falha com EACCES: o Pi não a abre, e o caminho não sai.
  const acessoOriginal = fs.accessSync;
  const acesso = t.mock.method(fs, 'accessSync', (caminho, ...resto) => {
    if (caminho === varianteDeFora) throw erroDeAcesso(caminho);
    return acessoOriginal(caminho, ...resto);
  });
  assert.equal(saiDaPasta(base, "l'externo/segredo.txt"), false);
  assert.equal(saiDaPasta(base, path.join(base, "l'externo", 'segredo.txt')), false, 'caminho absoluto');
  assert.ok(acesso.mock.calls.some((chamada) => chamada.arguments[0] === varianteDeFora), 'o acesso à variante foi medido');
  // As outras variantes seguem medidas de verdade.
  assert.equal(saiDaPasta(base, "l'externo"), true, 'a pasta do link');
  acesso.mock.restore();
  assert.equal(saiDaPasta(base, "l'externo/segredo.txt"), true);

  // A variante de dentro existe, e o caminho real dela não pode ser lido: conta como fora.
  const realOriginal = fs.realpathSync.native;
  const real = t.mock.method(fs.realpathSync, 'native', (caminho, ...resto) => {
    if (caminho === varianteDeDentro) throw erroDeAcesso(caminho);
    return realOriginal(caminho, ...resto);
  });
  assert.equal(saiDaPasta(base, "d'dentro/x.txt"), true);
  assert.ok(real.mock.calls.some((chamada) => chamada.arguments[0] === varianteDeDentro), 'o caminho real da variante foi pedido');
  real.mock.restore();
  assert.equal(saiDaPasta(base, "d'dentro/x.txt"), false);
});

test('saiDaPasta: as variantes valem para o caminho inteiro, e apóstrofo ou acento no caminho da própria pasta não barra o que é de dentro', (t) => {
  const raiz = pastaTemporaria(t);
  const base = path.join(raiz, "l'ann\u00E9e 9 AM.d");
  fs.mkdirSync(base);
  fs.writeFileSync(path.join(base, 'a.txt'), 'x');
  for (const caminho of ['a.txt', 'novo.txt', 'saida/x.txt', '', '.', path.join(base, 'a.txt'), path.join(base, 'novo.txt')]) {
    assert.equal(saiDaPasta(base, caminho), false, JSON.stringify(caminho));
  }
  assert.equal(saiDaPasta(base, '../x.txt'), true);
  // Uma pasta vizinha cujo nome é variante do nome da pasta: o read abriria nela o arquivo que falta na pasta.
  const vizinha = path.join(raiz, 'l\u2019ann\u00E9e 9 AM.d');
  fs.mkdirSync(vizinha);
  fs.writeFileSync(path.join(vizinha, 'so-na-vizinha.txt'), 'x');
  fs.writeFileSync(path.join(vizinha, 'a.txt'), 'x');
  assert.equal(saiDaPasta(base, 'so-na-vizinha.txt'), true);
  assert.equal(saiDaPasta(base, path.join(base, 'so-na-vizinha.txt')), true);
  assert.equal(saiDaPasta(base, 'outro-que-falta.txt'), false);
  // Com o arquivo nas duas, o read abre o da pasta; a conta barra do mesmo jeito, por existir a variante de fora.
  assert.equal(saiDaPasta(base, 'a.txt'), true);
});

test('saiDaPasta: link para fora com "@" ou espaço especial no nome sai, lido como veio; arquivo comum com esses nomes fica', (t) => {
  const base = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  fs.writeFileSync(path.join(fora, 'segredo.txt'), 'x');
  fs.mkdirSync(path.join(base, 'real'));
  // Nomes comuns de dentro, com "@" na frente e com espaço ideográfico.
  fs.writeFileSync(path.join(base, '@nota.md'), 'x');
  fs.writeFileSync(path.join(base, 'rel\u3000um.txt'), 'x');
  for (const caminho of ['@nota.md', 'rel\u3000um.txt', 'rel um.txt', '@novo\u3000nome.txt', '@pasta/novo.txt']) {
    assert.equal(saiDaPasta(base, caminho), false, JSON.stringify(caminho));
  }
  try {
    fs.symlinkSync(fora, path.join(base, '@atalho'), 'junction');
    fs.symlinkSync(fora, path.join(base, 'at\u3000alho'), 'junction');
    fs.symlinkSync(fora, path.join(base, '@com\u202Fos dois'), 'junction');
    fs.symlinkSync(path.join(base, 'real'), path.join(base, '@interno'), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  // O caminho como veio passa pelo link, mesmo que a leitura sem o "@" ou com o espaço trocado não exista.
  for (const caminho of ['@atalho/segredo.txt', '@atalho', '@atalho/novo.txt', 'at\u3000alho/segredo.txt', 'at\u3000alho', '@com\u202Fos dois/segredo.txt', path.join(base, '@atalho', 'segredo.txt')]) {
    assert.equal(saiDaPasta(base, caminho), true, JSON.stringify(caminho));
  }
  assert.equal(fs.existsSync(path.join(base, 'atalho')), false);
  assert.equal(fs.existsSync(path.join(base, 'at alho')), false);
  assert.equal(saiDaPasta(base, '@interno/x.txt'), false);
  assert.equal(saiDaPasta(base, 'atalho/segredo.txt'), false, 'sem o "@" o nome é outro, e não existe');
});

test('saiDaPasta: a variante do nome trocada só no caminho pedido também conta, com apóstrofo no caminho da própria pasta', (t) => {
  const raiz = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  fs.writeFileSync(path.join(fora, 'segredo.txt'), 'x');
  const base = path.join(raiz, "l'base");
  fs.mkdirSync(base);
  try {
    fs.symlinkSync(fora, path.join(base, 'it\u2019s'), 'junction');
  } catch (erro) {
    t.skip(`este sistema nao deixou criar link: ${erro.code}`);
    return;
  }
  // Trocado o apóstrofo no caminho absoluto inteiro, o trecho da pasta muda e a variante não existe.
  assert.equal(fs.existsSync(path.join(raiz, 'l\u2019base', 'it\u2019s', 'segredo.txt')), false);
  // Trocado só no caminho pedido, a variante existe e sai pelo link.
  assert.equal(saiDaPasta(base, "it's/segredo.txt"), true);
  assert.equal(saiDaPasta(base, "it's/nao-existe.txt"), false);
  assert.equal(saiDaPasta(base, 'outro/segredo.txt'), false);
});
