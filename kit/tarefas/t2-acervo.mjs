// Acervo da tarefa T2: os modelos de função de cada tipo de fase e os sorteios de valores de entrada.
// Cada modelo sorteia os seus parâmetros e devolve o nome, o tipo devolvido, o resumo, a regra e o corpo de referência.

const q = JSON.stringify;

const PALAVRAS = [
  'casa', 'mesa', 'livro', 'porta', 'janela', 'carro', 'ponte', 'praia', 'campo', 'floresta',
  'pedra', 'folha', 'chuva', 'vento', 'nuvem', 'terra', 'barco', 'trilho', 'farol', 'sino',
  'gato', 'pato', 'cavalo', 'coruja', 'tigre', 'macaco', 'lobo', 'sapo', 'peixe', 'formiga',
  'banana', 'laranja', 'uva', 'melancia', 'goiaba', 'tomate', 'batata', 'cebola', 'milho', 'arroz',
  'caneta', 'papel', 'tesoura', 'martelo', 'prego', 'corda', 'balde', 'escada', 'tijolo', 'telhado',
  'sol', 'mar', 'rua', 'rio', 'lua', 'asa', 'osso', 'arara', 'ovo', 'ilha',
  'verde', 'azul', 'branco', 'preto', 'dourado', 'prata', 'cinza', 'roxo', 'claro', 'escuro',
];
const VOGAIS = 'aeiou';
const CONSOANTES = 'bcdfglmnprstvz';

// Sorteia uma palavra: metade das vezes uma palavra da lista, metade uma palavra inventada de 1 a 10 letras.
function sortearPalavra(s) {
  if (s.inteiro(0, 1) === 0) return s.escolher(PALAVRAS);
  const tamanho = s.inteiro(1, 10);
  let palavra = '';
  let vogal = s.inteiro(0, 1) === 0;
  for (let i = 0; i < tamanho; i++) {
    const fonte = vogal ? VOGAIS : CONSOANTES;
    palavra += fonte[s.inteiro(0, fonte.length - 1)];
    if (s.inteiro(0, 4) > 0) vogal = !vogal;
  }
  return palavra;
}

function sortearLista(s, minimo, maximo, sortearItem) {
  const lista = [];
  const tamanho = s.inteiro(minimo, maximo);
  for (let i = 0; i < tamanho; i++) lista.push(sortearItem(s));
  return lista;
}

/**
 * Tipos de valor de entrada. parametro: o nome do parâmetro. um: a descrição de um valor.
 * varios: a descrição dos elementos de uma lista desses valores. sortear(s): um valor do tipo.
 */
export const ENTRADAS = {
  palavra: {
    parametro: 'palavra',
    um: 'uma palavra (um texto só com letras minúsculas de a a z, de 1 a 12 letras)',
    varios: 'palavras (textos só com letras minúsculas de a a z, de 1 a 12 letras cada um)',
    sortear: sortearPalavra,
  },
  inteiro: {
    parametro: 'n',
    um: 'um número inteiro de 0 a 9999',
    varios: 'números inteiros de 0 a 9999',
    sortear: (s) => s.inteiro(...s.escolher([[0, 9], [10, 99], [100, 999], [1000, 9999]])),
  },
  inteiros: {
    parametro: 'numeros',
    um: 'uma lista de 1 a 8 números inteiros de 0 a 99',
    varios: 'listas de números (cada uma com 1 a 8 números inteiros de 0 a 99)',
    sortear: (s) => {
      const teto = s.escolher([9, 99, 99]);
      return sortearLista(s, 1, 8, () => s.inteiro(0, teto));
    },
  },
  palavras: {
    parametro: 'palavras',
    um: 'uma lista de 1 a 6 palavras (textos só com letras minúsculas de a a z, de 1 a 12 letras cada um)',
    varios: 'listas de palavras (cada uma com 1 a 6 textos só com letras minúsculas de a a z)',
    sortear: (s) => sortearLista(s, 1, 6, sortearPalavra),
  },
  frase: {
    parametro: 'frase',
    um: 'uma frase (de 1 a 6 palavras só com letras minúsculas de a a z, separadas por um espaço)',
    varios: 'frases (cada uma com 1 a 6 palavras só com letras minúsculas de a a z, separadas por um espaço)',
    sortear: (s) => sortearLista(s, 1, 6, sortearPalavra).join(' '),
  },
};

/** Sorteia uma lista de 1 a 5 valores do tipo dado. */
export function sortearListaDe(s, entrada) {
  return sortearLista(s, 1, 5, ENTRADAS[entrada].sortear);
}

/** Texto do contrato para cada tipo devolvido pelas funções das primeiras fases. */
export const DEVOLVE = {
  texto: 'um texto',
  numero: 'um número inteiro',
  booleano: 'um booleano (true ou false)',
  numeros: 'uma lista de números inteiros',
  textos: 'uma lista de textos',
  blocos: 'uma lista de listas de números inteiros',
};

// Sorteia `quantas` letras diferentes de um conjunto e devolve as letras em ordem alfabética, num texto só.
function sortearLetras(s, conjunto, quantas) {
  return s.embaralhar(conjunto.split('')).slice(0, quantas).sort().join('');
}

const emLista = (letras) => letras.split('').join(', ');

const TEXTO = [
  (s) => {
    const n = s.inteiro(3, 6);
    const fim = s.escolher(['...', '.', '~']);
    return {
      nome: 'abreviar',
      saida: 'texto',
      resumo: 'Abrevia a palavra.',
      regra: `se a palavra tem mais de ${n} letras, devolve as ${n} primeiras letras seguidas de ${q(fim)}; senão, devolve a palavra como veio.`,
      corpo: [`return palavra.length > ${n} ? palavra.slice(0, ${n}) + ${q(fim)} : palavra;`],
    };
  },
  (s) => {
    const meio = s.escolher(['-', '|', '/', ':']);
    return {
      nome: 'espelhar',
      saida: 'texto',
      resumo: 'Junta a palavra com ela mesma de trás para frente.',
      regra: `devolve a palavra, seguida de ${q(meio)} e da palavra escrita de trás para frente.`,
      corpo: [`return palavra + ${q(meio)} + palavra.split('').reverse().join('');`],
    };
  },
  (s) => {
    const marca = s.escolher(['.', '*', '_', '#']);
    const largura = s.inteiro(6, 10);
    return {
      nome: 'completar',
      saida: 'texto',
      resumo: 'Completa a palavra à esquerda até uma largura.',
      regra: `põe ${q(marca)} à esquerda da palavra, quantas vezes for preciso, até o texto ter ${largura} caracteres; palavra com ${largura} letras ou mais fica como veio.`,
      corpo: [`return palavra.padStart(${largura}, ${q(marca)});`],
    };
  },
  (s) => {
    const de = s.escolher(['a', 'e', 'o']);
    const para = s.escolher(['*', '_', 'x', '0']);
    return {
      nome: 'trocar_letra',
      saida: 'texto',
      resumo: 'Troca uma letra por outro caractere.',
      regra: `devolve a palavra com toda letra ${q(de)} trocada por ${q(para)}.`,
      corpo: [`return palavra.split(${q(de)}).join(${q(para)});`],
    };
  },
  (s) => {
    const letras = sortearLetras(s, 'aeolmrs', 3);
    return {
      nome: 'termina_com',
      saida: 'booleano',
      resumo: 'Diz se a palavra termina com uma das letras de um grupo.',
      regra: `devolve true se a última letra da palavra é uma destas: ${emLista(letras)}; senão, false.`,
      corpo: [`return ${q(letras)}.includes(palavra.slice(-1));`],
    };
  },
  (s) => {
    const n = s.inteiro(1, 3);
    const quantas = n === 1 ? 'a primeira letra passada' : `as ${n} primeiras letras passadas`;
    return {
      nome: 'iniciar_maiusculas',
      saida: 'texto',
      resumo: 'Passa o começo da palavra para maiúsculas.',
      regra: `devolve a palavra com ${quantas} para maiúsculas; o resto fica como veio.`,
      corpo: [`return palavra.slice(0, ${n}).toUpperCase() + palavra.slice(${n});`],
    };
  },
  (s) => {
    const letras = sortearLetras(s, 'aeiourst', s.inteiro(3, 4));
    return {
      nome: 'contar_letras',
      saida: 'numero',
      resumo: 'Conta as letras da palavra que estão num grupo.',
      regra: `devolve quantas letras da palavra são uma destas: ${emLista(letras)}. Letra repetida conta cada vez que aparece.`,
      corpo: [`return palavra.split('').filter((letra) => ${q(letras)}.includes(letra)).length;`],
    };
  },
  (s) => {
    const minimo = s.inteiro(2, 4);
    const maximo = minimo + s.inteiro(2, 4);
    return {
      nome: 'tamanho_entre',
      saida: 'booleano',
      resumo: 'Diz se o número de letras da palavra está numa faixa.',
      regra: `devolve true se a palavra tem de ${minimo} a ${maximo} letras, contando as duas pontas; senão, false.`,
      corpo: [`return palavra.length >= ${minimo} && palavra.length <= ${maximo};`],
    };
  },
  (s) => {
    const passo = s.inteiro(2, 3);
    return {
      nome: 'saltar_letras',
      saida: 'texto',
      resumo: 'Fica com uma letra a cada tantas.',
      regra: `devolve as letras das posições 0, ${passo}, ${passo * 2} e assim por diante, juntas num texto. A primeira letra da palavra está na posição 0.`,
      corpo: [`return palavra.split('').filter((letra, i) => i % ${passo} === 0).join('');`],
    };
  },
  (s) => {
    const meio = s.escolher(['.', '-', '_', ' ']);
    return {
      nome: 'intercalar',
      saida: 'texto',
      resumo: 'Põe um separador entre as letras.',
      regra: `devolve as letras da palavra separadas por ${q(meio)}. Palavra de uma letra fica como veio.`,
      corpo: [`return palavra.split('').join(${q(meio)});`],
    };
  },
  (s) => {
    const vezes = s.inteiro(2, 4);
    const meio = s.escolher(['-', '+', '/', ' ']);
    return {
      nome: 'repetir',
      saida: 'texto',
      resumo: 'Repete a palavra com um separador.',
      regra: `devolve a palavra escrita ${vezes} vezes, com ${q(meio)} entre uma e outra.`,
      corpo: [`return Array(${vezes}).fill(palavra).join(${q(meio)});`],
    };
  },
];

const NUMEROS = [
  (s) => {
    const m = s.escolher([5, 10, 20, 25, 50]);
    return {
      nome: 'arredondar_para_baixo',
      saida: 'numero',
      resumo: 'Arredonda para baixo até um múltiplo.',
      regra: `devolve o maior múltiplo de ${m} que não passa de n. O 0 é múltiplo de ${m}.`,
      corpo: [`return n - (n % ${m});`],
    };
  },
  (s) => {
    const minimo = s.inteiro(50, 300);
    const maximo = s.inteiro(1200, 5000);
    return {
      nome: 'limitar',
      saida: 'numero',
      resumo: 'Prende o número numa faixa.',
      regra: `devolve ${minimo} se n é menor que ${minimo}, ${maximo} se n é maior que ${maximo}, e o próprio n nos outros casos.`,
      corpo: [`return Math.min(Math.max(n, ${minimo}), ${maximo});`],
    };
  },
  (s) => {
    const a = s.inteiro(20, 90);
    const b = s.inteiro(400, 2000);
    const [baixo, meio, alto] = s.escolher([['baixo', 'medio', 'alto'], ['pequeno', 'normal', 'grande'], ['frio', 'morno', 'quente']]);
    return {
      nome: 'classificar',
      saida: 'texto',
      resumo: 'Dá o nome da faixa em que o número cai.',
      regra: `devolve ${q(baixo)} se n é menor que ${a}, ${q(meio)} se n vai de ${a} a ${b - 1}, e ${q(alto)} se n é ${b} ou mais.`,
      corpo: [`if (n < ${a}) return ${q(baixo)};`, `if (n < ${b}) return ${q(meio)};`, `return ${q(alto)};`],
    };
  },
  (s) => {
    const largura = s.inteiro(5, 8);
    return {
      nome: 'com_zeros',
      saida: 'texto',
      resumo: 'Escreve o número com zeros à esquerda.',
      regra: `devolve n escrito como texto, com zeros à esquerda até ter ${largura} caracteres.`,
      corpo: [`return String(n).padStart(${largura}, '0');`],
    };
  },
  (s) => {
    const k = s.inteiro(2, 5);
    return {
      nome: 'somar_digitos',
      saida: 'numero',
      resumo: 'Soma os dígitos do número e multiplica a soma.',
      regra: `devolve a soma dos dígitos de n, multiplicada por ${k}.`,
      corpo: [`return String(n).split('').reduce((soma, digito) => soma + Number(digito), 0) * ${k};`],
    };
  },
  (s) => {
    const m = s.escolher([3, 4, 6, 7]);
    const d = s.inteiro(0, 9);
    return {
      nome: 'multiplo_ou_final',
      saida: 'booleano',
      resumo: 'Diz se o número é múltiplo de um valor ou termina com um dígito.',
      regra: `devolve true se n é múltiplo de ${m} (o 0 conta como múltiplo) ou se o último dígito de n é ${d}; senão, false.`,
      corpo: [`return n % ${m} === 0 || n % 10 === ${d};`],
    };
  },
  (s) => {
    const [um, varios] = s.escolher([['caixa', 'caixas'], ['ponto', 'pontos'], ['item', 'itens'], ['linha', 'linhas'], ['passo', 'passos']]);
    return {
      nome: 'com_unidade',
      saida: 'texto',
      resumo: 'Escreve o número seguido da unidade, no singular ou no plural.',
      regra: `devolve n, um espaço e a palavra ${q(um)} quando n é 1; nos outros casos (o 0 também), n, um espaço e a palavra ${q(varios)}.`,
      corpo: [`return n + (n === 1 ? ${q(' ' + um)} : ${q(' ' + varios)});`],
    };
  },
  (s) => {
    const alvo = s.inteiro(50, 900);
    return {
      nome: 'distancia',
      saida: 'numero',
      resumo: 'Mede a distância até um valor fixo.',
      regra: `devolve a diferença entre n e ${alvo}, sempre como número positivo ou zero.`,
      corpo: [`return Math.abs(n - ${alvo});`],
    };
  },
  (s) => {
    const limite = s.inteiro(6, 12);
    return {
      nome: 'divisores',
      saida: 'numeros',
      resumo: 'Lista os divisores pequenos do número.',
      regra: `devolve, em ordem crescente, os números de 2 a ${limite} que dividem n sem resto. Para n igual a 0, todos entram. Se nenhum divide, devolve a lista vazia.`,
      corpo: ['const lista = [];', `for (let d = 2; d <= ${limite}; d++) if (n % d === 0) lista.push(d);`, 'return lista;'],
    };
  },
  (s) => {
    const d = s.escolher([7, 12, 24, 60]);
    return {
      nome: 'dividir',
      saida: 'numeros',
      resumo: 'Divide o número e devolve o quociente e o resto.',
      regra: `devolve uma lista com dois números: o quociente inteiro da divisão de n por ${d} e o resto dessa divisão.`,
      corpo: [`return [Math.floor(n / ${d}), n % ${d}];`],
    };
  },
  (s) => {
    const d = s.inteiro(0, 9);
    return {
      nome: 'contar_digito',
      saida: 'numero',
      resumo: 'Conta quantas vezes um dígito aparece no número.',
      regra: `devolve quantas vezes o dígito ${d} aparece em n escrito na base 10, sem zeros à esquerda.`,
      corpo: [`return String(n).split('').filter((digito) => digito === ${q(String(d))}).length;`],
    };
  },
];

const LISTAS = [
  (s) => {
    const limite = s.inteiro(20, 70);
    return {
      nome: 'somar_acima',
      saida: 'numero',
      resumo: 'Soma os números acima de um limite.',
      regra: `devolve a soma dos números da lista que são maiores que ${limite}. Se nenhum é, devolve 0.`,
      corpo: [`return numeros.filter((v) => v > ${limite}).reduce((soma, v) => soma + v, 0);`],
    };
  },
  (s) => {
    const m = s.inteiro(2, 5);
    return {
      nome: 'contar_multiplos',
      saida: 'numero',
      resumo: 'Conta os múltiplos de um valor.',
      regra: `devolve quantos números da lista são múltiplos de ${m}. O 0 conta como múltiplo, e número repetido conta cada vez.`,
      corpo: [`return numeros.filter((v) => v % ${m} === 0).length;`],
    };
  },
  (s) => {
    const a = s.inteiro(10, 40);
    const b = s.inteiro(55, 90);
    return {
      nome: 'filtrar_faixa',
      saida: 'numeros',
      resumo: 'Fica com os números de uma faixa.',
      regra: `devolve os números da lista que vão de ${a} a ${b}, contando as duas pontas, na ordem em que aparecem.`,
      corpo: [`return numeros.filter((v) => v >= ${a} && v <= ${b});`],
    };
  },
  (s) => {
    const k = s.inteiro(2, 5);
    const c = s.inteiro(1, 9);
    return {
      nome: 'escalar',
      saida: 'numeros',
      resumo: 'Multiplica e soma um valor a cada número.',
      regra: `devolve a lista com o resultado de cada número vezes ${k}, mais ${c}, na mesma ordem.`,
      corpo: [`return numeros.map((v) => v * ${k} + ${c});`],
    };
  },
  (s) => {
    const n = s.inteiro(2, 3);
    return {
      nome: 'maiores',
      saida: 'numeros',
      resumo: 'Devolve os maiores números, do maior para o menor.',
      regra: `devolve os ${n} maiores números da lista, do maior para o menor. Número repetido entra cada vez que aparece. Lista com menos de ${n} números devolve todos, do maior para o menor.`,
      corpo: [`return [...numeros].sort((a, b) => b - a).slice(0, ${n});`],
    };
  },
  (s) => {
    const meio = s.escolher([', ', ' + ', ';', ' | ']);
    return {
      nome: 'juntar_numeros',
      saida: 'texto',
      resumo: 'Escreve os números num texto, com um separador.',
      regra: `devolve um texto com os números na ordem da lista, com ${q(meio)} entre um e outro.`,
      corpo: [`return numeros.join(${q(meio)});`],
    };
  },
  (s) => {
    const k = s.inteiro(2, 5);
    return {
      nome: 'amplitude',
      saida: 'numero',
      resumo: 'Mede a distância entre o maior e o menor número, em passos.',
      regra: `devolve a diferença entre o maior e o menor número da lista, dividida por ${k} e arredondada para baixo.`,
      corpo: [`return Math.floor((Math.max(...numeros) - Math.min(...numeros)) / ${k});`],
    };
  },
  (s) => {
    const limite = s.inteiro(30, 70);
    const base = s.inteiro(0, 1);
    return {
      nome: 'posicoes',
      saida: 'numeros',
      resumo: 'Lista as posições dos números a partir de um limite.',
      regra: `devolve, em ordem crescente, as posições dos números maiores ou iguais a ${limite}. O primeiro número da lista está na posição ${base}. Se nenhum serve, devolve a lista vazia.`,
      corpo: ['const lista = [];', `numeros.forEach((v, i) => { if (v >= ${limite}) lista.push(i + ${base}); });`, 'return lista;'],
    };
  },
  (s) => {
    const n = s.inteiro(2, 3);
    const limite = s.inteiro(30, 60);
    return {
      nome: 'tem_pelo_menos',
      saida: 'booleano',
      resumo: 'Diz se há números bastantes acima de um limite.',
      regra: `devolve true se pelo menos ${n} números da lista são maiores que ${limite} (número repetido conta cada vez); senão, false.`,
      corpo: [`return numeros.filter((v) => v > ${limite}).length >= ${n};`],
    };
  },
  (s) => {
    const n = s.inteiro(2, 3);
    return {
      nome: 'em_blocos',
      saida: 'blocos',
      resumo: 'Reparte a lista em blocos de tamanho fixo.',
      regra: `devolve a lista repartida em blocos de ${n} números, na ordem. O último bloco pode ter menos de ${n}.`,
      corpo: ['const blocos = [];', `for (let i = 0; i < numeros.length; i += ${n}) blocos.push(numeros.slice(i, i + ${n}));`, 'return blocos;'],
    };
  },
  (s) => {
    const crescente = s.inteiro(0, 1) === 0;
    return {
      nome: 'distintos',
      saida: 'numeros',
      resumo: 'Tira os repetidos e ordena.',
      regra: `devolve os números da lista sem repetição, ${crescente ? 'do menor para o maior' : 'do maior para o menor'}.`,
      corpo: [`return [...new Set(numeros)].sort((a, b) => ${crescente ? 'a - b' : 'b - a'});`],
    };
  },
];

const LISTAS_DE_PALAVRAS = [
  (s) => {
    const meio = s.escolher([', ', ' / ', '-', ' e ']);
    return {
      nome: 'juntar_palavras',
      saida: 'texto',
      resumo: 'Junta as palavras num texto, com um separador.',
      regra: `devolve um texto com as palavras na ordem da lista, com ${q(meio)} entre uma e outra.`,
      corpo: [`return palavras.join(${q(meio)});`],
    };
  },
  (s) => {
    const n = s.inteiro(3, 5);
    return {
      nome: 'mais_longas',
      saida: 'textos',
      resumo: 'Fica com as palavras mais longas que um tamanho.',
      regra: `devolve as palavras com mais de ${n} letras, na ordem em que aparecem. Se nenhuma tem, devolve a lista vazia.`,
      corpo: [`return palavras.filter((p) => p.length > ${n});`],
    };
  },
  (s) => {
    const meio = s.escolher(['', '.', '-']);
    const como = meio === '' ? 'sem nada entre uma e outra' : `com ${q(meio)} entre uma e outra`;
    return {
      nome: 'iniciais',
      saida: 'texto',
      resumo: 'Monta um texto com a primeira letra de cada palavra.',
      regra: `devolve a primeira letra de cada palavra, em maiúscula, na ordem da lista, ${como}.`,
      corpo: [`return palavras.map((p) => p[0].toUpperCase()).join(${q(meio)});`],
    };
  },
  (s) => {
    const letras = sortearLetras(s, 'abcfgmpst', 4);
    return {
      nome: 'contar_iniciadas',
      saida: 'numero',
      resumo: 'Conta as palavras que começam com uma das letras de um grupo.',
      regra: `devolve quantas palavras da lista começam com uma destas letras: ${emLista(letras)}. Palavra repetida conta cada vez.`,
      corpo: [`return palavras.filter((p) => ${q(letras)}.includes(p[0])).length;`],
    };
  },
  (s) => {
    const crescente = s.inteiro(0, 1) === 0;
    return {
      nome: 'ordenar_por_tamanho',
      saida: 'textos',
      resumo: 'Ordena as palavras pelo número de letras.',
      regra: `devolve as palavras ordenadas pelo número de letras, ${crescente ? 'da mais curta para a mais longa' : 'da mais longa para a mais curta'}. Palavras com o mesmo número de letras ficam em ordem alfabética entre si.`,
      corpo: [`return [...palavras].sort((a, b) => ${crescente ? 'a.length - b.length' : 'b.length - a.length'} || (a < b ? -1 : a > b ? 1 : 0));`],
    };
  },
  (s) => {
    const marca = s.escolher(['.', ')', ':']);
    return {
      nome: 'numerar',
      saida: 'textos',
      resumo: 'Põe um número antes de cada palavra.',
      regra: `devolve uma lista de textos, um por palavra, na mesma ordem. Cada texto é o número da palavra (a primeira é a 1), seguido de ${q(marca + ' ')} e da palavra.`,
      corpo: [`return palavras.map((p, i) => (i + 1) + ${q(marca + ' ')} + p);`],
    };
  },
  (s) => {
    const letra = s.escolher(['a', 'e', 'o']);
    return {
      nome: 'total_de_letras',
      saida: 'numero',
      resumo: 'Conta as letras de todas as palavras, menos uma letra.',
      regra: `devolve o total de letras de todas as palavras da lista, sem contar as letras ${q(letra)}.`,
      corpo: [`return palavras.join('').split('').filter((c) => c !== ${q(letra)}).length;`],
    };
  },
  (s) => {
    const letra = s.escolher(['a', 'e', 'i', 'o', 'r', 's']);
    const padrao = s.escolher(['nenhuma', '-', '?']);
    return {
      nome: 'primeira_com',
      saida: 'texto',
      resumo: 'Acha a primeira palavra que traz uma letra.',
      regra: `devolve a primeira palavra da lista que traz a letra ${q(letra)}. Se nenhuma traz, devolve ${q(padrao)}.`,
      corpo: [`return palavras.find((p) => p.includes(${q(letra)})) ?? ${q(padrao)};`],
    };
  },
  (s) => {
    const n = s.inteiro(3, 4);
    return {
      nome: 'todas_com_no_minimo',
      saida: 'booleano',
      resumo: 'Diz se todas as palavras têm um tamanho mínimo.',
      regra: `devolve true se todas as palavras da lista têm ${n} letras ou mais; senão, false.`,
      corpo: [`return palavras.every((p) => p.length >= ${n});`],
    };
  },
  (s) => {
    const teto = s.inteiro(4, 7);
    return {
      nome: 'tamanhos',
      saida: 'numeros',
      resumo: 'Lista o número de letras de cada palavra, com um teto.',
      regra: `devolve, na ordem da lista, o número de letras de cada palavra. Quando a palavra tem mais de ${teto} letras, o número que entra é ${teto}.`,
      corpo: [`return palavras.map((p) => Math.min(p.length, ${teto}));`],
    };
  },
];

const FRASES = [
  (s) => {
    const n = s.inteiro(4, 6);
    return {
      nome: 'contar_longas',
      saida: 'numero',
      resumo: 'Conta as palavras longas da frase.',
      regra: `devolve quantas palavras da frase têm ${n} letras ou mais. Palavra repetida conta cada vez.`,
      corpo: [`return frase.split(' ').filter((p) => p.length >= ${n}).length;`],
    };
  },
  (s) => {
    const meio = s.escolher([' ', '-', '_']);
    return {
      nome: 'titulo',
      saida: 'texto',
      resumo: 'Põe a primeira letra de cada palavra em maiúscula.',
      regra: `devolve as palavras da frase, na mesma ordem, cada uma com a primeira letra em maiúscula, com ${q(meio)} entre uma e outra.`,
      corpo: [`return frase.split(' ').map((p) => p[0].toUpperCase() + p.slice(1)).join(${q(meio)});`],
    };
  },
  (s) => {
    const n = s.inteiro(2, 3);
    return {
      nome: 'ultimas_palavras',
      saida: 'textos',
      resumo: 'Devolve as últimas palavras da frase.',
      regra: `devolve uma lista com as ${n} últimas palavras da frase, na ordem em que aparecem. Frase com menos de ${n} palavras devolve todas.`,
      corpo: [`return frase.split(' ').slice(-${n});`],
    };
  },
  (s) => {
    const n = s.inteiro(2, 3);
    return {
      nome: 'sigla',
      saida: 'texto',
      resumo: 'Monta a sigla da frase, sem as palavras curtas.',
      regra: `devolve, num texto só e sem separador, a primeira letra em maiúscula de cada palavra com mais de ${n} letras, na ordem da frase. Se nenhuma palavra tem mais de ${n} letras, devolve o texto vazio.`,
      corpo: [`return frase.split(' ').filter((p) => p.length > ${n}).map((p) => p[0].toUpperCase()).join('');`],
    };
  },
  (s) => {
    const meio = s.escolher(['-', '_', '.']);
    return {
      nome: 'etiqueta',
      saida: 'texto',
      resumo: 'Passa a frase para maiúsculas e troca os espaços.',
      regra: `devolve a frase em letras maiúsculas, com cada espaço trocado por ${q(meio)}.`,
      corpo: [`return frase.toUpperCase().split(' ').join(${q(meio)});`],
    };
  },
  (s) => {
    const primeira = s.inteiro(0, 1) === 0;
    return {
      nome: 'palavra_mais_longa',
      saida: 'texto',
      resumo: 'Acha a palavra mais longa da frase.',
      regra: `devolve a palavra da frase com mais letras. Se houver empate, devolve a ${primeira ? 'primeira' : 'última'} das empatadas.`,
      corpo: [
        "let melhor = '';",
        `for (const p of frase.split(' ')) if (p.length ${primeira ? '>' : '>='} melhor.length) melhor = p;`,
        'return melhor;',
      ],
    };
  },
  (s) => {
    const n = s.inteiro(8, 14);
    const fim = s.escolher(['...', ' (...)', '>']);
    return {
      nome: 'cortar_frase',
      saida: 'texto',
      resumo: 'Corta a frase num número de caracteres.',
      regra: `se a frase tem mais de ${n} caracteres (os espaços contam), devolve os ${n} primeiros caracteres seguidos de ${q(fim)}; senão, devolve a frase como veio.`,
      corpo: [`return frase.length > ${n} ? frase.slice(0, ${n}) + ${q(fim)} : frase;`],
    };
  },
  (s) => {
    const meio = s.escolher([' ', ', ', ' < ']);
    return {
      nome: 'inverter_palavras',
      saida: 'texto',
      resumo: 'Escreve as palavras da frase na ordem inversa.',
      regra: `devolve as palavras da frase da última para a primeira, com ${q(meio)} entre uma e outra.`,
      corpo: [`return frase.split(' ').reverse().join(${q(meio)});`],
    };
  },
  (s) => {
    const n = s.inteiro(3, 4);
    const m = s.inteiro(6, 7);
    return {
      nome: 'frase_curta',
      saida: 'booleano',
      resumo: 'Diz se a frase tem poucas palavras e nenhuma palavra longa.',
      regra: `devolve true se a frase tem no máximo ${n} palavras e nenhuma delas tem mais de ${m} letras; senão, false.`,
      corpo: ["const partes = frase.split(' ');", `return partes.length <= ${n} && partes.every((p) => p.length <= ${m});`],
    };
  },
];

/**
 * Tipos das primeiras fases, na ordem em que entram na tarefa.
 * modulo: o nome do arquivo em src/. assunto: do que as funções tratam. entrada: o tipo do valor recebido.
 */
export const FASES_BASE = [
  { modulo: 'texto', assunto: 'texto', entrada: 'palavra', modelos: TEXTO },
  { modulo: 'numeros', assunto: 'números', entrada: 'inteiro', modelos: NUMEROS },
  { modulo: 'listas', assunto: 'listas de números', entrada: 'inteiros', modelos: LISTAS },
  { modulo: 'palavras', assunto: 'listas de palavras', entrada: 'palavras', modelos: LISTAS_DE_PALAVRAS },
  { modulo: 'frases', assunto: 'frases', entrada: 'frase', modelos: FRASES },
];

/** Nome do módulo da última fase. */
export const MODULO_FINAL = 'relatorio';

const simples = (f) => ['texto', 'numero', 'booleano'].includes(f.saida);
const qualquer = () => true;
const numerica = (f) => f.saida === 'numero';

/**
 * Modelos da última fase. Cada um usa uma função `f` de uma fase anterior.
 * serve(f, todas): diz se o modelo aceita a função. criar(s, f, todas): sorteia os parâmetros e devolve
 * o nome, se recebe uma lista ou um valor só, o texto do que devolve, o resumo, a regra, o corpo e as funções usadas.
 */
export const COMPOSICOES = [
  {
    id: 'cada',
    serve: qualquer,
    criar: (s, f) => ({
      nome: `cada_${f.nome}`,
      recebe: 'lista',
      devolve: 'uma lista',
      resumo: `Aplica ${f.nome} a cada elemento da lista.`,
      regra: `devolve uma lista com o resultado de \`${f.nome}\` para cada elemento, na mesma ordem.`,
      corpo: [`return lista.map((item) => ${f.nome}(item));`],
      usa: [f.nome],
    }),
  },
  {
    id: 'pares',
    serve: qualquer,
    criar: (s, f) => ({
      nome: `pares_${f.nome}`,
      recebe: 'lista',
      devolve: 'uma lista de pares',
      resumo: `Junta cada elemento da lista com o resultado de ${f.nome}.`,
      regra: `devolve uma lista de pares, um por elemento, na mesma ordem. Cada par é uma lista com dois valores: o elemento e o resultado de \`${f.nome}\` para ele.`,
      corpo: [`return lista.map((item) => [item, ${f.nome}(item)]);`],
      usa: [f.nome],
    }),
  },
  {
    id: 'pontas',
    serve: qualquer,
    criar: (s, f) => ({
      nome: `pontas_${f.nome}`,
      recebe: 'lista',
      devolve: 'uma lista com dois valores',
      resumo: `Aplica ${f.nome} ao primeiro e ao último elemento da lista.`,
      regra: `devolve uma lista com dois valores: o resultado de \`${f.nome}\` para o primeiro elemento e o resultado para o último. Com um elemento só, os dois valores são iguais.`,
      corpo: [`return [${f.nome}(lista[0]), ${f.nome}(lista[lista.length - 1])];`],
      usa: [f.nome],
    }),
  },
  {
    id: 'avesso',
    serve: qualquer,
    criar: (s, f) => ({
      nome: `avesso_${f.nome}`,
      recebe: 'lista',
      devolve: 'uma lista',
      resumo: `Aplica ${f.nome} aos elementos da lista, do último para o primeiro.`,
      regra: `devolve uma lista com o resultado de \`${f.nome}\` para cada elemento, começando pelo último elemento e terminando no primeiro.`,
      corpo: [`return [...lista].reverse().map((item) => ${f.nome}(item));`],
      usa: [f.nome],
    }),
  },
  {
    id: 'primeiros',
    serve: qualquer,
    criar: (s, f) => {
      const n = s.inteiro(2, 3);
      return {
        nome: `primeiros_${f.nome}`,
        recebe: 'lista',
        devolve: 'uma lista',
        resumo: `Aplica ${f.nome} só aos primeiros elementos da lista.`,
        regra: `devolve uma lista com o resultado de \`${f.nome}\` para os ${n} primeiros elementos, na mesma ordem. Lista com menos de ${n} elementos: o resultado para todos.`,
        corpo: [`return lista.slice(0, ${n}).map((item) => ${f.nome}(item));`],
        usa: [f.nome],
      };
    },
  },
  {
    id: 'soma',
    serve: numerica,
    criar: (s, f) => ({
      nome: `soma_${f.nome}`,
      recebe: 'lista',
      devolve: 'um número inteiro',
      resumo: `Soma os resultados de ${f.nome} para os elementos da lista.`,
      regra: `devolve a soma dos resultados de \`${f.nome}\` para todos os elementos da lista.`,
      corpo: [`return lista.reduce((soma, item) => soma + ${f.nome}(item), 0);`],
      usa: [f.nome],
    }),
  },
  {
    id: 'extremo',
    serve: numerica,
    criar: (s, f) => {
      const maior = s.inteiro(0, 1) === 0;
      return {
        nome: `${maior ? 'maior' : 'menor'}_por_${f.nome}`,
        recebe: 'lista',
        devolve: 'um elemento da lista',
        resumo: `Acha o elemento da lista com o ${maior ? 'maior' : 'menor'} resultado de ${f.nome}.`,
        regra: `devolve o elemento da lista para o qual \`${f.nome}\` dá o ${maior ? 'maior' : 'menor'} resultado. Se houver empate, devolve o primeiro dos empatados.`,
        corpo: [
          'let melhor = lista[0];',
          `for (const item of lista) if (${f.nome}(item) ${maior ? '>' : '<'} ${f.nome}(melhor)) melhor = item;`,
          'return melhor;',
        ],
        usa: [f.nome],
      };
    },
  },
  {
    id: 'filtro',
    serve: (f) => f.saida === 'booleano',
    criar: (s, f) => {
      const querido = s.inteiro(0, 1) === 0;
      return {
        nome: `${querido ? 'com' : 'sem'}_${f.nome}`,
        recebe: 'lista',
        devolve: 'uma lista com elementos da lista recebida',
        resumo: `Fica com os elementos da lista para os quais ${f.nome} dá ${querido}.`,
        regra: `devolve os elementos da lista para os quais \`${f.nome}\` dá ${querido}, na ordem em que aparecem. Se nenhum serve, devolve a lista vazia.`,
        corpo: [`return lista.filter((item) => ${f.nome}(item) === ${querido});`],
        usa: [f.nome],
      };
    },
  },
  {
    id: 'acima',
    serve: numerica,
    criar: (s, f) => ({
      nome: `acima_${f.nome}`,
      recebe: 'lista',
      devolve: 'uma lista com elementos da lista recebida',
      resumo: `Fica com os elementos que passam do primeiro no resultado de ${f.nome}.`,
      regra: `devolve os elementos da lista para os quais \`${f.nome}\` dá um resultado maior que o do primeiro elemento, na ordem em que aparecem. Se nenhum passa, devolve a lista vazia.`,
      corpo: [`const base = ${f.nome}(lista[0]);`, `return lista.filter((item) => ${f.nome}(item) > base);`],
      usa: [f.nome],
    }),
  },
  {
    id: 'ordem',
    serve: numerica,
    criar: (s, f) => {
      const crescente = s.inteiro(0, 1) === 0;
      return {
        nome: `ordem_${f.nome}`,
        recebe: 'lista',
        devolve: 'uma lista com os elementos da lista recebida',
        resumo: `Ordena os elementos da lista pelo resultado de ${f.nome}.`,
        regra: `devolve os elementos da lista ordenados pelo resultado de \`${f.nome}\`, ${crescente ? 'do menor resultado para o maior' : 'do maior resultado para o menor'}. Elementos com o mesmo resultado ficam na ordem em que estavam.`,
        corpo: [`return [...lista].sort((a, b) => ${crescente ? `${f.nome}(a) - ${f.nome}(b)` : `${f.nome}(b) - ${f.nome}(a)`});`],
        usa: [f.nome],
      };
    },
  },
  {
    id: 'grupos',
    serve: simples,
    criar: (s, f) => ({
      nome: `grupos_${f.nome}`,
      recebe: 'lista',
      devolve: 'um objeto',
      resumo: `Agrupa os elementos da lista pelo resultado de ${f.nome}.`,
      regra: `devolve um objeto. Cada chave é um resultado de \`${f.nome}\` escrito como texto (o número 5 vira "5", o booleano true vira "true"). O valor de cada chave é a lista dos elementos que dão esse resultado, na ordem em que aparecem.`,
      corpo: ['const grupos = {};', `for (const item of lista) (grupos[String(${f.nome}(item))] ??= []).push(item);`, 'return grupos;'],
      usa: [f.nome],
    }),
  },
  {
    id: 'linha',
    serve: simples,
    criar: (s, f) => {
      const rotulo = s.escolher(['total', 'valor', 'item', 'saida']) + s.escolher([': ', ' = ', ' -> ']);
      return {
        nome: `linha_${f.nome}`,
        recebe: 'valor',
        devolve: 'um texto',
        resumo: `Escreve uma linha com um rótulo e o resultado de ${f.nome}.`,
        regra: `devolve o texto ${q(rotulo)} seguido do resultado de \`${f.nome}\` para o valor, escrito como texto (o número 5 vira "5", o booleano true vira "true").`,
        corpo: [`return ${q(rotulo)} + ${f.nome}(valor);`],
        usa: [f.nome],
      };
    },
  },
  {
    id: 'ficha',
    serve: (f, todas) => todas.some((g) => g !== f && g.entrada === f.entrada),
    criar: (s, f, todas) => {
      const g = s.escolher(todas.filter((outra) => outra !== f && outra.entrada === f.entrada));
      return {
        nome: `ficha_${f.nome}`,
        recebe: 'valor',
        devolve: 'um objeto',
        resumo: `Monta um objeto com o valor e os resultados de ${f.nome} e de ${g.nome}.`,
        regra: `devolve um objeto com três chaves: "entrada", com o valor recebido; "${f.nome}", com o resultado de \`${f.nome}\` para o valor; e "${g.nome}", com o resultado de \`${g.nome}\` para o valor.`,
        corpo: [`return { entrada: valor, ${f.nome}: ${f.nome}(valor), ${g.nome}: ${g.nome}(valor) };`],
        usa: [f.nome, g.nome],
      };
    },
  },
];

/** Maior número de funções por fase: sobra pelo menos um modelo de cada tipo para a semente escolher. */
export const MAXIMO_POR_FASE = 8;
