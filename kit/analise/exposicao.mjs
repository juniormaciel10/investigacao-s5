// Exposição de uma execução gravada pela bancada: quantas respostas trouxeram chamada de ferramenta,
// quantas chamadas por resposta, que ferramentas, e em quantas respostas algum arquivo foi gravado.
// Só lê. Vale para a Chat Completions e para a Responses.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Arquivos de trabalho, quando a opção alvos não vem: o que fica nas pastas saida, config e src da tarefa. */
export const ALVOS_PADRAO = /^(?:saida|config|src)\//;

const ESCREVE = new Set(['write', 'edit']);
const FORA = '(fora da pasta)';
const SEM_CAMINHO = '(sem caminho)';

const AJUDA = `Exposição de uma execução: respostas com chamada de ferramenta, chamadas por resposta e gravações.

Uso:
  node analise/exposicao.mjs <pasta> [<pasta> ...] [--detalhe] [--json] [--alvos <regex>]

Cada pasta é uma execução da bancada (tem config.json e trafego/) ou um lote: as subpastas que forem
execuções entram, em ordem de nome.

Opções:
  --detalhe        mais uma linha por resposta, com as ferramentas chamadas e os arquivos de trabalho gravados
  --json           uma linha JSON por execução, no lugar da tabela de texto
  --alvos <regex>  o que conta como arquivo de trabalho, conferido contra o caminho relativo à pasta da
                   tarefa, com barras normais. Padrão: ${ALVOS_PADRAO.source}
  --ajuda          mostra este texto

Gravação é chamada a write ou a edit. A saída não traz identificadores nem caminhos da máquina.
Código de saída: 0 em sucesso, 2 em erro de uso, 1 se alguma pasta não puder ser lida.
`;

/** Erro de leitura de uma pasta: ela não existe, não é execução nem lote, ou tem um arquivo que não é JSON. */
export class ErroDeLeitura extends Error {}

function lerJSON(arquivo, nomeParaErro) {
  let texto;
  try {
    texto = fs.readFileSync(arquivo, 'utf8');
  } catch (erro) {
    throw new ErroDeLeitura(`não consegui ler ${nomeParaErro}: ${erro.code ?? 'erro de leitura'}.`);
  }
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErroDeLeitura(`${nomeParaErro} não é JSON.`);
  }
}

const ehPasta = (caminho) => {
  try {
    return fs.statSync(caminho).isDirectory();
  } catch {
    return false;
  }
};

/** Diz se a pasta é uma execução da bancada: tem config.json e a pasta trafego/. */
export function ehExecucao(pasta) {
  return fs.existsSync(path.join(pasta, 'config.json')) && ehPasta(path.join(pasta, 'trafego'));
}

/**
 * As execuções de uma pasta. Se ela é uma execução, devolve só ela. Senão, as subpastas que forem
 * execuções, em ordem de nome (a pasta é um lote). Lança ErroDeLeitura quando não há nenhuma.
 */
export function execucoesDe(pasta) {
  if (!ehPasta(pasta)) throw new ErroDeLeitura(`${pasta} não existe ou não é uma pasta.`);
  if (ehExecucao(pasta)) return [pasta];
  const filhas = fs.readdirSync(pasta, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()
    .map((nome) => path.join(pasta, nome))
    .filter(ehExecucao);
  if (filhas.length === 0) throw new ErroDeLeitura(`${pasta} não é uma execução (config.json e trafego/) nem tem subpastas que sejam.`);
  return filhas;
}

/** Os arquivos de trafego/ de uma execução, em ordem, já lidos: [ { arquivo, gravado } ]. */
export function lerTrafego(pastaDaExecucao) {
  const dir = path.join(pastaDaExecucao, 'trafego');
  const nome = path.basename(path.resolve(pastaDaExecucao));
  return fs.readdirSync(dir)
    .filter((n) => /^\d+\.json$/.test(n))
    .sort()
    .map((arquivo) => ({ arquivo, gravado: lerJSON(path.join(dir, arquivo), `${nome}/trafego/${arquivo}`) }));
}

/** Os objetos das linhas "data:" de uma resposta gravada, na ordem. O [DONE] e o que não é JSON ficam de fora. */
function dadosDoFluxo(gravado) {
  const texto = (Array.isArray(gravado.pedacos) ? gravado.pedacos : []).map((p) => (typeof p?.texto === 'string' ? p.texto : '')).join('');
  const dados = [];
  for (const linha of texto.split(/\r?\n/)) {
    if (!linha.startsWith('data:')) continue;
    const resto = linha.slice(5).trim();
    if (resto === '' || resto === '[DONE]') continue;
    try {
      const d = JSON.parse(resto);
      if (d && typeof d === 'object') dados.push(d);
    } catch { /* linha que não é JSON não conta */ }
  }
  return dados;
}

/**
 * As chamadas de ferramenta de uma resposta gravada em fluxo: [ { nome, argumentos } ], com os
 * argumentos em texto. Na Chat Completions as chamadas são montadas dos deltas, pelo índice. Na
 * Responses valem os itens function_call fechados (response.output_item.done).
 */
export function chamadasDaResposta(gravado) {
  const porIndice = new Map();
  const prontas = [];
  for (const d of dadosDoFluxo(gravado)) {
    for (const escolha of Array.isArray(d.choices) ? d.choices : []) {
      for (const t of Array.isArray(escolha?.delta?.tool_calls) ? escolha.delta.tool_calls : []) {
        const i = t.index ?? 0;
        if (!porIndice.has(i)) porIndice.set(i, { nome: '', argumentos: '' });
        const c = porIndice.get(i);
        if (typeof t.function?.name === 'string') c.nome += t.function.name;
        if (typeof t.function?.arguments === 'string') c.argumentos += t.function.arguments;
      }
    }
    if (d.type === 'response.output_item.done' && d.item?.type === 'function_call') {
      prontas.push({ nome: typeof d.item.name === 'string' ? d.item.name : '', argumentos: typeof d.item.arguments === 'string' ? d.item.arguments : '' });
    }
  }
  return [...[...porIndice.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c), ...prontas];
}

/** Os nomes das ferramentas declaradas em tools, no formato da Chat Completions ou da Responses. */
function ferramentasDeclaradas(corpo) {
  const nomes = new Set();
  for (const f of Array.isArray(corpo?.tools) ? corpo.tools : []) {
    const nome = f?.function?.name ?? f?.name;
    if (typeof nome === 'string') nomes.add(nome);
  }
  return nomes;
}

const barras = (texto) => texto.replace(/\\/g, '/').replace(/\/{2,}/g, '/');

/** Lê a pasta de trabalho da execução nas formas em que ela pode aparecer numa chamada, em minúsculas e com barra no fim. */
function raizesDaTarefa(pastaDaExecucao) {
  const tarefa = barras(path.resolve(pastaDaExecucao, 'tarefa')).toLowerCase();
  const raizes = [`${tarefa}/`];
  const unidade = /^([a-z]):\/(.*)$/.exec(tarefa);
  if (unidade) raizes.push(`/${unidade[1]}/${unidade[2]}/`);
  return raizes;
}

/**
 * O caminho de uma chamada, relativo à pasta da tarefa e com barras normais. Caminho relativo vale a
 * partir da pasta da tarefa. Caminho absoluto só vale se está dentro dela: ou começa pela pasta da
 * execução no disco, ou traz "/<nome da execução>/tarefa/" (a execução pode ter mudado de lugar depois
 * de gravada). A própria pasta da tarefa, com ou sem barra no fim, sai como ".". O resto sai como
 * "(fora da pasta)".
 */
export function caminhoNaTarefa(bruto, pastaDaExecucao) {
  if (typeof bruto !== 'string' || bruto.trim() === '') return SEM_CAMINHO;
  const limpo = barras(bruto.trim());
  let relativo = limpo;
  if (/^[A-Za-z]:/.test(limpo) || limpo.startsWith('/') || limpo.startsWith('~')) {
    // Com a barra no fim, a própria pasta da tarefa casa com a raiz e sai como ".".
    const minusculo = `${limpo.toLowerCase()}/`;
    const raiz = raizesDaTarefa(pastaDaExecucao).find((r) => minusculo.startsWith(r));
    const marca = `/${path.basename(path.resolve(pastaDaExecucao)).toLowerCase()}/tarefa/`;
    const onde = minusculo.lastIndexOf(marca);
    if (raiz) relativo = limpo.slice(raiz.length);
    else if (onde >= 0) relativo = limpo.slice(onde + marca.length);
    else return FORA;
  }
  const normal = path.posix.normalize(relativo);
  if (normal === '..' || normal.startsWith('../') || normal.startsWith('/')) return FORA;
  return normal;
}

function caminhoDaChamada(chamada, pastaDaExecucao) {
  let argumentos = null;
  try {
    argumentos = JSON.parse(chamada.argumentos);
  } catch { /* argumentos que não são JSON ficam sem caminho */ }
  const bruto = argumentos && typeof argumentos === 'object' ? [argumentos.path, argumentos.file_path, argumentos.caminho].find((x) => typeof x === 'string') : undefined;
  return caminhoNaTarefa(bruto, pastaDaExecucao);
}

function expressaoDosAlvos(alvos) {
  if (alvos === undefined || alvos === null) return ALVOS_PADRAO;
  if (alvos instanceof RegExp) return new RegExp(alvos.source, alvos.flags.replace(/[gy]/g, ''));
  if (typeof alvos === 'string' && alvos !== '') {
    try {
      return new RegExp(alvos);
    } catch {
      throw new RangeError(`alvos pede uma expressão regular válida; veio "${alvos}".`);
    }
  }
  throw new RangeError('alvos pede uma expressão regular (RegExp ou texto).');
}

const contar = (mapa, chave) => { mapa[chave] = (mapa[chave] ?? 0) + 1; };
const numero = (valor) => (typeof valor === 'number' && Number.isFinite(valor) ? valor : null);

/**
 * Exposição de uma execução da bancada. Lê config.json, resultado.json (se houver) e trafego/.
 *
 * Devolve:
 *   execucao (nome da pasta), lote e celula (só quando o config.json traz), tarefa, passos (o tamanho
 *   da tarefa), api, modelo, semente;
 *   respostas (pedidos gravados com corpo em JSON), comChamada, semChamada;
 *   chamadasPorResposta: { "1": quantas respostas trouxeram 1 chamada, "2": ... };
 *   ferramentas: { nome: chamadas };
 *   naoDeclaradas: { nome: chamadas } das chamadas a ferramenta que não está em tools do pedido;
 *   respostasQueGravam: respostas com chamada a write ou a edit, de qualquer arquivo;
 *   maiorGravacaoNumaResposta: o maior número de arquivos gravados numa resposta só;
 *   arquivosDeTrabalho: { respostasQueGravam, maiorGravacaoNumaResposta }, a mesma conta só com os
 *   arquivos que casam com alvos;
 *   statusRuins: pedidos com status diferente de 200;
 *   do resultado.json (null sem ele): concluiu, concluiuSemEmpurrao, empurroes, paradas ([ { passos,
 *   classe } ]), certos, feitos, total, encerramento, pedidos, minutos, custo.
 * Com detalhe: true, também detalhe: [ { n, status, chamadas, gravados, alvos } ], um item por resposta.
 *
 * alvos é uma RegExp (ou o texto de uma) conferida contra o caminho relativo à pasta da tarefa.
 * Nenhum identificador e nenhum caminho da máquina entram na saída.
 */
export function exposicaoDaExecucao(pasta, { alvos, detalhe = false } = {}) {
  const expressao = expressaoDosAlvos(alvos);
  const nome = path.basename(path.resolve(pasta));
  if (!ehExecucao(pasta)) throw new ErroDeLeitura(`${nome} não é uma execução: falta config.json ou trafego/.`);
  const config = lerJSON(path.join(pasta, 'config.json'), `${nome}/config.json`);
  const arquivoDoResultado = path.join(pasta, 'resultado.json');
  const r = fs.existsSync(arquivoDoResultado) ? lerJSON(arquivoDoResultado, `${nome}/resultado.json`) : null;

  const respostas = [];
  const ferramentas = {};
  const naoDeclaradas = {};
  for (const { gravado } of lerTrafego(pasta)) {
    if (!gravado || typeof gravado.corpoPedido !== 'object' || gravado.corpoPedido === null) continue;
    const declaradas = ferramentasDeclaradas(gravado.corpoPedido);
    const chamadas = chamadasDaResposta(gravado);
    const gravados = new Set();
    let semCaminho = 0;
    for (const c of chamadas) {
      contar(ferramentas, c.nome);
      if (!declaradas.has(c.nome)) contar(naoDeclaradas, c.nome);
      if (!ESCREVE.has(c.nome)) continue;
      const caminho = caminhoDaChamada(c, pasta);
      if (caminho === SEM_CAMINHO || caminho === FORA) semCaminho += 1;
      gravados.add(caminho);
    }
    const lista = [...gravados];
    // Cada gravação sem caminho ou fora da pasta conta como um arquivo; as outras contam uma vez por arquivo.
    const quantos = lista.filter((c) => c !== SEM_CAMINHO && c !== FORA).length + semCaminho;
    respostas.push({
      n: numero(gravado.n), status: gravado.status ?? null, chamadas: chamadas.map((c) => c.nome),
      gravados: lista, quantosGravados: quantos, alvos: lista.filter((c) => expressao.test(c)),
    });
  }

  const comChamada = respostas.filter((x) => x.chamadas.length > 0);
  const chamadasPorResposta = {};
  for (const x of comChamada) contar(chamadasPorResposta, x.chamadas.length);
  const v = r?.verificacao ?? null;
  const saida = {
    execucao: nome,
    ...(config.lote !== undefined && config.lote !== null ? { lote: config.lote } : {}),
    ...(config.celula !== undefined && config.celula !== null ? { celula: config.celula } : {}),
    tarefa: config.tarefa ?? null, passos: config.passos ?? null, api: config.api ?? null, modelo: config.modelo ?? null, semente: config.semente ?? null,
    respostas: respostas.length, comChamada: comChamada.length, semChamada: respostas.length - comChamada.length,
    chamadasPorResposta, ferramentas, naoDeclaradas,
    respostasQueGravam: respostas.filter((x) => x.quantosGravados > 0).length,
    maiorGravacaoNumaResposta: Math.max(0, ...respostas.map((x) => x.quantosGravados)),
    arquivosDeTrabalho: {
      respostasQueGravam: respostas.filter((x) => x.alvos.length > 0).length,
      maiorGravacaoNumaResposta: Math.max(0, ...respostas.map((x) => x.alvos.length)),
    },
    statusRuins: respostas.filter((x) => x.status !== 200).length,
    concluiu: r?.concluiu ?? null, concluiuSemEmpurrao: r?.concluiuSemEmpurrao ?? null, empurroes: r?.empurroes ?? null,
    paradas: r ? (Array.isArray(r.paradas) ? r.paradas : []).map((p) => ({ passos: p?.passos ?? null, classe: p?.classe ?? null })) : null,
    certos: v?.certos ?? null, feitos: v?.feitos ?? null, total: v?.total ?? null, encerramento: r?.encerramento ?? null,
    pedidos: r?.pedidos ?? null,
    minutos: numero(r?.duracaoMs) === null ? null : Number((r.duracaoMs / 60000).toFixed(1)),
    custo: numero(r?.custoEstimado) === null ? null : Number(r.custoEstimado.toFixed(4)),
  };
  if (detalhe) saida.detalhe = respostas.map((x) => ({ n: x.n, status: x.status, chamadas: x.chamadas, gravados: x.gravados, alvos: x.alvos }));
  return saida;
}

/**
 * Resumo por célula das execuções que têm célula, na ordem em que as células aparecem:
 * [ { celula, execucoes, menorComChamada, maiorComChamada } ].
 */
export function resumirPorCelula(exposicoes) {
  const celulas = new Map();
  for (const e of exposicoes) {
    if (e.celula === undefined) continue;
    if (!celulas.has(e.celula)) celulas.set(e.celula, { celula: e.celula, execucoes: 0, menorComChamada: Infinity, maiorComChamada: -Infinity });
    const c = celulas.get(e.celula);
    c.execucoes += 1;
    c.menorComChamada = Math.min(c.menorComChamada, e.comChamada);
    c.maiorComChamada = Math.max(c.maiorComChamada, e.comChamada);
  }
  return [...celulas.values()];
}

const simNao = (valor) => (valor === null ? '-' : valor ? 'sim' : 'não');
const ouTraco = (valor) => (valor === null || valor === undefined ? '-' : String(valor));

function alinhar(linhas) {
  const larguras = linhas[0].map((_, i) => Math.max(...linhas.map((l) => l[i].length)));
  return linhas.map((l) => l.map((celula, i) => (i === 0 ? celula.padEnd(larguras[i]) : celula.padStart(larguras[i]))).join('  ').trimEnd());
}

/** Uma linha de texto por resposta: o número do pedido, as ferramentas chamadas e os arquivos de trabalho gravados. */
export function linhasDoDetalhe(exposicao) {
  return (exposicao.detalhe ?? []).map((x) => {
    const status = x.status === 200 ? '' : `  [status ${ouTraco(x.status)}]`;
    const alvos = x.alvos.length > 0 ? `  -> ${x.alvos.join(', ')}` : '';
    return `  ${ouTraco(x.n).padStart(4)} ${x.chamadas.join('+') || '(sem chamada)'}${alvos}${status}`;
  });
}

/** Tabela de texto: uma linha por execução e, se houver célula, o resumo por célula. */
export function paraTexto(exposicoes) {
  const cabecalho = ['execução', 'célula', 'api', 'modelo', 'respostas', 'com chamada', 'sem chamada', 'maior resposta', 'gravam', 'maior gravação', 'não declaradas', 'status ruins', 'concluiu', 'empurrões', 'certos'];
  const linhas = [cabecalho];
  const partes = [];
  for (const e of exposicoes) {
    const maior = Math.max(0, ...Object.keys(e.chamadasPorResposta).map(Number));
    linhas.push([
      e.execucao, ouTraco(e.celula), ouTraco(e.api), ouTraco(e.modelo), String(e.respostas), String(e.comChamada), String(e.semChamada), String(maior),
      String(e.arquivosDeTrabalho.respostasQueGravam), String(e.arquivosDeTrabalho.maiorGravacaoNumaResposta),
      String(Object.values(e.naoDeclaradas).reduce((a, b) => a + b, 0)), String(e.statusRuins),
      simNao(e.concluiu), ouTraco(e.empurroes), e.total === null ? '-' : `${ouTraco(e.certos)} de ${e.total}`,
    ]);
  }
  const alinhadas = alinhar(linhas);
  if (exposicoes.some((e) => e.detalhe)) {
    partes.push(alinhadas[0]);
    exposicoes.forEach((e, i) => partes.push(alinhadas[i + 1], ...linhasDoDetalhe(e)));
  } else partes.push(...alinhadas);
  partes.push('', 'maior resposta: o maior número de chamadas numa resposta. gravam e maior gravação: respostas que gravaram arquivo de trabalho, e o maior número deles numa resposta.');
  const celulas = resumirPorCelula(exposicoes);
  if (celulas.length > 0) {
    partes.push('', 'Respostas com chamada, por célula:');
    for (const c of celulas) partes.push(`  ${c.celula}: ${c.execucoes} ${c.execucoes === 1 ? 'execução' : 'execuções'}, de ${c.menorComChamada} a ${c.maiorComChamada}`);
  }
  return partes.join('\n') + '\n';
}

/** Linha de comando. Devolve o código de saída. */
export function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  const uso = (mensagem) => {
    erro.write(`${mensagem}\nUse --ajuda para ver as opções.\n`);
    return 2;
  };
  const pastas = [];
  let detalhe = false;
  let emJson = false;
  let alvos;
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (nome === '--detalhe') detalhe = true;
    else if (nome === '--json') emJson = true;
    else if (nome === '--alvos' && i + 1 < argumentos.length) {
      try {
        alvos = new RegExp(argumentos[++i]);
      } catch {
        return uso(`A opção --alvos pede uma expressão regular válida; veio "${argumentos[i]}".`);
      }
    } else if (nome.startsWith('--')) return uso(`Opção desconhecida ou sem valor: ${nome}`);
    else pastas.push(nome);
  }
  if (pastas.length === 0) return uso('Falta a pasta de uma execução ou de um lote.');

  const exposicoes = [];
  let falhas = 0;
  const tentar = (funcao) => {
    try {
      return funcao();
    } catch (e) {
      if (!(e instanceof ErroDeLeitura)) throw e;
      falhas += 1;
      erro.write(`Erro: ${e.message}\n`);
      return null;
    }
  };
  for (const pasta of pastas) {
    for (const execucao of tentar(() => execucoesDe(pasta)) ?? []) {
      const exposicao = tentar(() => exposicaoDaExecucao(execucao, { alvos, detalhe }));
      if (exposicao) exposicoes.push(exposicao);
    }
  }
  if (emJson) for (const e of exposicoes) saida.write(JSON.stringify(e) + '\n');
  else if (exposicoes.length > 0) saida.write(paraTexto(exposicoes));
  return falhas > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
