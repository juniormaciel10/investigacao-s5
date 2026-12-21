// Leitura das respostas gravadas: Chat Completions e Responses, inteiras e em fluxo.

const chaves = (objeto) => (objeto && typeof objeto === 'object' ? Object.keys(objeto) : []);

function juntar(conjunto, lista) {
  for (const item of lista) conjunto.add(item);
}

/** Corpo do erro em até 300 caracteres, ou null se a resposta não foi erro. */
export function erroCurto(resposta) {
  if (!resposta) return null;
  if (resposta.erro) return resposta.erro;
  if (typeof resposta.status === 'number' && resposta.status >= 400) {
    return (resposta.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  }
  return null;
}

/**
 * Lê uma resposta da Chat Completions.
 * Devolve { fluxo, chavesDelta, finishReason, uso, chavesUso, usoNoUltimoPedaco, temDone,
 *           texto, temRaciocinio, chamadas }.
 * Cada chamada: { index, id, type, nome, argumentos, fragmentos, chavesPrimeiroDelta }.
 */
export function lerChat(resposta) {
  const saida = {
    fluxo: Array.isArray(resposta?.eventos) && resposta.eventos.length > 0,
    chavesDelta: [],
    finishReason: null,
    uso: null,
    chavesUso: [],
    usoNoUltimoPedaco: false,
    temDone: false,
    texto: '',
    temRaciocinio: false,
    chamadas: [],
  };
  if (!resposta) return saida;

  if (!saida.fluxo) {
    const escolha = resposta.json?.choices?.[0];
    const mensagem = escolha?.message;
    saida.finishReason = escolha?.finish_reason ?? null;
    saida.texto = typeof mensagem?.content === 'string' ? mensagem.content : '';
    saida.temRaciocinio = typeof mensagem?.reasoning_content === 'string' && mensagem.reasoning_content !== '';
    saida.chamadas = (mensagem?.tool_calls ?? []).map((c, i) => ({
      index: i,
      id: c?.id ?? null,
      type: c?.type ?? null,
      nome: c?.function?.name ?? null,
      argumentos: c?.function?.arguments ?? '',
      fragmentos: 1,
      chavesPrimeiroDelta: chaves(c),
    }));
    saida.uso = resposta.json?.usage ?? null;
    saida.chavesUso = chaves(saida.uso);
    return saida;
  }

  const delta = new Set();
  const porIndice = new Map();
  const comJson = resposta.eventos.filter((e) => e.json);
  for (const evento of comJson) {
    const escolha = evento.json.choices?.[0];
    if (evento.json.usage) saida.uso = evento.json.usage;
    if (!escolha) continue;
    if (escolha.finish_reason) saida.finishReason = escolha.finish_reason;
    const d = escolha.delta ?? {};
    juntar(delta, chaves(d));
    if (typeof d.content === 'string') saida.texto += d.content;
    if (typeof d.reasoning_content === 'string' && d.reasoning_content !== '') saida.temRaciocinio = true;
    for (const c of d.tool_calls ?? []) {
      const indice = c.index ?? 0;
      if (!porIndice.has(indice)) {
        porIndice.set(indice, {
          index: indice,
          id: null,
          type: null,
          nome: null,
          argumentos: '',
          fragmentos: 0,
          chavesPrimeiroDelta: [...chaves(c), ...chaves(c.function).map((k) => `function.${k}`)],
        });
      }
      const chamada = porIndice.get(indice);
      if (c.id) chamada.id = c.id;
      if (c.type) chamada.type = c.type;
      if (c.function?.name) chamada.nome = c.function.name;
      if (typeof c.function?.arguments === 'string' && c.function.arguments !== '') {
        chamada.argumentos += c.function.arguments;
        chamada.fragmentos += 1;
      }
    }
  }
  saida.chavesDelta = [...delta];
  saida.chamadas = [...porIndice.values()];
  saida.chavesUso = chaves(saida.uso);
  saida.usoNoUltimoPedaco = Boolean(comJson.at(-1)?.json?.usage);
  saida.temDone = resposta.eventos.filter((e) => e.dados !== undefined).at(-1)?.dados === '[DONE]';
  return saida;
}

/**
 * Lê uma resposta da Responses.
 * Devolve { fluxo, tipos, itensNaOrdem, output, uso, status, objeto }.
 * tipos é a ordem dos tipos de evento, sem repetir tipos seguidos iguais.
 * itensNaOrdem é o tipo de cada item de saída, na ordem em que apareceu.
 */
export function lerResponses(resposta) {
  const saida = { fluxo: false, tipos: [], itensNaOrdem: [], output: [], uso: null, status: null, objeto: null };
  if (!resposta) return saida;
  saida.fluxo = Array.isArray(resposta.eventos) && resposta.eventos.length > 0;

  if (!saida.fluxo) {
    const json = resposta.json;
    if (json && Array.isArray(json.output)) {
      saida.objeto = json;
      saida.output = json.output;
      saida.itensNaOrdem = json.output.map((item) => item?.type ?? null);
      saida.uso = json.usage ?? null;
      saida.status = json.status ?? null;
    }
    return saida;
  }

  const prontos = [];
  for (const evento of resposta.eventos) {
    if (!evento.json) continue;
    const tipo = evento.json.type ?? evento.evento ?? null;
    if (tipo !== saida.tipos.at(-1)) saida.tipos.push(tipo);
    if (tipo === 'response.output_item.added') saida.itensNaOrdem.push(evento.json.item?.type ?? null);
    if (tipo === 'response.output_item.done' && evento.json.item) prontos.push(evento.json.item);
    if (['response.completed', 'response.incomplete', 'response.failed'].includes(tipo) && evento.json.response) {
      saida.objeto = evento.json.response;
    }
  }
  saida.output = Array.isArray(saida.objeto?.output) && saida.objeto.output.length > 0 ? saida.objeto.output : prontos;
  saida.uso = saida.objeto?.usage ?? null;
  saida.status = saida.objeto?.status ?? null;
  return saida;
}

/** Acha o campo usage de qualquer resposta gravada, das duas APIs, ou null. */
export function acharUso(resposta) {
  if (!resposta) return null;
  if (Array.isArray(resposta.eventos) && resposta.eventos.length > 0) {
    let uso = null;
    for (const evento of resposta.eventos) {
      const achado = evento.json?.usage ?? evento.json?.response?.usage ?? null;
      if (achado) uso = achado;
    }
    return uso;
  }
  return resposta.json?.usage ?? null;
}

/** Forma de uma resposta: "so-chamada", "mensagem-e-chamada", "so-mensagem" ou "vazia". */
export function forma(texto, chamadas) {
  const temTexto = typeof texto === 'string' && texto.trim() !== '';
  const temChamada = Array.isArray(chamadas) && chamadas.length > 0;
  if (temTexto && temChamada) return 'mensagem-e-chamada';
  if (temChamada) return 'so-chamada';
  if (temTexto) return 'so-mensagem';
  return 'vazia';
}
