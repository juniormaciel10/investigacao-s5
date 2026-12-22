// Espera no meio do fluxo: em cada resposta gravada, o maior intervalo entre dois eventos úteis
// seguidos, entre que eventos ele caiu e o que a resposta trouxe. Soma por grupo e compara grupos.
// Só lê. Vale para a Chat Completions e para a Responses.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wilson, fisherExato, mediana } from './estatistica.mjs';
import { ErroDeLeitura, ehExecucao, execucoesDe, lerTrafego } from './exposicao.mjs';

/** Corte padrão, em milissegundos: a resposta esperou se o maior intervalo chega a ele. */
export const CORTE_PADRAO_MS = 25000;

const AJUDA = `Espera no meio do fluxo: respostas gravadas que ficaram paradas entre dois eventos.

Uso:
  node analise/espera.mjs <pasta> [<pasta> ...] [--corte 25000] [--comparar a,b] [--linhas] [--json] [--api chat|responses]

Cada pasta é uma execução da bancada (config.json e trafego/), um lote (subpastas que são execuções)
ou uma rodada do reenvio com gravação (<pasta>/<ponto>/trafego/, com a lista de pontos no config.json).

Opções:
  --corte N          milissegundos; a resposta esperou se o maior intervalo entre dois eventos úteis
                     seguidos é N ou mais. Padrão: ${CORTE_PADRAO_MS}
  --comparar a,b     teste exato de Fisher, bilateral, entre os braços a e b de rodadas de reenvio com
                     pontos chamados <prefixo>-<braço>; com os modelos juntos e por modelo (pode repetir)
  --linhas           mais uma linha por resposta
  --json             um objeto JSON no lugar das tabelas de texto
  --api <nome>       só as respostas de uma API: chat ou responses
  --ajuda            mostra este texto

Depois das contagens vêm as medianas de três tempos, por braço (quando há) e por api e modelo: até o
primeiro evento útil, do primeiro ao último evento útil, e a duração total da resposta.
Evento útil é uma linha "data:" com JSON. Os comentários do fluxo (": ping") e o "[DONE]" não contam.
Só entram nas tabelas as respostas com status 200 e fluxo terminado; as outras são contadas à parte.
Código de saída: 0 em sucesso, 2 em erro de uso, 1 se alguma pasta não puder ser lida.
`;

const numero = (valor) => (typeof valor === 'number' && Number.isFinite(valor) ? valor : null);

// Nome de um evento: o tipo dele (ou chat.chunk para um pedaço da Chat Completions), com o tipo do item entre parênteses.
function nomeDoEvento(d) {
  if (!d) return null;
  const tipo = typeof d.type === 'string' ? d.type : Array.isArray(d.choices) ? 'chat.chunk' : '?';
  return typeof d.item?.type === 'string' ? `${tipo}(${d.item.type})` : tipo;
}

/**
 * Leitura de uma resposta gravada pelo gravador. gravado é o conteúdo de um arquivo de trafego/.
 *
 * O fluxo é lido linha a linha. Cada linha "data:" com JSON é um evento útil, com o instante do pedaço
 * em que a linha terminou de chegar. Os comentários (linhas que começam com dois pontos, como ": ping")
 * são contados em pings e não são eventos; o "data: [DONE]" também não é.
 *
 * Devolve:
 *   n, inicio, status, fimMs: como estão no arquivo;
 *   primeiroEventoMs, ultimoEventoMs: o instante do primeiro e do último evento útil, ou null sem nenhum;
 *   maiorIntervaloMs: o maior intervalo entre dois eventos úteis seguidos (0 com menos de dois);
 *   antes, depois: o tipo dos dois eventos entre os quais ele caiu, com o tipo do item entre
 *   parênteses quando há ("response.output_item.added(reasoning)"); na Chat Completions, "chat.chunk";
 *   pings: quantos comentários vieram;
 *   pingsAntesDoPrimeiroEvento: quantos deles chegaram antes do primeiro evento útil (todos, sem nenhum evento);
 *   esperou: maiorIntervaloMs maior ou igual a corteMs (padrão 25000);
 *   completou: veio response.completed (Responses) ou [DONE] (Chat Completions);
 *   tokensDeRaciocinio, tokensDeSaida: do uso informado, ou null;
 *   chamadas: quantas chamadas de ferramenta; texto: se veio texto;
 *   itensDeRaciocinio, partesDoResumo, caracteresDoResumo: dos itens de raciocínio da Responses;
 *   pediuResumo: o valor de reasoning.summary no corpo do pedido, ou null quando o campo não foi.
 */
export function analisarResposta(gravado, { corteMs = CORTE_PADRAO_MS } = {}) {
  if (!Number.isFinite(corteMs) || corteMs <= 0) throw new RangeError('analisarResposta: corteMs pede um número maior que zero.');
  const eventos = [];
  let pings = 0;
  let pingsAntesDoPrimeiroEvento = 0;
  let fimDaChat = false;
  const lerLinha = (linha, tMs) => {
    if (linha.startsWith(':')) {
      pings += 1;
      if (eventos.length === 0) pingsAntesDoPrimeiroEvento += 1;
      return;
    }
    if (!linha.startsWith('data:')) return;
    const resto = linha.slice(5).trim();
    if (resto === '[DONE]') {
      fimDaChat = true;
      return;
    }
    try {
      const d = JSON.parse(resto);
      if (d && typeof d === 'object') eventos.push({ tMs, d });
    } catch { /* linha que não é JSON não é evento */ }
  };
  let sobra = '';
  let ultimoMs = null;
  for (const pedaco of Array.isArray(gravado?.pedacos) ? gravado.pedacos : []) {
    if (typeof pedaco?.texto !== 'string') continue;
    const linhas = (sobra + pedaco.texto).split('\n');
    sobra = linhas.pop();
    ultimoMs = pedaco.tMs;
    for (const linha of linhas) lerLinha(linha.replace(/\r$/, ''), pedaco.tMs);
  }
  if (sobra !== '') lerLinha(sobra.replace(/\r$/, ''), ultimoMs);

  let maior = 0;
  let antes = null;
  let depois = null;
  for (let k = 1; k < eventos.length; k++) {
    const intervalo = eventos[k].tMs - eventos[k - 1].tMs;
    if (intervalo > maior) {
      maior = intervalo;
      antes = eventos[k - 1].d;
      depois = eventos[k].d;
    }
  }

  let tokensDeRaciocinio = null;
  let tokensDeSaida = null;
  let chamadas = 0;
  let texto = false;
  let itensDeRaciocinio = 0;
  let partesDoResumo = 0;
  let caracteresDoResumo = 0;
  let completou = false;
  for (const { d } of eventos) {
    if (d.type === 'response.output_item.done') {
      if (d.item?.type === 'reasoning') {
        itensDeRaciocinio += 1;
        for (const parte of Array.isArray(d.item.summary) ? d.item.summary : []) {
          partesDoResumo += 1;
          caracteresDoResumo += typeof parte?.text === 'string' ? parte.text.length : 0;
        }
      }
      if (d.item?.type === 'function_call') chamadas += 1;
      if (d.item?.type === 'message') texto = true;
    }
    if (d.type === 'response.completed') {
      completou = true;
      tokensDeRaciocinio = numero(d.response?.usage?.output_tokens_details?.reasoning_tokens);
      tokensDeSaida = numero(d.response?.usage?.output_tokens);
    }
    for (const escolha of Array.isArray(d.choices) ? d.choices : []) {
      for (const t of Array.isArray(escolha?.delta?.tool_calls) ? escolha.delta.tool_calls : []) if (t?.function?.name) chamadas += 1;
      if (typeof escolha?.delta?.content === 'string' && escolha.delta.content.trim() !== '') texto = true;
    }
    if (d.usage && typeof d.usage === 'object') {
      tokensDeRaciocinio = numero(d.usage.completion_tokens_details?.reasoning_tokens) ?? tokensDeRaciocinio;
      tokensDeSaida = numero(d.usage.completion_tokens) ?? tokensDeSaida;
    }
  }
  const raciocinioDoPedido = gravado?.corpoPedido?.reasoning;
  const temResumoNoPedido = raciocinioDoPedido && typeof raciocinioDoPedido === 'object' && Object.hasOwn(raciocinioDoPedido, 'summary');
  return {
    n: numero(gravado?.n), inicio: typeof gravado?.inicio === 'string' ? gravado.inicio : null, status: gravado?.status ?? null, fimMs: numero(gravado?.fimMs),
    primeiroEventoMs: eventos.length > 0 ? eventos[0].tMs : null,
    ultimoEventoMs: eventos.length > 0 ? eventos[eventos.length - 1].tMs : null,
    maiorIntervaloMs: maior, antes: nomeDoEvento(antes), depois: nomeDoEvento(depois), pings, pingsAntesDoPrimeiroEvento, esperou: maior >= corteMs,
    completou: completou || fimDaChat,
    tokensDeRaciocinio, tokensDeSaida, chamadas, texto, itensDeRaciocinio, partesDoResumo, caracteresDoResumo,
    pediuResumo: temResumoNoPedido ? raciocinioDoPedido.summary : null,
  };
}

// A API de um pedido gravado, pela rota: /responses no fim do caminho, sem contar parâmetros nem barras finais.
function apiDoCaminho(caminho) {
  if (typeof caminho !== 'string') return null;
  return /\/responses$/.test(caminho.split('?')[0].replace(/\/+$/, '')) ? 'responses' : 'chat';
}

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

// As respostas de uma pasta com trafego/. origem são os campos que dizem de onde elas vieram.
function respostasDoTrafego(pasta, origem, { corteMs, apiPadrao = null, modeloPadrao = null }) {
  const respostas = [];
  for (const { gravado } of lerTrafego(pasta)) {
    if (!gravado || typeof gravado.corpoPedido !== 'object' || gravado.corpoPedido === null) continue;
    if (!Array.isArray(gravado.pedacos) || gravado.pedacos.length === 0) continue;
    const analise = analisarResposta(gravado, { corteMs });
    respostas.push({
      ...origem,
      api: apiPadrao ?? apiDoCaminho(gravado.caminho),
      modelo: typeof gravado.corpoPedido.model === 'string' ? gravado.corpoPedido.model : modeloPadrao,
      ...analise,
      valida: gravado.status === 200 && analise.completou,
    });
  }
  return respostas;
}

/**
 * As respostas gravadas de uma pasta, cada uma com a leitura de analisarResposta e de onde veio.
 *
 * A pasta pode ser:
 *   uma execução da bancada (config.json e trafego/): cada resposta ganha execucao (o nome da pasta) e,
 *   se o config.json traz, celula e lote;
 *   uma rodada do reenvio com gravação (config.json com a lista pontos e <pasta>/<ponto>/trafego/):
 *   cada resposta ganha rodada (o id da rodada), ponto e, quando o nome do ponto é <prefixo>-<braço>,
 *   prefixo e braco (o nome é cortado no primeiro hífen);
 *   um lote: as subpastas que são execuções, em ordem de nome.
 * Toda resposta ganha api ("chat" ou "responses"), modelo e valida (status 200 e fluxo terminado).
 * Arquivo sem fluxo gravado ou sem corpo de pedido em JSON fica de fora.
 * Lança ErroDeLeitura quando a pasta não é nenhuma das três.
 */
export function lerRespostas(pasta, { corteMs = CORTE_PADRAO_MS } = {}) {
  if (!fs.existsSync(pasta) || !fs.statSync(pasta).isDirectory()) throw new ErroDeLeitura(`${pasta} não existe ou não é uma pasta.`);
  const nome = path.basename(path.resolve(pasta));
  const arquivoDaConfig = path.join(pasta, 'config.json');
  if (!ehExecucao(pasta) && fs.existsSync(arquivoDaConfig)) {
    const config = lerJSON(arquivoDaConfig, `${nome}/config.json`);
    if (Array.isArray(config?.pontos)) {
      const respostas = [];
      let comTrafego = 0;
      for (const ponto of config.pontos) {
        if (typeof ponto?.nome !== 'string' || !fs.existsSync(path.join(pasta, ponto.nome, 'trafego'))) continue;
        comTrafego += 1;
        const corte = ponto.nome.indexOf('-');
        const origem = {
          rodada: typeof config.id === 'string' ? config.id : nome,
          ponto: ponto.nome,
          ...(corte > 0 && corte < ponto.nome.length - 1 ? { prefixo: ponto.nome.slice(0, corte), braco: ponto.nome.slice(corte + 1) } : {}),
        };
        respostas.push(...respostasDoTrafego(path.join(pasta, ponto.nome), origem, { corteMs }));
      }
      if (comTrafego === 0) throw new ErroDeLeitura(`${nome} é uma rodada de reenvio sem tráfego gravado (a rodada pede "gravar": true).`);
      return respostas;
    }
  }
  const respostas = [];
  for (const execucao of execucoesDe(pasta)) {
    const nomeDaExecucao = path.basename(path.resolve(execucao));
    const config = lerJSON(path.join(execucao, 'config.json'), `${nomeDaExecucao}/config.json`);
    const origem = {
      execucao: nomeDaExecucao,
      ...(config?.lote !== undefined && config.lote !== null ? { lote: config.lote } : {}),
      ...(config?.celula !== undefined && config.celula !== null ? { celula: config.celula } : {}),
    };
    const apiPadrao = config?.api === 'chat' || config?.api === 'responses' ? config.api : null;
    respostas.push(...respostasDoTrafego(execucao, origem, { corteMs, apiPadrao, modeloPadrao: typeof config?.modelo === 'string' ? config.modelo : null }));
  }
  return respostas;
}

const FAIXAS = ['0', '1 a 20', '21 a 100', '101 a 500', '501 a 2000', 'acima de 2000', 'sem dado'];

/** A faixa de tokens de raciocínio de uma resposta: 0, 1 a 20, 21 a 100, 101 a 500, 501 a 2000, acima de 2000, ou sem dado. */
export function faixaDeRaciocinio(tokens) {
  if (typeof tokens !== 'number' || !Number.isFinite(tokens)) return 'sem dado';
  if (tokens <= 0) return '0';
  if (tokens <= 20) return '1 a 20';
  if (tokens <= 100) return '21 a 100';
  if (tokens <= 500) return '101 a 500';
  if (tokens <= 2000) return '501 a 2000';
  return 'acima de 2000';
}

function dezenaDeMinuto(inicio) {
  const quando = new Date(inicio ?? NaN);
  if (Number.isNaN(quando.getTime())) return null;
  const iso = quando.toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 15)}0`;
}

/**
 * Os grupos prontos de tabelar. Cada um tem titulo, chave (a resposta entra no grupo com esse nome; null
 * deixa a resposta de fora da tabela) e, quando a ordem não é a do nome, posicao.
 */
export const GRUPOS = Object.freeze({
  'api-e-modelo': { titulo: 'Por api e modelo', chave: (r) => `${r.api ?? '?'} ${r.modelo ?? '?'}` },
  celula: { titulo: 'Por célula', chave: (r) => (r.celula === undefined ? null : String(r.celula)) },
  'resumo-pedido': { titulo: 'Por reasoning.summary no pedido', chave: (r) => (r.pediuResumo === null ? 'sem o campo' : `summary=${typeof r.pediuResumo === 'string' ? r.pediuResumo : JSON.stringify(r.pediuResumo)}`) },
  'resumo-veio': { titulo: 'Por resumo do raciocínio (só respostas com item de raciocínio)', chave: (r) => (r.itensDeRaciocinio > 0 ? (r.partesDoResumo > 0 ? 'resumo veio' : 'resumo não veio') : null) },
  raciocinio: { titulo: 'Por tokens de raciocínio', chave: (r) => faixaDeRaciocinio(r.tokensDeRaciocinio), posicao: (r) => FAIXAS.indexOf(faixaDeRaciocinio(r.tokensDeRaciocinio)) },
  forma: {
    titulo: 'Por forma da resposta',
    chave: (r) => `${r.chamadas === 0 ? 'sem chamada' : r.chamadas === 1 ? '1 chamada' : `${r.chamadas} chamadas`}, ${r.texto ? 'com texto' : 'sem texto'}`,
    posicao: (r) => r.chamadas * 2 + (r.texto ? 1 : 0),
  },
  eventos: { titulo: 'Entre que eventos a espera caiu (só as que esperaram)', chave: (r) => (r.esperou ? `${r.antes} -> ${r.depois}` : null) },
  minuto: { titulo: 'Por dezena de minuto do começo do pedido (UTC)', chave: (r) => dezenaDeMinuto(r.inicio) },
  braco: { titulo: 'Por braço', chave: (r) => r.braco ?? null },
  'modelo-e-braco': { titulo: 'Por modelo e braço', chave: (r) => (r.braco === undefined ? null : `${r.modelo ?? '?'} ${r.braco}`) },
  'prefixo-e-braco': { titulo: 'Por prefixo e braço', chave: (r) => (r.braco === undefined ? null : `${r.prefixo} ${r.braco}`) },
});

/**
 * Os três tempos de uma resposta, em milissegundos, no relógio de quem gravou:
 *   atePrimeiroEventoMs: do começo do pedido ao primeiro evento útil;
 *   doPrimeiroAoUltimoEventoMs: do primeiro ao último evento útil;
 *   duracaoMs: do começo do pedido ao fim do fluxo (fimMs).
 * Cada um sai null quando a resposta não traz o dado.
 */
export function temposDaResposta(r) {
  const primeiro = numero(r?.primeiroEventoMs);
  const ultimo = numero(r?.ultimoEventoMs);
  return {
    atePrimeiroEventoMs: primeiro,
    doPrimeiroAoUltimoEventoMs: primeiro === null || ultimo === null ? null : ultimo - primeiro,
    duracaoMs: numero(r?.fimMs),
  };
}

/**
 * Conta as respostas que esperaram, por grupo, com intervalo de Wilson de 95%, e dá a mediana dos tempos do grupo.
 * respostas: a lista de lerRespostas (ou objetos com esperou). Só contam as válidas (valida diferente de false).
 * agrupar: o nome de um grupo de GRUPOS ou uma função que recebe a resposta e devolve o nome do grupo
 * (null deixa a resposta de fora).
 * Devolve [ { grupo, k, n, fracao, inferior, superior, medianaAtePrimeiroEventoMs,
 * medianaDoPrimeiroAoUltimoEventoMs, medianaDuracaoMs } ], com k respostas que esperaram em n.
 * As três medianas são as dos tempos de temposDaResposta entre as respostas do grupo; resposta sem o dado
 * fica fora da mediana, e a mediana sai null quando nenhuma resposta do grupo traz o dado.
 */
export function tabelar(respostas, { agrupar } = {}) {
  if (!Array.isArray(respostas)) throw new RangeError('tabelar pede a lista de respostas.');
  const definicao = typeof agrupar === 'function' ? { chave: agrupar } : Object.hasOwn(GRUPOS, agrupar ?? '') ? GRUPOS[agrupar] : null;
  if (!definicao) throw new RangeError(`tabelar: agrupar pede uma função ou um destes nomes: ${Object.keys(GRUPOS).join(', ')}.`);
  const grupos = new Map();
  for (const r of respostas) {
    if (r?.valida === false) continue;
    const chave = definicao.chave(r);
    if (chave === null || chave === undefined) continue;
    const nome = String(chave);
    if (!grupos.has(nome)) grupos.set(nome, { grupo: nome, k: 0, n: 0, posicao: definicao.posicao ? definicao.posicao(r) : 0, tempos: [] });
    const g = grupos.get(nome);
    g.n += 1;
    if (r.esperou) g.k += 1;
    g.tempos.push(temposDaResposta(r));
  }
  return [...grupos.values()]
    .sort((a, b) => a.posicao - b.posicao || a.grupo.localeCompare(b.grupo, 'pt', { numeric: true }))
    .map((g) => {
      const w = wilson(g.k, g.n);
      return {
        grupo: g.grupo, k: g.k, n: g.n, fracao: w.p, inferior: w.inferior, superior: w.superior,
        medianaAtePrimeiroEventoMs: mediana(g.tempos.map((t) => t.atePrimeiroEventoMs)),
        medianaDoPrimeiroAoUltimoEventoMs: mediana(g.tempos.map((t) => t.doPrimeiroAoUltimoEventoMs)),
        medianaDuracaoMs: mediana(g.tempos.map((t) => t.duracaoMs)),
      };
    });
}

function filtroDe(grupo, nome) {
  if (typeof grupo === 'function') return grupo;
  if (grupo && typeof grupo === 'object') return (r) => Object.entries(grupo).every(([campo, valor]) => r[campo] === valor);
  throw new RangeError(`comparar: ${nome} pede uma função ou um objeto { campo: valor }.`);
}

/**
 * Teste exato de Fisher, bilateral, entre dois grupos de respostas.
 * grupoA e grupoB: uma função que diz se a resposta é do grupo, ou um objeto { campo: valor } com os
 * campos que têm de bater (por exemplo { braco: "auto", modelo: "S5" }). Só contam as válidas.
 * Devolve { a, b, p }, com a e b como { k, n, fracao }: k respostas que esperaram em n.
 * Com um grupo vazio, p é null.
 */
export function comparar(respostas, { grupoA, grupoB } = {}) {
  if (!Array.isArray(respostas)) throw new RangeError('comparar pede a lista de respostas.');
  const contar = (filtro) => {
    const dele = respostas.filter((r) => r?.valida !== false && filtro(r));
    const k = dele.filter((r) => r.esperou).length;
    return { k, n: dele.length, fracao: dele.length === 0 ? null : k / dele.length };
  };
  const a = contar(filtroDe(grupoA, 'grupoA'));
  const b = contar(filtroDe(grupoB, 'grupoB'));
  return { a, b, p: a.n === 0 || b.n === 0 ? null : fisherExato(a.k, a.n - a.k, b.k, b.n - b.k) };
}

/**
 * Compara dois braços de rodadas de reenvio: com os modelos juntos e, havendo mais de um, por modelo.
 * Devolve [ { bracoA, bracoB, modelo, a, b, p } ], com modelo null na linha dos modelos juntos.
 */
export function compararBracos(respostas, bracoA, bracoB) {
  const modelos = [...new Set(respostas.filter((r) => r.braco === bracoA || r.braco === bracoB).map((r) => r.modelo))].sort();
  const linhas = [{ bracoA, bracoB, modelo: null, ...comparar(respostas, { grupoA: { braco: bracoA }, grupoB: { braco: bracoB } }) }];
  if (modelos.length > 1) {
    for (const modelo of modelos) linhas.push({ bracoA, bracoB, modelo, ...comparar(respostas, { grupoA: { braco: bracoA, modelo }, grupoB: { braco: bracoB, modelo } }) });
  }
  return linhas;
}

const virgula = (texto) => texto.replace('.', ',');
const porcento = (fracao) => (fracao === null ? 'sem dado' : `${virgula((fracao * 100).toFixed(1))}%`);
const escreverMs = (ms) => (ms === null || ms === undefined ? 'sem dado' : String(Math.round(ms)));
const escreverP = (p) => (p === null ? 'sem dado' : p >= 0.0001 ? virgula(p.toFixed(4)) : virgula(p.toExponential(1)));

function alinhar(linhas) {
  const larguras = linhas[0].map((_, i) => Math.max(...linhas.map((l) => l[i].length)));
  return linhas.map((l) => '  ' + l.map((celula, i) => (i === 0 ? celula.padEnd(larguras[i]) : celula.padStart(larguras[i]))).join('  ').trimEnd());
}

/** De onde uma resposta veio, em texto: a execução, ou a rodada e o ponto. */
function origemEmTexto(r) {
  return r.execucao !== undefined ? r.execucao : `${r.rodada}/${r.ponto}`;
}

/** Uma linha de texto por resposta, sem identificadores. largura alinha a coluna da origem. */
export function linhaDaResposta(r, largura = 0) {
  const marca = r.valida === false ? 'FORA   ' : r.esperou ? 'ESPEROU' : '       ';
  const entre = r.antes === null ? '' : ` entre ${r.antes} e ${r.depois}`;
  return `  ${origemEmTexto(r).padEnd(largura)} ${String(r.n ?? '-').padStart(4)} ${marca} maior=${String(r.maiorIntervaloMs).padStart(6)}ms pings=${r.pings} pings-antes=${r.pingsAntesDoPrimeiroEvento ?? '-'} raciocinio=${r.tokensDeRaciocinio ?? '-'} saida=${r.tokensDeSaida ?? '-'} `
    + `itens=${r.itensDeRaciocinio} resumo=${r.partesDoResumo}/${r.caracteresDoResumo} chamadas=${r.chamadas} texto=${r.texto ? 's' : 'n'}${entre}`;
}

// As tabelas que têm algum grupo, na ordem de GRUPOS. Por modelo e braço só entra com mais de um modelo.
function montarTabelas(respostas) {
  const tabelas = {};
  const modelosComBraco = new Set(respostas.filter((r) => r.braco !== undefined && r.valida !== false).map((r) => r.modelo));
  for (const nome of Object.keys(GRUPOS)) {
    if (nome === 'modelo-e-braco' && modelosComBraco.size < 2) continue;
    const tabela = tabelar(respostas, { agrupar: nome });
    if (tabela.length > 0) tabelas[nome] = tabela;
  }
  return tabelas;
}

/**
 * Junta o que a linha de comando mostra: { corteMs, respostas, foraDaConta, apis, tabelas, comparacoes }.
 * respostas conta as válidas; foraDaConta, as que têm status diferente de 200 ou fluxo sem fim.
 * tabelas traz uma tabela de tabelar por nome de grupo, só as que têm algum grupo.
 * pares: lista de [braçoA, braçoB] para compararBracos.
 */
export function resumir(respostas, { corteMs = CORTE_PADRAO_MS, pares = [] } = {}) {
  const validas = respostas.filter((r) => r.valida !== false);
  return {
    corteMs,
    respostas: validas.length,
    foraDaConta: respostas.length - validas.length,
    apis: [...new Set(validas.map((r) => r.api))].sort(),
    tabelas: montarTabelas(respostas),
    comparacoes: pares.flatMap(([a, b]) => compararBracos(respostas, a, b)),
  };
}

// Os grupos que ganham tabela de tempos na saída de texto, com o título de cada uma.
const TABELAS_DE_TEMPOS = Object.freeze({ braco: 'Tempos por braço', 'api-e-modelo': 'Tempos por api e modelo' });

/**
 * As tabelas de resumir em texto. Com linhas, uma linha por resposta antes das tabelas.
 * Depois das tabelas de contagem vêm as de tempos: por braço, quando há braços, e por api e modelo.
 */
export function paraTexto(resumo, { linhas = null } = {}) {
  const partes = [`respostas ${resumo.respostas}; fora da conta (status diferente de 200 ou fluxo sem fim) ${resumo.foraDaConta}; corte ${resumo.corteMs} ms`];
  if (resumo.apis.length > 1) partes.push('As tabelas somam as respostas das duas APIs. Para ver uma só, use --api.');
  if (linhas) {
    const largura = Math.max(0, ...linhas.map((r) => origemEmTexto(r).length));
    partes.push('', 'Respostas', ...linhas.map((r) => linhaDaResposta(r, largura)));
  }
  for (const [nome, tabela] of Object.entries(resumo.tabelas)) {
    partes.push('', GRUPOS[nome].titulo);
    partes.push(...alinhar([
      ['grupo', 'esperaram', 'respostas', 'fração', 'intervalo de 95%'],
      ...tabela.map((g) => [g.grupo, String(g.k), String(g.n), porcento(g.fracao), `${porcento(g.inferior)} a ${porcento(g.superior)}`]),
    ]));
  }
  for (const [nome, titulo] of Object.entries(TABELAS_DE_TEMPOS)) {
    const tabela = resumo.tabelas[nome];
    if (!tabela) continue;
    partes.push('', `${titulo} (mediana, em ms)`);
    partes.push(...alinhar([
      ['grupo', 'respostas', 'até o primeiro evento', 'do primeiro ao último evento', 'duração total'],
      ...tabela.map((g) => [g.grupo, String(g.n), escreverMs(g.medianaAtePrimeiroEventoMs), escreverMs(g.medianaDoPrimeiroAoUltimoEventoMs), escreverMs(g.medianaDuracaoMs)]),
    ]));
  }
  if (resumo.comparacoes.length > 0) partes.push('', 'Comparação entre braços (Fisher exato, bilateral)');
  for (const c of resumo.comparacoes) {
    partes.push(`  ${c.modelo === null ? 'todos os modelos' : c.modelo}: ${c.bracoA} ${c.a.k} de ${c.a.n} (${porcento(c.a.fracao)}), ${c.bracoB} ${c.b.k} de ${c.b.n} (${porcento(c.b.fracao)}). p = ${escreverP(c.p)}`);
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
  const pares = [];
  let corteMs = CORTE_PADRAO_MS;
  let mostrarLinhas = false;
  let emJson = false;
  let api = null;
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (nome === '--linhas') mostrarLinhas = true;
    else if (nome === '--json') emJson = true;
    else if (nome === '--corte' && i + 1 < argumentos.length) {
      const texto = argumentos[++i];
      corteMs = /^\d+(\.\d+)?$/.test(texto) ? Number(texto) : NaN;
      if (!Number.isFinite(corteMs) || corteMs <= 0) return uso('A opção --corte pede um número de milissegundos maior que zero.');
    } else if (nome === '--comparar' && i + 1 < argumentos.length) {
      const par = argumentos[++i].split(',');
      if (par.length !== 2 || par.some((p) => p === '') || par[0] === par[1]) return uso('A opção --comparar pede dois nomes de braço diferentes separados por vírgula.');
      pares.push(par);
    } else if (nome === '--api' && i + 1 < argumentos.length) {
      api = argumentos[++i];
      if (api !== 'chat' && api !== 'responses') return uso('A opção --api pede chat ou responses.');
    } else if (nome.startsWith('--')) return uso(`Opção desconhecida ou sem valor: ${nome}`);
    else pastas.push(nome);
  }
  if (pastas.length === 0) return uso('Falta a pasta de uma execução, de um lote ou de uma rodada de reenvio.');

  let respostas = [];
  let falhas = 0;
  for (const pasta of pastas) {
    try {
      respostas.push(...lerRespostas(pasta, { corteMs }));
    } catch (e) {
      if (!(e instanceof ErroDeLeitura)) throw e;
      falhas += 1;
      erro.write(`Erro: ${e.message}\n`);
    }
  }
  if (api) respostas = respostas.filter((r) => r.api === api);
  const bracos = [...new Set(respostas.map((r) => r.braco).filter((b) => b !== undefined))].sort();
  for (const par of pares) {
    const falta = par.find((b) => !bracos.includes(b));
    if (falta !== undefined && falhas === 0) {
      return uso(`--comparar: não há braço chamado "${falta}" nas pastas. ${bracos.length > 0 ? `Braços: ${bracos.join(', ')}.` : 'Nenhum ponto tem nome no formato <prefixo>-<braço>.'}`);
    }
  }
  if (falhas > 0 && respostas.length === 0) return 1;
  const resumo = resumir(respostas, { corteMs, pares: pares.filter((par) => par.every((b) => bracos.includes(b))) });
  if (emJson) saida.write(JSON.stringify(mostrarLinhas ? { ...resumo, linhas: respostas } : resumo, null, 2) + '\n');
  else saida.write(paraTexto(resumo, { linhas: mostrarLinhas ? respostas : null }));
  return falhas > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
