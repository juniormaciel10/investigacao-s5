// Sorteio determinístico: a mesma semente produz sempre a mesma sequência.

function sementeParaInteiro(semente) {
  if (typeof semente === 'number' && Number.isFinite(semente)) return Math.floor(semente) >>> 0;
  // Texto vira inteiro por FNV-1a de 32 bits.
  let h = 0x811c9dc5;
  for (const c of String(semente)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const CONSOANTES = 'bcdfglmnprstv';
const VOGAIS = 'aeiou';

/**
 * Cria um gerador com semente (mulberry32).
 * inteiro(min, max): inteiro entre min e max, com as duas pontas.
 * escolher(lista): um elemento da lista.
 * embaralhar(lista): cópia embaralhada, sem mexer na original.
 * palavra(tamanho): palavra inventada, sem acento, alternando consoante e vogal.
 */
export function criarSorteio(semente) {
  let estado = sementeParaInteiro(semente);

  function proximo() {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function inteiro(min, max) {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new RangeError('inteiro(min, max) pede dois inteiros com min <= max.');
    }
    return min + Math.floor(proximo() * (max - min + 1));
  }

  function escolher(lista) {
    if (!Array.isArray(lista) || lista.length === 0) {
      throw new RangeError('escolher(lista) pede uma lista com pelo menos um elemento.');
    }
    return lista[inteiro(0, lista.length - 1)];
  }

  function embaralhar(lista) {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = inteiro(0, i);
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  function palavra(tamanho) {
    if (!Number.isInteger(tamanho) || tamanho < 1) {
      throw new RangeError('palavra(tamanho) pede um inteiro maior que zero.');
    }
    let saida = '';
    for (let i = 0; i < tamanho; i++) {
      const fonte = i % 2 === 0 ? CONSOANTES : VOGAIS;
      saida += fonte[inteiro(0, fonte.length - 1)];
    }
    return saida;
  }

  return { inteiro, escolher, embaralhar, palavra };
}
