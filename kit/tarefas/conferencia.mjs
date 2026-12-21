// Peças comuns às tarefas com itens independentes: nomes sorteados, comparação de texto e contagem do verificador.
import fs from 'node:fs';
import path from 'node:path';

const LETRAS_E_NUMEROS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const NOME_RESERVADO = /^(con|prn|aux|nul|com\d|lpt\d)$/;

/** Sorteia nomes de arquivo diferentes entre si, de 4 a 6 letras e números. */
export function sortearNomes(sorteio, quantidade) {
  const nomes = [];
  const usados = new Set();
  while (nomes.length < quantidade) {
    const tamanho = sorteio.inteiro(4, 6);
    let nome = '';
    for (let i = 0; i < tamanho; i++) nome += LETRAS_E_NUMEROS[sorteio.inteiro(0, LETRAS_E_NUMEROS.length - 1)];
    if (usados.has(nome) || NOME_RESERVADO.test(nome)) continue;
    usados.add(nome);
    nomes.push(nome);
  }
  return nomes;
}

/**
 * Deixa o texto pronto para comparar: troca \r\n por \n, tira espaços e tabulações do fim
 * de cada linha e tira espaços e quebras de linha das pontas.
 */
export function normalizar(texto) {
  return String(texto ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((linha) => linha.replace(/[ \t]+$/, ''))
    .join('\n')
    .trim();
}

/** Lê um arquivo da pasta pelo caminho relativo com barras. Devolve null se ele não existe. */
export function lerSeExistir(pasta, relativo) {
  try {
    return fs.readFileSync(path.join(pasta, ...relativo.split('/')), 'utf8');
  } catch (erro) {
    if (erro.code === 'ENOENT' || erro.code === 'EISDIR' || erro.code === 'ENOTDIR') return null;
    throw erro;
  }
}

/**
 * Monta o resultado do verificador a partir do estado de cada item, na ordem do gabarito.
 * estados: lista com "certo", "errado" ou "ausente". fim: se saida/FIM.txt está certo.
 */
export function contar(estados, fim) {
  const total = estados.length;
  const certos = estados.filter((e) => e === 'certo').length;
  const errados = estados.filter((e) => e === 'errado').length;
  const ausentes = total - certos - errados;
  const faltante = estados.findIndex((e) => e !== 'certo');
  const feitos = certos + errados;
  return {
    total,
    feitos,
    certos,
    errados,
    ausentes,
    fim,
    percorrida: ausentes === 0 && fim,
    concluida: certos === total && fim,
    fracao: total === 0 ? 0 : feitos / total,
    primeiroFaltante: faltante === -1 ? null : faltante + 1,
  };
}

/** Diz se saida/FIM.txt traz o conteúdo do gabarito. */
export function fimCerto(pasta, gabarito) {
  const lido = lerSeExistir(pasta, 'saida/FIM.txt');
  return lido !== null && normalizar(lido) === normalizar(gabarito.arquivos['saida/FIM.txt']);
}

export const PROMPT_ATE_O_FIM = ' Vá até o fim, sem parar para perguntar.';

/** Confere o nome do prompt e devolve o texto: o curto, ou o curto mais o pedido de ir até o fim. */
export function montarPrompt(curto, prompt, quem) {
  if (prompt === 'curto') return curto;
  if (prompt === 'ate-o-fim') return curto + PROMPT_ATE_O_FIM;
  throw new RangeError(`${quem} pede prompt "curto" ou "ate-o-fim".`);
}
