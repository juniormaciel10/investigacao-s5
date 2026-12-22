// Linha de comando do teste de permutação exato entre dois grupos de contagens.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { permutacaoExata } from './estatistica.mjs';

const AJUDA = `Teste de permutação exato, bilateral, entre dois grupos de contagens.

Uso:
  node analise/permutar.mjs --a 0,1,0,2 --b 3,1,4,2

Opções:
  --a <lista>  as contagens do primeiro grupo, inteiros maiores ou iguais a zero separados por vírgula
  --b <lista>  as contagens do segundo grupo
  --ajuda      mostra este texto

Cada número é a contagem de uma execução (por exemplo, quantas paradas ela teve). Um grupo sem
execuções se escreve com a lista vazia: --a "".

Escreve uma linha JSON com { p, somaA, somaB, nA, nB, maneiras }. p é a fração das repartições dos
valores em grupos dos mesmos tamanhos em que a soma do primeiro grupo fica tão longe da esperada
quanto a observada, ou mais. maneiras é o número de repartições, em texto.
Código de saída: 0 em sucesso, 2 em erro de uso.
`;

/** Lê uma lista como "0,1,0,2". Texto vazio é a lista vazia. Devolve null quando algum item não é um inteiro sem sinal. */
export function lerLista(texto) {
  if (typeof texto !== 'string') return null;
  if (texto.trim() === '') return [];
  const itens = texto.split(',').map((item) => item.trim());
  if (itens.some((item) => !/^\d+$/.test(item))) return null;
  const numeros = itens.map(Number);
  return numeros.every((n) => Number.isSafeInteger(n)) ? numeros : null;
}

/** Linha de comando. Devolve o código de saída. */
export function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  const grupos = {};
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if ((nome === '--a' || nome === '--b') && i + 1 < argumentos.length) {
      const chave = nome.slice(2);
      if (chave in grupos) {
        erro.write(`A opção ${nome} veio mais de uma vez.\nUse --ajuda para ver as opções.\n`);
        return 2;
      }
      const lista = lerLista(argumentos[++i]);
      if (lista === null) {
        erro.write(`A opção ${nome} pede inteiros maiores ou iguais a zero separados por vírgula.\nUse --ajuda para ver as opções.\n`);
        return 2;
      }
      grupos[chave] = lista;
    } else {
      erro.write(`Opção desconhecida ou sem valor: ${nome}\nUse --ajuda para ver as opções.\n`);
      return 2;
    }
  }
  if (!('a' in grupos) || !('b' in grupos)) {
    erro.write('Faltam as opções --a e --b.\nUse --ajuda para ver as opções.\n');
    return 2;
  }
  saida.write(JSON.stringify(permutacaoExata(grupos.a, grupos.b)) + '\n');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
