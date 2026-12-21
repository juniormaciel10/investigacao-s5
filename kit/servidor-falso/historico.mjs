// Lê o corpo de um pedido (Chat Completions ou Responses) e devolve o histórico em formato único.

function textoDeConteudo(conteudo) {
  if (typeof conteudo === 'string') return conteudo;
  if (!Array.isArray(conteudo)) return '';
  return conteudo
    .map((parte) => {
      if (typeof parte === 'string') return parte;
      if (parte && typeof parte.text === 'string') return parte.text;
      return '';
    })
    .join('');
}

function ferramentasDoPedido(lista) {
  if (!Array.isArray(lista)) return [];
  const saida = [];
  for (const f of lista) {
    if (!f || f.type !== 'function') continue;
    // Chat: { type, function: { name, parameters } }. Responses: { type, name, parameters }.
    const definicao = f.function && typeof f.function === 'object' ? f.function : f;
    if (typeof definicao.name !== 'string') continue;
    saida.push({ nome: definicao.name, parametros: definicao.parameters ?? {} });
  }
  return saida;
}

function itensDeChat(mensagens) {
  const itens = [];
  for (const m of Array.isArray(mensagens) ? mensagens : []) {
    if (!m || typeof m !== 'object') continue;
    if (m.role === 'tool') {
      itens.push({ tipo: 'resultado', id: m.tool_call_id ?? null, texto: textoDeConteudo(m.content) });
      continue;
    }
    if (m.role === 'assistant') {
      const texto = textoDeConteudo(m.content);
      if (texto !== '') itens.push({ tipo: 'assistente', texto });
      for (const c of Array.isArray(m.tool_calls) ? m.tool_calls : []) {
        itens.push({
          tipo: 'chamada',
          id: c?.id ?? null,
          nome: c?.function?.name ?? '',
          argumentos: typeof c?.function?.arguments === 'string' ? c.function.arguments : JSON.stringify(c?.function?.arguments ?? {}),
        });
      }
      continue;
    }
    const tipo = m.role === 'user' ? 'usuario' : 'sistema';
    itens.push({ tipo, texto: textoDeConteudo(m.content) });
  }
  return itens;
}

function itensDeResponses(corpo) {
  const itens = [];
  if (typeof corpo.instructions === 'string' && corpo.instructions !== '') {
    itens.push({ tipo: 'sistema', texto: corpo.instructions });
  }
  if (typeof corpo.input === 'string') {
    itens.push({ tipo: 'usuario', texto: corpo.input });
    return itens;
  }
  for (const item of Array.isArray(corpo.input) ? corpo.input : []) {
    if (!item || typeof item !== 'object') continue;
    if (item.type === 'function_call') {
      itens.push({
        tipo: 'chamada',
        id: item.call_id ?? null,
        nome: item.name ?? '',
        argumentos: typeof item.arguments === 'string' ? item.arguments : JSON.stringify(item.arguments ?? {}),
      });
    } else if (item.type === 'function_call_output') {
      itens.push({ tipo: 'resultado', id: item.call_id ?? null, texto: textoDeConteudo(item.output) });
    } else if (item.type === 'reasoning') {
      itens.push({ tipo: 'raciocinio' });
    } else if (item.type === 'message' || item.role) {
      const tipo = item.role === 'assistant' ? 'assistente' : item.role === 'user' ? 'usuario' : 'sistema';
      itens.push({ tipo, texto: textoDeConteudo(item.content) });
    }
  }
  return itens;
}

/**
 * api: "chat" ou "responses". Devolve { api, ferramentas, itens }.
 * ferramentas: [{ nome, parametros }].
 * itens, na ordem do pedido: { tipo: "sistema"|"usuario"|"assistente", texto },
 * { tipo: "chamada", id, nome, argumentos } (argumentos em texto JSON),
 * { tipo: "resultado", id, texto } e { tipo: "raciocinio" }.
 */
export function lerHistorico(api, corpo) {
  const c = corpo && typeof corpo === 'object' ? corpo : {};
  return {
    api,
    ferramentas: ferramentasDoPedido(c.tools),
    itens: api === 'chat' ? itensDeChat(c.messages) : itensDeResponses(c),
  };
}

function tokens(caracteres) {
  return Math.ceil(caracteres / 4);
}

const tamanho = (valor) => (valor === undefined ? 0 : JSON.stringify(valor).length);

/**
 * Conta a entrada do pedido em tokens (caracteres dividido por 4).
 * Devolve { entrada, cache }. cache é a parte do pedido que um pedido anterior
 * da mesma conversa já teria mandado: tudo o que vem antes da última resposta do assistente.
 */
export function contarEntrada(api, corpo) {
  const c = corpo && typeof corpo === 'object' ? corpo : {};
  const fixo = tamanho(c.tools) + (api === 'responses' ? tamanho(c.instructions) : 0);
  const lista = api === 'chat' ? c.messages : c.input;
  if (!Array.isArray(lista)) return { entrada: tokens(fixo + tamanho(lista)), cache: 0 };

  const doAssistente = (item) =>
    api === 'chat'
      ? item?.role === 'assistant'
      : item?.role === 'assistant' || item?.type === 'function_call' || item?.type === 'reasoning';
  let corte = -1;
  for (let i = lista.length - 1; i >= 0; i--) {
    if (doAssistente(lista[i])) {
      corte = i;
      break;
    }
  }
  // Na Responses, uma resposta ocupa vários itens seguidos; o corte vai para o primeiro deles.
  while (api === 'responses' && corte > 0 && doAssistente(lista[corte - 1])) corte -= 1;

  const entrada = tokens(fixo + tamanho(lista));
  const cache = corte > 0 ? Math.min(entrada, tokens(fixo + tamanho(lista.slice(0, corte)))) : 0;
  return { entrada, cache };
}
