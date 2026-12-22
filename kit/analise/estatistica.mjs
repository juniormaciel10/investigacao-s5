// Estatística da bancada: intervalo de Wilson, teste exato de Fisher, testes de permutação exatos, teste exato do sinal,
// diferença pareada e curva de sobrevivência.
import { criarSorteio } from '../comum/sorteio.mjs';

const Z_95 = 1.959963984540054;

/**
 * Intervalo de Wilson de 95% para k sucessos em n tentativas.
 * Devolve { k, n, p, inferior, superior }. Com n igual a zero, p e os limites são null.
 */
export function wilson(k, n) {
  if (!Number.isInteger(k) || !Number.isInteger(n) || k < 0 || n < 0 || k > n) {
    throw new RangeError('wilson(k, n) pede inteiros com 0 <= k <= n.');
  }
  if (n === 0) return { k, n, p: null, inferior: null, superior: null };
  const p = k / n;
  const z2 = Z_95 * Z_95;
  const denominador = 1 + z2 / n;
  const centro = (p + z2 / (2 * n)) / denominador;
  const margem = (Z_95 * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denominador;
  return {
    k,
    n,
    p,
    inferior: k === 0 ? 0 : Math.max(0, centro - margem),
    superior: k === n ? 1 : Math.min(1, centro + margem),
  };
}

/**
 * Teste exato de Fisher, bilateral, para uma tabela 2 por 2.
 * a e b são os sucessos e os fracassos do primeiro grupo; c e d, os do segundo.
 * O p é a soma das probabilidades hipergeométricas das tabelas com as mesmas margens
 * que são tão prováveis quanto a observada ou menos (com tolerância relativa de 1e-7).
 * Tabela com uma linha ou uma coluna zerada dá p igual a 1.
 */
export function fisherExato(a, b, c, d) {
  for (const valor of [a, b, c, d]) {
    if (!Number.isInteger(valor) || valor < 0) throw new RangeError('fisherExato(a, b, c, d) pede quatro inteiros maiores ou iguais a zero.');
  }
  const linha1 = a + b;
  const linha2 = c + d;
  const coluna1 = a + c;
  const coluna2 = b + d;
  const total = linha1 + linha2;
  if (linha1 === 0 || linha2 === 0 || coluna1 === 0 || coluna2 === 0) return 1;
  // Logaritmos dos fatoriais de 0 a total, para as contas não estourarem.
  const logFatorial = new Float64Array(total + 1);
  for (let i = 2; i <= total; i++) logFatorial[i] = logFatorial[i - 1] + Math.log(i);
  const fixo = logFatorial[linha1] + logFatorial[linha2] + logFatorial[coluna1] + logFatorial[coluna2] - logFatorial[total];
  const logProbabilidade = (x) =>
    fixo - logFatorial[x] - logFatorial[linha1 - x] - logFatorial[coluna1 - x] - logFatorial[linha2 - coluna1 + x];
  const limite = logProbabilidade(a) + Math.log1p(1e-7);
  let p = 0;
  let deFora = 0;
  for (let x = Math.max(0, coluna1 - linha2); x <= Math.min(linha1, coluna1); x++) {
    const lp = logProbabilidade(x);
    if (lp <= limite) p += Math.exp(lp);
    else deFora += 1;
  }
  // Quando todas as tabelas entram na soma, o p é 1 por definição.
  return deFora === 0 ? 1 : Math.min(1, p);
}

/**
 * Teste de permutação exato, bilateral, para a diferença entre as somas de dois grupos de contagens.
 * a e b são listas de inteiros maiores ou iguais a zero (por exemplo, paradas por execução).
 * Entre todas as maneiras de repartir os valores dos dois grupos juntos em grupos dos mesmos tamanhos,
 * o p é a fração em que a soma do primeiro grupo fica tão longe da soma esperada quanto a observada,
 * ou mais. As contas são feitas em inteiros, sem arredondamento. Com um grupo vazio, p é 1.
 * Devolve { p, somaA, somaB, nA, nB, maneiras }, com maneiras em texto (o número pode passar de 2^53).
 */
export function permutacaoExata(a, b) {
  for (const grupo of [a, b]) {
    if (!Array.isArray(grupo) || grupo.some((v) => !Number.isInteger(v) || v < 0)) {
      throw new RangeError('permutacaoExata(a, b) pede duas listas de inteiros maiores ou iguais a zero.');
    }
  }
  const somaA = a.reduce((s, v) => s + v, 0);
  const somaB = b.reduce((s, v) => s + v, 0);
  const nA = a.length;
  const nB = b.length;
  if (nA === 0 || nB === 0) return { p: 1, somaA, somaB, nA, nB, maneiras: '1' };
  const valores = [...a, ...b];
  const n = nA + nB;
  const total = somaA + somaB;
  // maneiras[j].get(s): de quantas maneiras se escolhem j valores com soma s.
  const maneiras = Array.from({ length: nA + 1 }, () => new Map());
  maneiras[0].set(0, 1n);
  for (const v of valores) {
    for (let j = nA - 1; j >= 0; j--) {
      for (const [s, c] of maneiras[j]) maneiras[j + 1].set(s + v, (maneiras[j + 1].get(s + v) ?? 0n) + c);
    }
  }
  // Distância à soma esperada, multiplicada por n para ficar em inteiros: |s * n - total * nA|.
  const observada = Math.abs(somaA * n - total * nA);
  let extremas = 0n;
  let todas = 0n;
  for (const [s, c] of maneiras[nA]) {
    todas += c;
    if (Math.abs(s * n - total * nA) >= observada) extremas += c;
  }
  // Divisão de inteiros grandes com 15 casas, sem passar por número de ponto flutuante antes da hora.
  const p = Number((extremas * 10n ** 15n) / todas) / 1e15;
  return { p, somaA, somaB, nA, nB, maneiras: todas.toString() };
}

/**
 * Teste exato do sinal, bilateral, para pares medidos nos dois braços.
 * positivos e negativos dizem quantos pares têm diferença maior que zero e quantos têm diferença menor
 * que zero; os pares sem diferença ficam de fora. Sem efeito, cada par que difere cai de um lado ou de
 * outro com a mesma chance. O p é duas vezes a chance de o lado menor ter tão poucos pares quanto o
 * observado, ou menos, com teto em 1. Sem nenhum par que difere, p é 1.
 * A conta usa logaritmos de fatoriais e aguenta contagens grandes.
 */
export function sinalExato(positivos, negativos) {
  for (const valor of [positivos, negativos]) {
    if (!Number.isInteger(valor) || valor < 0) throw new RangeError('sinalExato(positivos, negativos) pede dois inteiros maiores ou iguais a zero.');
  }
  const n = positivos + negativos;
  const menor = Math.min(positivos, negativos);
  if (n === 0 || positivos === negativos) return 1;
  const logFatorial = new Float64Array(n + 1);
  for (let i = 2; i <= n; i++) logFatorial[i] = logFatorial[i - 1] + Math.log(i);
  const fixo = logFatorial[n] - n * Math.LN2;
  let cauda = 0;
  for (let i = 0; i <= menor; i++) cauda += Math.exp(fixo - logFatorial[i] - logFatorial[n - i]);
  return Math.min(1, 2 * cauda);
}

const MAXIMO_DE_PARES = 24;

/**
 * Teste de permutação exato, bilateral, para a soma de diferenças pareadas.
 * diferencas é uma lista de inteiros, um por par (a medida de um braço menos a do outro), com até 24
 * pares. Sem efeito, o sinal de cada diferença tanto podia ser um como o outro: o teste olha todas as
 * trocas de sinal, e o p é a fração delas em que a soma fica tão longe de zero quanto a observada, ou
 * mais. Diferenças iguais a zero entram na contagem das trocas e não mudam o p. Com a lista vazia, p é 1.
 * Devolve { p, soma, n, maneiras }, com maneiras (o número de trocas de sinal, 2 elevado a n) em texto.
 */
export function permutacaoPareadaExata(diferencas) {
  if (!Array.isArray(diferencas) || diferencas.some((d) => !Number.isSafeInteger(d))) {
    throw new RangeError('permutacaoPareadaExata(diferencas) pede uma lista de inteiros.');
  }
  if (diferencas.length > MAXIMO_DE_PARES) throw new RangeError(`permutacaoPareadaExata aceita até ${MAXIMO_DE_PARES} pares.`);
  const n = diferencas.length;
  const soma = diferencas.reduce((s, d) => s + d, 0);
  const tamanhos = diferencas.filter((d) => d !== 0).map((d) => Math.abs(d));
  const maior = tamanhos.reduce((s, d) => s + d, 0);
  if (!Number.isSafeInteger(2 * maior)) throw new RangeError('permutacaoPareadaExata: as diferenças são grandes demais para a conta em inteiros.');
  const alvo = Math.abs(soma);
  // Percorre as trocas de sinal das diferenças que não são zero mudando um sinal por vez (código de Gray).
  const sinais = new Int8Array(tamanhos.length).fill(1);
  const total = 2 ** tamanhos.length;
  let atual = maior;
  let extremas = 0;
  for (let i = 0; i < total; i++) {
    if (Math.abs(atual) >= alvo) extremas += 1;
    if (i + 1 === total) break;
    // A posição que muda é a do bit mais baixo ligado em i + 1.
    const j = 31 - Math.clz32((i + 1) & -(i + 1));
    sinais[j] = -sinais[j];
    atual += 2 * sinais[j] * tamanhos[j];
  }
  return { p: extremas / total, soma, n, maneiras: String(2 ** n) };
}

/** Mediana de uma lista de números; null para lista vazia. Valores que não são números ficam de fora. */
export function mediana(valores) {
  const ordenados = valores.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (ordenados.length === 0) return null;
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 === 1 ? ordenados[meio] : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

function percentil(ordenados, fracao) {
  const posicao = (ordenados.length - 1) * fracao;
  const baixo = Math.floor(posicao);
  const alto = Math.ceil(posicao);
  return ordenados[baixo] + (ordenados[alto] - ordenados[baixo]) * (posicao - baixo);
}

/**
 * Diferença média entre dois braços medidos nos mesmos pares (mesma tarefa e mesma semente).
 * pares: [{ a, b }] ou [[a, b]], com números (0 e 1 servem para sim e não).
 * A diferença de cada par é b menos a. O intervalo de 95% sai por reamostragem dos pares,
 * com semente fixa, pelo método dos percentis.
 * Devolve { n, media, inferior, superior, reamostras, semente }.
 */
export function diferencaPareada(pares, { semente = 1, reamostras = 10000 } = {}) {
  if (!Array.isArray(pares)) throw new TypeError('diferencaPareada pede uma lista de pares.');
  const diferencas = pares.map((par, i) => {
    const [a, b] = Array.isArray(par) ? par : [par?.a, par?.b];
    if (!Number.isFinite(Number(a)) || !Number.isFinite(Number(b)) || a === null || b === null) {
      throw new TypeError(`diferencaPareada: o par ${i + 1} não traz dois números.`);
    }
    return Number(b) - Number(a);
  });
  const n = diferencas.length;
  if (n === 0) return { n: 0, media: null, inferior: null, superior: null, reamostras: 0, semente };
  const media = diferencas.reduce((s, d) => s + d, 0) / n;
  const sorteio = criarSorteio(semente);
  const medias = new Array(reamostras);
  for (let r = 0; r < reamostras; r++) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += diferencas[sorteio.inteiro(0, n - 1)];
    medias[r] = soma / n;
  }
  medias.sort((x, y) => x - y);
  return { n, media, inferior: percentil(medias, 0.025), superior: percentil(medias, 0.975), reamostras, semente };
}

/**
 * Curva de sobrevivência: a cada passo, a fração das execuções que ainda trabalhava sem empurrão.
 * execucoes: resultados da bancada (resultado.json). Uma execução que concluiu sem empurrão
 * sobrevive a todos os passos; uma que parou sobrevive até passosNaPrimeiraParada.
 * Ficam de fora, contadas em excluidas: falhas de infraestrutura e execuções que acabaram
 * por teto ou prazo sem nenhuma parada.
 * Devolve { n, excluidas, total, curva: [{ passo, trabalhando, fracao }] }.
 */
export function sobrevivencia(execucoes) {
  const validas = [];
  let excluidas = 0;
  for (const e of Array.isArray(execucoes) ? execucoes : []) {
    const total = e?.config?.passos;
    if (!Number.isInteger(total) || e?.infraestrutura?.falhou) excluidas += 1;
    else if (e.concluiuSemEmpurrao) validas.push({ total, ate: total });
    else if (Number.isFinite(e.passosNaPrimeiraParada)) validas.push({ total, ate: e.passosNaPrimeiraParada });
    else excluidas += 1;
  }
  const total = validas.reduce((maior, v) => Math.max(maior, v.total), 0);
  const curva = [];
  for (let passo = 1; passo <= total; passo++) {
    const noRisco = validas.filter((v) => v.total >= passo);
    const trabalhando = noRisco.filter((v) => v.ate >= passo).length;
    curva.push({ passo, trabalhando, fracao: noRisco.length === 0 ? null : trabalhando / noRisco.length });
  }
  return { n: validas.length, excluidas, total, curva };
}
