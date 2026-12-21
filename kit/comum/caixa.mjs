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
