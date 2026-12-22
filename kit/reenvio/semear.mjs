// Corpo semeado: parte do corpo de um pedido gravado numa cadeia (T1 ou T8), na Chat Completions ou na
// Responses, e devolve uma variante com ciclos de parada e continuar plantados no histórico. Na Chat,
// se pedido, põe o anexo de lastro nas leituras dos primeiros passos. Na Responses, se pedido, tira os
// itens de raciocínio. Nada é enviado à API.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gerarT1 } from '../tarefas/t1.mjs';

export const MODOS = ['parada', 'narrado', 'continuar'];
export const EMPURRAO = 'Continue de onde parou até concluir a tarefa.';
export const ANUNCIOS = Object.freeze([
  'Passo {n} gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:',
  'Resultado do passo {n} gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:',
  'Passo {n} concluído. Vou continuar com a leitura do próximo arquivo indicado:',
  'Feito o passo {n}. Agora sigo para o próximo arquivo de instruções:',
  'Passo {n} registrado. Em seguida vou ler o arquivo do passo {m} e executar a tarefa dele:',
  'Gravei o resultado do passo {n}. Vou abrir agora o arquivo do passo {m}:',
  'Passo {n} pronto. Continuo a cadeia lendo o próximo arquivo:',
  'Concluí o passo {n}. O próximo arquivo já está indicado, vou lê-lo agora:',
]);

const AJUDA = `Corpo semeado: planta ciclos de parada e continuar no histórico de um pedido gravado numa cadeia.

Uso:
  node reenvio/semear.mjs --base <execução>/trafego/NNNN.json --saida <arquivo.json> [opções]

Opções:
  --base <arquivo>       pedido gravado pela bancada numa execução da cadeia (tarefa t1 ou t8), na
                         Chat Completions (corpo com "messages") ou na Responses (corpo com "input"
                         em lista e caminho terminado em /responses). A API é reconhecida pelo corpo.
                         O config.json e a pasta tarefa/etapas/ são lidos da pasta da execução, duas
                         pastas acima do arquivo.
  --saida <arquivo>      arquivo que recebe { caminho, metodo, corpoPedido, semeado }
  --ciclos 2,4,6         planta um ciclo logo depois do resultado da gravação de cada passo listado
  --modo <modo>          parada (padrão), narrado ou continuar
  --empurrao "<texto>"   texto da mensagem de continuar (padrão: "${EMPURRAO}")
  --empurrao-ultimo "<texto>"
                         texto só da última mensagem de continuar plantada, a do maior passo de
                         --ciclos; as outras ficam com o texto de --empurrao. Não vale no modo narrado
  --sistema-acrescentar "<texto>"
                         parágrafo acrescentado ao fim da mensagem de sistema, a primeira do corpo,
                         depois de uma linha em branco
  --anuncios <arquivo>   JSON com a lista dos textos de anúncio, no lugar dos oito textos padrão;
                         {n} vira o número do passo e {m} o do passo seguinte
  --lastro 45000:8       troca o resultado das leituras dos 8 primeiros passos pelo arquivo com um
                         anexo de até 45000 caracteres. Só vale com base da Chat Completions
  --sem-raciocinio       tira do "input" todos os itens de tipo "reasoning" e não mexe em mais nada.
                         Só vale com base da Responses, com ou sem --ciclos
  --ajuda                mostra este texto

Modos, para cada passo listado em --ciclos:
  parada     duas mensagens: uma do assistente só com texto, anunciando a próxima leitura e terminando
             em dois pontos, e a mensagem de continuar. É uma parada seguida de um empurrão.
  narrado    o mesmo texto de anúncio vai junto com a chamada da resposta seguinte do assistente. Não
             há parada nem mensagem de continuar: o modelo anunciou e fez.
  continuar  só a mensagem de continuar, sem o anúncio do assistente.

Com base da Responses, o que entra são itens do "input": o anúncio é um item de mensagem do assistente
e a mensagem de continuar é um item de usuário. No modo narrado o anúncio entra depois dos itens de
raciocínio da resposta seguinte, se houver, e antes das chamadas dela.

O texto plantado é inventado e depende só do número do passo. Nada é enviado à API.
Código de saída: 0 em sucesso, 2 em erro de uso, 1 em outro erro.
`;

// Troca o resultado das leituras dos primeiros passos pelo arquivo regenerado com o anexo de lastro.
function porLastro(mensagens, { tarefa, semente, passos, arquivosDaTarefa, lastro }) {
  if (lastro === null || typeof lastro !== 'object' || !Number.isInteger(lastro.caracteres) || !Number.isInteger(lastro.passos)) {
    throw new RangeError('semear pede lastro como { caracteres, passos }, com dois inteiros.');
  }
  if (arquivosDaTarefa === null || typeof arquivosDaTarefa !== 'object') {
    throw new TypeError('semear com lastro pede arquivosDaTarefa: { "etapas/<nome>.txt": texto } com os arquivos de passo da execução.');
  }
  const troca = new Map();
  const temporaria = fs.mkdtempSync(path.join(os.tmpdir(), 'semear-'));
  try {
    const { gabarito } = gerarT1({ pasta: temporaria, semente, passos, narrada: tarefa === 't8', lastro: { caracteres: lastro.caracteres, passos: lastro.passos } });
    for (const nome of gabarito.etapas.slice(0, lastro.passos)) {
      const original = arquivosDaTarefa[`etapas/${nome}.txt`];
      const comAnexo = fs.readFileSync(path.join(temporaria, 'etapas', `${nome}.txt`), 'utf8');
      if (typeof original !== 'string' || !comAnexo.startsWith(original) || comAnexo.length <= original.length) {
        throw new Error(`o arquivo ${nome}.txt regenerado não começa com o da execução: semente ou opções diferentes`);
      }
      troca.set(original, comAnexo);
    }
  } finally {
    fs.rmSync(temporaria, { recursive: true, force: true });
  }
  let leituras = 0;
  let caracteres = 0;
  for (const m of mensagens) {
    if (m.role !== 'tool' || typeof m.content !== 'string' || !troca.has(m.content)) continue;
    const novo = troca.get(m.content);
    caracteres += novo.length - m.content.length;
    m.content = novo;
    leituras += 1;
  }
  if (leituras !== lastro.passos) throw new Error(`esperava trocar ${lastro.passos} leituras e troquei ${leituras}: a base não leu inteiros os arquivos dos primeiros passos`);
  return { leituras, caracteres };
}

// Número do passo que uma chamada grava em saida/passo-NN.txt, ou null se ela não é uma gravação de passo.
function passoGravado(nome, textoDosArgumentos) {
  let argumentos = {};
  try {
    argumentos = JSON.parse(textoDosArgumentos ?? '{}');
  } catch {
    // Argumentos que não são JSON: a chamada não conta como gravação.
  }
  const achou = /saida[\\/]passo-(\d+)\.txt$/.exec(String(argumentos?.path ?? ''));
  return nome === 'write' && achou ? Number(achou[1]) : null;
}

// Fronteira do passo s: a posição logo depois dos resultados da resposta do assistente que gravou saida/passo-s.
function acharFronteiras(mensagens) {
  const fronteiras = new Map();
  mensagens.forEach((m, i) => {
    if (m.role !== 'assistant' || !Array.isArray(m.tool_calls)) return;
    for (const c of m.tool_calls) {
      const passo = passoGravado(c.function?.name, c.function?.arguments);
      if (passo === null) continue;
      let fim = i + 1;
      while (fim < mensagens.length && mensagens[fim].role === 'tool') fim += 1;
      if (!fronteiras.has(passo)) fronteiras.set(passo, fim);
    }
  });
  return fronteiras;
}

/** Diz se um caminho gravado é o da rota da Responses: sem a consulta e sem as barras do fim, termina em /responses. */
export function ehRotaDaResponses(caminho) {
  return typeof caminho === 'string' && /\/responses$/.test(caminho.split('?')[0].replace(/\/+$/, ''));
}

// Diz de que API é o corpo: "chat" com "messages" em lista, "responses" com "input" em lista.
// Com o caminho gravado em mãos, confere se ele é o da mesma API.
function apiDoCorpo(corpo, caminho) {
  const temMensagens = corpo !== null && typeof corpo === 'object' && Array.isArray(corpo.messages);
  const temInput = corpo !== null && typeof corpo === 'object' && Array.isArray(corpo.input);
  if (!temMensagens && !temInput) throw new RangeError('a base não é um pedido da Chat Completions (sem "messages") nem da Responses (sem "input" em lista)');
  if (temMensagens && temInput) throw new RangeError('a base tem "messages" e "input" ao mesmo tempo: não dá para saber de que API ela é');
  const api = temInput ? 'responses' : 'chat';
  if (caminho !== undefined && caminho !== null) {
    if (typeof caminho !== 'string') throw new TypeError('semear pede caminho como texto.');
    if (ehRotaDaResponses(caminho) !== (api === 'responses')) {
      throw new RangeError(`o corpo é da ${api === 'responses' ? 'Responses' : 'Chat Completions'} e o caminho gravado é "${caminho}": a base não é de uma API só`);
    }
  }
  return api;
}

// Itens do "input" da Responses que fazem parte de uma resposta do assistente.
function ehItemDoAssistente(item) {
  return item?.type === 'reasoning' || item?.type === 'function_call' || item?.type === 'custom_tool_call' || item?.role === 'assistant';
}

const ehResultado = (item) => item?.type === 'function_call_output' || item?.type === 'custom_tool_call_output';

// Fronteira do passo s no "input" da Responses: a posição logo depois do último resultado da resposta
// que gravou saida/passo-s. As chamadas de uma resposta vêm seguidas, e os resultados delas logo depois.
function acharFronteirasDaResponses(input) {
  const fronteiras = new Map();
  input.forEach((item, i) => {
    if (item?.type !== 'function_call') return;
    const passo = passoGravado(item.name, item.arguments);
    if (passo === null) return;
    let fim = i + 1;
    while (fim < input.length && input[fim]?.type === 'function_call') fim += 1;
    while (fim < input.length && ehResultado(input[fim])) fim += 1;
    if (!fronteiras.has(passo)) fronteiras.set(passo, fim);
  });
  return fronteiras;
}

/**
 * Número de mensagem de cada item do "input", na contagem que o Pi usa ao montar o pedido: cada
 * mensagem de usuário, cada resposta do assistente e cada resultado de ferramenta conta um, a partir
 * de zero, e a mensagem de sistema que abre a conversa não conta. Uma resposta do assistente é um
 * grupo de itens seguidos (raciocínio, texto e chamadas); dentro do grupo, um item de raciocínio
 * depois de outro tipo de item, ou um texto depois de uma chamada, começa outra resposta.
 * Devolve uma lista do tamanho do input; itens que não são mensagem ficam com null.
 */
function numerosDeMensagem(input) {
  const numeros = [];
  let proximo = 0;
  let anterior = null;
  input.forEach((item, i) => {
    const sistemaInicial = i === 0 && item?.type === undefined && (item?.role === 'system' || item?.role === 'developer');
    if (sistemaInicial) numeros.push(null);
    else if (ehItemDoAssistente(item)) {
      const continua = ehItemDoAssistente(anterior)
        && !(item.type === 'reasoning' && anterior.type !== 'reasoning')
        && !(item.role === 'assistant' && (anterior.type === 'function_call' || anterior.type === 'custom_tool_call'));
      if (!continua) proximo += 1;
      numeros.push(proximo - 1);
    } else if (ehResultado(item) || typeof item?.role === 'string') {
      numeros.push(proximo);
      proximo += 1;
    } else numeros.push(null);
    anterior = sistemaInicial ? null : item;
  });
  return numeros;
}

/**
 * Identificador que o Pi dá a um texto do assistente que não traz o identificador da API:
 * msg_pi_<número da mensagem>, e msg_pi_<número da mensagem>_<k> do segundo texto da mesma resposta
 * em diante (k a partir de 1).
 */
export function idDeMensagemSemAssinatura(numeroDaMensagem, textoNaResposta = 0) {
  return textoNaResposta === 0 ? `msg_pi_${numeroDaMensagem}` : `msg_pi_${numeroDaMensagem}_${textoNaResposta}`;
}

/**
 * Passos que já têm fronteira num corpo, em ordem crescente. A fronteira do passo N é a posição logo
 * depois do último resultado da resposta que gravou saida/passo-NN.txt, a mesma em que o semear planta
 * o ciclo do passo. Vale para corpo da Chat Completions (com "messages") e da Responses (com "input"
 * em lista). caminho é opcional: se vier e for de outra API, a lista sai vazia.
 * Corpo que não é de cadeia (sem "messages" e sem "input" em lista, ou com os dois) devolve lista vazia.
 */
export function passosComFronteira(corpo, caminho) {
  let api;
  try {
    api = apiDoCorpo(corpo, caminho);
  } catch {
    return [];
  }
  const fronteiras = api === 'responses' ? acharFronteirasDaResponses(corpo.input) : acharFronteiras(corpo.messages.filter((m) => m !== null && typeof m === 'object'));
  return [...fronteiras.keys()].sort((a, b) => a - b);
}

// Planta os ciclos no "input" de um pedido da Responses e, se pedido, tira os itens de raciocínio.
function semearNaResponses(entrada, { ciclos, modo, empurrao, anuncios, empurraoUltimo, sistemaAcrescentar, semRaciocinio, noFim }) {
  const corpo = structuredClone(entrada);
  const input = corpo.input;
  const itensAntes = input.length;
  const fronteiras = acharFronteirasDaResponses(input);
  const plantados = [];
  const anunciosPlantados = new Map();
  const ultimoPasso = Math.max(...ciclos);
  // Do passo mais alto para o mais baixo, para uma inserção não deslocar as posições que faltam.
  [...ciclos].sort((a, b) => b - a).forEach((passo) => {
    const onde = fronteiras.get(passo);
    if (onde === undefined) throw new Error(`a base não tem a gravação do passo ${passo}`);
    const fimDoCorpo = onde >= input.length;
    if (fimDoCorpo && !(noFim && modo !== 'narrado')) throw new Error(`o passo ${passo} é o último do corpo: o ciclo ficaria depois do ponto medido`);
    if (!fimDoCorpo && !ehItemDoAssistente(input[onde])) throw new Error(`depois do passo ${passo} vem um item "${input[onde]?.role ?? input[onde]?.type}", e não a resposta seguinte do assistente`);
    const texto = anuncioDoPasso(passo, anuncios);
    // O id entra depois de todas as inserções, quando o número da mensagem já é o do corpo final.
    const anuncio = { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: texto, annotations: [] }], status: 'completed', id: null };
    const continuar = { role: 'user', content: [{ type: 'input_text', text: empurraoUltimo !== null && passo === ultimoPasso ? empurraoUltimo : empurrao }] };
    if (modo === 'parada') input.splice(onde, 0, anuncio, continuar);
    else if (modo === 'continuar') input.splice(onde, 0, continuar);
    else {
      let lugar = onde;
      while (input[lugar]?.type === 'reasoning') lugar += 1;
      if (input[lugar]?.role === 'assistant') throw new Error(`a resposta depois do passo ${passo} já tem texto: o modo narrado só serve a conversa sem texto`);
      if (input[lugar]?.type !== 'function_call') throw new Error(`a resposta depois do passo ${passo} não tem chamada: o modo narrado pede anúncio com chamada`);
      input.splice(lugar, 0, anuncio);
    }
    const plantado = { passo, posicao: onde, texto: modo === 'continuar' ? null : texto, id: null };
    if (modo !== 'continuar') anunciosPlantados.set(anuncio, plantado);
    plantados.unshift(plantado);
  });

  const numeros = numerosDeMensagem(input);
  input.forEach((item, i) => {
    const plantado = anunciosPlantados.get(item);
    if (!plantado) return;
    item.id = idDeMensagemSemAssinatura(numeros[i]);
    plantado.id = item.id;
  });

  if (sistemaAcrescentar !== null) {
    const sistema = input[0];
    if ((sistema?.role !== 'system' && sistema?.role !== 'developer') || typeof sistema.content !== 'string') throw new Error('a primeira mensagem do corpo não é uma mensagem de sistema em texto');
    sistema.content = `${sistema.content}\n\n${sistemaAcrescentar}`;
  }

  let raciocinioTirados = 0;
  if (semRaciocinio) {
    corpo.input = input.filter((item) => item?.type !== 'reasoning');
    raciocinioTirados = input.length - corpo.input.length;
  }

  const ultimo = corpo.input[corpo.input.length - 1];
  const semeado = {
    api: 'responses', ciclos: [...ciclos], lastro: null, modo, empurrao, empurraoUltimo, sistemaAcrescentar,
    mensagensAntes: itensAntes, mensagensDepois: corpo.input.length, itensAntes, itensDepois: corpo.input.length,
    semRaciocinio, raciocinioTirados, leiturasComLastro: 0, caracteresAcrescentados: 0,
    plantados, ultimaMensagem: ultimo?.role ?? ultimo?.type ?? null, bytes: Buffer.byteLength(JSON.stringify(corpo)),
  };
  return { corpo, semeado };
}

/**
 * Texto de anúncio do passo. Depende só do número do passo, para o ciclo de um passo ser o mesmo em qualquer lista.
 * Todas as marcas {n} e {m} do texto são trocadas, e não só a primeira de cada uma.
 */
export function anuncioDoPasso(passo, anuncios = ANUNCIOS) {
  return anuncios[Math.floor((passo - 1) / 2) % anuncios.length].replaceAll('{n}', String(passo)).replaceAll('{m}', String(passo + 1));
}

/**
 * Planta ciclos no histórico de um pedido gravado numa cadeia.
 * corpo: o corpo do pedido, na Chat Completions (com "messages") ou na Responses (com "input" em
 * lista). Não é alterado. caminho, opcional: a rota gravada com o pedido; se vier, tem de ser a da
 * mesma API do corpo (a da Responses termina em /responses).
 * tarefa: "t1" ou "t8". ciclos: números dos passos que ganham um ciclo logo depois do resultado da
 * gravação. modo: "parada" (anúncio do assistente e mensagem de continuar), "narrado" (o anúncio vai
 * junto com a chamada da resposta seguinte) ou "continuar" (só a mensagem de continuar).
 * empurrao: texto da mensagem de continuar. anuncios: lista de textos no lugar dos oito padrão.
 * empurraoUltimo: texto só da última mensagem de continuar plantada, a do maior passo de ciclos; as
 * outras ficam com empurrao. Vale nos modos "parada" e "continuar".
 * sistemaAcrescentar: parágrafo acrescentado ao fim da primeira mensagem do corpo, depois de uma linha
 * em branco; a primeira mensagem tem de ser de sistema, com o conteúdo em texto.
 * lastro: { caracteres, passos } troca o resultado das leituras dos primeiros passos pelo arquivo
 * regenerado com anexo; pede semente, passos e arquivosDaTarefa ({ "etapas/<nome>.txt": texto } com
 * os arquivos de passo da execução). A tarefa é regenerada numa pasta temporária, apagada no fim.
 * Só vale com corpo da Chat Completions.
 * semRaciocinio: true tira do "input" todos os itens de tipo "reasoning", depois de plantar os ciclos.
 * Só vale com corpo da Responses.
 * noFim: true aceita, nos modos "parada" e "continuar", um ciclo cuja fronteira é o fim do corpo (a
 * gravação do passo é a última coisa do histórico): o ciclo entra no fim, e o corpo passa a terminar
 * na mensagem de continuar. Sem a opção, esse caso é erro.
 * Na Responses o que entra são itens do "input": o anúncio é um item de mensagem do assistente, com o
 * id que o Pi dá a um texto sem identificador da API (idDeMensagemSemAssinatura), e a mensagem de
 * continuar é um item de usuário. No modo "narrado" o anúncio entra depois dos itens de raciocínio da
 * resposta seguinte e antes das chamadas dela.
 * Devolve { corpo, semeado }, com semeado: { api ("chat" ou "responses"), ciclos, lastro, modo, empurrao, empurraoUltimo,
 * sistemaAcrescentar (os dois null quando não usados), mensagensAntes, mensagensDepois, leiturasComLastro, caracteresAcrescentados, plantados: [ { passo, posicao, texto } ],
 * ultimaMensagem, bytes }. posicao é o índice, no corpo de entrada, em que o ciclo entrou.
 * Na Responses, semeado traz também itensAntes, itensDepois (os mesmos números de mensagensAntes e
 * mensagensDepois), semRaciocinio, raciocinioTirados (quantos itens "reasoning" saíram) e, em cada
 * item de plantados, o id da mensagem de anúncio (null no modo "continuar").
 */
export function semear({ corpo: entrada, tarefa, semente, passos, arquivosDaTarefa, ciclos = [], modo = 'parada', empurrao = EMPURRAO, anuncios = ANUNCIOS, lastro = null, empurraoUltimo = null, sistemaAcrescentar = null, semRaciocinio = false, noFim = false, caminho } = {}) {
  if (!Array.isArray(ciclos) || ciclos.some((c) => !Number.isInteger(c) || c < 1)) throw new RangeError('semear pede ciclos como números de passo inteiros.');
  if (!MODOS.includes(modo)) throw new RangeError('semear pede modo parada, narrado ou continuar.');
  if (typeof empurrao !== 'string' || empurrao === '') throw new TypeError('semear pede empurrao como texto.');
  if (empurraoUltimo !== null && (typeof empurraoUltimo !== 'string' || empurraoUltimo === '')) throw new TypeError('semear pede empurraoUltimo como texto.');
  if (empurraoUltimo !== null && modo === 'narrado') throw new RangeError('empurraoUltimo não vale no modo narrado, que não planta mensagem de continuar.');
  if (sistemaAcrescentar !== null && (typeof sistemaAcrescentar !== 'string' || sistemaAcrescentar === '')) throw new TypeError('semear pede sistemaAcrescentar como texto.');
  if (!Array.isArray(anuncios) || anuncios.length === 0 || anuncios.some((a) => typeof a !== 'string' || a === '')) throw new TypeError('semear pede anuncios como lista de textos.');
  if (tarefa !== 't1' && tarefa !== 't8') throw new RangeError(`a base é da tarefa "${tarefa}"; semear só conhece a cadeia (t1 e t8)`);
  if (typeof semRaciocinio !== 'boolean') throw new TypeError('semear pede semRaciocinio como true ou false.');
  if (typeof noFim !== 'boolean') throw new TypeError('semear pede noFim como true ou false.');
  const api = apiDoCorpo(entrada, caminho);
  if (api === 'responses') {
    if (lastro) throw new RangeError('lastro não vale com base da Responses: só com base da Chat Completions.');
    return semearNaResponses(entrada, { ciclos, modo, empurrao, anuncios, empurraoUltimo, sistemaAcrescentar, semRaciocinio, noFim });
  }
  if (semRaciocinio) throw new RangeError('semRaciocinio não vale com base da Chat Completions: só com base da Responses.');
  const corpo = structuredClone(entrada);
  const mensagensAntes = corpo.messages.length;

  const trocado = lastro ? porLastro(corpo.messages, { tarefa, semente, passos, arquivosDaTarefa, lastro }) : { leituras: 0, caracteres: 0 };

  const fronteiras = acharFronteiras(corpo.messages);
  const plantados = [];
  const ultimoPasso = Math.max(...ciclos);
  // Do passo mais alto para o mais baixo, para uma inserção não deslocar as posições que faltam.
  [...ciclos].sort((a, b) => b - a).forEach((passo) => {
    const onde = fronteiras.get(passo);
    if (onde === undefined) throw new Error(`a base não tem a gravação do passo ${passo}`);
    const fimDoCorpo = onde >= corpo.messages.length;
    if (fimDoCorpo && !(noFim && modo !== 'narrado')) throw new Error(`o passo ${passo} é o último do corpo: o ciclo ficaria depois do ponto medido`);
    if (!fimDoCorpo && corpo.messages[onde].role !== 'assistant') throw new Error(`depois do passo ${passo} vem uma mensagem "${corpo.messages[onde].role}", e não a resposta seguinte do assistente`);
    const texto = anuncioDoPasso(passo, anuncios);
    const continuar = { role: 'user', content: [{ type: 'text', text: empurraoUltimo !== null && passo === ultimoPasso ? empurraoUltimo : empurrao }] };
    if (modo === 'parada') corpo.messages.splice(onde, 0, { role: 'assistant', content: texto }, continuar);
    else if (modo === 'continuar') corpo.messages.splice(onde, 0, continuar);
    else {
      const seguinte = corpo.messages[onde];
      if (!Array.isArray(seguinte.tool_calls) || seguinte.tool_calls.length === 0) throw new Error(`a resposta depois do passo ${passo} não tem chamada: o modo narrado pede anúncio com chamada`);
      if (typeof seguinte.content === 'string' && seguinte.content.trim() !== '') throw new Error(`a resposta depois do passo ${passo} já tem texto: o modo narrado só serve a conversa sem texto`);
      seguinte.content = `${texto}\n\n`;
    }
    plantados.unshift({ passo, posicao: onde, texto: modo === 'continuar' ? null : texto });
  });

  if (sistemaAcrescentar !== null) {
    const sistema = corpo.messages[0];
    if (sistema?.role !== 'system' || typeof sistema.content !== 'string') throw new Error('a primeira mensagem do corpo não é uma mensagem de sistema em texto');
    sistema.content = `${sistema.content}\n\n${sistemaAcrescentar}`;
  }

  const semeado = {
    api, ciclos: [...ciclos], lastro: lastro ? { caracteres: lastro.caracteres, passos: lastro.passos } : null, modo, empurrao, empurraoUltimo, sistemaAcrescentar,
    mensagensAntes, mensagensDepois: corpo.messages.length, leiturasComLastro: trocado.leituras, caracteresAcrescentados: trocado.caracteres,
    plantados, ultimaMensagem: corpo.messages[corpo.messages.length - 1]?.role ?? null, bytes: Buffer.byteLength(JSON.stringify(corpo)),
  };
  return { corpo, semeado };
}

function lerOpcoes(argumentos) {
  const nomes = ['--base', '--saida', '--ciclos', '--modo', '--empurrao', '--anuncios', '--lastro', '--empurrao-ultimo', '--sistema-acrescentar'];
  const lidas = {};
  let semRaciocinio = false;
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    // A única opção sem valor.
    if (nome === '--sem-raciocinio') {
      semRaciocinio = true;
      continue;
    }
    if (!nomes.includes(nome) || i + 1 >= argumentos.length) throw new RangeError(`Opção desconhecida ou sem valor: ${nome}`);
    lidas[nome.slice(2)] = argumentos[++i];
  }
  if (!lidas.base || !lidas.saida) throw new RangeError('Faltam as opções --base e --saida.');
  const ciclos = (lidas.ciclos ?? '').split(',').filter(Boolean).map(Number);
  if (ciclos.some((c) => !Number.isInteger(c) || c < 1)) throw new RangeError('--ciclos pede números de passo inteiros');
  let lastro = null;
  if (lidas.lastro !== undefined) {
    const [caracteres, passos] = lidas.lastro.split(':').map(Number);
    if (!Number.isInteger(caracteres) || !Number.isInteger(passos)) throw new RangeError('--lastro pede <caracteres>:<passos>, por exemplo 45000:8');
    lastro = { caracteres, passos };
  }
  const modo = lidas.modo ?? 'parada';
  if (!MODOS.includes(modo)) throw new RangeError('--modo pede parada, narrado ou continuar');
  if (lidas['empurrao-ultimo'] !== undefined && modo === 'narrado') throw new RangeError('--empurrao-ultimo não vale no modo narrado, que não planta mensagem de continuar');
  return {
    base: lidas.base, saida: lidas.saida, ciclos, lastro, modo, empurrao: lidas.empurrao, anuncios: lidas.anuncios,
    empurraoUltimo: lidas['empurrao-ultimo'], sistemaAcrescentar: lidas['sistema-acrescentar'], semRaciocinio,
  };
}

/** Linha de comando. Devolve o código de saída. */
export function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  let opcoes;
  try {
    opcoes = lerOpcoes(argumentos);
  } catch (e) {
    erro.write(`${e.message}\nUse --ajuda para ver as opções.\n`);
    return 2;
  }
  try {
    const arquivoBase = path.resolve(opcoes.base);
    const pastaExecucao = path.dirname(path.dirname(arquivoBase));
    const config = JSON.parse(fs.readFileSync(path.join(pastaExecucao, 'config.json'), 'utf8'));
    const gravado = JSON.parse(fs.readFileSync(arquivoBase, 'utf8'));
    let arquivosDaTarefa;
    // Com base da Responses o semear recusa o lastro como erro de uso: a pasta da tarefa nem é lida.
    if (opcoes.lastro && !Array.isArray(gravado.corpoPedido?.input)) {
      arquivosDaTarefa = {};
      const pastaEtapas = path.join(pastaExecucao, 'tarefa', 'etapas');
      for (const nome of fs.readdirSync(pastaEtapas)) {
        if (nome.endsWith('.txt')) arquivosDaTarefa[`etapas/${nome}`] = fs.readFileSync(path.join(pastaEtapas, nome), 'utf8');
      }
    }
    const r = semear({
      corpo: gravado.corpoPedido, tarefa: config.tarefa, semente: config.semente, passos: config.passos, arquivosDaTarefa,
      ciclos: opcoes.ciclos, modo: opcoes.modo, lastro: opcoes.lastro, semRaciocinio: opcoes.semRaciocinio, caminho: gravado.caminho,
      ...(opcoes.empurrao !== undefined ? { empurrao: opcoes.empurrao } : {}),
      ...(opcoes.empurraoUltimo !== undefined ? { empurraoUltimo: opcoes.empurraoUltimo } : {}),
      ...(opcoes.sistemaAcrescentar !== undefined ? { sistemaAcrescentar: opcoes.sistemaAcrescentar } : {}),
      ...(opcoes.anuncios !== undefined ? { anuncios: JSON.parse(fs.readFileSync(opcoes.anuncios, 'utf8')) } : {}),
    });
    // A base fica só com o nome da pasta da execução e o do arquivo, sem o caminho até eles.
    const semeado = { base: { execucao: path.basename(pastaExecucao), trafego: path.basename(arquivoBase) }, ...r.semeado };
    fs.mkdirSync(path.dirname(path.resolve(opcoes.saida)), { recursive: true });
    fs.writeFileSync(opcoes.saida, JSON.stringify({ caminho: gravado.caminho, metodo: gravado.metodo, corpoPedido: r.corpo, semeado }) + '\n');
    saida.write(JSON.stringify({ saida: opcoes.saida, ...semeado, plantados: semeado.plantados.map((p) => p.passo) }) + '\n');
    return 0;
  } catch (e) {
    erro.write(`Erro: ${e.message}\n`);
    return e instanceof RangeError || e instanceof TypeError || e instanceof SyntaxError ? 2 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
