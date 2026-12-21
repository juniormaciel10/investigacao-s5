// Analisador de Server-Sent Events (SSE) que aceita pedaços cortados em qualquer ponto.

/**
 * Cria um analisador incremental de SSE.
 * alimentar(pedaco) recebe texto ou bytes (Uint8Array) e devolve os itens completos até ali.
 * finalizar() devolve o que sobrou quando o fluxo acaba.
 * Item de evento: { evento: string|null, dados: string }.
 * Item de comentário (linha que começa com ":"): { comentario: string }.
 */
export function criarAnalisadorSSE() {
  const decodificador = new TextDecoder('utf-8');
  let resto = '';
  let evento = null;
  let dados = [];

  function fecharEvento(itens, incompleto) {
    if (dados.length > 0) {
      const item = { evento, dados: dados.join('\n') };
      if (incompleto) item.incompleto = true;
      itens.push(item);
    }
    evento = null;
    dados = [];
  }

  function tratarLinha(linha, itens) {
    if (linha === '') {
      fecharEvento(itens, false);
      return;
    }
    if (linha.startsWith(':')) {
      itens.push({ comentario: linha.slice(1).replace(/^ /, '') });
      return;
    }
    const corte = linha.indexOf(':');
    const campo = corte === -1 ? linha : linha.slice(0, corte);
    const valor = corte === -1 ? '' : linha.slice(corte + 1).replace(/^ /, '');
    if (campo === 'event') evento = valor;
    else if (campo === 'data') dados.push(valor);
  }

  function consumirLinhas(itens) {
    let fim = resto.indexOf('\n');
    while (fim !== -1) {
      let linha = resto.slice(0, fim);
      if (linha.endsWith('\r')) linha = linha.slice(0, -1);
      resto = resto.slice(fim + 1);
      tratarLinha(linha, itens);
      fim = resto.indexOf('\n');
    }
  }

  return {
    alimentar(pedaco) {
      const itens = [];
      if (typeof pedaco === 'string') resto += pedaco;
      else resto += decodificador.decode(pedaco, { stream: true });
      consumirLinhas(itens);
      return itens;
    },
    // Um evento que ficou sem a linha em branco final sai marcado com incompleto: true.
    finalizar() {
      const itens = [];
      resto += decodificador.decode();
      consumirLinhas(itens);
      if (resto !== '') {
        const linha = resto.endsWith('\r') ? resto.slice(0, -1) : resto;
        resto = '';
        if (linha !== '') tratarLinha(linha, itens);
      }
      fecharEvento(itens, true);
      return itens;
    },
  };
}

async function* pedacosDe(corpo) {
  if (corpo && typeof corpo[Symbol.asyncIterator] === 'function') {
    yield* corpo;
    return;
  }
  if (corpo && typeof corpo.getReader === 'function') {
    const leitor = corpo.getReader();
    try {
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) return;
        yield value;
      }
    } finally {
      leitor.releaseLock();
    }
  }
  throw new TypeError('lerSSE espera um ReadableStream ou um iterável assíncrono de bytes.');
}

/**
 * Lê um corpo de resposta em fluxo e entrega os itens do analisador,
 * cada um com tMs (milissegundos desde o começo da leitura).
 */
export async function* lerSSE(corpo) {
  const analisador = criarAnalisadorSSE();
  const inicio = performance.now();
  const marcar = (item) => ({ ...item, tMs: Math.round(performance.now() - inicio) });
  for await (const pedaco of pedacosDe(corpo)) {
    for (const item of analisador.alimentar(pedaco)) yield marcar(item);
  }
  for (const item of analisador.finalizar()) yield marcar(item);
}
