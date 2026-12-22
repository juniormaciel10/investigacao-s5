// Caixa de areia de caminhos: nada resolve para fora da pasta base.
import fs from 'node:fs';
import path from 'node:path';

function estaDentro(base, alvo) {
  const relativo = path.relative(base, alvo);
  if (relativo === '') return true;
  if (path.isAbsolute(relativo)) return false;
  return relativo !== '..' && !relativo.startsWith('..' + path.sep);
}

// Caminho real do trecho que já existe, com o resto acrescentado sem mudança.
function realAteOndeExiste(alvo) {
  const sobra = [];
  let atual = alvo;
  for (;;) {
    try {
      const real = fs.realpathSync.native(atual);
      return sobra.length > 0 ? path.join(real, ...sobra.reverse()) : real;
    } catch (erro) {
      if (erro.code !== 'ENOENT' && erro.code !== 'ENOTDIR') throw erro;
      // Link simbólico quebrado: segue o destino dele para conferir onde cai.
      let destino = null;
      try {
        destino = fs.readlinkSync(atual);
      } catch {
        destino = null;
      }
      if (destino !== null) {
        atual = path.resolve(path.dirname(atual), destino);
        continue;
      }
      const pai = path.dirname(atual);
      if (pai === atual) return sobra.length > 0 ? path.join(atual, ...sobra.reverse()) : atual;
      sobra.push(path.basename(atual));
      atual = pai;
    }
  }
}

/**
 * Devolve o caminho absoluto de `relativo` dentro de `base`.
 * Lança erro se o caminho sair de `base`, seja por "..", por caminho absoluto
 * ou por link simbólico no meio do caminho.
 */
export function resolverDentro(base, relativo) {
  if (typeof base !== 'string' || base === '') {
    throw new TypeError('resolverDentro pede a pasta base.');
  }
  if (typeof relativo !== 'string' || relativo === '') {
    throw new TypeError('resolverDentro pede um caminho em texto.');
  }
  if (relativo.includes('\0')) {
    throw new Error('Caminho recusado: contém caractere nulo.');
  }
  const baseAbsoluta = path.resolve(base);
  const alvo = path.resolve(baseAbsoluta, relativo);
  if (!estaDentro(baseAbsoluta, alvo)) {
    throw new Error(`Caminho recusado: "${relativo}" fica fora da pasta de trabalho.`);
  }
  const baseReal = realAteOndeExiste(baseAbsoluta);
  const alvoReal = realAteOndeExiste(alvo);
  if (!estaDentro(baseReal, alvoReal)) {
    throw new Error(`Caminho recusado: "${relativo}" leva para fora da pasta de trabalho por um link.`);
  }
  return alvo;
}

// Espaços que as ferramentas de arquivo do Pi tratam como espaço comum ao procurar o caminho.
const ESPACOS_ESPECIAIS = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;

/** Troca os espaços especiais (U+00A0, U+2000 a U+200A, U+202F, U+205F, U+3000) por espaço comum. */
export function trocarEspacosEspeciais(texto) {
  return texto.replace(ESPACOS_ESPECIAIS, ' ');
}

// Caminho no formato de terminal Unix para um disco do Windows: /c/pasta, /mnt/c/pasta ou /cygdrive/c/pasta.
const FORMATO_DE_TERMINAL = /^\/(?:mnt\/|cygdrive\/)?([A-Za-z])(?:\/(.*))?$/;

// No Windows, lê /c/pasta como C:\pasta. Fora do Windows, ou em outro formato, devolve o caminho como veio.
function converterFormatoDeTerminal(caminho, plataforma) {
  if (plataforma !== 'win32' || caminho.includes('\\')) return caminho;
  const partes = FORMATO_DE_TERMINAL.exec(caminho);
  if (!partes) return caminho;
  return `${partes[1].toUpperCase()}:\\${(partes[2] ?? '').replace(/\//g, '\\')}`;
}

// As quatro variantes de um texto de caminho que as ferramentas do Pi tentam quando o pedido não existe: espaço
// estreito (U+202F) antes de "AM." ou "PM.", forma NFD, apóstrofo curvo (U+2019) no lugar do reto e NFD com
// apóstrofo curvo.
function variantesDoTexto(texto) {
  const nfd = texto.normalize('NFD');
  return [
    texto.replace(/ (AM|PM)\./gi, '\u202F$1.'),
    nfd,
    texto.replace(/'/g, '\u2019'),
    nfd.replace(/'/g, '\u2019'),
  ];
}

// Os caminhos absolutos que as variantes de `lido` dão. O Pi até a 1.10 troca no caminho absoluto inteiro,
// inclusive no trecho da própria pasta; o Pi a partir da 1.11.0 troca só no caminho pedido. Entram os dois jeitos.
function variantesDeLeitura(baseAbsoluta, lido) {
  const absoluto = path.resolve(baseAbsoluta, lido);
  const variantes = new Set([
    ...variantesDoTexto(absoluto),
    ...variantesDoTexto(lido).map((variante) => path.resolve(baseAbsoluta, variante)),
  ]);
  variantes.delete(absoluto);
  return [...variantes];
}

// Diz se alguma variante de leitura de `lido` existe no disco e fica, pelo caminho real, fora de `base`.
// A existência é medida por acesso ao caminho. Variante que não existe não conta: o Pi não a abre.
// Variante que existe e cujo caminho real não pode ser lido conta como fora.
function algumaVarianteSai(base, lido) {
  const baseAbsoluta = path.resolve(base);
  let baseReal = null;
  for (const variante of variantesDeLeitura(baseAbsoluta, lido)) {
    try {
      fs.accessSync(variante, fs.constants.F_OK);
    } catch {
      continue;
    }
    let real;
    try {
      real = fs.realpathSync.native(variante);
    } catch {
      return true;
    }
    baseReal ??= realAteOndeExiste(baseAbsoluta);
    if (!estaDentro(baseReal, real)) return true;
  }
  return false;
}

// As leituras de um caminho pedido, juntando as versões do Pi. Até a 1.10 as ferramentas trocam os espaços
// especiais por espaço comum e tiram um "@" da frente. A partir da 1.11.0 elas usam o caminho como veio e, se
// ele não existe, tentam o caminho com os espaços trocados, sem tirar o "@".
function leiturasDoCaminho(caminho) {
  const leituras = new Set();
  for (const texto of [caminho, trocarEspacosEspeciais(caminho)]) {
    leituras.add(texto);
    if (texto.startsWith('@')) leituras.add(texto.slice(1));
  }
  return [...leituras];
}

// Diz se uma leitura do caminho cai fora de `base`. As regras estão em saiDaPasta.
function leituraSai(base, leitura, plataforma) {
  if (leitura === '') return false;
  if (leitura === '~' || leitura.startsWith('~/') || leitura.startsWith('~\\')) return true;
  if (/^file:/i.test(leitura)) return true;
  const lido = converterFormatoDeTerminal(leitura, plataforma);
  if (lido.split(/[\\/]/).some((trecho) => /^[. ]* [. ]*$/.test(trecho))) return true;
  try {
    resolverDentro(base, lido);
    return algumaVarianteSai(base, lido);
  } catch {
    return true;
  }
}

/**
 * Diz se `caminho`, lido como as ferramentas de arquivo do Pi leem antes de abrir, cai fora de `base`.
 * O Pi mudou essa leitura na versão 1.11.0, e aqui valem as duas: o caminho sai se sair em qualquer uma destas
 * leituras: como veio; com os espaços especiais trocados por espaço comum; e cada uma das duas sem um "@" da frente.
 * Em cada leitura: caminho vazio é a própria pasta (não sai); "~" sozinho ou no começo de "~/" e "~\" é a pasta
 * do usuário e conta como fora; começo "file:" conta como fora, sem converter o endereço; no Windows, /c/pasta,
 * /mnt/c/pasta e /cygdrive/c/pasta são lidos como C:\pasta; o resto vai para resolverDentro, e o que ele recusa é
 * fora. Trecho feito só de pontos e espaços, com pelo menos um espaço, também conta como fora: o Windows tira o
 * espaço do fim do nome, e o trecho pode virar "..".
 * Por fim, as variantes do nome: quando o caminho pedido não existe, o Pi tenta o caminho com espaço estreito
 * antes de "AM." ou "PM.", em NFD, com apóstrofo curvo e em NFD com apóstrofo curvo, e abre a primeira que
 * existir. Se alguma dessas existe no disco e o caminho real dela fica fora de `base`, a resposta é true, exista
 * ou não o caminho pedido. Variante que não existe não conta.
 * Na dúvida, a resposta é true. Caminho que não é texto também dá true.
 * `plataforma` existe para os testes; o padrão é a do processo.
 */
export function saiDaPasta(base, caminho, plataforma = process.platform) {
  if (typeof caminho !== 'string') return true;
  return leiturasDoCaminho(caminho).some((leitura) => leituraSai(base, leitura, plataforma));
}
