import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  analisarResposta, lerRespostas, tabelar, comparar, compararBracos, resumir, paraTexto, linhaDaResposta, faixaDeRaciocinio, temposDaResposta,
  executarLinhaDeComando, GRUPOS, CORTE_PADRAO_MS,
} from './espera.mjs';
import { ErroDeLeitura } from './exposicao.mjs';
import { fisherExato, wilson } from './estatistica.mjs';
import { iniciarGravador } from '../gravador/gravador.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { rodarExecucao } from '../bancada/rodar.mjs';
import { reenviar } from '../reenvio/reenviar.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-espera';

const linha = (d) => `data: ${JSON.stringify(d)}\n\n`;
const PING = ': ping - 2025-01-01 12:00:00+00:00\n\n';

/**
 * Uma resposta da Responses no formato do gravador. O fluxo abre em 300 ms com response.created e
 * response.in_progress; o primeiro item chega esperaMs depois, com os pings no meio do intervalo; o resto
 * vem de 5 em 5 ms. resumo é a lista de textos do resumo do item de raciocínio (null: sem item de raciocínio).
 * summary é o valor de reasoning.summary no pedido (undefined: o campo não vai).
 */
function gravadoDaResponses({
  n = 1, inicio = '2025-01-01T12:00:00.000Z', modelo = 'S5', summary, esperaMs = 10, pings = 0, resumo = [], raciocinio = 120,
  chamadas = 1, texto = false, status = 200, completo = true,
} = {}) {
  const pedacos = [];
  let t = 300;
  const mandar = (d) => pedacos.push({ tMs: t, texto: typeof d === 'string' ? d : linha(d) });
  mandar({ type: 'response.created', response: { id: 'resp_teste', status: 'in_progress' } });
  t += 10;
  mandar({ type: 'response.in_progress', response: { id: 'resp_teste', status: 'in_progress' } });
  const comeco = t;
  for (let i = 1; i <= pings; i++) {
    t = comeco + Math.round((esperaMs * i) / (pings + 1));
    mandar(PING);
  }
  t = comeco + esperaMs;
  const item = (d) => {
    mandar({ type: 'response.output_item.added', item: { ...d, status: 'in_progress' } });
    t += 5;
    mandar({ type: 'response.output_item.done', item: { ...d, status: 'completed' } });
    t += 5;
  };
  if (resumo !== null) item({ id: 'rs_teste', type: 'reasoning', encrypted_content: 'conteudo-cifrado-de-teste', summary: resumo.map((text) => ({ type: 'summary_text', text })) });
  if (texto) item({ id: 'msg_teste', type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Vou seguir.' }] });
  for (let i = 0; i < chamadas; i++) item({ id: `fc_teste_${i}`, type: 'function_call', call_id: `call_teste_${i}`, name: 'read', arguments: '{"path":"INICIO.txt"}' });
  if (completo) mandar({ type: 'response.completed', response: { id: 'resp_teste', status: 'completed', usage: { input_tokens: 900, output_tokens: raciocinio + 40, output_tokens_details: { reasoning_tokens: raciocinio } } } });
  return {
    n, inicio, metodo: 'POST', caminho: '/v1/responses',
    cabecalhosPedido: { 'content-type': 'application/json', authorization: '<mascarado>' },
    corpoPedido: {
      model: modelo, stream: true, input: [{ role: 'user', content: [{ type: 'input_text', text: 'Abra o arquivo INICIO.txt.' }] }],
      reasoning: summary === undefined ? { effort: 'high' } : { effort: 'high', summary },
    },
    status, cabecalhosResposta: { 'content-type': 'text/event-stream' }, pedacos, fimMs: t + 1, erro: completo ? null : 'queda-do-destino: fim antes da hora',
  };
}

/** Uma resposta da Chat Completions no formato do gravador: o intervalo de esperaMs cai entre o primeiro pedaço e o segundo. */
function gravadoDaChat({ n = 1, esperaMs = 10, pings = 0, chamadas = 1, texto = true, raciocinio = 64, fim = true } = {}) {
  const pedacos = [];
  let t = 200;
  const mandar = (d) => pedacos.push({ tMs: t, texto: typeof d === 'string' ? d : linha(d) });
  mandar({ id: 'chatcmpl-teste', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant' } }] });
  const comeco = t;
  for (let i = 1; i <= pings; i++) {
    t = comeco + Math.round((esperaMs * i) / (pings + 1));
    mandar(PING);
  }
  t = comeco + esperaMs;
  if (texto) mandar({ choices: [{ index: 0, delta: { content: 'Vou ler o arquivo.' } }] });
  for (let i = 0; i < chamadas; i++) {
    t += 5;
    mandar({ choices: [{ index: 0, delta: { tool_calls: [{ index: i, id: `call_teste_${i}`, type: 'function', function: { name: 'read', arguments: '' } }] } }] });
    t += 5;
    mandar({ choices: [{ index: 0, delta: { tool_calls: [{ index: i, function: { arguments: '{"path":"INICIO.txt"}' } }] } }] });
  }
  t += 5;
  mandar({ choices: [{ index: 0, delta: {}, finish_reason: chamadas > 0 ? 'tool_calls' : 'stop' }] });
  t += 5;
  mandar({ choices: [], usage: { prompt_tokens: 800, completion_tokens: raciocinio + 30, completion_tokens_details: { reasoning_tokens: raciocinio } } });
  if (fim) mandar('data: [DONE]\n\n');
  return {
    n, inicio: '2025-01-01T12:00:00.000Z', metodo: 'POST', caminho: '/chat/completions',
    corpoPedido: { model: 'S5', stream: true, messages: [{ role: 'user', content: 'Abra o arquivo INICIO.txt.' }], reasoning_effort: 'high' },
    status: 200, cabecalhosResposta: { 'content-type': 'text/event-stream' }, pedacos, fimMs: t + 1, erro: null,
  };
}

function pastaDeTeste(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-espera-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  return raiz;
}

function gravarTrafego(pasta, gravados) {
  fs.mkdirSync(path.join(pasta, 'trafego'), { recursive: true });
  for (const g of gravados) fs.writeFileSync(path.join(pasta, 'trafego', `${String(g.n).padStart(4, '0')}.json`), JSON.stringify(g));
}

/**
 * Uma rodada de reenvio montada à mão, com os pontos p05-auto, p05-sem, p09-auto e p09-sem e dois modelos.
 * Esperaram: 6 de 8 no braço auto (S5: 5 de 6; S5-nano: 1 de 2) e 0 de 8 no braço sem. Ficam fora da
 * conta uma resposta com status 500 e uma com o fluxo cortado, as duas no ponto p09-sem.
 */
function montarRodada(raiz, nome = 'rodada-de-teste') {
  const pasta = path.join(raiz, nome);
  fs.mkdirSync(pasta, { recursive: true });
  const pontos = ['p05-auto', 'p05-sem', 'p09-auto', 'p09-sem'];
  fs.writeFileSync(path.join(pasta, 'config.json'), JSON.stringify({ id: nome, n: 6, gravar: true, pontos: pontos.map((p) => ({ nome: p, trafego: 'caso.json' })) }));
  const demora = { esperaMs: 30000, pings: 2, resumo: [] };
  const semDemora = { esperaMs: 40, resumo: ['Primeira parte do resumo.', 'Segunda.'] };
  const auto = { summary: 'auto' };
  gravarTrafego(path.join(pasta, 'p05-auto'), [
    gravadoDaResponses({ n: 1, ...auto, ...demora, raciocinio: 1500, chamadas: 1 }),
    gravadoDaResponses({ n: 2, ...auto, ...demora, raciocinio: 5000, chamadas: 3, texto: true }),
    gravadoDaResponses({ n: 3, ...auto, ...demora, raciocinio: 300, chamadas: 0, texto: true, inicio: '2025-01-01T12:14:59.000Z' }),
    gravadoDaResponses({ n: 4, ...auto, ...semDemora, raciocinio: 80 }),
    gravadoDaResponses({ n: 5, ...auto, ...demora, raciocinio: 15, modelo: 'S5-nano' }),
    gravadoDaResponses({ n: 6, ...auto, ...semDemora, raciocinio: 0, resumo: null, modelo: 'S5-nano' }),
  ]);
  gravarTrafego(path.join(pasta, 'p05-sem'), [
    ...[1, 2, 3, 4].map((n) => gravadoDaResponses({ n, esperaMs: 40, raciocinio: 300 })),
    ...[5, 6].map((n) => gravadoDaResponses({ n, esperaMs: 40, raciocinio: 15, modelo: 'S5-nano' })),
  ]);
  gravarTrafego(path.join(pasta, 'p09-auto'), [
    gravadoDaResponses({ n: 1, ...auto, ...demora, raciocinio: 1500, inicio: '2025-01-01T12:20:00.000Z' }),
    gravadoDaResponses({ n: 2, ...auto, ...demora, raciocinio: 1500, inicio: '2025-01-01T12:20:00.000Z' }),
  ]);
  gravarTrafego(path.join(pasta, 'p09-sem'), [
    gravadoDaResponses({ n: 1, esperaMs: 40, raciocinio: 300, inicio: '2025-01-01T12:20:00.000Z' }),
    gravadoDaResponses({ n: 2, esperaMs: 40, raciocinio: 300, inicio: '2025-01-01T12:20:00.000Z' }),
    gravadoDaResponses({ n: 3, ...demora, status: 500 }),
    gravadoDaResponses({ n: 4, ...demora, completo: false }),
    // Sem fluxo gravado e sem corpo em JSON: ficam de fora da leitura.
    { ...gravadoDaResponses({ n: 5 }), pedacos: [] },
    { ...gravadoDaResponses({ n: 6 }), corpoPedido: 'texto solto' },
    { n: 7, metodo: 'GET', caminho: '/v1/models', corpoPedido: null, status: 200, pedacos: [{ tMs: 3, texto: '{"data":[]}' }] },
  ]);
  return pasta;
}

function fluxoDeTexto() {
  const partes = [];
  return { write: (texto) => partes.push(String(texto)), texto: () => partes.join('') };
}

function linhaDeComando(argumentos) {
  const saida = fluxoDeTexto();
  const erro = fluxoDeTexto();
  const codigo = executarLinhaDeComando(argumentos, { saida, erro });
  return { codigo, saida: saida.texto(), erro: erro.texto() };
}

function conferirSemIdentificador(texto) {
  // Os identificadores do servidor falso terminam em _falso_ e um número; os das respostas montadas aqui, em _teste.
  assert.doesNotMatch(texto, /(?:call|resp|fc|msg|rs|req)_(?:falso|teste)|chatcmpl|chave-de-teste|conteudo-cifrado/);
  for (const caminho of [os.tmpdir(), os.tmpdir().split(path.sep).join('/')]) assert.ok(!texto.toLowerCase().includes(caminho.toLowerCase()), 'a saída não pode trazer caminho da máquina');
}

test('analisarResposta: 30 segundos entre dois eventos úteis, com pings no meio, contam como espera', () => {
  const a = analisarResposta(gravadoDaResponses({ n: 7, summary: 'auto', esperaMs: 30000, pings: 2, resumo: [], raciocinio: 1500, chamadas: 2 }));
  assert.deepEqual(a, {
    n: 7, inicio: '2025-01-01T12:00:00.000Z', status: 200, fimMs: 30341,
    primeiroEventoMs: 300, ultimoEventoMs: 30340,
    maiorIntervaloMs: 30000, antes: 'response.in_progress', depois: 'response.output_item.added(reasoning)', pings: 2, pingsAntesDoPrimeiroEvento: 0, esperou: true,
    completou: true,
    tokensDeRaciocinio: 1500, tokensDeSaida: 1540, chamadas: 2, texto: false, itensDeRaciocinio: 1, partesDoResumo: 0, caracteresDoResumo: 0,
    pediuResumo: 'auto',
  });
  assert.equal(CORTE_PADRAO_MS, 25000);
  // O corte entra na conta: igual ao intervalo conta, um milissegundo acima não.
  assert.equal(analisarResposta(gravadoDaResponses({ esperaMs: 25000 })).esperou, true);
  assert.equal(analisarResposta(gravadoDaResponses({ esperaMs: 24999 })).esperou, false);
  assert.equal(analisarResposta(gravadoDaResponses({ esperaMs: 30000 }), { corteMs: 30000 }).esperou, true);
  assert.equal(analisarResposta(gravadoDaResponses({ esperaMs: 30000 }), { corteMs: 30001 }).esperou, false);
  for (const ruim of [0, -1, NaN, '25000', null]) assert.throws(() => analisarResposta(gravadoDaResponses(), { corteMs: ruim }), RangeError);
});

test('analisarResposta: do evento ao ping e do ping ao evento seguinte é um intervalo só; ping não vira evento', () => {
  // Um ping bem no meio: se ele contasse como evento, o maior intervalo seria de 15 segundos.
  const umPing = analisarResposta(gravadoDaResponses({ esperaMs: 30000, pings: 1 }), { corteMs: 20000 });
  assert.equal(umPing.maiorIntervaloMs, 30000);
  assert.equal(umPing.pings, 1);
  assert.equal(umPing.esperou, true);
  assert.equal(umPing.antes, 'response.in_progress');
  assert.equal(umPing.depois, 'response.output_item.added(reasoning)');
  // Com ou sem pings o intervalo é o mesmo.
  for (const pings of [0, 5, 29]) {
    const a = analisarResposta(gravadoDaResponses({ esperaMs: 30000, pings }));
    assert.equal(a.maiorIntervaloMs, 30000);
    assert.equal(a.pings, pings);
  }
  // Só pings depois de um evento: não há segundo evento, então não há intervalo. O [DONE] também não é evento.
  const soPings = {
    corpoPedido: { model: 'S5' }, status: 200,
    pedacos: [{ tMs: 100, texto: linha({ choices: [{ delta: { role: 'assistant' } }] }) }, { tMs: 30100, texto: ': ping\n\n' }, { tMs: 60100, texto: ':ping\n\n' }, { tMs: 90100, texto: 'data: [DONE]\n\n' }],
  };
  const b = analisarResposta(soPings);
  assert.equal(b.maiorIntervaloMs, 0);
  assert.equal(b.antes, null);
  assert.equal(b.depois, null);
  assert.equal(b.pings, 2);
  assert.equal(b.esperou, false);
  assert.equal(b.completou, true);
  assert.equal(b.primeiroEventoMs, 100);
  // Nenhum evento.
  const vazio = analisarResposta({ pedacos: [{ tMs: 5, texto: ': ping\n\n' }] });
  assert.deepEqual([vazio.primeiroEventoMs, vazio.maiorIntervaloMs, vazio.pings, vazio.completou, vazio.pediuResumo, vazio.n], [null, 0, 1, false, null, null]);
  assert.equal(analisarResposta({}).maiorIntervaloMs, 0);
});

test('analisarResposta: fluxo sem intervalo, e o maior intervalo fora do começo', () => {
  const a = analisarResposta(gravadoDaResponses({ esperaMs: 10 }));
  assert.equal(a.maiorIntervaloMs, 10);
  assert.equal(a.esperou, false);
  assert.equal(a.pings, 0);
  // O intervalo pode cair em qualquer par de eventos: aqui, entre a chamada fechada e o fim.
  const g = gravadoDaResponses({ esperaMs: 10, chamadas: 1, resumo: null });
  g.pedacos.at(-1).tMs += 40000;
  const b = analisarResposta(g);
  assert.equal(b.maiorIntervaloMs, 40005);
  assert.equal(b.antes, 'response.output_item.done(function_call)');
  assert.equal(b.depois, 'response.completed');
  assert.equal(b.esperou, true);
});

test('analisarResposta: resposta com resumo e sem resumo, e o reasoning.summary do pedido', () => {
  const com = analisarResposta(gravadoDaResponses({ summary: 'concise', resumo: ['Primeira parte do resumo.', 'Segunda.'], raciocinio: 80, texto: true, chamadas: 0 }));
  assert.deepEqual(
    [com.itensDeRaciocinio, com.partesDoResumo, com.caracteresDoResumo, com.pediuResumo, com.tokensDeRaciocinio, com.tokensDeSaida, com.chamadas, com.texto],
    [1, 2, 33, 'concise', 80, 120, 0, true],
  );
  const sem = analisarResposta(gravadoDaResponses({ resumo: [] }));
  assert.deepEqual([sem.itensDeRaciocinio, sem.partesDoResumo, sem.caracteresDoResumo, sem.pediuResumo], [1, 0, 0, null]);
  const semItem = analisarResposta(gravadoDaResponses({ summary: 'auto', resumo: null, raciocinio: 0 }));
  assert.deepEqual([semItem.itensDeRaciocinio, semItem.partesDoResumo, semItem.pediuResumo, semItem.tokensDeRaciocinio], [0, 0, 'auto', 0]);
  // Fluxo que não chega ao fim: sem uso e sem completar.
  const cortada = analisarResposta(gravadoDaResponses({ completo: false }));
  assert.deepEqual([cortada.completou, cortada.tokensDeRaciocinio, cortada.tokensDeSaida], [false, null, null]);
  // Pedido sem o objeto reasoning.
  assert.equal(analisarResposta({ corpoPedido: { model: 'S5' }, pedacos: [] }).pediuResumo, null);
});

test('analisarResposta: Chat Completions', () => {
  const a = analisarResposta(gravadoDaChat({ n: 3, esperaMs: 31000, pings: 3, chamadas: 2, texto: true, raciocinio: 64 }));
  assert.deepEqual(a, {
    n: 3, inicio: '2025-01-01T12:00:00.000Z', status: 200, fimMs: 31231,
    primeiroEventoMs: 200, ultimoEventoMs: 31230,
    maiorIntervaloMs: 31000, antes: 'chat.chunk', depois: 'chat.chunk', pings: 3, pingsAntesDoPrimeiroEvento: 0, esperou: true,
    completou: true,
    tokensDeRaciocinio: 64, tokensDeSaida: 94, chamadas: 2, texto: true, itensDeRaciocinio: 0, partesDoResumo: 0, caracteresDoResumo: 0,
    pediuResumo: null,
  });
  const curta = analisarResposta(gravadoDaChat({ esperaMs: 10, chamadas: 0, texto: true }));
  assert.deepEqual([curta.esperou, curta.chamadas, curta.texto, curta.completou], [false, 0, true, true]);
  assert.equal(analisarResposta(gravadoDaChat({ fim: false })).completou, false);
});

test('analisarResposta: linha cortada entre dois pedaços vale no instante em que termina de chegar', () => {
  const evento = linha({ type: 'response.output_item.added', item: { type: 'reasoning' } });
  const g = {
    corpoPedido: { model: 'S5' }, status: 200,
    pedacos: [
      { tMs: 100, texto: linha({ type: 'response.in_progress' }).replace(/\n/g, '\r\n') },
      { tMs: 15000, texto: ': ping\n\n' + evento.slice(0, 20) },
      { tMs: 30100, texto: evento.slice(20) },
      { tMs: 30105, texto: 'data: isto não é json\n\nevent: outro\n\n' + linha({ type: 'response.completed', response: {} }).trimEnd() },
    ],
  };
  const a = analisarResposta(g);
  assert.equal(a.maiorIntervaloMs, 30000);
  assert.equal(a.antes, 'response.in_progress');
  assert.equal(a.depois, 'response.output_item.added(reasoning)');
  assert.equal(a.pings, 1);
  // A última linha vale mesmo sem a quebra de linha no fim.
  assert.equal(a.completou, true);
});

test('faixaDeRaciocinio: as seis faixas e o que não é número', () => {
  const casos = [[0, '0'], [1, '1 a 20'], [20, '1 a 20'], [21, '21 a 100'], [100, '21 a 100'], [101, '101 a 500'], [500, '101 a 500'], [501, '501 a 2000'], [2000, '501 a 2000'], [2001, 'acima de 2000'], [null, 'sem dado'], [undefined, 'sem dado']];
  for (const [tokens, faixa] of casos) assert.equal(faixaDeRaciocinio(tokens), faixa, String(tokens));
});

test('rodada de reenvio: lerRespostas dá o ponto, o prefixo e o braço, e deixa de fora o que não é resposta em fluxo', (t) => {
  const pasta = montarRodada(pastaDeTeste(t));
  const respostas = lerRespostas(pasta);
  assert.equal(respostas.length, 18);
  assert.deepEqual(Object.keys(respostas[0]).slice(0, 6), ['rodada', 'ponto', 'prefixo', 'braco', 'api', 'modelo']);
  assert.deepEqual(
    { rodada: respostas[0].rodada, ponto: respostas[0].ponto, prefixo: respostas[0].prefixo, braco: respostas[0].braco, api: respostas[0].api, modelo: respostas[0].modelo, valida: respostas[0].valida },
    { rodada: 'rodada-de-teste', ponto: 'p05-auto', prefixo: 'p05', braco: 'auto', api: 'responses', modelo: 'S5', valida: true },
  );
  assert.deepEqual([...new Set(respostas.map((r) => r.ponto))], ['p05-auto', 'p05-sem', 'p09-auto', 'p09-sem']);
  assert.deepEqual(respostas.filter((r) => !r.valida).map((r) => [r.ponto, r.n, r.status, r.completou]), [['p09-sem', 3, 500, true], ['p09-sem', 4, 200, false]]);
  assert.equal(respostas.filter((r) => r.esperou).length, 8);
  assert.ok(respostas.every((r) => !('execucao' in r) && !('celula' in r)));
  // O corte vale na leitura.
  assert.equal(lerRespostas(pasta, { corteMs: 30 }).filter((r) => r.esperou).length, 18);
  assert.equal(lerRespostas(pasta, { corteMs: 30001 }).filter((r) => r.esperou).length, 0);

  // Ponto sem hífen não tem braço; ponto sem pasta de tráfego é pulado; rodada sem tráfego nenhum é erro.
  const raiz = pastaDeTeste(t);
  const outra = path.join(raiz, 'outra');
  fs.mkdirSync(outra);
  fs.writeFileSync(path.join(outra, 'config.json'), JSON.stringify({ id: 'nome-da-rodada', pontos: [{ nome: 'limpo' }, { nome: 'ausente' }, { nome: '-x' }, { nome: 'a-b-c' }] }));
  assert.throws(() => lerRespostas(outra), /rodada de reenvio sem tráfego gravado/);
  gravarTrafego(path.join(outra, 'limpo'), [gravadoDaChat({ n: 1 })]);
  gravarTrafego(path.join(outra, '-x'), [gravadoDaChat({ n: 1 })]);
  gravarTrafego(path.join(outra, 'a-b-c'), [gravadoDaChat({ n: 1 })]);
  const lidas = lerRespostas(outra);
  assert.deepEqual(lidas.map((r) => [r.rodada, r.ponto, r.prefixo, r.braco, r.api]), [
    ['nome-da-rodada', 'limpo', undefined, undefined, 'chat'],
    ['nome-da-rodada', '-x', undefined, undefined, 'chat'],
    ['nome-da-rodada', 'a-b-c', 'a', 'b-c', 'chat'],
  ]);
});

test('tabelar: os grupos prontos, com as contas da rodada montada à mão', (t) => {
  const respostas = lerRespostas(montarRodada(pastaDeTeste(t)));
  const curto = (tabela) => tabela.map((g) => [g.grupo, g.k, g.n]);

  const porModelo = tabelar(respostas, { agrupar: 'api-e-modelo' });
  assert.deepEqual(curto(porModelo), [['responses S5', 5, 12], ['responses S5-nano', 1, 4]]);
  const w = wilson(5, 12);
  assert.deepEqual(porModelo[0], {
    grupo: 'responses S5', k: 5, n: 12, fracao: 5 / 12, inferior: w.inferior, superior: w.superior,
    medianaAtePrimeiroEventoMs: 300, medianaDoPrimeiroAoUltimoEventoMs: 70, medianaDuracaoMs: 371,
  });
  assert.ok(Math.abs(porModelo[0].inferior - 0.1933) < 1e-3 && Math.abs(porModelo[0].superior - 0.6805) < 1e-3);

  assert.deepEqual(curto(tabelar(respostas, { agrupar: 'resumo-pedido' })), [['sem o campo', 0, 8], ['summary=auto', 6, 8]]);
  // Só as respostas com item de raciocínio: a do S5-nano sem item fica de fora.
  assert.deepEqual(curto(tabelar(respostas, { agrupar: 'resumo-veio' })), [['resumo não veio', 6, 14], ['resumo veio', 0, 1]]);
  assert.deepEqual(curto(tabelar(respostas, { agrupar: 'raciocinio' })), [['0', 0, 1], ['1 a 20', 1, 3], ['21 a 100', 0, 1], ['101 a 500', 1, 7], ['501 a 2000', 3, 3], ['acima de 2000', 1, 1]]);
  assert.deepEqual(curto(tabelar(respostas, { agrupar: 'forma' })), [['sem chamada, com texto', 1, 1], ['1 chamada, sem texto', 4, 14], ['3 chamadas, com texto', 1, 1]]);
  assert.deepEqual(curto(tabelar(respostas, { agrupar: 'eventos' })), [['response.in_progress -> response.output_item.added(reasoning)', 6, 6]]);
  assert.deepEqual(curto(tabelar(respostas, { agrupar: 'minuto' })), [['2025-01-01 12:00', 3, 11], ['2025-01-01 12:10', 1, 1], ['2025-01-01 12:20', 2, 4]]);
  assert.deepEqual(curto(tabelar(respostas, { agrupar: 'braco' })), [['auto', 6, 8], ['sem', 0, 8]]);
  assert.deepEqual(curto(tabelar(respostas, { agrupar: 'modelo-e-braco' })), [['S5 auto', 5, 6], ['S5 sem', 0, 6], ['S5-nano auto', 1, 2], ['S5-nano sem', 0, 2]]);
  assert.deepEqual(curto(tabelar(respostas, { agrupar: 'prefixo-e-braco' })), [['p05 auto', 4, 6], ['p05 sem', 0, 6], ['p09 auto', 2, 2], ['p09 sem', 0, 2]]);
  assert.deepEqual(tabelar(respostas, { agrupar: 'celula' }), []);
  assert.deepEqual(Object.keys(GRUPOS), ['api-e-modelo', 'celula', 'resumo-pedido', 'resumo-veio', 'raciocinio', 'forma', 'eventos', 'minuto', 'braco', 'modelo-e-braco', 'prefixo-e-braco']);

  // Grupo por função: null deixa a resposta de fora. As inválidas nunca entram.
  assert.deepEqual(curto(tabelar(respostas, { agrupar: (r) => (r.modelo === 'S5' ? r.ponto : null) })), [['p05-auto', 3, 4], ['p05-sem', 0, 4], ['p09-auto', 2, 2], ['p09-sem', 0, 2]]);
  assert.deepEqual(tabelar([], { agrupar: 'braco' }), []);
  assert.deepEqual(tabelar([{ esperou: true, valida: false, braco: 'a' }], { agrupar: 'braco' }), []);
  assert.throws(() => tabelar(respostas, { agrupar: 'nada' }), /agrupar pede uma função ou um destes nomes/);
  assert.throws(() => tabelar(respostas), RangeError);
  assert.throws(() => tabelar('x', { agrupar: 'braco' }), RangeError);
});

test('comparar e compararBracos: Fisher exato bilateral entre dois grupos', (t) => {
  const respostas = lerRespostas(montarRodada(pastaDeTeste(t)));
  const c = comparar(respostas, { grupoA: { braco: 'auto' }, grupoB: { braco: 'sem' } });
  assert.deepEqual(c.a, { k: 6, n: 8, fracao: 0.75 });
  assert.deepEqual(c.b, { k: 0, n: 8, fracao: 0 });
  assert.equal(c.p, fisherExato(6, 2, 0, 8));
  // Feito à mão: duas tabelas extremas de 28 maneiras cada, em 8008.
  assert.ok(Math.abs(c.p - 56 / 8008) < 1e-9);

  // Grupos por função, e quaisquer dois grupos.
  const porFuncao = comparar(respostas, { grupoA: (r) => r.prefixo === 'p05' && r.braco === 'auto', grupoB: (r) => r.prefixo === 'p09' && r.braco === 'auto' });
  assert.deepEqual([porFuncao.a.k, porFuncao.a.n, porFuncao.b.k, porFuncao.b.n], [4, 6, 2, 2]);
  assert.equal(porFuncao.p, fisherExato(4, 2, 2, 0));
  // Grupo vazio: p sem dado.
  assert.deepEqual(comparar(respostas, { grupoA: { braco: 'auto' }, grupoB: { braco: 'nenhum' } }), { a: { k: 6, n: 8, fracao: 0.75 }, b: { k: 0, n: 0, fracao: null }, p: null });
  assert.throws(() => comparar(respostas, { grupoA: 'auto', grupoB: { braco: 'sem' } }), /grupoA pede/);
  assert.throws(() => comparar(respostas, { grupoA: { braco: 'auto' } }), /grupoB pede/);
  assert.throws(() => comparar(null, {}), RangeError);

  const linhas = compararBracos(respostas, 'auto', 'sem');
  assert.deepEqual(linhas.map((l) => [l.bracoA, l.bracoB, l.modelo, l.a.k, l.a.n, l.b.k, l.b.n]), [
    ['auto', 'sem', null, 6, 8, 0, 8],
    ['auto', 'sem', 'S5', 5, 6, 0, 6],
    ['auto', 'sem', 'S5-nano', 1, 2, 0, 2],
  ]);
  assert.ok(Math.abs(linhas[1].p - 12 / 792) < 1e-9);
  assert.equal(linhas[2].p, 1);
  // Com um modelo só não há linha por modelo.
  assert.equal(compararBracos(respostas.filter((r) => r.modelo === 'S5'), 'auto', 'sem').length, 1);
});

test('linha de comando: tabelas de texto da rodada, com --comparar', (t) => {
  const pasta = montarRodada(pastaDeTeste(t));
  const r = linhaDeComando([pasta, '--comparar', 'auto,sem']);
  assert.equal(r.codigo, 0);
  assert.equal(r.erro, '');
  assert.equal(r.saida, paraTexto(resumir(lerRespostas(pasta), { pares: [['auto', 'sem']] })));
  const linhas = r.saida.split('\n');
  assert.equal(linhas[0], 'respostas 16; fora da conta (status diferente de 200 ou fluxo sem fim) 2; corte 25000 ms');
  assert.deepEqual(linhas.slice(1, 6), [
    '',
    'Por api e modelo',
    '  grupo              esperaram  respostas  fração  intervalo de 95%',
    '  responses S5               5         12   41,7%     19,3% a 68,0%',
    '  responses S5-nano          1          4   25,0%      4,6% a 69,9%',
  ]);
  for (const titulo of ['Por reasoning.summary no pedido', 'Por resumo do raciocínio (só respostas com item de raciocínio)', 'Por tokens de raciocínio', 'Por forma da resposta', 'Entre que eventos a espera caiu (só as que esperaram)', 'Por dezena de minuto do começo do pedido (UTC)', 'Por braço', 'Por modelo e braço', 'Por prefixo e braço']) {
    assert.ok(linhas.includes(titulo), titulo);
  }
  assert.ok(!linhas.includes('Por célula'));
  assert.match(r.saida, /^ {2}auto +6 +8 +75,0% +40,9% a 92,9%$/m);
  assert.match(r.saida, /^ {2}sem +0 +8 +0,0% +0,0% a 32,4%$/m);
  assert.deepEqual(linhas.slice(-5), [
    'Comparação entre braços (Fisher exato, bilateral)',
    '  todos os modelos: auto 6 de 8 (75,0%), sem 0 de 8 (0,0%). p = 0,0070',
    '  S5: auto 5 de 6 (83,3%), sem 0 de 6 (0,0%). p = 0,0152',
    '  S5-nano: auto 1 de 2 (50,0%), sem 0 de 2 (0,0%). p = 1,0000',
    '',
  ]);
  conferirSemIdentificador(r.saida);

  // Outro corte muda a conta, e a opção pode repetir a comparação.
  const corte = linhaDeComando([pasta, '--corte', '30', '--comparar', 'auto,sem', '--comparar', 'sem,auto']);
  assert.equal(corte.codigo, 0);
  assert.match(corte.saida, /^respostas 16; .* corte 30 ms$/m);
  assert.match(corte.saida, /^ {2}todos os modelos: auto 8 de 8 \(100,0%\), sem 8 de 8 \(100,0%\)\. p = 1,0000$/m);
  assert.match(corte.saida, /^ {2}todos os modelos: sem 8 de 8 /m);
});

test('linha de comando: --linhas e --json', (t) => {
  const pasta = montarRodada(pastaDeTeste(t));
  const r = linhaDeComando([pasta, '--linhas']);
  assert.equal(r.codigo, 0);
  const linhas = r.saida.split('\n');
  assert.equal(linhas[2], 'Respostas');
  assert.equal(linhas[3], '  rodada-de-teste/p05-auto    1 ESPEROU maior= 30000ms pings=2 pings-antes=0 raciocinio=1500 saida=1540 itens=1 resumo=0/0 chamadas=1 texto=n entre response.in_progress e response.output_item.added(reasoning)');
  assert.equal(linhas[6], '  rodada-de-teste/p05-auto    4         maior=    40ms pings=0 pings-antes=0 raciocinio=80 saida=120 itens=1 resumo=2/33 chamadas=1 texto=n entre response.in_progress e response.output_item.added(reasoning)');
  assert.equal(linhas.filter((l) => l.startsWith('  rodada-de-teste/')).length, 18);
  assert.equal(linhas.filter((l) => / FORA /.test(l)).length, 2);
  assert.equal(linhas[3], linhaDaResposta(lerRespostas(pasta)[0]));
  // A coluna da origem fica alinhada quando os nomes têm tamanhos diferentes.
  assert.match(linhas[9], /^ {2}rodada-de-teste\/p05-sem {5}1 {9}maior= {4}40ms /);
  conferirSemIdentificador(r.saida);

  const j = linhaDeComando([pasta, '--json', '--comparar', 'auto,sem']);
  assert.equal(j.codigo, 0);
  const lido = JSON.parse(j.saida);
  assert.deepEqual(Object.keys(lido), ['corteMs', 'respostas', 'foraDaConta', 'apis', 'tabelas', 'comparacoes']);
  assert.deepEqual([lido.corteMs, lido.respostas, lido.foraDaConta, lido.apis], [25000, 16, 2, ['responses']]);
  assert.deepEqual(Object.keys(lido.tabelas), ['api-e-modelo', 'resumo-pedido', 'resumo-veio', 'raciocinio', 'forma', 'eventos', 'minuto', 'braco', 'modelo-e-braco', 'prefixo-e-braco']);
  assert.deepEqual(lido.tabelas.braco, tabelar(lerRespostas(pasta), { agrupar: 'braco' }));
  assert.deepEqual(lido.comparacoes, compararBracos(lerRespostas(pasta), 'auto', 'sem'));
  conferirSemIdentificador(j.saida);

  const comLinhas = JSON.parse(linhaDeComando([pasta, '--json', '--linhas']).saida);
  assert.deepEqual(comLinhas.linhas, lerRespostas(pasta));
  assert.deepEqual(comLinhas.comparacoes, []);
  conferirSemIdentificador(JSON.stringify(comLinhas));
});

test('linha de comando: --ajuda, erros de uso e pasta que não pode ser lida', (t) => {
  const raiz = pastaDeTeste(t);
  const pasta = montarRodada(raiz);
  for (const opcao of ['--ajuda', '-h']) {
    const r = linhaDeComando([opcao]);
    assert.equal(r.codigo, 0);
    assert.match(r.saida, /node analise\/espera\.mjs <pasta>/);
    assert.match(r.saida, /Código de saída/);
  }
  const casos = [
    [[], /Falta a pasta/],
    [['--linhas'], /Falta a pasta/],
    [[pasta, '--corte'], /Opção desconhecida ou sem valor: --corte/],
    [[pasta, '--corte', 'abc'], /--corte pede um número/],
    [[pasta, '--corte', '0'], /--corte pede um número/],
    [[pasta, '--corte', '-5'], /--corte pede um número/],
    [[pasta, '--comparar'], /Opção desconhecida ou sem valor: --comparar/],
    [[pasta, '--comparar', 'auto'], /dois nomes de braço diferentes/],
    [[pasta, '--comparar', 'auto,auto'], /dois nomes de braço diferentes/],
    [[pasta, '--comparar', 'auto,nenhum'], /não há braço chamado "nenhum" nas pastas\. Braços: auto, sem\./],
    [[pasta, '--api', 'outra'], /--api pede chat ou responses/],
    [[pasta, '--nada'], /Opção desconhecida ou sem valor: --nada/],
  ];
  for (const [argumentos, mensagem] of casos) {
    const r = linhaDeComando(argumentos);
    assert.equal(r.codigo, 2, argumentos.join(' '));
    assert.equal(r.saida, '');
    assert.match(r.erro, mensagem);
    assert.match(r.erro, /Use --ajuda/);
  }

  const nada = linhaDeComando([path.join(raiz, 'nao-existe')]);
  assert.equal(nada.codigo, 1);
  assert.equal(nada.saida, '');
  assert.match(nada.erro, /não existe ou não é uma pasta/);
  fs.mkdirSync(path.join(raiz, 'vazia'));
  const vazia = linhaDeComando([path.join(raiz, 'vazia')]);
  assert.equal(vazia.codigo, 1);
  assert.match(vazia.erro, /não é uma execução/);
  assert.throws(() => lerRespostas(path.join(raiz, 'vazia')), ErroDeLeitura);
  // Uma pasta boa e uma ruim: a boa sai, e o código é 1.
  const mista = linhaDeComando([pasta, path.join(raiz, 'vazia')]);
  assert.equal(mista.codigo, 1);
  assert.match(mista.saida, /^respostas 16; /);
  // Arquivo de tráfego estragado.
  fs.writeFileSync(path.join(pasta, 'p05-sem', 'trafego', '0002.json'), '{"n":2,');
  const estragada = linhaDeComando([pasta]);
  assert.equal(estragada.codigo, 1);
  assert.match(estragada.erro, /p05-sem\/trafego\/0002\.json não é JSON/);
});

// O formato lido é o que o gravador escreve: um destino local manda dois eventos, fica parado só com
// pings e manda o resto; o gravador do kit fica na frente dele.
test('resposta gravada de verdade pelo gravador: a parada com pings no meio é medida', async (t) => {
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const destino = http.createServer(async (pedido, resposta) => {
    for await (const _ of pedido) { /* o corpo do pedido não importa */ }
    resposta.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
    resposta.write(linha({ type: 'response.created', response: { status: 'in_progress' } }));
    resposta.write(linha({ type: 'response.in_progress', response: { status: 'in_progress' } }));
    for (let i = 0; i < 4; i++) {
      await esperar(60);
      resposta.write(': ping\n\n');
    }
    await esperar(60);
    const itemDeRaciocinio = { type: 'reasoning', summary: [{ type: 'summary_text', text: 'Resumo de teste.' }] };
    resposta.write(linha({ type: 'response.output_item.added', item: { type: 'reasoning', summary: [] } }));
    resposta.write(linha({ type: 'response.output_item.done', item: itemDeRaciocinio }));
    resposta.write(linha({ type: 'response.output_item.done', item: { type: 'function_call', name: 'read', arguments: '{"path":"INICIO.txt"}' } }));
    resposta.end(linha({ type: 'response.completed', response: { status: 'completed', usage: { output_tokens: 50, output_tokens_details: { reasoning_tokens: 30 } } } }));
  });
  await new Promise((r) => destino.listen(0, '127.0.0.1', r));
  const raiz = pastaDeTeste(t);
  const pasta = path.join(raiz, 'gravada');
  fs.mkdirSync(pasta);
  fs.writeFileSync(path.join(pasta, 'config.json'), JSON.stringify({ api: 'responses', modelo: 'S5', celula: 'a' }));
  const gravador = await iniciarGravador({ destino: `http://127.0.0.1:${destino.address().port}`, pasta: path.join(pasta, 'trafego') });
  t.after(async () => {
    await gravador.fechar();
    await new Promise((r) => destino.close(r));
  });
  const resposta = await fetch(`${gravador.url}/v1/responses`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer chave-de-teste-espera' },
    body: JSON.stringify({ model: 'S5', stream: true, input: [], reasoning: { effort: 'high', summary: 'auto' } }),
  });
  await resposta.text();

  const gravado = JSON.parse(fs.readFileSync(path.join(pasta, 'trafego', '0001.json'), 'utf8'));
  const a = analisarResposta(gravado, { corteMs: 200 });
  assert.ok(a.maiorIntervaloMs >= 250 && a.maiorIntervaloMs < 5000, `maior intervalo de ${a.maiorIntervaloMs} ms`);
  assert.equal(a.antes, 'response.in_progress');
  assert.equal(a.depois, 'response.output_item.added(reasoning)');
  assert.equal(a.pings, 4);
  assert.equal(a.esperou, true);
  assert.deepEqual(
    [a.n, a.status, a.completou, a.tokensDeRaciocinio, a.tokensDeSaida, a.chamadas, a.texto, a.itensDeRaciocinio, a.partesDoResumo, a.caracteresDoResumo, a.pediuResumo],
    [1, 200, true, 30, 50, 1, false, 1, 1, 16, 'auto'],
  );
  assert.ok(a.primeiroEventoMs >= 0 && a.fimMs >= a.primeiroEventoMs + a.maiorIntervaloMs);
  assert.ok(!Number.isNaN(Date.parse(a.inicio)));
  // Com o corte padrão, de 25 segundos, a mesma resposta não esperou.
  assert.equal(analisarResposta(gravado).esperou, false);

  // Pela pasta e pela linha de comando.
  const [lida] = lerRespostas(pasta, { corteMs: 200 });
  assert.deepEqual([lida.execucao, lida.celula, lida.api, lida.modelo, lida.valida, lida.esperou], ['gravada', 'a', 'responses', 'S5', true, true]);
  const r = linhaDeComando([pasta, '--corte', '200']);
  assert.equal(r.codigo, 0);
  assert.match(r.saida, /^ {2}responses S5 +1 +1 +100,0% /m);
  assert.match(r.saida, /^ {2}summary=auto +1 +1 /m);
  assert.match(r.saida, /^ {2}resumo veio +1 +1 /m);
  assert.match(r.saida, /^ {2}response\.in_progress -> response\.output_item\.added\(reasoning\) +1 +1 /m);
  assert.match(r.saida, /^ {2}a +1 +1 /m);
});

// Execuções de verdade da bancada (agente mínimo, gravador e servidor falso com atraso entre os pedaços
// do fluxo) e uma rodada de verdade do reenvio com gravação.
const raizDasGravadas = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-espera-gravadas-'));
const loteGravado = path.join(raizDasGravadas, 'lote-de-teste');
const rodadaGravada = path.join(raizDasGravadas, 'rodada-gravada');
const ATRASO_MS = 25;
const ROTEIRO = {
  modelo: 'fixo', raciocinio: 'cifrado', atrasoEntrePedacosMs: ATRASO_MS,
  respostas: [{ texto: '', chamadas: [{ nome: 'read', argumentos: { path: 'INICIO.txt' } }] }, { texto: 'Pronto.', chamadas: [] }],
};

before(async () => {
  const servidor = await iniciarServidorFalso({ roteiro: ROTEIRO });
  try {
    for (const [celula, api] of [['a', 'chat'], ['b', 'responses']]) {
      await rodarExecucao({
        id: `${celula}-s1`, celula, lote: 'lote-de-teste', tarefa: 't1', semente: 1, passos: 3, camada: 'agente-minimo', api, modelo: 'S5', esforco: 'low',
        baseUrl: servidor.url, saida: loteGravado, opcoesMotor: { esperaRepeticaoMs: 5 }, tetos: { empurroes: 0 },
      });
    }
    const corpo = { model: 'S5', stream: true, input: [{ role: 'user', content: [{ type: 'input_text', text: 'Abra o arquivo INICIO.txt.' }] }], tools: [{ type: 'function', name: 'read', parameters: { type: 'object', properties: { path: { type: 'string' } } } }] };
    const caso = path.join(raizDasGravadas, 'caso.json');
    fs.writeFileSync(caso, JSON.stringify({ n: 1, metodo: 'POST', caminho: '/v1/responses', corpoPedido: corpo, status: 200 }));
    await reenviar({
      id: 'rodada-gravada', saida: rodadaGravada, n: 2, pausaMs: 0, baseUrl: servidor.url, gravar: true,
      pontos: [
        { nome: 'p05-auto', trafego: caso, mudar: { reasoning: { effort: 'high', summary: 'auto' } } },
        { nome: 'p05-sem', trafego: caso, mudar: { reasoning: { effort: 'high' } } },
      ],
    });
  } finally {
    await servidor.fechar();
  }
});

after(() => fs.rmSync(raizDasGravadas, { recursive: true, force: true }));

test('as três formas de pasta, gravadas de verdade: execução, lote e rodada de reenvio', () => {
  // Execução: os dois pedidos da bancada, com a origem tirada do config.json.
  const execucao = lerRespostas(path.join(loteGravado, 'b-s1'), { corteMs: 10 });
  assert.equal(execucao.length, 2);
  for (const r of execucao) {
    assert.deepEqual([r.execucao, r.lote, r.celula, r.api, r.modelo, r.valida, r.status, r.completou], ['b-s1', 'lote-de-teste', 'b', 'responses', 'S5', true, 200, true]);
    assert.ok(!('ponto' in r) && !('braco' in r));
    // O servidor falso espera entre um pedaço e o seguinte: o maior intervalo é pelo menos quase isso.
    assert.ok(r.maiorIntervaloMs >= ATRASO_MS - 10 && r.maiorIntervaloMs < 5000, `maior intervalo de ${r.maiorIntervaloMs} ms`);
    assert.equal(r.esperou, true);
    assert.match(r.antes, /^response\./);
    assert.equal(r.itensDeRaciocinio, 1);
    assert.equal(r.partesDoResumo, 0);
    assert.equal(r.pediuResumo, null);
    assert.ok(r.tokensDeSaida > 0 && r.tokensDeRaciocinio > 0);
  }
  assert.deepEqual(execucao.map((r) => [r.n, r.chamadas, r.texto]), [[1, 1, false], [2, 0, true]]);

  // Lote: as duas execuções, em ordem de nome, Chat e Responses.
  const lote = lerRespostas(loteGravado, { corteMs: 10 });
  assert.deepEqual(lote.map((r) => [r.execucao, r.celula, r.api, r.n, r.chamadas, r.texto, r.esperou, r.valida]), [
    ['a-s1', 'a', 'chat', 1, 1, false, true, true],
    ['a-s1', 'a', 'chat', 2, 0, true, true, true],
    ['b-s1', 'b', 'responses', 1, 1, false, true, true],
    ['b-s1', 'b', 'responses', 2, 0, true, true, true],
  ]);
  assert.ok(lote.slice(0, 2).every((r) => r.antes === 'chat.chunk' && r.depois === 'chat.chunk' && r.itensDeRaciocinio === 0 && r.tokensDeRaciocinio > 0));
  assert.deepEqual(lote.slice(2), execucao);
  assert.deepEqual(tabelar(lote, { agrupar: 'celula' }).map((g) => [g.grupo, g.k, g.n]), [['a', 2, 2], ['b', 2, 2]]);
  // Com o corte padrão ninguém esperou.
  assert.equal(lerRespostas(loteGravado).filter((r) => r.esperou).length, 0);

  // Rodada de reenvio: dois reenvios por ponto, com o braço tirado do nome do ponto.
  const rodada = lerRespostas(rodadaGravada, { corteMs: 10 });
  assert.deepEqual(rodada.map((r) => [r.rodada, r.ponto, r.prefixo, r.braco, r.api, r.modelo, r.n, r.pediuResumo, r.valida, r.esperou]), [
    ['rodada-gravada', 'p05-auto', 'p05', 'auto', 'responses', 'S5', 1, 'auto', true, true],
    ['rodada-gravada', 'p05-auto', 'p05', 'auto', 'responses', 'S5', 2, 'auto', true, true],
    ['rodada-gravada', 'p05-sem', 'p05', 'sem', 'responses', 'S5', 1, null, true, true],
    ['rodada-gravada', 'p05-sem', 'p05', 'sem', 'responses', 'S5', 2, null, true, true],
  ]);
  assert.deepEqual(compararBracos(rodada, 'auto', 'sem'), [{ bracoA: 'auto', bracoB: 'sem', modelo: null, a: { k: 2, n: 2, fracao: 1 }, b: { k: 2, n: 2, fracao: 1 }, p: 1 }]);
});

test('linha de comando com as pastas gravadas de verdade: as três juntas, --api e a tabela por célula', () => {
  const r = linhaDeComando([loteGravado, rodadaGravada, '--corte', '10', '--comparar', 'auto,sem', '--linhas']);
  assert.equal(r.codigo, 0);
  assert.equal(r.erro, '');
  assert.match(r.saida, /^respostas 8; fora da conta \(status diferente de 200 ou fluxo sem fim\) 0; corte 10 ms$/m);
  assert.match(r.saida, /^As tabelas somam as respostas das duas APIs\. Para ver uma só, use --api\.$/m);
  assert.match(r.saida, /^ {2}chat S5 +2 +2 +100,0% /m);
  assert.match(r.saida, /^ {2}responses S5 +6 +6 +100,0% /m);
  assert.match(r.saida, /^Por célula$/m);
  assert.match(r.saida, /^ {2}summary=auto +2 +2 /m);
  assert.match(r.saida, /^ {2}todos os modelos: auto 2 de 2 \(100,0%\), sem 2 de 2 \(100,0%\)\. p = 1,0000$/m);
  assert.match(r.saida, /^ {2}a-s1 +1 ESPEROU maior= +\d+ms /m);
  assert.match(r.saida, /^ {2}rodada-gravada\/p05-sem +2 ESPEROU maior= +\d+ms /m);
  assert.doesNotMatch(r.saida, /Por modelo e braço/);
  conferirSemIdentificador(r.saida);

  const soChat = linhaDeComando([loteGravado, rodadaGravada, '--corte', '10', '--api', 'chat', '--json', '--linhas']);
  assert.equal(soChat.codigo, 0);
  const lido = JSON.parse(soChat.saida);
  assert.deepEqual([lido.respostas, lido.apis, lido.linhas.length], [2, ['chat'], 2]);
  assert.ok(!('braco' in lido.tabelas));
  conferirSemIdentificador(soChat.saida);
  // Com --api chat os braços somem, e pedir a comparação deles é erro de uso.
  assert.equal(linhaDeComando([loteGravado, rodadaGravada, '--api', 'chat', '--comparar', 'auto,sem']).codigo, 2);
  // Um lote não tem braço.
  const semBraco = linhaDeComando([loteGravado, '--comparar', 'auto,sem']);
  assert.equal(semBraco.codigo, 2);
  assert.match(semBraco.erro, /Nenhum ponto tem nome no formato <prefixo>-<braço>/);
});

test('o arquivo roda como programa', (t) => {
  const pasta = montarRodada(pastaDeTeste(t));
  const programa = fileURLToPath(new URL('./espera.mjs', import.meta.url));
  const bom = spawnSync(process.execPath, [programa, pasta, '--comparar', 'auto,sem'], { encoding: 'utf8' });
  assert.equal(bom.status, 0);
  assert.match(bom.stdout, /todos os modelos: auto 6 de 8 \(75,0%\), sem 0 de 8 \(0,0%\)\. p = 0,0070/);
  assert.equal(spawnSync(process.execPath, [programa], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [programa, path.join(pasta, 'nao-existe')], { encoding: 'utf8' }).status, 1);
});

test('analisarResposta: os pings que chegam antes do primeiro evento útil são contados à parte', () => {
  const g = {
    corpoPedido: { model: 'S5' }, status: 200, fimMs: 7101,
    pedacos: [
      { tMs: 100, texto: ': ping\n\n' },
      { tMs: 200, texto: ': ping\n\n' },
      { tMs: 5000, texto: linha({ type: 'response.created', response: {} }) },
      { tMs: 6000, texto: ': ping\n\n' },
      { tMs: 7000, texto: linha({ type: 'response.in_progress', response: {} }) },
      { tMs: 7100, texto: linha({ type: 'response.completed', response: {} }) + 'data: [DONE]\n\n' },
    ],
  };
  const a = analisarResposta(g);
  assert.deepEqual([a.pings, a.pingsAntesDoPrimeiroEvento, a.primeiroEventoMs, a.ultimoEventoMs, a.fimMs], [3, 2, 5000, 7100, 7101]);
  // O maior intervalo continua sendo entre eventos úteis: os pings do começo não entram nele.
  assert.deepEqual([a.maiorIntervaloMs, a.antes, a.depois, a.esperou], [2000, 'response.created', 'response.in_progress', false]);
  assert.deepEqual(temposDaResposta(a), { atePrimeiroEventoMs: 5000, doPrimeiroAoUltimoEventoMs: 2100, duracaoMs: 7101 });
  // Ping e evento no mesmo pedaço: vale a ordem das linhas.
  const junto = analisarResposta({ corpoPedido: {}, pedacos: [{ tMs: 50, texto: ': ping\n\n' + linha({ type: 'response.created' }) + ': ping\n\n' }] });
  assert.deepEqual([junto.pings, junto.pingsAntesDoPrimeiroEvento, junto.primeiroEventoMs, junto.ultimoEventoMs], [2, 1, 50, 50]);
  // Sem nenhum evento útil, todos os pings vieram antes, e os tempos que dependem de evento ficam sem dado.
  const soPings = analisarResposta({ corpoPedido: {}, fimMs: 900, pedacos: [{ tMs: 10, texto: ': ping\n\n: ping\n\n' }] });
  assert.deepEqual([soPings.pings, soPings.pingsAntesDoPrimeiroEvento, soPings.primeiroEventoMs, soPings.ultimoEventoMs], [2, 2, null, null]);
  assert.deepEqual(temposDaResposta(soPings), { atePrimeiroEventoMs: null, doPrimeiroAoUltimoEventoMs: null, duracaoMs: 900 });
  // As respostas montadas pelos geradores deste arquivo não têm ping antes do primeiro evento.
  assert.equal(analisarResposta(gravadoDaResponses({ esperaMs: 30000, pings: 4 })).pingsAntesDoPrimeiroEvento, 0);
  assert.match(linhaDaResposta({ execucao: 'x', ...a, valida: true }), / pings=3 pings-antes=2 /);
});

test('tabelar: a mediana dos três tempos por grupo, com contas feitas à mão', () => {
  const r = (grupo, primeiroEventoMs, ultimoEventoMs, fimMs, resto = {}) => ({ grupo, primeiroEventoMs, ultimoEventoMs, fimMs, esperou: false, ...resto });
  const respostas = [
    // Grupo a, 3 respostas: até o primeiro 100, 300, 200; do primeiro ao último 900, 100, 500; total 1010, 420, 730.
    r('a', 100, 1000, 1010), r('a', 300, 400, 420), r('a', 200, 700, 730, { esperou: true }),
    // Grupo b, 4 respostas: até o primeiro 10, 20, 40, 100; do primeiro ao último 0, 5, 10, 1000; total 11, 30, 55, 1200.
    r('b', 10, 10, 11), r('b', 100, 1100, 1200), r('b', 40, 50, 55), r('b', 20, 25, 30),
    // Fora da conta: não entra na contagem nem na mediana.
    r('b', 90000, 99000, 99999, { valida: false, esperou: true }),
    // Grupo c: uma resposta sem evento útil e sem fim, e uma com tudo.
    r('c', null, null, null), r('c', 7, 9, 12),
    // Grupo d: nenhuma resposta traz os tempos.
    { grupo: 'd', esperou: true },
  ];
  const tabela = tabelar(respostas, { agrupar: (x) => x.grupo });
  assert.deepEqual(tabela.map((g) => [g.grupo, g.k, g.n, g.medianaAtePrimeiroEventoMs, g.medianaDoPrimeiroAoUltimoEventoMs, g.medianaDuracaoMs]), [
    ['a', 1, 3, 200, 500, 730],
    ['b', 0, 4, 30, 7.5, 42.5],
    ['c', 0, 2, 7, 2, 12],
    ['d', 1, 1, null, null, null],
  ]);
  assert.deepEqual(Object.keys(tabela[0]), ['grupo', 'k', 'n', 'fracao', 'inferior', 'superior', 'medianaAtePrimeiroEventoMs', 'medianaDoPrimeiroAoUltimoEventoMs', 'medianaDuracaoMs']);
  assert.deepEqual(temposDaResposta({ primeiroEventoMs: 100, ultimoEventoMs: 1000, fimMs: 1010 }), { atePrimeiroEventoMs: 100, doPrimeiroAoUltimoEventoMs: 900, duracaoMs: 1010 });
  assert.deepEqual(temposDaResposta({}), { atePrimeiroEventoMs: null, doPrimeiroAoUltimoEventoMs: null, duracaoMs: null });
});

test('os tempos da rodada montada à mão: por braço e por api e modelo, no texto e no --json', (t) => {
  const pasta = montarRodada(pastaDeTeste(t));
  const respostas = lerRespostas(pasta);
  // Em cada resposta montada o primeiro evento chega em 300 ms, o último 10 ms depois da espera mais 10 ms por
  // item, e o fluxo acaba 1 ms depois. Com espera de 30000 ms e 2 itens: 30030 e 30331. Com 40 ms e 2 itens: 70 e 371.
  const tempos = (tabela) => tabela.map((g) => [g.grupo, g.n, g.medianaAtePrimeiroEventoMs, g.medianaDoPrimeiroAoUltimoEventoMs, g.medianaDuracaoMs]);
  // Braço auto, 8 respostas: 60, 70, cinco de 30030 e 30060; a mediana é a média da quarta e da quinta.
  assert.deepEqual(tempos(tabelar(respostas, { agrupar: 'braco' })), [['auto', 8, 300, 30030, 30331], ['sem', 8, 300, 70, 371]]);
  // S5, 12 respostas: sete de 70, quatro de 30030 e uma de 30060. S5-nano, 4 respostas: 60, 70, 70 e 30030.
  assert.deepEqual(tempos(tabelar(respostas, { agrupar: 'api-e-modelo' })), [['responses S5', 12, 300, 70, 371], ['responses S5-nano', 4, 300, 70, 371]]);
  // As duas respostas fora da conta (espera de 30000 ms no braço sem) não entram: com elas a mediana do braço mudaria de grupo.
  assert.equal(respostas.filter((x) => x.braco === 'sem').length, 10);

  const r = linhaDeComando([pasta, '--comparar', 'auto,sem']);
  const linhas = r.saida.split('\n');
  const iBraco = linhas.indexOf('Tempos por braço (mediana, em ms)');
  const iModelo = linhas.indexOf('Tempos por api e modelo (mediana, em ms)');
  assert.ok(iBraco > linhas.indexOf('Por prefixo e braço'), 'os tempos vêm depois das contagens');
  assert.ok(iModelo > iBraco && iModelo < linhas.indexOf('Comparação entre braços (Fisher exato, bilateral)'));
  assert.deepEqual(linhas.slice(iBraco, iBraco + 4), [
    'Tempos por braço (mediana, em ms)',
    '  grupo  respostas  até o primeiro evento  do primeiro ao último evento  duração total',
    '  auto           8                    300                         30030          30331',
    '  sem            8                    300                            70            371',
  ]);
  assert.deepEqual(linhas.slice(iModelo, iModelo + 4), [
    'Tempos por api e modelo (mediana, em ms)',
    '  grupo              respostas  até o primeiro evento  do primeiro ao último evento  duração total',
    '  responses S5              12                    300                            70            371',
    '  responses S5-nano          4                    300                            70            371',
  ]);

  // Com --json, os três campos vêm em cada linha de cada tabela.
  const lido = JSON.parse(linhaDeComando([pasta, '--json']).saida);
  for (const tabela of Object.values(lido.tabelas)) {
    for (const g of tabela) assert.deepEqual(Object.keys(g).slice(-3), ['medianaAtePrimeiroEventoMs', 'medianaDoPrimeiroAoUltimoEventoMs', 'medianaDuracaoMs']);
  }
  assert.deepEqual(tempos(lido.tabelas.braco), [['auto', 8, 300, 30030, 30331], ['sem', 8, 300, 70, 371]]);
});

test('os tempos no texto: sem braço só sai a tabela por api e modelo, mediana quebrada sai arredondada e grupo sem tempo sai sem dado', (t) => {
  const raiz = pastaDeTeste(t);
  const execucao = path.join(raiz, 'uma-execucao');
  fs.mkdirSync(execucao);
  fs.writeFileSync(path.join(execucao, 'config.json'), JSON.stringify({ api: 'responses', modelo: 'S5' }));
  // Duas respostas: do primeiro ao último evento 45 e 80 (mediana 62,5); duração 346 e 381 (mediana 363,5).
  gravarTrafego(execucao, [gravadoDaResponses({ n: 1, esperaMs: 15 }), gravadoDaResponses({ n: 2, esperaMs: 50 })]);
  const r = linhaDeComando([execucao]);
  assert.equal(r.codigo, 0);
  const linhas = r.saida.split('\n');
  assert.ok(!linhas.some((l) => l.startsWith('Tempos por braço')));
  const i = linhas.indexOf('Tempos por api e modelo (mediana, em ms)');
  assert.deepEqual(linhas.slice(i + 1, i + 3), [
    '  grupo         respostas  até o primeiro evento  do primeiro ao último evento  duração total',
    '  responses S5          2                    300                            63            364',
  ]);
  const lido = JSON.parse(linhaDeComando([execucao, '--json']).saida);
  assert.deepEqual(
    [lido.tabelas['api-e-modelo'][0].medianaAtePrimeiroEventoMs, lido.tabelas['api-e-modelo'][0].medianaDoPrimeiroAoUltimoEventoMs, lido.tabelas['api-e-modelo'][0].medianaDuracaoMs],
    [300, 62.5, 363.5],
  );
  const semTempo = paraTexto(resumir([{ api: 'chat', modelo: 'S5', esperou: false }]));
  assert.match(semTempo, /^ {2}chat S5 +1 +sem dado +sem dado +sem dado$/m);
});
