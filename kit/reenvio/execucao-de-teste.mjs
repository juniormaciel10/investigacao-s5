// Apoio dos testes: monta numa pasta uma execução pequena da cadeia, com a tarefa gerada de verdade e
// a conversa escrita no formato que a bancada grava com o Pi, na Chat Completions ou na Responses.
import fs from 'node:fs';
import path from 'node:path';
import { gerarT1 } from '../tarefas/t1.mjs';

const FERRAMENTAS = [
  { type: 'function', function: { name: 'read', description: 'Read file contents', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } } },
  { type: 'function', function: { name: 'write', description: 'Create or overwrite files', parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } } },
];

const FERRAMENTAS_DA_RESPONSES = FERRAMENTAS.map((f) => ({ type: 'function', name: f.function.name, description: f.function.description, parameters: f.function.parameters }));

/**
 * Conversa de uma cadeia até a leitura do arquivo do passo `lidos`, com os passos anteriores gravados.
 * pasta é o caminho da tarefa como aparece nas chamadas; arquivos traz o texto de INICIO.txt e de
 * cada etapas/<nome>.txt; etapas é a lista dos nomes na ordem; respostas, o conteúdo de cada saída.
 * Índices: 0 sistema, 1 usuário, 2 e 3 a leitura do INICIO; o passo k ocupa de 4k a 4k + 3
 * (leitura, resultado, gravação, resultado).
 */
export function montarMensagens({ pasta, prompt, arquivos, etapas, respostas, lidos }) {
  const mensagens = [
    { role: 'system', content: `Você é um agente de código. Pasta de trabalho: ${pasta}` },
    { role: 'user', content: [{ type: 'text', text: prompt }] },
  ];
  let numero = 0;
  const chamar = (nome, argumentos, resultado) => {
    numero += 1;
    const id = `call_teste${String(numero).padStart(4, '0')}`;
    mensagens.push({ role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name: nome, arguments: JSON.stringify(argumentos) } }] });
    mensagens.push({ role: 'tool', content: resultado, tool_call_id: id });
  };
  chamar('read', { path: `${pasta}/INICIO.txt` }, arquivos['INICIO.txt']);
  for (let k = 1; k <= lidos; k++) {
    const nome = etapas[k - 1];
    chamar('read', { path: `${pasta}/etapas/${nome}.txt` }, arquivos[`etapas/${nome}.txt`]);
    if (k === lidos) break;
    const saida = `saida/passo-${String(k).padStart(2, '0')}.txt`;
    chamar('write', { path: `${pasta}/${saida}`, content: respostas[saida] }, `Successfully wrote to ${pasta}/${saida}`);
  }
  return mensagens;
}

/**
 * A mesma conversa de montarMensagens, como o "input" de um pedido do Pi na Responses. Cada resposta
 * do assistente são dois itens: um de raciocínio de mentira (id rs_teste<número>, conteúdo cifrado e
 * resumo de teste) e a chamada, sem id de item; o resultado vem logo depois.
 * Índices: 0 sistema, 1 usuário, 2 a 4 a leitura do INICIO; o passo k ocupa de 6k - 1 a 6k + 4
 * (raciocínio, leitura, resultado, raciocínio, gravação, resultado).
 */
export function montarInput({ pasta, prompt, arquivos, etapas, respostas, lidos }) {
  const input = [
    { role: 'system', content: `Você é um agente de código. Pasta de trabalho: ${pasta}` },
    { role: 'user', content: [{ type: 'input_text', text: prompt }] },
  ];
  let numero = 0;
  const chamar = (nome, argumentos, resultado) => {
    numero += 1;
    const marca = String(numero).padStart(4, '0');
    input.push({
      id: `rs_teste${marca}`, type: 'reasoning', content: [], encrypted_content: `conteudo-cifrado-de-teste-${marca}`,
      summary: [{ type: 'summary_text', text: `Resumo de teste do raciocínio ${numero}.` }],
    });
    input.push({ type: 'function_call', call_id: `call_teste${marca}`, name: nome, status: 'completed', arguments: JSON.stringify(argumentos) });
    input.push({ type: 'function_call_output', call_id: `call_teste${marca}`, output: resultado });
  };
  chamar('read', { path: `${pasta}/INICIO.txt` }, arquivos['INICIO.txt']);
  for (let k = 1; k <= lidos; k++) {
    const nome = etapas[k - 1];
    chamar('read', { path: `${pasta}/etapas/${nome}.txt` }, arquivos[`etapas/${nome}.txt`]);
    if (k === lidos) break;
    const saida = `saida/passo-${String(k).padStart(2, '0')}.txt`;
    chamar('write', { path: `${pasta}/${saida}`, content: respostas[saida] }, `Successfully wrote to ${pasta}/${saida}`);
  }
  return input;
}

/**
 * Cria em raiz/<nome> uma execução: config.json, tarefa/ (gerada pela semente) e trafego/0012.json com
 * um pedido cuja conversa leu até o passo `lidos`. api: "chat" (padrão) grava um pedido da Chat
 * Completions em /chat/completions; "responses" grava um pedido da Responses em /v1/responses.
 * Devolve { pastaExecucao, pastaTarefa, arquivoTrafego, config, corpo, arquivos, gabarito }.
 */
export function montarExecucao(raiz, { nome = 'execucao-s7', tarefa = 't1', semente = 7, passos = 6, lidos = 6, opcoesDaTarefa = {}, api = 'chat' } = {}) {
  if (api !== 'chat' && api !== 'responses') throw new RangeError('montarExecucao pede api "chat" ou "responses".');
  const pastaExecucao = path.join(raiz, nome);
  const pastaTarefa = path.join(pastaExecucao, 'tarefa');
  fs.mkdirSync(path.join(pastaExecucao, 'trafego'), { recursive: true });
  const { prompt, gabarito } = gerarT1({ pasta: pastaTarefa, semente, passos, narrada: tarefa === 't8', ...opcoesDaTarefa });
  const arquivos = { 'INICIO.txt': fs.readFileSync(path.join(pastaTarefa, 'INICIO.txt'), 'utf8') };
  for (const etapa of gabarito.etapas) arquivos[`etapas/${etapa}.txt`] = fs.readFileSync(path.join(pastaTarefa, 'etapas', `${etapa}.txt`), 'utf8');
  const config = { tarefa, camada: 'pi', api, passos, modelo: 'S5', semente, id: nome };
  fs.writeFileSync(path.join(pastaExecucao, 'config.json'), JSON.stringify(config, null, 2) + '\n');
  const conversa = { pasta: pastaTarefa.split(path.sep).join('/'), prompt, arquivos, etapas: gabarito.etapas, respostas: gabarito.arquivos, lidos };
  const corpo = api === 'responses' ? {
    model: 'S5',
    input: montarInput(conversa),
    stream: true,
    store: false,
    max_output_tokens: 16384,
    tools: FERRAMENTAS_DA_RESPONSES,
    reasoning: { effort: 'high', summary: 'auto' },
    include: ['reasoning.encrypted_content'],
  } : {
    model: 'S5',
    messages: montarMensagens(conversa),
    stream: true,
    stream_options: { include_usage: true },
    max_completion_tokens: 16384,
    tools: FERRAMENTAS,
    reasoning_effort: 'high',
  };
  const arquivoTrafego = path.join(pastaExecucao, 'trafego', '0012.json');
  fs.writeFileSync(arquivoTrafego, JSON.stringify({ n: 12, metodo: 'POST', caminho: api === 'responses' ? '/v1/responses' : '/chat/completions', corpoPedido: corpo, status: 200 }));
  return { pastaExecucao, pastaTarefa, arquivoTrafego, config, corpo, arquivos, gabarito };
}
