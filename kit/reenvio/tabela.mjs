// Junta as linhas de uma ou mais rodadas de reenvio, soma por ponto e compara dois pontos.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wilson, fisherExato } from '../analise/estatistica.mjs';

const SEM_CHAMADA = ['so-mensagem', 'vazia'];

const AJUDA = `Tabela dos reenvios: soma as rodadas por ponto e compara dois pontos.

Uso:
  node reenvio/tabela.mjs <pasta> [<pasta> ...] [--comparar A,B] [--json]

Cada pasta é a saída de uma rodada do reenviar.mjs (a que tem linhas.jsonl). Pontos com o mesmo
nome em rodadas diferentes são somados.

Opções:
  --comparar A,B  teste exato de Fisher, bilateral, entre os pontos A e B (pode repetir)
  --json          imprime { pontos, comparacoes } em JSON no lugar da tabela em Markdown
  --ajuda         mostra este texto

Sem chamada conta as formas so-mensagem e vazia. Os erros ficam fora da conta dos reenvios.
Código de saída: 0 em sucesso, 2 em erro de uso, 1 em outro erro.
`;

/**
 * Lê linhas.jsonl de cada pasta e soma por nome de ponto, na ordem em que os pontos aparecem.
 * Devolve [ { ponto, n, erros, formas, semChamada: { k, n, fracao, inferior, superior } } ].
 * n conta os reenvios sem erro. semChamada conta as formas so-mensagem e vazia sobre n, com
 * intervalo de Wilson de 95%.
 */
export function juntarRodadas(pastas) {
  const lista = typeof pastas === 'string' ? [pastas] : pastas;
  if (!Array.isArray(lista) || lista.length === 0) throw new RangeError('juntarRodadas pede pelo menos uma pasta de rodada.');
  const pontos = new Map();
  for (const pasta of lista) {
    const arquivo = path.join(pasta, 'linhas.jsonl');
    let texto;
    try {
      texto = fs.readFileSync(arquivo, 'utf8');
    } catch (erro) {
      throw new RangeError(`juntarRodadas: não consegui ler ${arquivo}: ${erro.code ?? erro.message}.`);
    }
    texto.split('\n').forEach((bruta, i) => {
      if (bruta.trim() === '') return;
      let linha;
      try {
        linha = JSON.parse(bruta);
      } catch {
        throw new RangeError(`juntarRodadas: a linha ${i + 1} de ${arquivo} não é JSON.`);
      }
      if (typeof linha?.ponto !== 'string' || typeof linha.forma !== 'string') throw new RangeError(`juntarRodadas: a linha ${i + 1} de ${arquivo} não tem "ponto" e "forma".`);
      if (!pontos.has(linha.ponto)) pontos.set(linha.ponto, { ponto: linha.ponto, n: 0, erros: 0, formas: {} });
      const soma = pontos.get(linha.ponto);
      if (linha.forma === 'erro') soma.erros += 1;
      else {
        soma.n += 1;
        soma.formas[linha.forma] = (soma.formas[linha.forma] ?? 0) + 1;
      }
    });
  }
  return [...pontos.values()].map((soma) => {
    const w = wilson(SEM_CHAMADA.reduce((k, forma) => k + (soma.formas[forma] ?? 0), 0), soma.n);
    return { ...soma, semChamada: { k: w.k, n: w.n, fracao: w.p, inferior: w.inferior, superior: w.superior } };
  });
}

// Aceita { k, n } ou um ponto devolvido por juntarRodadas.
function contagem(ponto, nome) {
  const origem = ponto?.semChamada && typeof ponto.semChamada === 'object' ? ponto.semChamada : ponto;
  const k = origem?.k;
  const n = origem?.n;
  if (!Number.isInteger(k) || !Number.isInteger(n) || k < 0 || k > n) throw new RangeError(`compararPontos: o ponto ${nome} pede { k, n } inteiros com 0 <= k <= n.`);
  return { ...(typeof ponto.ponto === 'string' ? { ponto: ponto.ponto } : {}), k, n, fracao: n === 0 ? null : k / n };
}

/**
 * Teste exato de Fisher, bilateral, entre dois pontos somados.
 * a e b: { k, n } (ou pontos de juntarRodadas), com k respostas sem chamada em n reenvios.
 * Devolve { a, b, p }, com a e b como { k, n, fracao }.
 */
export function compararPontos(a, b) {
  const primeiro = contagem(a, 'a');
  const segundo = contagem(b, 'b');
  return { a: primeiro, b: segundo, p: fisherExato(primeiro.k, primeiro.n - primeiro.k, segundo.k, segundo.n - segundo.k) };
}

const virgula = (texto) => texto.replace('.', ',');
const porcento = (fracao) => (fracao === null ? 'sem dado' : `${virgula((fracao * 100).toFixed(1))}%`);

/** Escreve um p: quatro casas, ou notação científica quando ele é menor que 0,0001. */
export function escreverP(p) {
  if (p >= 0.0001) return virgula(p.toFixed(4));
  return virgula(p.toExponential(1));
}

/** Tabela em Markdown dos pontos somados, com uma linha de texto para cada comparação. */
export function paraMarkdown(pontos, comparacoes = []) {
  const linhas = [
    '| Ponto | Reenvios | Sem chamada | Fração | Intervalo de 95% |',
    '|---|---|---|---|---|',
    ...pontos.map((p) => {
      const s = p.semChamada;
      const intervalo = s.fracao === null ? 'sem dado' : `${porcento(s.inferior)} a ${porcento(s.superior)}`;
      return `| ${p.ponto.replace(/\|/g, '\\|')} | ${p.n} | ${s.k} | ${porcento(s.fracao)} | ${intervalo} |`;
    }),
  ];
  if (comparacoes.length > 0) linhas.push('');
  for (const c of comparacoes) {
    linhas.push(`${c.a.ponto}: ${c.a.k} de ${c.a.n} (${porcento(c.a.fracao)}). ${c.b.ponto}: ${c.b.k} de ${c.b.n} (${porcento(c.b.fracao)}). p = ${escreverP(c.p)} (Fisher exato, bilateral).`);
  }
  const erros = pontos.filter((p) => p.erros > 0);
  if (erros.length > 0) {
    linhas.push('', `Erros fora da conta: ${erros.map((p) => `${p.ponto} ${p.erros}`).join(', ')}.`);
  }
  return linhas.join('\n') + '\n';
}

/** Linha de comando. Devolve o código de saída. */
export function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  const pastas = [];
  const pares = [];
  let emJson = false;
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (nome === '--json') emJson = true;
    else if (nome === '--comparar' && i + 1 < argumentos.length) {
      const par = argumentos[++i].split(',');
      if (par.length !== 2 || par.some((p) => p === '')) {
        erro.write('A opção --comparar pede dois nomes de ponto separados por vírgula.\nUse --ajuda para ver as opções.\n');
        return 2;
      }
      pares.push(par);
    } else if (nome.startsWith('--')) {
      erro.write(`Opção desconhecida ou sem valor: ${nome}\nUse --ajuda para ver as opções.\n`);
      return 2;
    } else pastas.push(nome);
  }
  if (pastas.length === 0) {
    erro.write('Falta a pasta de uma rodada.\nUse --ajuda para ver as opções.\n');
    return 2;
  }
  try {
    const pontos = juntarRodadas(pastas);
    const comparacoes = pares.map(([a, b]) => {
      const achar = (nome) => {
        const ponto = pontos.find((p) => p.ponto === nome);
        if (!ponto) throw new RangeError(`--comparar: não há ponto chamado "${nome}" nas rodadas. Pontos: ${pontos.map((p) => p.ponto).join(', ')}.`);
        return ponto;
      };
      return compararPontos(achar(a), achar(b));
    });
    saida.write(emJson ? JSON.stringify({ pontos, comparacoes }, null, 2) + '\n' : paraMarkdown(pontos, comparacoes));
    return 0;
  } catch (e) {
    erro.write(`Erro: ${e.message}\n`);
    return e instanceof RangeError || e instanceof TypeError ? 2 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
