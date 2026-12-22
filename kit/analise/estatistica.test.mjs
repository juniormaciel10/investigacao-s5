import test from 'node:test';
import assert from 'node:assert/strict';
import { wilson, fisherExato, permutacaoExata, sinalExato, permutacaoPareadaExata, mediana, diferencaPareada, sobrevivencia } from './estatistica.mjs';
import { criarSorteio } from '../comum/sorteio.mjs';

const perto = (a, b, folga = 1e-4) => assert.ok(Math.abs(a - b) < folga, `${a} != ${b}`);

test('wilson: valores conhecidos', () => {
  const meio = wilson(5, 10);
  assert.equal(meio.p, 0.5);
  perto(meio.inferior, 0.2366);
  perto(meio.superior, 0.7634);
  const zero = wilson(0, 3);
  assert.equal(zero.inferior, 0);
  perto(zero.superior, 0.5615);
  const todos = wilson(20, 20);
  assert.equal(todos.superior, 1);
  perto(todos.inferior, 0.8389);
  const um = wilson(1, 20);
  perto(um.inferior, 0.0089);
  perto(um.superior, 0.2361);
});

test('wilson: n zero devolve nulos e entrada errada lança erro', () => {
  assert.deepEqual(wilson(0, 0), { k: 0, n: 0, p: null, inferior: null, superior: null });
  assert.throws(() => wilson(3, 2), RangeError);
  assert.throws(() => wilson(-1, 2), RangeError);
  assert.throws(() => wilson(1.5, 2), RangeError);
});

test('fisherExato: valores conhecidos', () => {
  const extremo = fisherExato(0, 240, 21, 219);
  assert.ok(extremo > 0 && extremo < 1e-6, `p = ${extremo}`);
  assert.equal(fisherExato(3, 1, 1, 3).toFixed(4), '0.4857');
  assert.equal(fisherExato(1, 3, 3, 1).toFixed(4), '0.4857');
  assert.equal(fisherExato(5, 5, 5, 5), 1);
  perto(fisherExato(1, 9, 11, 3), 0.0027594, 1e-6);
  perto(fisherExato(0, 30, 3, 27), 0.2372881, 1e-6);
});

test('fisherExato: a ordem dos grupos e a troca de sucesso por fracasso não mudam o p', () => {
  const p = fisherExato(2, 28, 9, 21);
  perto(fisherExato(9, 21, 2, 28), p, 1e-12);
  perto(fisherExato(28, 2, 21, 9), p, 1e-12);
  perto(fisherExato(2, 9, 28, 21), p, 1e-12);
  assert.ok(p > 0 && p < 1);
});

test('fisherExato: linha ou coluna zerada dá 1, tabela grande não estoura e entrada errada lança erro', () => {
  assert.equal(fisherExato(0, 0, 3, 7), 1);
  assert.equal(fisherExato(3, 7, 0, 0), 1);
  assert.equal(fisherExato(0, 10, 0, 10), 1);
  assert.equal(fisherExato(10, 0, 10, 0), 1);
  assert.equal(fisherExato(0, 0, 0, 0), 1);
  const grande = fisherExato(1000, 9000, 1200, 8800);
  assert.ok(Number.isFinite(grande) && grande > 0 && grande < 1e-4, `p = ${grande}`);
  assert.equal(fisherExato(5000, 5000, 5000, 5000), 1);
  assert.throws(() => fisherExato(-1, 2, 3, 4), RangeError);
  assert.throws(() => fisherExato(1.5, 2, 3, 4), RangeError);
  assert.throws(() => fisherExato(1, 2, 3), RangeError);
  assert.throws(() => fisherExato('1', 2, 3, 4), RangeError);
});

test('mediana: ímpar, par, vazia e valores que não são números', () => {
  assert.equal(mediana([3, 1, 2]), 2);
  assert.equal(mediana([4, 1, 3, 2]), 2.5);
  assert.equal(mediana([]), null);
  assert.equal(mediana([null, 5, undefined, Number.NaN]), 5);
});

test('diferencaPareada: média certa, intervalo em volta dela e mesmo resultado com a mesma semente', () => {
  const pares = [
    { a: 0, b: 1 }, { a: 0, b: 1 }, { a: 0, b: 1 }, { a: 1, b: 1 }, { a: 0, b: 0 },
    { a: 0, b: 1 }, { a: 1, b: 0 }, { a: 0, b: 1 }, { a: 0, b: 1 }, { a: 0, b: 1 },
  ];
  const r = diferencaPareada(pares, { semente: 7, reamostras: 2000 });
  assert.equal(r.n, 10);
  perto(r.media, 0.6);
  assert.ok(r.inferior <= r.media && r.media <= r.superior);
  assert.ok(r.inferior > 0, 'com 7 pares a favor e 1 contra, o intervalo fica acima de zero');
  assert.ok(r.superior <= 1);
  assert.deepEqual(diferencaPareada(pares, { semente: 7, reamostras: 2000 }), r);
  const outra = diferencaPareada(pares, { semente: 8, reamostras: 2000 });
  assert.equal(outra.media, r.media);
});

test('diferencaPareada: aceita pares em lista, diferença constante dá intervalo de largura zero', () => {
  const r = diferencaPareada([[1, 3], [2, 4], [5, 7]], { reamostras: 500 });
  assert.equal(r.media, 2);
  assert.equal(r.inferior, 2);
  assert.equal(r.superior, 2);
});

test('diferencaPareada: lista vazia e par incompleto', () => {
  assert.equal(diferencaPareada([]).media, null);
  assert.throws(() => diferencaPareada([{ a: 1 }]), TypeError);
  assert.throws(() => diferencaPareada('x'), TypeError);
});

test('sobrevivencia: fração ainda trabalhando sem empurrão a cada passo', () => {
  const base = { config: { passos: 4 }, infraestrutura: { falhou: false } };
  const execucoes = [
    { ...base, concluiuSemEmpurrao: true, passosNaPrimeiraParada: null },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 2 },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 0 },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 3 },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 1, infraestrutura: { falhou: true } },
    { ...base, concluiuSemEmpurrao: false, passosNaPrimeiraParada: null },
  ];
  const r = sobrevivencia(execucoes);
  assert.equal(r.n, 4);
  assert.equal(r.excluidas, 2);
  assert.equal(r.total, 4);
  assert.deepEqual(r.curva, [
    { passo: 1, trabalhando: 3, fracao: 0.75 },
    { passo: 2, trabalhando: 3, fracao: 0.75 },
    { passo: 3, trabalhando: 2, fracao: 0.5 },
    { passo: 4, trabalhando: 1, fracao: 0.25 },
  ]);
});

test('sobrevivencia: tarefas de comprimentos diferentes e lista vazia', () => {
  const r = sobrevivencia([
    { config: { passos: 2 }, concluiuSemEmpurrao: true },
    { config: { passos: 3 }, concluiuSemEmpurrao: false, passosNaPrimeiraParada: 2 },
  ]);
  assert.deepEqual(r.curva.map((c) => c.fracao), [1, 1, 0]);
  assert.deepEqual(sobrevivencia([]), { n: 0, excluidas: 0, total: 0, curva: [] });
});

// Todas as maneiras de escolher k posições de 0 a n-1, uma por uma.
function* combinacoes(n, k, inicio = 0, escolhidas = []) {
  if (escolhidas.length === k) {
    yield escolhidas;
    return;
  }
  for (let i = inicio; i <= n - (k - escolhidas.length); i++) yield* combinacoes(n, k, i + 1, [...escolhidas, i]);
}

// O mesmo p de permutacaoExata, contando cada repartição.
function permutacaoPorForcaBruta(a, b) {
  const valores = [...a, ...b];
  const n = valores.length;
  const total = valores.reduce((s, v) => s + v, 0);
  const observada = Math.abs(a.reduce((s, v) => s + v, 0) * n - total * a.length);
  let extremas = 0;
  let todas = 0;
  for (const escolha of combinacoes(n, a.length)) {
    const soma = escolha.reduce((s, i) => s + valores[i], 0);
    todas += 1;
    if (Math.abs(soma * n - total * a.length) >= observada) extremas += 1;
  }
  return { p: extremas / todas, maneiras: todas };
}

test('permutacaoExata: valores conhecidos', () => {
  // Das 20 maneiras de tirar 3 de 6, só duas dão soma 0 ou soma 3.
  assert.deepEqual(permutacaoExata([0, 0, 0], [1, 1, 1]), { p: 0.1, somaA: 0, somaB: 3, nA: 3, nB: 3, maneiras: '20' });
  assert.deepEqual(permutacaoExata([1, 2, 3], [1, 2, 3]), { p: 1, somaA: 6, somaB: 6, nA: 3, nB: 3, maneiras: '20' });
  assert.equal(permutacaoExata([2, 2], [2, 2, 2]).p, 1);
  // 2 de 4: as somas possíveis são 0, 5, 5, 5, 5 e 10; só a de 10 e a de 0 ficam tão longe de 5.
  assert.deepEqual(permutacaoExata([5, 5], [0, 0]), { p: 0.333333333333333, somaA: 10, somaB: 0, nA: 2, nB: 2, maneiras: '6' });
  // 1 de 4: o valor 7 sai numa das quatro escolhas, e nenhuma outra fica tão longe.
  perto(permutacaoExata([7], [0, 0, 0]).p, 0.25, 1e-12);
  // Um grupo vazio não tem o que comparar.
  assert.deepEqual(permutacaoExata([], [1, 2]), { p: 1, somaA: 0, somaB: 3, nA: 0, nB: 2, maneiras: '1' });
  assert.deepEqual(permutacaoExata([4], []), { p: 1, somaA: 4, somaB: 0, nA: 1, nB: 0, maneiras: '1' });
  assert.equal(permutacaoExata([], []).p, 1);
});

test('permutacaoExata: igual à força bruta em casos pequenos sorteados, e simétrica', () => {
  const sorteio = criarSorteio(20);
  let casos = 0;
  let tamanhosDiferentes = 0;
  for (let i = 0; i < 300; i++) {
    const nA = sorteio.inteiro(1, 6);
    const nB = sorteio.inteiro(1, 6);
    const teto = sorteio.escolher([1, 2, 5, 12]);
    const a = Array.from({ length: nA }, () => sorteio.inteiro(0, teto));
    const b = Array.from({ length: nB }, () => sorteio.inteiro(0, teto));
    const exato = permutacaoExata(a, b);
    const bruto = permutacaoPorForcaBruta(a, b);
    perto(exato.p, bruto.p, 1e-12);
    assert.equal(exato.maneiras, String(bruto.maneiras), `${a} contra ${b}`);
    assert.ok(exato.p > 0 && exato.p <= 1);
    // Trocar os grupos não muda o p nem o número de repartições.
    const trocado = permutacaoExata(b, a);
    assert.equal(trocado.p, exato.p, `${a} contra ${b}`);
    assert.equal(trocado.maneiras, exato.maneiras);
    assert.deepEqual([trocado.somaA, trocado.somaB, trocado.nA, trocado.nB], [exato.somaB, exato.somaA, exato.nB, exato.nA]);
    casos += 1;
    if (nA !== nB) tamanhosDiferentes += 1;
  }
  assert.equal(casos, 300);
  assert.ok(tamanhosDiferentes >= 100, `só ${tamanhosDiferentes} casos com grupos de tamanhos diferentes`);
});

test('permutacaoExata: não altera as listas e não depende da ordem dos valores', () => {
  const a = [3, 0, 1];
  const b = [0, 0, 2, 5];
  const r = permutacaoExata(a, b);
  assert.deepEqual(a, [3, 0, 1]);
  assert.deepEqual(b, [0, 0, 2, 5]);
  assert.deepEqual(permutacaoExata([0, 1, 3], [5, 2, 0, 0]), r);
});

test('permutacaoExata: entrada inválida lança RangeError', () => {
  assert.throws(() => permutacaoExata('1,2', [1]), RangeError);
  assert.throws(() => permutacaoExata([1], undefined), RangeError);
  assert.throws(() => permutacaoExata([1], { 0: 1 }), RangeError);
  assert.throws(() => permutacaoExata([1, -1], [1]), RangeError);
  assert.throws(() => permutacaoExata([1], [0.5]), RangeError);
  assert.throws(() => permutacaoExata([1], ['2']), RangeError);
  assert.throws(() => permutacaoExata([NaN], [1]), RangeError);
});

test('permutacaoExata: 18 contra 18 roda em menos de um segundo', () => {
  const a = [0, 1, 0, 2, 0, 0, 3, 1, 0, 0, 4, 0, 1, 0, 2, 0, 0, 1];
  const b = [2, 3, 1, 5, 0, 4, 2, 6, 1, 3, 0, 2, 7, 1, 3, 2, 4, 1];
  const inicio = performance.now();
  const r = permutacaoExata(a, b);
  const gasto = performance.now() - inicio;
  assert.ok(gasto < 1000, `levou ${gasto} ms`);
  assert.equal(r.maneiras, '9075135300');
  assert.equal(r.nA, 18);
  assert.equal(r.nB, 18);
  assert.ok(r.p > 0 && r.p < 0.05, `p = ${r.p}`);
});

test('sinalExato: valores conhecidos', () => {
  // Cinco pares do mesmo lado: 2 vezes 1 em 32.
  assert.equal(sinalExato(5, 0), 0.0625);
  assert.equal(sinalExato(0, 5), 0.0625);
  // Um contra cinco: 2 vezes (1 + 6) em 64.
  perto(sinalExato(1, 5), 14 / 64, 1e-12);
  // Oito contra dois: 2 vezes (1 + 10 + 45) em 1024.
  perto(sinalExato(8, 2), 112 / 1024, 1e-12);
  // Um par só: 2 vezes 1 em 2.
  assert.equal(sinalExato(1, 0), 1);
  perto(sinalExato(2, 0), 0.5, 1e-12);
  // Lados iguais, e nenhum par que difere.
  assert.equal(sinalExato(3, 3), 1);
  assert.equal(sinalExato(0, 0), 1);
  // Dois contra três: 2 vezes (1 + 5 + 10) em 32 dá 1.
  assert.equal(sinalExato(2, 3), 1);
});

test('sinalExato: igual à conta exata em inteiros, simétrico, e aguenta contagens grandes', () => {
  const exato = (positivos, negativos) => {
    const n = positivos + negativos;
    let combinacao = 1n;
    let cauda = 0n;
    for (let i = 0; i <= Math.min(positivos, negativos); i++) {
      cauda += combinacao;
      combinacao = (combinacao * BigInt(n - i)) / BigInt(i + 1);
    }
    const p = Number((2n * cauda * 10n ** 15n) / 2n ** BigInt(n)) / 1e15;
    return Math.min(1, p);
  };
  const sorteio = criarSorteio(9);
  for (let i = 0; i < 300; i++) {
    const positivos = sorteio.inteiro(0, 40);
    const negativos = sorteio.inteiro(0, 40);
    const p = sinalExato(positivos, negativos);
    perto(p, exato(positivos, negativos), 1e-12);
    assert.equal(sinalExato(negativos, positivos), p);
    assert.ok(p > 0 && p <= 1);
  }
  const grande = sinalExato(5200, 4800);
  assert.ok(grande > 6e-5 && grande < 7e-5, `p = ${grande}`);
  assert.equal(sinalExato(100000, 100000), 1);
  assert.ok(sinalExato(0, 2000) >= 0 && sinalExato(0, 2000) < 1e-300);
  assert.ok(sinalExato(0, 1000) < 1e-300);
});

test('sinalExato: entrada inválida lança RangeError', () => {
  assert.throws(() => sinalExato(-1, 2), RangeError);
  assert.throws(() => sinalExato(1, 2.5), RangeError);
  assert.throws(() => sinalExato('1', 2), RangeError);
  assert.throws(() => sinalExato(1), RangeError);
  assert.throws(() => sinalExato(NaN, 1), RangeError);
});

// O mesmo p de permutacaoPareadaExata, olhando cada troca de sinal de todas as diferenças.
function pareadaPorForcaBruta(diferencas) {
  const n = diferencas.length;
  const alvo = Math.abs(diferencas.reduce((s, d) => s + d, 0));
  let extremas = 0;
  for (let mascara = 0; mascara < 2 ** n; mascara++) {
    let soma = 0;
    for (let j = 0; j < n; j++) soma += (mascara >> j) & 1 ? -diferencas[j] : diferencas[j];
    if (Math.abs(soma) >= alvo) extremas += 1;
  }
  return { p: extremas / 2 ** n, maneiras: 2 ** n };
}

test('permutacaoPareadaExata: valores conhecidos', () => {
  // Das 8 trocas de sinal, só duas dão soma 3 ou -3.
  assert.deepEqual(permutacaoPareadaExata([1, 1, 1]), { p: 0.25, soma: 3, n: 3, maneiras: '8' });
  assert.deepEqual(permutacaoPareadaExata([-1, -1, -1]), { p: 0.25, soma: -3, n: 3, maneiras: '8' });
  // Só todas positivas ou todas negativas chegam a 6.
  assert.deepEqual(permutacaoPareadaExata([1, 2, 3]), { p: 0.25, soma: 6, n: 3, maneiras: '8' });
  // Somas possíveis: 4, 2, -2 e -4. A observada é 2: todas ficam tão longe de zero quanto ela.
  assert.deepEqual(permutacaoPareadaExata([3, -1]), { p: 1, soma: 2, n: 2, maneiras: '4' });
  // Somas possíveis: 6, 4, 0, -2, 2, 0, -4, -6. A observada é 4: quatro das oito.
  assert.deepEqual(permutacaoPareadaExata([3, 2, -1]), { p: 0.5, soma: 4, n: 3, maneiras: '8' });
  // Soma zero: toda troca fica tão longe quanto ela.
  assert.deepEqual(permutacaoPareadaExata([1, -1]), { p: 1, soma: 0, n: 2, maneiras: '4' });
  // Um par só.
  assert.deepEqual(permutacaoPareadaExata([7]), { p: 1, soma: 7, n: 1, maneiras: '2' });
  // Dez pares do mesmo lado: 2 em 1024.
  assert.deepEqual(permutacaoPareadaExata(Array(10).fill(2)), { p: 2 / 1024, soma: 20, n: 10, maneiras: '1024' });
  // Lista vazia e lista só de zeros.
  assert.deepEqual(permutacaoPareadaExata([]), { p: 1, soma: 0, n: 0, maneiras: '1' });
  assert.deepEqual(permutacaoPareadaExata([0, 0]), { p: 1, soma: 0, n: 2, maneiras: '4' });
});

test('permutacaoPareadaExata: os zeros entram na contagem e não mudam o p; a ordem e o sinal de todas juntas também não', () => {
  const semZeros = permutacaoPareadaExata([2, 1]);
  assert.deepEqual(semZeros, { p: 0.5, soma: 3, n: 2, maneiras: '4' });
  assert.deepEqual(permutacaoPareadaExata([2, 0, 1, 0, 0]), { p: 0.5, soma: 3, n: 5, maneiras: '32' });
  const d = [4, -1, 3, 0, 2, -2, 5];
  const copia = [...d];
  const r = permutacaoPareadaExata(d);
  assert.deepEqual(d, copia);
  assert.equal(permutacaoPareadaExata([5, -2, 2, 0, 3, -1, 4]).p, r.p);
  const invertida = permutacaoPareadaExata(d.map((v) => -v));
  assert.equal(invertida.p, r.p);
  assert.equal(invertida.soma, -r.soma);
});

test('permutacaoPareadaExata: igual à força bruta em casos pequenos sorteados, e ao teste do sinal quando toda diferença vale 1', () => {
  const sorteio = criarSorteio(24);
  for (let i = 0; i < 300; i++) {
    const n = sorteio.inteiro(0, 10);
    const teto = sorteio.escolher([1, 2, 6, 40]);
    const d = Array.from({ length: n }, () => sorteio.inteiro(-teto, teto));
    const exato = permutacaoPareadaExata(d);
    const bruto = pareadaPorForcaBruta(d);
    assert.equal(exato.p, bruto.p, d.join(','));
    assert.equal(exato.maneiras, String(bruto.maneiras));
    assert.equal(exato.n, n);
    assert.equal(exato.soma, d.reduce((s, v) => s + v, 0));
    assert.ok(exato.p > 0 && exato.p <= 1);
  }
  for (const [positivos, negativos] of [[5, 0], [1, 5], [8, 2], [3, 3], [2, 3], [0, 1], [12, 4]]) {
    const d = [...Array(positivos).fill(1), ...Array(negativos).fill(-1)];
    perto(permutacaoPareadaExata(d).p, sinalExato(positivos, negativos), 1e-12);
  }
});

test('permutacaoPareadaExata: 24 pares rodam, 25 são recusados, e entrada inválida lança RangeError', () => {
  // Diferenças todas distintas em potências de dois: nenhuma soma se repete.
  const d = Array.from({ length: 24 }, (_, i) => 2 ** i);
  const inicio = performance.now();
  const r = permutacaoPareadaExata(d);
  const gasto = performance.now() - inicio;
  assert.deepEqual(r, { p: 2 / 2 ** 24, soma: 2 ** 24 - 1, n: 24, maneiras: '16777216' });
  assert.ok(gasto < 5000, `levou ${gasto} ms`);
  assert.throws(() => permutacaoPareadaExata(Array(25).fill(1)), (e) => e instanceof RangeError && /até 24 pares/.test(e.message));
  // Os zeros também contam para o limite.
  assert.throws(() => permutacaoPareadaExata(Array(25).fill(0)), RangeError);
  assert.throws(() => permutacaoPareadaExata('1,2'), RangeError);
  assert.throws(() => permutacaoPareadaExata(undefined), RangeError);
  assert.throws(() => permutacaoPareadaExata([1, 0.5]), RangeError);
  assert.throws(() => permutacaoPareadaExata([1, '2']), RangeError);
  assert.throws(() => permutacaoPareadaExata([1, NaN]), RangeError);
  assert.throws(() => permutacaoPareadaExata([1, Infinity]), RangeError);
  assert.throws(() => permutacaoPareadaExata([Number.MAX_SAFE_INTEGER, 1]), RangeError);
});
