// Diferença entre duas taxas: teste exato de Fisher, intervalo de Newcombe para a diferença e a leitura por margem.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wilson, fisherExato } from './estatistica.mjs';

const AJUDA = `Diferença entre duas taxas: teste exato de Fisher, intervalo de 95% da diferença e leitura por margem.

Uso:
  node analise/diferenca.mjs --a 36/150 --b 30/150
  node analise/diferenca.mjs --a 72/300 --b 60/300 --margem 10

Opções:
  --a <k/n>     o primeiro grupo: k casos em n respostas
  --b <k/n>     o segundo grupo
  --margem <x>  a margem, em pontos percentuais (padrão: 10)
  --ajuda       mostra este texto

Escreve uma linha JSON com { a, b, diferenca, inferior, superior, p, margem, caso }.
a e b trazem a taxa de cada grupo com o intervalo de Wilson de 95%. diferenca é a taxa de a menos a
de b, e inferior e superior são os limites do intervalo de 95% dela, pelo método de Newcombe (a
partir dos dois intervalos de Wilson, sem correção de continuidade). p é o teste exato de Fisher,
bilateral. Taxas, limites e margem saem como frações entre 0 e 1.

caso diz em qual das quatro leituras a comparação cai:
  "acima"             p abaixo de 0,05, com a taxa de a acima da de b
  "abaixo"            p abaixo de 0,05, com a taxa de a abaixo da de b
  "dentro da margem"  p de 0,05 ou mais, e o limite de cima da diferença abaixo da margem
  "inconclusivo"      p de 0,05 ou mais, e o limite de cima da diferença na margem ou acima dela
Quando a taxa conta uma coisa ruim (paradas, por exemplo), "acima" quer dizer que a piorou em relação
a b, "abaixo" que melhorou, e "dentro da margem" que não piorou além da margem.
Com um grupo vazio, caso é "sem dados".
Código de saída: 0 em sucesso, 2 em erro de uso.
`;

const MARGEM_PADRAO = 0.1;
const ALFA = 0.05;

/**
 * Intervalo de 95% para a diferença entre duas taxas, pelo método de Newcombe (o híbrido de escores,
 * sem correção de continuidade), a partir dos intervalos de Wilson de cada taxa.
 * k1 em n1 é o primeiro grupo; k2 em n2, o segundo. A diferença é a taxa do primeiro menos a do segundo.
 * Devolve { a, b, diferenca, inferior, superior }, com a e b como wilson() devolve.
 * Com um grupo vazio, diferenca e os limites são null.
 */
export function newcombe(k1, n1, k2, n2) {
  const a = wilson(k1, n1);
  const b = wilson(k2, n2);
  if (n1 === 0 || n2 === 0) return { a, b, diferenca: null, inferior: null, superior: null };
  const diferenca = a.p - b.p;
  return {
    a,
    b,
    diferenca,
    inferior: Math.max(-1, diferenca - Math.hypot(a.p - a.inferior, b.superior - b.p)),
    superior: Math.min(1, diferenca + Math.hypot(a.superior - a.p, b.p - b.inferior)),
  };
}

/**
 * A comparação inteira entre duas taxas: o intervalo de newcombe(), o p do teste exato de Fisher e o caso.
 * margem é uma fração entre 0 e 1 (0,1 são 10 pontos percentuais).
 * caso é "acima" ou "abaixo" quando p fica abaixo de 0,05, conforme o primeiro grupo esteja acima ou
 * abaixo do segundo; com p de 0,05 ou mais, é "dentro da margem" quando o limite de cima da diferença
 * fica abaixo da margem, e "inconclusivo" quando não fica. Com um grupo vazio, é "sem dados" e p é null.
 */
export function compararTaxas(k1, n1, k2, n2, { margem = MARGEM_PADRAO } = {}) {
  if (typeof margem !== 'number' || !Number.isFinite(margem) || margem <= 0 || margem > 1) {
    throw new RangeError('compararTaxas pede a margem como fração maior que 0 e até 1.');
  }
  const intervalo = newcombe(k1, n1, k2, n2);
  if (intervalo.diferenca === null) return { ...intervalo, p: null, margem, caso: 'sem dados' };
  const p = fisherExato(k1, n1 - k1, k2, n2 - k2);
  let caso;
  if (p < ALFA) caso = intervalo.diferenca > 0 ? 'acima' : 'abaixo';
  else caso = intervalo.superior < margem ? 'dentro da margem' : 'inconclusivo';
  return { ...intervalo, p, margem, caso };
}

/** Lê um grupo como "36/150". Devolve { k, n } ou null quando não são dois inteiros sem sinal com k até n. */
export function lerGrupo(texto) {
  if (typeof texto !== 'string') return null;
  const partes = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(texto);
  if (!partes) return null;
  const k = Number(partes[1]);
  const n = Number(partes[2]);
  return Number.isSafeInteger(k) && Number.isSafeInteger(n) && k <= n ? { k, n } : null;
}

/** Linha de comando. Devolve o código de saída. */
export function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  const lidos = {};
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (!['--a', '--b', '--margem'].includes(nome) || i + 1 >= argumentos.length) {
      erro.write(`Opção desconhecida ou sem valor: ${nome}\nUse --ajuda para ver as opções.\n`);
      return 2;
    }
    const chave = nome.slice(2);
    if (chave in lidos) {
      erro.write(`A opção ${nome} veio mais de uma vez.\nUse --ajuda para ver as opções.\n`);
      return 2;
    }
    const valor = argumentos[++i];
    if (chave === 'margem') {
      const pontos = /^\d+(\.\d+)?$/.test(valor) ? Number(valor) : NaN;
      if (!(pontos > 0 && pontos <= 100)) {
        erro.write('A opção --margem pede um número de pontos percentuais maior que 0 e até 100.\nUse --ajuda para ver as opções.\n');
        return 2;
      }
      lidos.margem = pontos / 100;
    } else {
      const grupo = lerGrupo(valor);
      if (grupo === null) {
        erro.write(`A opção ${nome} pede k/n, com dois inteiros e k até n. Por exemplo: ${nome} 36/150\nUse --ajuda para ver as opções.\n`);
        return 2;
      }
      lidos[chave] = grupo;
    }
  }
  if (!('a' in lidos) || !('b' in lidos)) {
    erro.write('Faltam as opções --a e --b.\nUse --ajuda para ver as opções.\n');
    return 2;
  }
  const resultado = compararTaxas(lidos.a.k, lidos.a.n, lidos.b.k, lidos.b.n, 'margem' in lidos ? { margem: lidos.margem } : {});
  saida.write(JSON.stringify(resultado) + '\n');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
