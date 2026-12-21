// Pedidos HTTP com prazo, em JSON e em fluxo SSE.
import { lerSSE } from './sse.mjs';

function cabecalhosParaObjeto(cabecalhos) {
  const saida = {};
  for (const [nome, valor] of cabecalhos.entries()) saida[nome.toLowerCase()] = valor;
  return saida;
}

function prepararCorpo(corpo, cabecalhos) {
  if (corpo === undefined || corpo === null) return undefined;
  if (typeof corpo === 'string' || corpo instanceof Uint8Array) return corpo;
  const temTipo = Object.keys(cabecalhos).some((n) => n.toLowerCase() === 'content-type');
  if (!temTipo) cabecalhos['content-type'] = 'application/json';
  return JSON.stringify(corpo);
}

function erroDePrazo(codigo, mensagem, causa) {
  const erro = new Error(mensagem, causa ? { cause: causa } : undefined);
  erro.codigo = codigo;
  return erro;
}

/**
 * Faz um pedido e lê a resposta inteira.
 * Devolve { status, cabecalhos, texto, json }; json é null se o corpo não for JSON.
 * Passado o prazo, lança erro com codigo "PRAZO".
 */
export async function pedirJSON({ url, metodo, cabecalhos = {}, corpo, prazoMs = 60000 }) {
  const enviados = { ...cabecalhos };
  const corpoPronto = prepararCorpo(corpo, enviados);
  const controle = new AbortController();
  let estourou = false;
  const relogio = setTimeout(() => {
    estourou = true;
    controle.abort();
  }, prazoMs);
  try {
    const resposta = await fetch(url, {
      method: metodo ?? (corpoPronto === undefined ? 'GET' : 'POST'),
      headers: enviados,
      body: corpoPronto,
      signal: controle.signal,
    });
    const texto = await resposta.text();
    let json = null;
    try {
      json = JSON.parse(texto);
    } catch {
      json = null;
    }
    return { status: resposta.status, cabecalhos: cabecalhosParaObjeto(resposta.headers), texto, json };
  } catch (erro) {
    if (estourou) throw erroDePrazo('PRAZO', `O pedido passou do prazo de ${prazoMs} ms.`, erro);
    throw erro;
  } finally {
    clearTimeout(relogio);
  }
}

/**
 * Faz um pedido e entrega a resposta como fluxo SSE.
 * Devolve { status, cabecalhos, itens, texto, cancelar }.
 * itens é um gerador assíncrono com os itens de lerSSE.
 * Se a resposta não for text/event-stream (um erro em JSON, por exemplo),
 * itens vem vazio e texto traz o corpo; em fluxo, texto é null.
 * prazoMs limita o pedido inteiro (codigo "PRAZO").
 * prazoSilencioMs aborta se nenhum byte chegar nesse intervalo (codigo "SILENCIO").
 */
export async function pedirFluxo({ url, metodo, cabecalhos = {}, corpo, prazoMs = 600000, prazoSilencioMs }) {
  const enviados = { accept: 'text/event-stream', ...cabecalhos };
  const corpoPronto = prepararCorpo(corpo, enviados);
  const controle = new AbortController();
  let motivo = null;
  let relogioSilencio = null;

  const abortar = (codigo) => {
    if (motivo === null) motivo = codigo;
    controle.abort();
  };
  const relogioTotal = setTimeout(() => abortar('PRAZO'), prazoMs);
  relogioTotal.unref?.();
  const armarSilencio = () => {
    if (!prazoSilencioMs) return;
    clearTimeout(relogioSilencio);
    relogioSilencio = setTimeout(() => abortar('SILENCIO'), prazoSilencioMs);
    relogioSilencio.unref?.();
  };
  const limpar = () => {
    clearTimeout(relogioTotal);
    clearTimeout(relogioSilencio);
  };
  const traduzir = (erro) => {
    if (motivo === 'PRAZO') return erroDePrazo('PRAZO', `O pedido passou do prazo de ${prazoMs} ms.`, erro);
    if (motivo === 'SILENCIO') {
      return erroDePrazo('SILENCIO', `Nenhum byte chegou em ${prazoSilencioMs} ms.`, erro);
    }
    if (motivo === 'CANCELADO') return erroDePrazo('CANCELADO', 'O pedido foi cancelado.', erro);
    return erro;
  };

  let resposta;
  armarSilencio();
  try {
    resposta = await fetch(url, {
      method: metodo ?? 'POST',
      headers: enviados,
      body: corpoPronto,
      signal: controle.signal,
    });
  } catch (erro) {
    limpar();
    throw traduzir(erro);
  }

  const cabecalhosResposta = cabecalhosParaObjeto(resposta.headers);
  const tipo = cabecalhosResposta['content-type'] ?? '';
  const cancelar = () => abortar('CANCELADO');

  if (!tipo.includes('text/event-stream')) {
    try {
      const texto = await resposta.text();
      return { status: resposta.status, cabecalhos: cabecalhosResposta, itens: (async function* () {})(), texto, cancelar };
    } catch (erro) {
      throw traduzir(erro);
    } finally {
      limpar();
    }
  }

  async function* bytes() {
    try {
      armarSilencio();
      for await (const pedaco of resposta.body) {
        armarSilencio();
        yield pedaco;
      }
    } catch (erro) {
      throw traduzir(erro);
    } finally {
      limpar();
      if (!controle.signal.aborted) controle.abort();
    }
  }

  return { status: resposta.status, cabecalhos: cabecalhosResposta, itens: lerSSE(bytes()), texto: null, cancelar };
}
