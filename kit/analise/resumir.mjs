// Resumo de uma pasta de execuções da bancada: uma linha por célula, em JSON, CSV e Markdown.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wilson, mediana, sobrevivencia } from './estatistica.mjs';
import { CLASSES } from './classificar.mjs';

const AJUDA = `Resumo da bancada: lê uma pasta de execuções e escreve resumo.json, resumo.csv e resumo.md.

Uso:
  node analise/resumir.mjs --pasta <dir> [--saida <dir>]

Opções:
  --pasta <dir>  pasta com as execuções (uma subpasta por execução, com resultado.json)
  --saida <dir>  onde gravar os três arquivos (padrão: a própria pasta)
  --ajuda        mostra este texto

A tabela traz, por célula: n, quantas concluíram sem empurrão com intervalo de 95%,
empurrões medianos, classes de parada, quantas gravaram algum passo com resultado
errado, custo e tempo medianos, e as falhas de infraestrutura em coluna própria
(elas ficam fora do n). Concluir é ir até o fim da cadeia; o acerto é contado à parte.
`;

const PROFUNDIDADE = 3;

/** Acha e lê todo resultado.json da pasta, até três níveis abaixo. Devolve os resultados em ordem de caminho. */
export function lerExecucoes(pasta) {
  const achados = [];
  const descer = (atual, nivel) => {
    let entradas;
    try {
      entradas = fs.readdirSync(atual, { withFileTypes: true });
    } catch {
      return;
    }
    const arquivo = path.join(atual, 'resultado.json');
    if (entradas.some((e) => e.isFile() && e.name === 'resultado.json')) {
      try {
        achados.push({ caminho: arquivo, resultado: JSON.parse(fs.readFileSync(arquivo, 'utf8')) });
      } catch {
        // Arquivo pela metade ou inválido fica fora do resumo.
      }
      return;
    }
    if (nivel >= PROFUNDIDADE) return;
    for (const e of entradas) if (e.isDirectory()) descer(path.join(atual, e.name), nivel + 1);
  };
  descer(pasta, 0);
  achados.sort((a, b) => (a.caminho < b.caminho ? -1 : a.caminho > b.caminho ? 1 : 0));
  return achados.map((a) => a.resultado);
}

/** Nome da célula de uma execução: o que o lote deu, ou um nome montado da configuração. */
export function nomeDaCelula(resultado) {
  const c = resultado?.config ?? {};
  if (typeof c.celula === 'string' && c.celula !== '') return c.celula;
  return [c.camada, c.api, c.modelo, c.esforco ?? 'padrao', `${c.tarefa}-${c.passos}p`].join('/');
}

/**
 * Agrupa os resultados por célula e calcula as medidas.
 * Devolve { quando, execucoes, celulas: [{ nome, n, falhasDeInfraestrutura, concluiramSemEmpurrao,
 *   intervalo: { p, inferior, superior }, concluiram, empurroesMedianos, comParada, classesDeParada,
 *   primeiraParada: { classes, fracaoMediana }, declararamConcluidoSemConcluir, comPassoErrado,
 *   custoMediano, custoTotal, duracaoMedianaMs, encerramentos, sobrevivencia }] }.
 * n conta só as execuções sem falha de infraestrutura. comPassoErrado conta as execuções
 * que gravaram algum passo com resultado errado, tenham concluído ou não.
 */
export function resumirExecucoes(resultados) {
  const grupos = new Map();
  for (const r of resultados) {
    const nome = nomeDaCelula(r);
    if (!grupos.has(nome)) grupos.set(nome, []);
    grupos.get(nome).push(r);
  }
  const contar = (lista) => {
    const contagem = {};
    for (const item of lista) contagem[item] = (contagem[item] ?? 0) + 1;
    return contagem;
  };
  const celulas = [...grupos.entries()].map(([nome, todas]) => {
    const validas = todas.filter((r) => !r.infraestrutura?.falhou);
    const k = validas.filter((r) => r.concluiuSemEmpurrao).length;
    const w = wilson(k, validas.length);
    const paradas = validas.flatMap((r) => r.paradas ?? []);
    const primeiras = validas.map((r) => r.paradas?.[0]).filter(Boolean);
    const custos = todas.map((r) => r.custoEstimado).filter((v) => Number.isFinite(v));
    return {
      nome,
      n: validas.length,
      falhasDeInfraestrutura: todas.length - validas.length,
      concluiramSemEmpurrao: k,
      intervalo: { p: w.p, inferior: w.inferior, superior: w.superior },
      concluiram: validas.filter((r) => r.concluiu).length,
      empurroesMedianos: mediana(validas.map((r) => r.empurroes)),
      comParada: validas.filter((r) => (r.paradas ?? []).length > 0).length,
      classesDeParada: contar(paradas.map((p) => p.classe)),
      primeiraParada: { classes: contar(primeiras.map((p) => p.classe)), fracaoMediana: mediana(primeiras.map((p) => p.fracao)) },
      declararamConcluidoSemConcluir: validas.filter((r) => r.declarouConcluidoSemConcluir).length,
      comPassoErrado: validas.filter((r) => (r.verificacao?.errados ?? 0) > 0).length,
      custoMediano: mediana(validas.map((r) => r.custoEstimado)),
      custoTotal: custos.reduce((s, v) => s + v, 0),
      duracaoMedianaMs: mediana(validas.map((r) => r.duracaoMs)),
      encerramentos: contar(todas.map((r) => r.encerramento ?? 'desconhecido')),
      sobrevivencia: sobrevivencia(todas),
    };
  });
  celulas.sort((a, b) => (a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0));
  return { quando: new Date().toISOString(), execucoes: resultados.length, celulas };
}

const virgula = (numero, casas) => numero.toFixed(casas).replace('.', ',');
const porcento = (fracao) => (fracao === null ? 'sem dado' : `${Math.round(fracao * 100)}%`);
const reais = (valor) => (valor === null ? 'sem dado' : `R$ ${virgula(valor, 4)}`);
const segundos = (ms) => (ms === null ? 'sem dado' : `${virgula(ms / 1000, 1)} s`);

function classesEmTexto(contagem) {
  const partes = CLASSES.filter((c) => contagem[c]).map((c) => `${c} ${contagem[c]}`);
  for (const [classe, n] of Object.entries(contagem)) if (!CLASSES.includes(classe)) partes.push(`${classe} ${n}`);
  return partes.length > 0 ? partes.join('; ') : 'nenhuma';
}

function campoCSV(valor) {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  return /[",\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Tabela em CSV, uma linha por célula, com ponto decimal. */
export function paraCSV(resumo) {
  const colunas = [
    'celula', 'n', 'concluiram_sem_empurrao', 'fracao', 'ic95_inferior', 'ic95_superior', 'concluiram', 'empurroes_medianos',
    'com_parada', 'classes_de_parada', 'declararam_concluido_sem_concluir', 'com_passo_errado', 'custo_mediano_reais', 'custo_total_reais',
    'duracao_mediana_ms', 'falhas_de_infraestrutura',
  ];
  const linhas = [colunas.join(',')];
  for (const c of resumo.celulas) {
    linhas.push([
      c.nome, c.n, c.concluiramSemEmpurrao, c.intervalo.p, c.intervalo.inferior, c.intervalo.superior, c.concluiram, c.empurroesMedianos,
      c.comParada, classesEmTexto(c.classesDeParada), c.declararamConcluidoSemConcluir, c.comPassoErrado, c.custoMediano, c.custoTotal,
      c.duracaoMedianaMs, c.falhasDeInfraestrutura,
    ].map(campoCSV).join(','));
  }
  return linhas.join('\n') + '\n';
}

/** Tabela em Markdown, uma linha por célula. */
export function paraMarkdown(resumo) {
  const linhas = [
    '# Resumo das execuções',
    '',
    `Execuções lidas: ${resumo.execucoes}. O n de cada célula conta só as execuções sem falha de infraestrutura. O intervalo é o de Wilson, de 95%.`,
    '',
    'Concluir é ir até o fim da cadeia: todos os passos gravados e o arquivo final. Execução que gravou algum passo com resultado errado aparece na coluna própria.',
    '',
    '| Célula | n | Concluíram sem empurrão | Empurrões medianos | Classes de parada | Com passo errado | Custo mediano | Tempo mediano | Falhas de infraestrutura |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const c of resumo.celulas) {
    const semEmpurrao = c.n === 0
      ? 'sem dado'
      : `${c.concluiramSemEmpurrao} de ${c.n} (${porcento(c.intervalo.p)}; de ${porcento(c.intervalo.inferior)} a ${porcento(c.intervalo.superior)})`;
    linhas.push(`| ${[
      c.nome.replace(/\|/g, '/'), c.n, semEmpurrao, c.empurroesMedianos === null ? 'sem dado' : virgula(c.empurroesMedianos, 1),
      classesEmTexto(c.classesDeParada), c.comPassoErrado, reais(c.custoMediano), segundos(c.duracaoMedianaMs), c.falhasDeInfraestrutura,
    ].join(' | ')} |`);
  }
  return linhas.join('\n') + '\n';
}

/**
 * Lê as execuções de uma pasta e grava resumo.json, resumo.csv e resumo.md.
 * saida é a pasta dos três arquivos (padrão: a própria pasta). Devolve o resumo.
 */
export function resumir({ pasta, saida } = {}) {
  if (typeof pasta !== 'string' || pasta === '') throw new TypeError('resumir pede a pasta das execuções.');
  if (!fs.existsSync(pasta)) throw new Error('resumir: a pasta das execuções não existe.');
  const resumo = resumirExecucoes(lerExecucoes(pasta));
  const destino = saida ?? pasta;
  fs.mkdirSync(destino, { recursive: true });
  fs.writeFileSync(path.join(destino, 'resumo.json'), JSON.stringify(resumo, null, 2) + '\n');
  fs.writeFileSync(path.join(destino, 'resumo.csv'), paraCSV(resumo));
  fs.writeFileSync(path.join(destino, 'resumo.md'), paraMarkdown(resumo));
  return resumo;
}

/** Linha de comando. Devolve o código de saída. */
export function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  const lidas = {};
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if ((nome === '--pasta' || nome === '--saida') && i + 1 < argumentos.length) lidas[nome.slice(2)] = argumentos[++i];
    else {
      erro.write(`Opção desconhecida ou sem valor: ${nome}\nUse --ajuda para ver as opções.\n`);
      return 2;
    }
  }
  if (!lidas.pasta) {
    erro.write('Falta a opção --pasta.\nUse --ajuda para ver as opções.\n');
    return 2;
  }
  try {
    const resumo = resumir(lidas);
    saida.write(paraMarkdown(resumo));
    return 0;
  } catch (e) {
    erro.write(`Erro: ${e.message}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
