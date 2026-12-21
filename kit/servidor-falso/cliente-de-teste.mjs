// Cliente simples para os testes: um laço de agente com as ferramentas read e write numa pasta.
import fs from 'node:fs';
import path from 'node:path';
import { pedirJSON, pedirFluxo } from '../comum/http.mjs';
import { resolverDentro } from '../comum/caixa.mjs';

const PARAMETROS = {
  read: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
  write: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] },
};

export const FERRAMENTAS_CHAT = Object.entries(PARAMETROS).map(([name, parameters]) => ({
  type: 'function',
  function: { name, description: name === 'read' ? 'Lê um arquivo.' : 'Grava um arquivo.', parameters },
}));

export const FERRAMENTAS_RESPONSES = Object.entries(PARAMETROS).map(([name, parameters]) => ({
  type: 'function',
  name,
  description: name === 'read' ? 'Lê um arquivo.' : 'Grava um arquivo.',
  parameters,
}));

function executar(pasta, nome, argumentos) {
  try {
    const a = JSON.parse(argumentos);
    const caminho = resolverDentro(pasta, a.path);
    if (nome === 'read') return fs.readFileSync(caminho, 'utf8');
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    fs.writeFileSync(caminho, a.content);
    return `Gravado: ${a.path}`;
  } catch (erro) {
    return `Erro: ${erro.message}`;
  }
}

/**
 * Monta a resposta inteira a partir dos itens SSE de um fluxo da Chat Completions.
 * Devolve { texto, raciocinio, chamadas: [{ id, nome, argumentos }], fim, uso, terminou }.
 * terminou diz se o [DONE] chegou.
 */
export function montarChat(itens) {
  const r = { texto: '', raciocinio: '', chamadas: [], fim: null, uso: null, terminou: false };
  for (const item of itens) {
    if (item.dados === undefined) continue;
    if (item.dados === '[DONE]') {
      r.terminou = true;
      continue;
    }
    const pedaco = JSON.parse(item.dados);
    if (pedaco.usage) r.uso = pedaco.usage;
    const escolha = pedaco.choices?.[0];
    if (!escolha) continue;
    if (escolha.finish_reason) r.fim = escolha.finish_reason;
    const delta = escolha.delta ?? {};
    if (delta.content) r.texto += delta.content;
    if (delta.reasoning_content) r.raciocinio += delta.reasoning_content;
    for (const c of delta.tool_calls ?? []) {
      r.chamadas[c.index] ??= { id: '', nome: '', argumentos: '' };
      if (c.id) r.chamadas[c.index].id = c.id;
      if (c.function?.name) r.chamadas[c.index].nome = c.function.name;
      if (c.function?.arguments) r.chamadas[c.index].argumentos += c.function.arguments;
    }
  }
  return r;
}

/**
 * Monta a resposta a partir dos itens SSE de um fluxo da Responses.
 * Devolve { eventos: [tipos na ordem], resposta: objeto do evento final ou null, itens: itens fechados por output_item.done }.
 */
export function montarResponses(itensSSE) {
  const r = { eventos: [], resposta: null, itens: [] };
  for (const item of itensSSE) {
    if (item.dados === undefined) continue;
    const evento = JSON.parse(item.dados);
    r.eventos.push(evento.type);
    if (evento.type === 'response.output_item.done') r.itens.push(evento.item);
    if (evento.type === 'response.completed' || evento.type === 'response.incomplete') r.resposta = evento.response;
  }
  return r;
}

async function juntar(gerador) {
  const itens = [];
  for await (const item of gerador) itens.push(item);
  return itens;
}

/**
 * Dirige o servidor até a resposta vir sem chamada de ferramenta, ou até o teto de pedidos.
 * api: "chat" ou "responses". fluxo: true ou false. mensagens: textos do usuário, mandados um por turno.
 * Devolve { textos: [último texto de cada turno], pedidos: quantos pedidos foram feitos, fins: [fim de cada resposta] }.
 */
export async function dirigir({ url, api, fluxo, pasta, mensagens, tetoPedidos = 200 }) {
  const cabecalhos = { authorization: 'Bearer chave-de-teste' };
  const historico = [];
  const saida = { textos: [], pedidos: 0, fins: [] };

  for (const mensagem of mensagens) {
    historico.push(api === 'chat' ? { role: 'user', content: mensagem } : { role: 'user', content: [{ type: 'input_text', text: mensagem }] });
    for (;;) {
      if (saida.pedidos >= tetoPedidos) throw new Error('Teto de pedidos atingido no cliente de teste.');
      saida.pedidos += 1;
      let texto = '';
      let chamadas = [];
      let fim = null;

      if (api === 'chat') {
        const corpo = { model: 'S5', messages: historico, tools: FERRAMENTAS_CHAT, stream: fluxo };
        if (fluxo) corpo.stream_options = { include_usage: true };
        let mensagemDoModelo;
        if (fluxo) {
          const r = await pedirFluxo({ url: `${url}/chat/completions`, cabecalhos, corpo });
          if (r.status !== 200) throw new Error(`HTTP ${r.status}: ${r.texto}`);
          const m = montarChat(await juntar(r.itens));
          mensagemDoModelo = { role: 'assistant', content: m.texto || null };
          if (m.chamadas.length > 0) {
            mensagemDoModelo.tool_calls = m.chamadas.map((c) => ({ id: c.id, type: 'function', function: { name: c.nome, arguments: c.argumentos } }));
          }
          fim = m.fim;
        } else {
          const r = await pedirJSON({ url: `${url}/chat/completions`, cabecalhos, corpo });
          if (r.status !== 200) throw new Error(`HTTP ${r.status}: ${r.texto}`);
          mensagemDoModelo = r.json.choices[0].message;
          fim = r.json.choices[0].finish_reason;
        }
        historico.push(mensagemDoModelo);
        texto = mensagemDoModelo.content ?? '';
        chamadas = (mensagemDoModelo.tool_calls ?? []).map((c) => ({ id: c.id, nome: c.function.name, argumentos: c.function.arguments }));
        if (fim === 'tool_calls') {
          for (const c of chamadas) historico.push({ role: 'tool', tool_call_id: c.id, content: executar(pasta, c.nome, c.argumentos) });
        }
      } else {
        const corpo = { model: 'S5', input: historico, tools: FERRAMENTAS_RESPONSES, stream: fluxo, store: false };
        let resposta;
        if (fluxo) {
          const r = await pedirFluxo({ url: `${url}/v1/responses`, cabecalhos, corpo });
          if (r.status !== 200) throw new Error(`HTTP ${r.status}: ${r.texto}`);
          resposta = montarResponses(await juntar(r.itens)).resposta;
          if (!resposta) throw new Error('O fluxo acabou sem evento final.');
        } else {
          const r = await pedirJSON({ url: `${url}/v1/responses`, cabecalhos, corpo });
          if (r.status !== 200) throw new Error(`HTTP ${r.status}: ${r.texto}`);
          resposta = r.json;
        }
        historico.push(...resposta.output);
        fim = resposta.status;
        for (const item of resposta.output) {
          if (item.type === 'message') texto += item.content.map((p) => p.text).join('');
          if (item.type === 'function_call') chamadas.push({ id: item.call_id, nome: item.name, argumentos: item.arguments });
        }
        if (fim === 'completed') {
          for (const c of chamadas) historico.push({ type: 'function_call_output', call_id: c.id, output: executar(pasta, c.nome, c.argumentos) });
        }
      }

      saida.fins.push(fim);
      const executou = chamadas.length > 0 && (fim === 'tool_calls' || fim === 'completed');
      if (!executou) {
        saida.textos.push(texto);
        break;
      }
    }
  }
  return saida;
}
