// Monta as respostas no formato da OpenAI: Chat Completions e Responses, inteiras e em fluxo.
import { createHash } from 'node:crypto';

const TAMANHO_TEXTO = 12;
const TAMANHO_ARGUMENTOS = 16;

// Corta por caractere inteiro, para nunca partir um par substituto.
function fatiar(texto, tamanho) {
  const letras = Array.from(texto);
  const fatias = [];
  for (let i = 0; i < letras.length; i += tamanho) fatias.push(letras.slice(i, i + tamanho).join(''));
  return fatias;
}

const tokens = (texto) => Math.ceil((texto ?? '').length / 4);

/**
 * Soma a saída do plano em tokens (caracteres dividido por 4).
 * Devolve { saida, raciocinio }; saida já inclui o raciocínio.
 */
export function contarSaida(plano) {
  const raciocinio = tokens(plano.raciocinio);
  const visivel = tokens(plano.texto) + plano.chamadas.reduce((soma, c) => soma + tokens(c.nome) + tokens(c.argumentos), 0);
  return { saida: visivel + raciocinio, raciocinio };
}

function sufixo(numero) {
  return String(numero).padStart(4, '0');
}

const LETRAS_E_NUMEROS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Identificador de uma chamada de ferramenta. O padrão é `call_falso_0001_0`. Com `neutro`, sai
 * `call_` mais 16 letras e números tirados de um sha256 do número do pedido e do índice da chamada:
 * o mesmo pedido dá sempre o mesmo identificador, e a palavra "falso" não aparece.
 */
export function idDaChamada(numero, indice, neutro = false) {
  if (!neutro) return `call_falso_${sufixo(numero)}_${indice}`;
  const resumo = createHash('sha256').update(`chamada:${numero}:${indice}`).digest();
  let letras = '';
  for (let i = 0; i < 16; i++) letras += LETRAS_E_NUMEROS[resumo[i] % LETRAS_E_NUMEROS.length];
  return `call_${letras}`;
}

// ---------- Chat Completions ----------

function usoChat(uso) {
  return {
    prompt_tokens: uso.entrada,
    completion_tokens: uso.saida,
    total_tokens: uso.entrada + uso.saida,
    prompt_tokens_details: { cached_tokens: uso.cache },
    completion_tokens_details: { reasoning_tokens: uso.raciocinio },
  };
}

function chamadasChat(plano, numero, neutro) {
  return plano.chamadas.map((c, i) => ({
    id: idDaChamada(numero, i, neutro),
    type: 'function',
    function: { name: c.nome, arguments: c.argumentos },
  }));
}

/**
 * Resposta inteira da Chat Completions.
 * ctx: { numero, modelo, criado, uso: { entrada, cache, saida, raciocinio }, raciocinioVisivel, idsNeutros }.
 */
export function respostaChat(plano, ctx) {
  const mensagem = { role: 'assistant', content: plano.texto !== '' || plano.chamadas.length === 0 ? plano.texto : null };
  if (ctx.raciocinioVisivel && plano.raciocinio) mensagem.reasoning_content = plano.raciocinio;
  if (plano.chamadas.length > 0) mensagem.tool_calls = chamadasChat(plano, ctx.numero, ctx.idsNeutros);
  return {
    id: `chatcmpl-falso-${sufixo(ctx.numero)}`,
    object: 'chat.completion',
    created: ctx.criado,
    model: ctx.modelo,
    choices: [{ index: 0, message: mensagem, logprobs: null, finish_reason: plano.fim }],
    usage: usoChat(ctx.uso),
  };
}

/**
 * Fluxo da Chat Completions, como lista de textos SSE prontos para o fio.
 * ctx como em respostaChat, mais incluirUso (o pedido trouxe stream_options.include_usage).
 */
export function pedacosChat(plano, ctx) {
  const base = { id: `chatcmpl-falso-${sufixo(ctx.numero)}`, object: 'chat.completion.chunk', created: ctx.criado, model: ctx.modelo };
  const pedacos = [];
  const emitir = (delta, fim = null) => {
    const pedaco = { ...base, choices: [{ index: 0, delta, logprobs: null, finish_reason: fim }] };
    if (ctx.incluirUso) pedaco.usage = null;
    pedacos.push(`data: ${JSON.stringify(pedaco)}\n\n`);
  };

  emitir({ role: 'assistant', content: '' });
  if (ctx.raciocinioVisivel && plano.raciocinio) {
    for (const fatia of fatiar(plano.raciocinio, TAMANHO_TEXTO)) emitir({ reasoning_content: fatia });
  }
  for (const fatia of fatiar(plano.texto, TAMANHO_TEXTO)) emitir({ content: fatia });
  chamadasChat(plano, ctx.numero, ctx.idsNeutros).forEach((chamada, indice) => {
    emitir({ tool_calls: [{ index: indice, id: chamada.id, type: 'function', function: { name: chamada.function.name, arguments: '' } }] });
    for (const fatia of fatiar(chamada.function.arguments, TAMANHO_ARGUMENTOS)) {
      emitir({ tool_calls: [{ index: indice, function: { arguments: fatia } }] });
    }
  });
  if (plano.fim !== null) emitir({}, plano.fim);
  if (ctx.incluirUso) pedacos.push(`data: ${JSON.stringify({ ...base, choices: [], usage: usoChat(ctx.uso) })}\n\n`);
  pedacos.push('data: [DONE]\n\n');
  return pedacos;
}

// ---------- Responses ----------

function usoResponses(uso) {
  return {
    input_tokens: uso.entrada,
    input_tokens_details: { cached_tokens: uso.cache },
    output_tokens: uso.saida,
    output_tokens_details: { reasoning_tokens: uso.raciocinio },
    total_tokens: uso.entrada + uso.saida,
  };
}

function cifraDeMentira(texto) {
  const resumo = createHash('sha256').update(texto).digest('base64url');
  return `gAAAAABfalso${resumo}${resumo}`;
}

// Itens de saída na ordem: raciocínio, mensagem, chamadas.
function itensResponses(plano, ctx) {
  const n = sufixo(ctx.numero);
  const cortada = plano.fim === 'length';
  const itens = [];
  if (plano.raciocinio && ctx.raciocinio !== 'nenhum') {
    const item = { id: `rs_falso_${n}`, type: 'reasoning', summary: [] };
    if (ctx.raciocinio === 'cifrado') {
      item.content = [];
      item.encrypted_content = cifraDeMentira(plano.raciocinio);
    } else {
      item.content = [{ type: 'reasoning_text', text: plano.raciocinio }];
    }
    itens.push(item);
  }
  if (plano.texto !== '') {
    const ultimoItem = plano.chamadas.length === 0;
    const item = {
      id: `msg_falso_${n}`,
      type: 'message',
      status: cortada && ultimoItem ? 'incomplete' : 'completed',
      role: 'assistant',
      content: [{ type: 'output_text', text: plano.texto, annotations: [] }],
    };
    if (ctx.fase) item.phase = ultimoItem ? 'final_answer' : 'commentary';
    itens.push(item);
  }
  plano.chamadas.forEach((c, i) => {
    const ultima = i === plano.chamadas.length - 1;
    itens.push({
      id: `fc_falso_${n}_${i}`,
      type: 'function_call',
      status: cortada && ultima ? 'incomplete' : 'completed',
      call_id: idDaChamada(ctx.numero, i, ctx.idsNeutros),
      name: c.nome,
      arguments: c.argumentos,
    });
  });
  return itens;
}

function objetoResponses(plano, ctx, estado, itens) {
  const corpo = ctx.corpo ?? {};
  const terminou = estado !== 'in_progress';
  return {
    id: `resp_falso_${sufixo(ctx.numero)}`,
    object: 'response',
    created_at: ctx.criado,
    status: estado,
    background: false,
    error: null,
    incomplete_details: estado === 'incomplete' ? { reason: 'max_output_tokens' } : null,
    instructions: corpo.instructions ?? null,
    max_output_tokens: corpo.max_output_tokens ?? null,
    model: ctx.modelo,
    output: itens,
    parallel_tool_calls: corpo.parallel_tool_calls ?? true,
    previous_response_id: corpo.previous_response_id ?? null,
    reasoning: { effort: corpo.reasoning?.effort ?? null, summary: corpo.reasoning?.summary ?? null },
    store: corpo.store ?? true,
    temperature: 1,
    text: { format: { type: 'text' } },
    tool_choice: corpo.tool_choice ?? 'auto',
    tools: corpo.tools ?? [],
    top_p: 1,
    truncation: 'disabled',
    usage: terminou ? usoResponses(ctx.uso) : null,
    metadata: corpo.metadata ?? {},
  };
}

function estadoFinal(plano) {
  if (plano.fim === 'length') return 'incomplete';
  if (plano.fim === null) return 'in_progress';
  return 'completed';
}

/**
 * Resposta inteira da Responses.
 * ctx: { numero, modelo, criado, uso, raciocinio: "nenhum"|"texto"|"cifrado", fase, corpo }.
 * Sem finish_reason (plano.fim === null), o status fica "in_progress".
 */
export function respostaResponses(plano, ctx) {
  return objetoResponses(plano, ctx, estadoFinal(plano), itensResponses(plano, ctx));
}

/**
 * Fluxo da Responses, como lista de textos SSE prontos para o fio.
 * Com plano.fim "length", o último item fica sem os eventos de fechamento e o fluxo
 * acaba em response.incomplete. Com plano.fim null, o fluxo acaba sem evento final.
 */
export function pedacosResponses(plano, ctx) {
  const pedacos = [];
  let sequencia = 0;
  const emitir = (tipo, campos) => {
    pedacos.push(`event: ${tipo}\ndata: ${JSON.stringify({ type: tipo, sequence_number: sequencia++, ...campos })}\n\n`);
  };
  const itens = itensResponses(plano, ctx);

  emitir('response.created', { response: objetoResponses(plano, ctx, 'in_progress', []) });
  emitir('response.in_progress', { response: objetoResponses(plano, ctx, 'in_progress', []) });

  itens.forEach((item, indice) => {
    const cortado = item.status === 'incomplete';
    if (item.type === 'reasoning') {
      emitir('response.output_item.added', { output_index: indice, item: { ...item, content: [] } });
      emitir('response.output_item.done', { output_index: indice, item });
      return;
    }
    if (item.type === 'message') {
      const texto = item.content[0].text;
      emitir('response.output_item.added', { output_index: indice, item: { ...item, status: 'in_progress', content: [] } });
      emitir('response.content_part.added', {
        item_id: item.id, output_index: indice, content_index: 0, part: { type: 'output_text', text: '', annotations: [] },
      });
      for (const fatia of fatiar(texto, TAMANHO_TEXTO)) {
        emitir('response.output_text.delta', { item_id: item.id, output_index: indice, content_index: 0, delta: fatia });
      }
      if (cortado) return;
      emitir('response.output_text.done', { item_id: item.id, output_index: indice, content_index: 0, text: texto });
      emitir('response.content_part.done', { item_id: item.id, output_index: indice, content_index: 0, part: item.content[0] });
      emitir('response.output_item.done', { output_index: indice, item });
      return;
    }
    emitir('response.output_item.added', { output_index: indice, item: { ...item, status: 'in_progress', arguments: '' } });
    for (const fatia of fatiar(item.arguments, TAMANHO_ARGUMENTOS)) {
      emitir('response.function_call_arguments.delta', { item_id: item.id, output_index: indice, delta: fatia });
    }
    if (cortado) return;
    emitir('response.function_call_arguments.done', { item_id: item.id, output_index: indice, arguments: item.arguments });
    emitir('response.output_item.done', { output_index: indice, item });
  });

  const estado = estadoFinal(plano);
  if (estado === 'completed') emitir('response.completed', { response: objetoResponses(plano, ctx, estado, itens) });
  else if (estado === 'incomplete') emitir('response.incomplete', { response: objetoResponses(plano, ctx, estado, itens) });
  return pedacos;
}
