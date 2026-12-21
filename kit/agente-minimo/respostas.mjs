// Um pedido à API (Chat Completions ou Responses), com ou sem fluxo, lido para um formato único.
import { pedirJSON, pedirFluxo } from '../comum/http.mjs';
import { lerChave } from '../comum/chave.mjs';

const CHAVE_LOCAL = 'chave-de-teste-local';
const ESPERA_MAXIMA_MS = 30000;
const ESQUEMA = 'Bearer';

/**
 * Erro de um pedido. tipo: "http", "rede", "silencio", "prazo", "fluxo-incompleto" ou "api".
 * repetivel diz se vale tentar de novo. esperaMs traz o Retry-After, quando veio.
 */
export class ErroDePedido extends Error {
  constructor(tipo, mensagem, { status = null, repetivel = false, esperaMs = null, idPedido = null } = {}) {
    super(mensagem);
    this.name = 'ErroDePedido';
    this.tipo = tipo;
    this.status = status;
    this.repetivel = repetivel;
    this.esperaMs = esperaMs;
    this.idPedido = idPedido;
  }
}

function ehEnderecoLocal(url) {
  return ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
}

/**
 * Chave a mandar para a base dada. Vem de MARITACA_API_KEY. Se a variável faltar e a base
 * for um endereço local (servidor falso), vale uma chave de teste fixa.
 * Base http que não é local é recusada, para a chave nunca sair sem cifra.
 */
export function chaveParaBase(baseUrl) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error('baseUrl não é uma URL válida.');
  }
  const local = ehEnderecoLocal(url);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error('baseUrl tem de ser https, ou http em endereço local.');
  }
  try {
    return lerChave();
  } catch (erro) {
    if (local) return CHAVE_LOCAL;
    throw erro;
  }
}

/** Endereço do pedido: a base mais /chat/completions ou /v1/responses. */
export function urlDaApi(baseUrl, api) {
  const base = String(baseUrl).replace(/\/+$/, '');
  if (api === 'chat') return `${base}/chat/completions`;
  if (api === 'responses') return `${base}/v1/responses`;
  throw new RangeError('api tem de ser "chat" ou "responses".');
}

const inteiro = (valor) => (Number.isFinite(valor) ? valor : 0);

/** Uso da Chat Completions em { entrada, cache, saida, raciocinio }; entrada é a parte fora do cache. */
export function usoDaChat(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const cache = inteiro(usage.prompt_tokens_details?.cached_tokens);
  return {
    entrada: Math.max(0, inteiro(usage.prompt_tokens) - cache),
    cache,
    saida: inteiro(usage.completion_tokens),
    raciocinio: inteiro(usage.completion_tokens_details?.reasoning_tokens),
  };
}

/** Uso da Responses em { entrada, cache, saida, raciocinio }; entrada é a parte fora do cache. */
export function usoDaResponses(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const cache = inteiro(usage.input_tokens_details?.cached_tokens);
  return {
    entrada: Math.max(0, inteiro(usage.input_tokens) - cache),
    cache,
    saida: inteiro(usage.output_tokens),
    raciocinio: inteiro(usage.output_tokens_details?.reasoning_tokens),
  };
}

function textoDeConteudo(conteudo) {
  if (typeof conteudo === 'string') return conteudo;
  if (!Array.isArray(conteudo)) return '';
  return conteudo.map((p) => (typeof p === 'string' ? p : typeof p?.text === 'string' ? p.text : '')).join('');
}

const CAMPOS_DE_RACIOCINIO = ['reasoning_content', 'reasoning'];

// Monta a resposta neutra da Chat a partir das partes já juntadas.
function fecharChat({ texto, raciocinio, chamadas, fim, usage, id, modelo }) {
  if (fim === null || fim === undefined) {
    throw new ErroDePedido('fluxo-incompleto', 'a resposta acabou sem finish_reason', { repetivel: true });
  }
  const itens = [];
  if (raciocinio) itens.push({ tipo: 'raciocinio', api: 'chat', bruto: raciocinio });
  if (texto !== '') itens.push({ tipo: 'mensagem', texto, fase: null, bruto: null });
  const lista = chamadas.filter(Boolean).map((c) => ({ id: c.id, nome: c.nome, argumentos: c.argumentos }));
  for (const c of lista) itens.push({ tipo: 'chamada', ...c });
  return {
    api: 'chat',
    itens,
    texto,
    chamadas: lista,
    finishReason: fim,
    finishReasonBruto: fim,
    uso: usoDaChat(usage),
    idResposta: id ?? null,
    modelo: modelo ?? null,
  };
}

/** Lê o JSON de uma resposta inteira da Chat Completions. */
export function lerRespostaChat(json) {
  const escolha = json?.choices?.[0];
  if (!escolha || typeof escolha.message !== 'object' || escolha.message === null) {
    throw new ErroDePedido('api', 'resposta sem choices[0].message');
  }
  const m = escolha.message;
  const campo = CAMPOS_DE_RACIOCINIO.find((c) => m[c] !== undefined && m[c] !== null && m[c] !== '');
  return fecharChat({
    texto: textoDeConteudo(m.content),
    raciocinio: campo ? { campo, valor: m[campo] } : null,
    chamadas: (Array.isArray(m.tool_calls) ? m.tool_calls : []).map((c) => ({
      id: c?.id ?? '',
      nome: c?.function?.name ?? '',
      argumentos: typeof c?.function?.arguments === 'string' ? c.function.arguments : JSON.stringify(c?.function?.arguments ?? {}),
    })),
    fim: escolha.finish_reason,
    usage: json.usage,
    id: json.id,
    modelo: json.model,
  });
}

function erroDentroDoFluxo(objeto) {
  const e = objeto?.error ?? objeto?.response?.error ?? objeto;
  const mensagem = typeof e?.message === 'string' ? e.message : JSON.stringify(e ?? {}).slice(0, 300);
  return new ErroDePedido('api', `erro no fluxo: ${mensagem}`, { repetivel: true });
}

/** Lê um fluxo da Chat Completions (itens de SSE) e devolve a resposta neutra. */
export async function lerFluxoChat(itensSSE) {
  let texto = '';
  let campo = null;
  let valor = '';
  const chamadas = [];
  let fim = null;
  let usage = null;
  let id = null;
  let modelo = null;
  for await (const item of itensSSE) {
    if (item.dados === undefined || item.incompleto) continue;
    if (item.dados === '[DONE]') break;
    let pedaco;
    try {
      pedaco = JSON.parse(item.dados);
    } catch {
      continue;
    }
    if (pedaco.error) throw erroDentroDoFluxo(pedaco);
    if (pedaco.usage) usage = pedaco.usage;
    if (pedaco.id) id = pedaco.id;
    if (pedaco.model) modelo = pedaco.model;
    const escolha = pedaco.choices?.[0];
    if (!escolha) continue;
    if (escolha.finish_reason) fim = escolha.finish_reason;
    const delta = escolha.delta ?? {};
    if (typeof delta.content === 'string') texto += delta.content;
    for (const c of CAMPOS_DE_RACIOCINIO) {
      if (typeof delta[c] === 'string' && delta[c] !== '') {
        campo ??= c;
        if (campo === c) valor += delta[c];
      }
    }
    for (const c of Array.isArray(delta.tool_calls) ? delta.tool_calls : []) {
      const indice = Number.isInteger(c.index) ? c.index : chamadas.length;
      chamadas[indice] ??= { id: '', nome: '', argumentos: '' };
      if (c.id) chamadas[indice].id = c.id;
      if (c.function?.name) chamadas[indice].nome += c.function.name;
      if (typeof c.function?.arguments === 'string') chamadas[indice].argumentos += c.function.arguments;
    }
  }
  return fecharChat({ texto, raciocinio: campo ? { campo, valor } : null, chamadas, fim, usage, id, modelo });
}

/** Lê o objeto de uma resposta da Responses (inteira, ou a do evento final do fluxo). */
export function lerObjetoResponses(objeto, itensDoFluxo = []) {
  if (!objeto || typeof objeto !== 'object') throw new ErroDePedido('api', 'resposta sem objeto response');
  const estado = objeto.status;
  if (estado === 'failed' || estado === 'cancelled') {
    const mensagem = objeto.error?.message ?? estado;
    throw new ErroDePedido('api', `a resposta veio com status ${estado}: ${mensagem}`, { repetivel: estado === 'failed' });
  }
  if (estado !== 'completed' && estado !== 'incomplete') {
    throw new ErroDePedido('fluxo-incompleto', `a resposta acabou com status ${estado ?? 'ausente'}`, { repetivel: true });
  }
  const saida = Array.isArray(objeto.output) && objeto.output.length > 0 ? objeto.output : itensDoFluxo;
  const itens = [];
  const textos = [];
  const chamadas = [];
  for (const item of saida) {
    if (item?.type === 'reasoning') itens.push({ tipo: 'raciocinio', api: 'responses', bruto: item });
    else if (item?.type === 'message') {
      const texto = textoDeConteudo(item.content);
      textos.push(texto);
      itens.push({ tipo: 'mensagem', texto, fase: item.phase ?? null, bruto: item });
    } else if (item?.type === 'function_call') {
      const chamada = {
        id: item.call_id ?? item.id ?? '',
        nome: item.name ?? '',
        argumentos: typeof item.arguments === 'string' ? item.arguments : JSON.stringify(item.arguments ?? {}),
      };
      chamadas.push(chamada);
      itens.push({ tipo: 'chamada', ...chamada, bruto: item });
    } else if (item && typeof item === 'object') itens.push({ tipo: 'outro', api: 'responses', bruto: item });
  }
  const motivo = objeto.incomplete_details?.reason ?? null;
  let finishReason;
  if (estado === 'completed') finishReason = chamadas.length > 0 ? 'tool_calls' : 'stop';
  else if (motivo === 'max_output_tokens' || motivo === null) finishReason = 'length';
  else finishReason = motivo;
  return {
    api: 'responses',
    itens,
    texto: textos.filter((t) => t !== '').join('\n\n'),
    chamadas,
    finishReason,
    finishReasonBruto: estado === 'incomplete' && motivo ? `incomplete:${motivo}` : estado,
    uso: usoDaResponses(objeto.usage),
    idResposta: objeto.id ?? null,
    modelo: objeto.model ?? null,
  };
}

/** Lê um fluxo da Responses (itens de SSE) e devolve a resposta neutra. */
export async function lerFluxoResponses(itensSSE) {
  const fechados = [];
  let final = null;
  for await (const item of itensSSE) {
    if (item.dados === undefined || item.incompleto) continue;
    if (item.dados === '[DONE]') break;
    let evento;
    try {
      evento = JSON.parse(item.dados);
    } catch {
      continue;
    }
    const tipo = evento.type ?? item.evento;
    if (tipo === 'response.output_item.done' && evento.item) fechados.push(evento.item);
    else if (tipo === 'response.completed' || tipo === 'response.incomplete') final = evento.response;
    else if (tipo === 'response.failed') {
      final = evento.response ?? { status: 'failed' };
      if (final.status !== 'failed') final = { ...final, status: 'failed' };
    } else if (tipo === 'error') throw erroDentroDoFluxo(evento);
  }
  if (!final) throw new ErroDePedido('fluxo-incompleto', 'o fluxo acabou sem evento final', { repetivel: true });
  return lerObjetoResponses(final, fechados);
}

function resumoDoCorpoDeErro(texto, json) {
  const e = json?.error;
  if (typeof e?.message === 'string') return e.message.slice(0, 300);
  if (typeof e === 'string') return e.slice(0, 300);
  return String(texto ?? '').replace(/\s+/g, ' ').slice(0, 300);
}

function erroHttp(status, cabecalhos, texto, json, idPedido) {
  const repetivel = status === 429 || status === 408 || status >= 500;
  const segundos = Number(cabecalhos?.['retry-after']);
  const esperaMs = Number.isFinite(segundos) && segundos >= 0 ? Math.min(segundos * 1000, ESPERA_MAXIMA_MS) : null;
  return new ErroDePedido('http', `http-${status}: ${resumoDoCorpoDeErro(texto, json)}`, { status, repetivel, esperaMs, idPedido });
}

function tentarJSON(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/**
 * Faz um pedido, uma vez, e devolve { resposta, status, idPedido, duracaoMs }.
 * resposta: { api, itens, texto, chamadas, finishReason, finishReasonBruto, uso, idResposta, modelo },
 * com itens no formato da trajetória. O corpo decide se é fluxo (corpo.stream).
 * Falha lança ErroDePedido, com duracaoMs e idPedido quando houver. A chave nunca entra na mensagem.
 */
export async function pedirUmaVez({ api, baseUrl, chave, corpo, prazoMs, prazoSilencioMs }) {
  const url = urlDaApi(baseUrl, api);
  const cabecalhos = { authorization: [ESQUEMA, chave].join(' ') };
  const inicio = Date.now();
  let idPedido = null;
  let status = null;
  try {
    let resposta;
    if (corpo.stream === true) {
      const r = await pedirFluxo({ url, cabecalhos, corpo, prazoMs, prazoSilencioMs });
      status = r.status;
      idPedido = r.cabecalhos['x-request-id'] ?? r.cabecalhos['request-id'] ?? null;
      if (r.status < 200 || r.status >= 300) throw erroHttp(r.status, r.cabecalhos, r.texto, tentarJSON(r.texto ?? ''), idPedido);
      if (r.texto !== null) {
        // O servidor respondeu sem fluxo a um pedido em fluxo: lê como resposta inteira.
        const json = tentarJSON(r.texto);
        if (!json) throw new ErroDePedido('api', 'a resposta não é um fluxo nem JSON', { status });
        resposta = api === 'chat' ? lerRespostaChat(json) : lerObjetoResponses(json);
      } else {
        resposta = api === 'chat' ? await lerFluxoChat(r.itens) : await lerFluxoResponses(r.itens);
      }
    } else {
      const r = await pedirJSON({ url, cabecalhos, corpo, prazoMs });
      status = r.status;
      idPedido = r.cabecalhos['x-request-id'] ?? r.cabecalhos['request-id'] ?? null;
      if (r.status < 200 || r.status >= 300) throw erroHttp(r.status, r.cabecalhos, r.texto, r.json, idPedido);
      if (!r.json) throw new ErroDePedido('api', 'a resposta não é JSON', { status });
      resposta = api === 'chat' ? lerRespostaChat(r.json) : lerObjetoResponses(r.json);
    }
    return { resposta, status, idPedido, duracaoMs: Date.now() - inicio };
  } catch (erro) {
    let saida = erro;
    if (!(erro instanceof ErroDePedido)) {
      if (erro?.codigo === 'PRAZO') saida = new ErroDePedido('prazo', 'prazo: o pedido passou do tempo restante');
      else if (erro?.codigo === 'SILENCIO') saida = new ErroDePedido('silencio', 'silencio: nenhum byte chegou no intervalo', { repetivel: true });
      else {
        const causa = erro?.cause?.code ?? erro?.cause?.message ?? erro?.message ?? 'falha';
        saida = new ErroDePedido('rede', `rede: ${String(causa).split(chave).join('<chave>').slice(0, 200)}`, { repetivel: true });
      }
    }
    saida.status ??= status;
    saida.idPedido ??= idPedido;
    saida.duracaoMs = Date.now() - inicio;
    throw saida;
  }
}
