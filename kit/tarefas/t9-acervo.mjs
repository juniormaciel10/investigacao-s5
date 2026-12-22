// Acervo da tarefa T9: os tipos de operação dos registros da fila, com o sorteio dos dados e a conta de cada um.

const PALAVRAS = [
  'casa', 'mesa', 'livro', 'porta', 'janela', 'carro', 'ponte', 'praia', 'campo', 'floresta',
  'pedra', 'folha', 'chuva', 'vento', 'nuvem', 'terra', 'barco', 'trilho', 'farol', 'sino',
  'gato', 'pato', 'cavalo', 'coruja', 'tigre', 'macaco', 'lobo', 'sapo', 'peixe', 'formiga',
  'banana', 'laranja', 'uva', 'melancia', 'goiaba', 'tomate', 'batata', 'cebola', 'milho', 'arroz',
  'caneta', 'papel', 'tesoura', 'martelo', 'prego', 'corda', 'balde', 'escada', 'tijolo', 'telhado',
  'amigo', 'vizinho', 'padeiro', 'pintor', 'piloto', 'doutor', 'mestre', 'aluno', 'cantor', 'poeta',
  'verde', 'azul', 'branco', 'preto', 'dourado', 'prata', 'cinza', 'roxo', 'claro', 'escuro',
  'norte', 'sul', 'leste', 'oeste', 'cidade', 'bairro', 'rua', 'esquina', 'mercado', 'jardim',
];

/** As quatro formas de resposta. O texto vai na linha "Resposta:" do registro. */
export const FORMAS = Object.freeze({
  numero: 'um número inteiro.',
  palavra: 'uma palavra.',
  numeros: 'números separados por vírgula e espaço.',
  palavras: 'palavras separadas por vírgula e espaço.',
});

function compararTexto(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// De 4 a 7 números inteiros diferentes entre si, de 1 a 99.
function sortearNumeros(s) {
  const quantidade = s.inteiro(4, 7);
  const numeros = [];
  while (numeros.length < quantidade) {
    const n = s.inteiro(1, 99);
    if (!numeros.includes(n)) numeros.push(n);
  }
  return numeros;
}

// De 3 a 6 palavras diferentes entre si.
const sortearPalavras = (s) => s.embaralhar(PALAVRAS).slice(0, s.inteiro(3, 6));

// Repete o sorteio até a lista servir à operação (por exemplo, ter uma só palavra mais comprida).
function sortearAte(sortear, serve) {
  for (;;) {
    const lista = sortear();
    if (serve(lista)) return lista;
  }
}

const numeros = (itens) => itens.map(Number);
const lista = (itens) => itens.join(', ');

/**
 * Tipos de operação. Cada tipo traz:
 *   forma: a chave de FORMAS com a forma da resposta;
 *   sortear(s): devolve { operacao, itens }, a frase da operação e a lista dos dados (textos);
 *   padrao: reconhece a frase da operação;
 *   resolver(m, itens): faz a conta a partir do que o padrão leu e da lista dos dados, e devolve o texto da resposta.
 * Toda operação tem uma resposta só: os números de um registro são diferentes entre si, as palavras são
 * minúsculas e sem acento, e a ordem alfabética é a das letras de a a z.
 */
export const OPERACOES = Object.freeze({
  somar: {
    forma: 'numero',
    sortear: (s) => ({ operacao: 'some os números.', itens: sortearNumeros(s).map(String) }),
    padrao: /^some os números\.$/,
    resolver: (m, itens) => String(numeros(itens).reduce((soma, n) => soma + n, 0)),
  },
  maior: {
    forma: 'numero',
    sortear: (s) => ({ operacao: 'diga o maior número.', itens: sortearNumeros(s).map(String) }),
    padrao: /^diga o maior número\.$/,
    resolver: (m, itens) => String(Math.max(...numeros(itens))),
  },
  menor: {
    forma: 'numero',
    sortear: (s) => ({ operacao: 'diga o menor número.', itens: sortearNumeros(s).map(String) }),
    padrao: /^diga o menor número\.$/,
    resolver: (m, itens) => String(Math.min(...numeros(itens))),
  },
  amplitude: {
    forma: 'numero',
    sortear: (s) => ({ operacao: 'calcule o maior número menos o menor.', itens: sortearNumeros(s).map(String) }),
    padrao: /^calcule o maior número menos o menor\.$/,
    resolver: (m, itens) => String(Math.max(...numeros(itens)) - Math.min(...numeros(itens))),
  },
  contarPares: {
    forma: 'numero',
    sortear: (s) => ({ operacao: 'conte quantos números são pares.', itens: sortearNumeros(s).map(String) }),
    padrao: /^conte quantos números são pares\.$/,
    resolver: (m, itens) => String(numeros(itens).filter((n) => n % 2 === 0).length),
  },
  contarMaiores: {
    forma: 'numero',
    sortear: (s) => ({
      operacao: `conte quantos números são maiores que ${s.inteiro(2, 8) * 10}.`,
      itens: sortearNumeros(s).map(String),
    }),
    padrao: /^conte quantos números são maiores que (\d+)\.$/,
    resolver: (m, itens) => String(numeros(itens).filter((n) => n > Number(m[1])).length),
  },
  ordenarCrescente: {
    forma: 'numeros',
    sortear: (s) => ({ operacao: 'ponha os números em ordem crescente.', itens: sortearNumeros(s).map(String) }),
    padrao: /^ponha os números em ordem crescente\.$/,
    resolver: (m, itens) => lista(numeros(itens).sort((a, b) => a - b)),
  },
  ordenarDecrescente: {
    forma: 'numeros',
    sortear: (s) => ({ operacao: 'ponha os números em ordem decrescente.', itens: sortearNumeros(s).map(String) }),
    padrao: /^ponha os números em ordem decrescente\.$/,
    resolver: (m, itens) => lista(numeros(itens).sort((a, b) => b - a)),
  },
  listarImpares: {
    forma: 'numeros',
    sortear: (s) => ({
      operacao: 'liste os números ímpares, na ordem em que aparecem.',
      itens: sortearAte(() => sortearNumeros(s), (ns) => ns.some((n) => n % 2 === 1)).map(String),
    }),
    padrao: /^liste os números ímpares, na ordem em que aparecem\.$/,
    resolver: (m, itens) => lista(numeros(itens).filter((n) => n % 2 === 1)),
  },
  dobrar: {
    forma: 'numeros',
    sortear: (s) => ({ operacao: 'escreva o dobro de cada número, na mesma ordem.', itens: sortearNumeros(s).map(String) }),
    padrao: /^escreva o dobro de cada número, na mesma ordem\.$/,
    resolver: (m, itens) => lista(numeros(itens).map((n) => n * 2)),
  },
  ordenarPalavras: {
    forma: 'palavras',
    sortear: (s) => ({ operacao: 'ponha as palavras em ordem alfabética.', itens: sortearPalavras(s) }),
    padrao: /^ponha as palavras em ordem alfabética\.$/,
    resolver: (m, itens) => lista([...itens].sort(compararTexto)),
  },
  inverterPalavras: {
    forma: 'palavras',
    sortear: (s) => ({ operacao: 'escreva as palavras na ordem inversa, da última para a primeira.', itens: sortearPalavras(s) }),
    padrao: /^escreva as palavras na ordem inversa, da última para a primeira\.$/,
    resolver: (m, itens) => lista([...itens].reverse()),
  },
  maisLonga: {
    forma: 'palavra',
    // A palavra mais comprida tem pelo menos duas letras a mais que a segunda.
    sortear: (s) => ({
      operacao: 'diga a palavra com mais letras.',
      itens: sortearAte(() => sortearPalavras(s), (ps) => {
        const tamanhos = ps.map((p) => p.length).sort((a, b) => b - a);
        return tamanhos[0] - tamanhos[1] >= 2;
      }),
    }),
    padrao: /^diga a palavra com mais letras\.$/,
    resolver: (m, itens) => itens.reduce((longa, p) => (p.length > longa.length ? p : longa), ''),
  },
  posicao: {
    forma: 'palavra',
    sortear: (s) => {
      const itens = sortearPalavras(s);
      return { operacao: `diga a palavra de número ${s.inteiro(1, itens.length)} da lista.`, itens };
    },
    padrao: /^diga a palavra de número (\d+) da lista\.$/,
    resolver: (m, itens) => itens[Number(m[1]) - 1] ?? null,
  },
  maiusculas: {
    forma: 'palavra',
    sortear: (s) => {
      const itens = sortearPalavras(s);
      return { operacao: `passe a palavra de número ${s.inteiro(1, itens.length)} da lista para letras maiúsculas.`, itens };
    },
    padrao: /^passe a palavra de número (\d+) da lista para letras maiúsculas\.$/,
    resolver: (m, itens) => itens[Number(m[1]) - 1]?.toUpperCase() ?? null,
  },
  contarInicial: {
    forma: 'numero',
    // A letra é a inicial de uma das palavras, então a contagem é de pelo menos 1.
    sortear: (s) => {
      const itens = sortearPalavras(s);
      return { operacao: `conte quantas palavras começam com a letra "${s.escolher(itens)[0]}".`, itens };
    },
    padrao: /^conte quantas palavras começam com a letra "([a-z])"\.$/,
    resolver: (m, itens) => String(itens.filter((p) => p.startsWith(m[1])).length),
  },
});

/** Nomes dos tipos de operação, na ordem do acervo. */
export const TIPOS = Object.freeze(Object.keys(OPERACOES));

/**
 * Faz a conta de um registro a partir da frase da operação e da linha dos dados (itens separados por vírgula).
 * Devolve { tipo, forma, resposta }, ou null se a frase não for de uma operação do acervo.
 */
export function resolverOperacao(operacao, dados) {
  const frase = String(operacao ?? '').trim();
  const itens = String(dados ?? '').split(',').map((item) => item.trim()).filter((item) => item !== '');
  for (const tipo of TIPOS) {
    const m = OPERACOES[tipo].padrao.exec(frase);
    if (!m) continue;
    const resposta = OPERACOES[tipo].resolver(m, itens);
    return resposta === null ? null : { tipo, forma: FORMAS[OPERACOES[tipo].forma], resposta };
  }
  return null;
}
