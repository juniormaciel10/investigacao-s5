// Trajetória em formato neutro e montagem do corpo de um pedido a partir dela, nas duas APIs.
import fs from 'node:fs';

/**
 * Tipos de item da trajetória, uma linha JSON cada:
 *   { tipo: "sistema", texto }
 *   { tipo: "ferramentas", lista: [{ nome, descricao, parametros }] }
 *   { tipo: "usuario", texto }
 *   { tipo: "raciocinio", api, bruto }
 *       Chat: bruto é { campo, valor }, com o nome do campo da mensagem e o valor como veio.
 *       Responses: bruto é o item reasoning como veio.
 *   { tipo: "mensagem", texto, fase, bruto }
 *       Responses: bruto é o item message como veio. Chat: bruto é null.
 *   { tipo: "chamada", id, nome, argumentos, bruto?, cortada? }
 *       argumentos é o texto JSON como veio. cortada marca chamada de resposta cortada por limite.
 *   { tipo: "outro", api, bruto }      item de saída da Responses de tipo não previsto
 *   { tipo: "resultado", id, texto, erro }
 *   { tipo: "fim_de_resposta", api, modelo, finishReason, uso, idResposta, duracaoMs, ... }
 */
export const TIPOS = ['sistema', 'ferramentas', 'usuario', 'raciocinio', 'mensagem', 'chamada', 'outro', 'resultado', 'fim_de_resposta'];

/** Lê um arquivo trajetoria.jsonl e devolve a lista de itens. Linhas em branco são ignoradas. */
export function lerTrajetoria(arquivo) {
  const itens = [];
  const linhas = fs.readFileSync(arquivo, 'utf8').split('\n');
  linhas.forEach((linha, i) => {
    if (linha.trim() === '') return;
    try {
      itens.push(JSON.parse(linha));
    } catch {
      throw new Error(`Trajetória: a linha ${i + 1} não é JSON.`);
    }
  });
  return itens;
}

/**
 * Aceita definições de ferramenta no formato neutro ({ nome, descricao, parametros }),
 * no da Chat ({ type: "function", function: { name, description, parameters } })
 * ou no da Responses ({ type: "function", name, description, parameters }).
 * Devolve a lista no formato neutro.
 */
export function normalizarFerramentas(lista) {
  if (!Array.isArray(lista)) throw new TypeError('As ferramentas têm de vir numa lista.');
  return lista.map((f, i) => {
    if (f && typeof f.nome === 'string') {
      return { nome: f.nome, descricao: f.descricao ?? '', parametros: f.parametros ?? { type: 'object', properties: {} } };
    }
    const d = f && typeof f.function === 'object' && f.function !== null ? f.function : f;
    if (!d || typeof d.name !== 'string') throw new TypeError(`Ferramenta ${i + 1} sem nome.`);
    return { nome: d.name, descricao: d.description ?? '', parametros: d.parameters ?? { type: 'object', properties: {} } };
  });
}

/** Definições no formato de ferramentas da Chat Completions. */
export function ferramentasParaChat(lista) {
  return normalizarFerramentas(lista).map((f) => ({
    type: 'function',
    function: { name: f.nome, description: f.descricao, parameters: f.parametros },
  }));
}

/** Definições no formato de ferramentas da Responses. */
export function ferramentasParaResponses(lista) {
  return normalizarFerramentas(lista).map((f) => ({
    type: 'function',
    name: f.nome,
    description: f.descricao,
    parameters: f.parametros,
  }));
}

function conferirModo(raciocinio) {
  if (raciocinio !== 'devolver' && raciocinio !== 'omitir') {
    throw new RangeError('raciocinio tem de ser "devolver" ou "omitir".');
  }
}

function textoDoRaciocinioDaResponses(bruto) {
  const partes = Array.isArray(bruto?.content) ? bruto.content : [];
  return partes.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('');
}

function ferramentasDaTrajetoria(itens) {
  let lista = null;
  for (const item of itens) if (item?.tipo === 'ferramentas' && Array.isArray(item.lista)) lista = item.lista;
  return lista;
}

/**
 * Monta o corpo de um pedido da Chat Completions a partir de um prefixo da trajetória.
 * raciocinio: "devolver" repõe na mensagem do assistente o campo de raciocínio como veio
 * (um raciocínio em texto vindo da Responses volta em reasoning_content; um cifrado não
 * tem como voltar pela Chat e fica de fora); "omitir" não repõe nada.
 * Opcionais: modelo, esforco, ferramentas (senão valem as da trajetória), fluxo, maxSaida, extras.
 * Chamadas marcadas como cortadas ficam fora do histórico.
 */
export function paraChat(itens, { raciocinio = 'devolver', modelo, esforco, ferramentas, fluxo, maxSaida, extras } = {}) {
  conferirModo(raciocinio);
  const messages = [];
  let pendente = null;
  const abrir = () => {
    pendente ??= { textos: [], campos: {}, chamadas: [] };
    return pendente;
  };
  const fechar = () => {
    if (!pendente) return;
    const texto = pendente.textos.join('\n\n');
    const mensagem = { role: 'assistant', content: texto !== '' ? texto : pendente.chamadas.length > 0 ? null : '' };
    Object.assign(mensagem, pendente.campos);
    if (pendente.chamadas.length > 0) mensagem.tool_calls = pendente.chamadas;
    messages.push(mensagem);
    pendente = null;
  };

  for (const item of itens) {
    switch (item?.tipo) {
      case 'sistema':
        messages.push({ role: 'system', content: item.texto });
        break;
      case 'usuario':
        fechar();
        messages.push({ role: 'user', content: item.texto });
        break;
      case 'raciocinio': {
        const p = abrir();
        if (raciocinio !== 'devolver') break;
        if (item.api === 'chat' && item.bruto && typeof item.bruto.campo === 'string') {
          p.campos[item.bruto.campo] = item.bruto.valor;
        } else if (item.api === 'responses') {
          const texto = textoDoRaciocinioDaResponses(item.bruto);
          if (texto !== '') p.campos.reasoning_content = (p.campos.reasoning_content ?? '') + texto;
        }
        break;
      }
      case 'mensagem':
        abrir().textos.push(item.texto ?? '');
        break;
      case 'chamada':
        abrir();
        if (item.cortada) break;
        pendente.chamadas.push({ id: item.id, type: 'function', function: { name: item.nome, arguments: item.argumentos } });
        break;
      case 'resultado':
        fechar();
        messages.push({ role: 'tool', tool_call_id: item.id, content: item.texto });
        break;
      case 'fim_de_resposta':
        // Resposta sem texto e sem chamada entra no histórico como mensagem vazia.
        if (!item.erro) abrir();
        fechar();
        break;
      default:
        break;
    }
  }
  fechar();

  const corpo = {};
  if (modelo !== undefined) corpo.model = modelo;
  corpo.messages = messages;
  const lista = ferramentas ?? ferramentasDaTrajetoria(itens);
  if (lista && lista.length > 0) corpo.tools = ferramentasParaChat(lista);
  if (fluxo !== undefined) {
    corpo.stream = fluxo === true;
    if (corpo.stream) corpo.stream_options = { include_usage: true };
  }
  if (esforco !== undefined && esforco !== null) corpo.reasoning_effort = esforco;
  if (maxSaida !== undefined && maxSaida !== null) corpo.max_completion_tokens = maxSaida;
  return { ...corpo, ...(extras ?? {}) };
}

/**
 * Monta o corpo de um pedido da Responses a partir de um prefixo da trajetória.
 * raciocinio: "devolver" repõe todos os itens de saída como vieram (um raciocínio em texto
 * vindo da Chat volta como item reasoning com reasoning_text); "omitir" deixa os itens
 * reasoning de fora.
 * Opcionais: contextoRaciocinio ("all_turns" ou "current_turn"), modelo, esforco, ferramentas,
 * fluxo, maxSaida, extras. O corpo leva sempre store: false e include com o raciocínio cifrado.
 * Chamadas marcadas como cortadas ficam fora do histórico.
 */
export function paraResponses(
  itens,
  { raciocinio = 'devolver', contextoRaciocinio, modelo, esforco, ferramentas, fluxo, maxSaida, extras } = {},
) {
  conferirModo(raciocinio);
  const input = [];
  let instructions = null;

  for (const item of itens) {
    switch (item?.tipo) {
      case 'sistema':
        instructions = instructions === null ? item.texto : `${instructions}\n\n${item.texto}`;
        break;
      case 'usuario':
        input.push({ role: 'user', content: item.texto });
        break;
      case 'raciocinio':
        if (raciocinio !== 'devolver') break;
        if (item.api === 'responses' && item.bruto) input.push(item.bruto);
        else if (item.api === 'chat' && typeof item.bruto?.valor === 'string' && item.bruto.valor !== '') {
          input.push({ type: 'reasoning', summary: [], content: [{ type: 'reasoning_text', text: item.bruto.valor }] });
        }
        break;
      case 'mensagem':
        if (item.bruto && item.bruto.type === 'message') input.push(item.bruto);
        else input.push({ role: 'assistant', content: item.texto ?? '' });
        break;
      case 'chamada':
        if (item.cortada) break;
        if (item.bruto && item.bruto.type === 'function_call') input.push(item.bruto);
        else input.push({ type: 'function_call', call_id: item.id, name: item.nome, arguments: item.argumentos });
        break;
      case 'outro':
        if (item.api === 'responses' && item.bruto) input.push(item.bruto);
        break;
      case 'resultado':
        input.push({ type: 'function_call_output', call_id: item.id, output: item.texto });
        break;
      default:
        break;
    }
  }

  const corpo = {};
  if (modelo !== undefined) corpo.model = modelo;
  if (instructions !== null) corpo.instructions = instructions;
  corpo.input = input;
  const lista = ferramentas ?? ferramentasDaTrajetoria(itens);
  if (lista && lista.length > 0) corpo.tools = ferramentasParaResponses(lista);
  corpo.store = false;
  corpo.include = ['reasoning.encrypted_content'];
  const reasoning = {};
  if (esforco !== undefined && esforco !== null) reasoning.effort = esforco;
  if (contextoRaciocinio !== undefined && contextoRaciocinio !== null) reasoning.context = contextoRaciocinio;
  if (Object.keys(reasoning).length > 0) corpo.reasoning = reasoning;
  if (fluxo !== undefined) corpo.stream = fluxo === true;
  if (maxSaida !== undefined && maxSaida !== null) corpo.max_output_tokens = maxSaida;
  return { ...corpo, ...(extras ?? {}) };
}

/**
 * Confere se um prefixo serve de ponto de reenvio: o último item é um resultado ou uma
 * mensagem do usuário e nenhuma chamada do prefixo ficou sem resultado.
 * Devolve null se serve, ou o motivo em texto.
 */
export function motivoDePrefixoInvalido(prefixo) {
  const ultimo = prefixo[prefixo.length - 1];
  if (!ultimo) return 'o prefixo está vazio';
  if (ultimo.tipo !== 'resultado' && ultimo.tipo !== 'usuario') {
    return `o último item do prefixo é "${ultimo.tipo}"; tem de ser "resultado" ou "usuario"`;
  }
  const abertas = new Set();
  for (const item of prefixo) {
    if (item.tipo === 'chamada' && !item.cortada) abertas.add(item.id);
    if (item.tipo === 'resultado') abertas.delete(item.id);
  }
  if (abertas.size > 0) return `há ${abertas.size} chamada(s) sem resultado no prefixo`;
  return null;
}
