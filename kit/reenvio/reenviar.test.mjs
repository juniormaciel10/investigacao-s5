import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reenviar, executarLinhaDeComando } from './reenviar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';

const CHAVE = 'chave-de-teste-reenviar';
process.env.MARITACA_API_KEY = CHAVE;

const ROTEIRO_DAS_FORMAS = JSON.parse(fs.readFileSync(new URL('../servidor-falso/roteiros/fixo-formas-alternadas.json', import.meta.url), 'utf8'));

const FERRAMENTA_CHAT = { type: 'function', function: { name: 'read', description: 'Lê um arquivo', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } } };
const FERRAMENTA_RESPONSES = { type: 'function', name: 'read', description: 'Lê um arquivo', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } };

function corpoChat() {
  return {
    model: 'S5',
    messages: [
      { role: 'system', content: 'Você é um agente de teste.' },
      { role: 'user', content: [{ type: 'text', text: 'Abra o arquivo INICIO.txt.' }] },
    ],
    stream: true,
    stream_options: { include_usage: true },
    max_completion_tokens: 2048,
    tools: [FERRAMENTA_CHAT],
    reasoning_effort: 'high',
  };
}

function corpoResponses() {
  return {
    model: 'S5',
    input: [{ role: 'user', content: [{ type: 'input_text', text: 'Abra o arquivo INICIO.txt.' }] }],
    stream: true,
    tools: [FERRAMENTA_RESPONSES],
    reasoning: { effort: 'high' },
  };
}

function pastaDeTeste(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-reenviar-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  return raiz;
}

// Grava um arquivo no formato do gravador: o corpo do pedido e o caminho da rota.
function gravarTrafego(raiz, nome, corpo, caminho = '/chat/completions') {
  const arquivo = path.join(raiz, nome);
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, JSON.stringify({ n: 1, metodo: 'POST', caminho, corpoPedido: corpo, status: 200 }));
  return arquivo;
}

async function servidorCom(t, roteiro = ROTEIRO_DAS_FORMAS) {
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(() => servidor.fechar());
  return servidor;
}

function lerLinhas(pasta) {
  return fs.readFileSync(path.join(pasta, 'linhas.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function listarArquivos(pasta) {
  const achados = [];
  for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
    const inteiro = path.join(pasta, item.name);
    if (item.isDirectory()) achados.push(...listarArquivos(inteiro));
    else achados.push(inteiro);
  }
  return achados;
}

function fluxoDeTexto() {
  const partes = [];
  return { write: (texto) => partes.push(String(texto)), texto: () => partes.join('') };
}

test('rodízio de três pontos contra o roteiro que alterna as formas', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const saida = path.join(raiz, 'rodada');
  const vistas = [];
  const r = await reenviar({
    id: 'formas', saida, n: 4, pausaMs: 0, baseUrl: servidor.url, gravar: false,
    pontos: [{ nome: 'A', trafego }, { nome: 'B', trafego }, { nome: 'C', trafego }],
  }, { aoGravarLinha: (linha) => vistas.push(`${linha.ponto}${linha.i}`) });

  assert.equal(r.parou, null);
  assert.equal(r.id, 'formas');
  assert.equal(r.n, 4);
  assert.equal(servidor.pedidos.length, 12);
  // Um de cada, depois de novo.
  assert.deepEqual(vistas, ['A1', 'B1', 'C1', 'A2', 'B2', 'C2', 'A3', 'B3', 'C3', 'A4', 'B4', 'C4']);
  const linhas = lerLinhas(saida);
  assert.deepEqual(linhas, r.linhas);
  assert.deepEqual(linhas.map((l) => `${l.ponto}${l.i}`), vistas);
  // O roteiro tem quatro respostas e a rodada tem três pontos: cada ponto recebe as quatro formas.
  assert.deepEqual(linhas.filter((l) => l.ponto === 'A').map((l) => l.forma), ['so-chamada', 'vazia', 'so-mensagem', 'mensagem-e-chamada']);
  assert.deepEqual(linhas.filter((l) => l.ponto === 'B').map((l) => l.forma), ['mensagem-e-chamada', 'so-chamada', 'vazia', 'so-mensagem']);

  const primeira = linhas[0];
  assert.deepEqual(Object.keys(primeira), ['ponto', 'i', 'forma', 'finishReason', 'chamadas', 'argumentos', 'uso', 'visiveis', 'idResposta', 'texto', 'erro', 'quando', 'duracaoMs']);
  assert.equal(primeira.finishReason, 'tool_calls');
  assert.deepEqual(primeira.chamadas, ['read']);
  assert.deepEqual(JSON.parse(primeira.argumentos), { path: 'INICIO.txt' });
  assert.equal(primeira.visiveis, primeira.uso.saida - primeira.uso.raciocinio);
  assert.equal(primeira.idResposta, 'chatcmpl-falso-0001');
  assert.equal(primeira.erro, null);
  const parada = linhas.find((l) => l.forma === 'so-mensagem');
  assert.equal(parada.argumentos, null);
  assert.deepEqual(parada.chamadas, []);
  assert.equal(parada.texto, 'Vou abrir o próximo arquivo e seguir as instruções dele:');
  assert.equal(parada.finishReason, 'stop');

  const resumo = JSON.parse(fs.readFileSync(path.join(saida, 'resumo.json'), 'utf8'));
  assert.deepEqual(Object.keys(resumo), ['id', 'quando', 'n', 'parou', 'gastoEstimado', 'resumo']);
  assert.ok(resumo.gastoEstimado > 0);
  assert.equal(resumo.resumo.length, 3);
  for (const p of resumo.resumo) {
    assert.deepEqual(Object.keys(p), ['ponto', 'trafego', 'mudar', 'n', 'formas', 'semChamada', 'numeroDeChamadas', 'raciocinioMediano', 'respostasDistintas', 'maisComuns']);
    assert.equal(p.n, 4);
    assert.deepEqual(p.formas, { 'so-chamada': 1, 'mensagem-e-chamada': 1, 'so-mensagem': 1, vazia: 1, erro: 0 });
    assert.equal(p.semChamada.k, 2);
    assert.equal(p.semChamada.n, 4);
    assert.equal(p.semChamada.fracao, 0.5);
    assert.ok(p.semChamada.inferior > 0.1 && p.semChamada.inferior < 0.2);
    assert.ok(p.semChamada.superior > 0.8 && p.semChamada.superior < 0.9);
    assert.deepEqual(p.numeroDeChamadas, { 0: 2, 1: 2 });
    assert.equal(p.raciocinioMediano, 0);
    assert.equal(p.respostasDistintas, 4);
    assert.equal(p.maisComuns.length, 4);
    assert.equal(p.mudar, null);
  }
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(saida, 'config.json'), 'utf8')).pontos.map((p) => p.nome), ['A', 'B', 'C']);
  // Nenhuma ferramenta é executada: o corpo que chega é sempre o mesmo.
  for (const pedido of servidor.pedidos) assert.deepEqual(pedido.corpo, corpoChat());
});

test('mudar troca e apaga campos do topo, e o resto do corpo chega igual', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const r = await reenviar({
    id: 'mudar', saida: path.join(raiz, 'rodada'), n: 1, pausaMs: 0, baseUrl: servidor.url, gravar: false,
    pontos: [
      { nome: 'igual', trafego },
      { nome: 'mudado', trafego, mudar: { reasoning_effort: 'xhigh', max_completion_tokens: null, temperature: 0 } },
    ],
  });
  assert.equal(r.parou, null);
  assert.deepEqual(servidor.pedidos[0].corpo, corpoChat());
  const mudado = servidor.pedidos[1].corpo;
  assert.equal(mudado.reasoning_effort, 'xhigh');
  assert.equal('max_completion_tokens' in mudado, false);
  assert.equal(mudado.temperature, 0);
  const esperado = corpoChat();
  delete esperado.max_completion_tokens;
  esperado.reasoning_effort = 'xhigh';
  esperado.temperature = 0;
  assert.deepEqual(mudado, esperado);
  assert.deepEqual(r.resumo[1].mudar, { reasoning_effort: 'xhigh', max_completion_tokens: null, temperature: 0 });
  // O arquivo gravado não muda.
  assert.deepEqual(JSON.parse(fs.readFileSync(trafego, 'utf8')).corpoPedido, corpoChat());
});

test('orçamento: a rodada para antes do pedido que começaria com o gasto acima do teto', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const r = await reenviar({
    id: 'teto', saida: path.join(raiz, 'rodada'), n: 5, pausaMs: 0, orcamento: 0, baseUrl: servidor.url, gravar: false,
    pontos: [{ nome: 'A', trafego }, { nome: 'B', trafego }],
  });
  assert.match(r.parou, /^orçamento: /);
  assert.equal(servidor.pedidos.length, 1);
  assert.equal(r.linhas.length, 1);
  assert.ok(r.gastoEstimado > 0);
  assert.equal(r.resumo[0].n, 1);
  assert.equal(r.resumo[1].n, 0);
  assert.equal(r.resumo[1].semChamada.fracao, null);
  assert.equal(JSON.parse(fs.readFileSync(path.join(raiz, 'rodada', 'resumo.json'), 'utf8')).parou, r.parou);
});

test('modelo sem preço na tabela conta zero no gasto', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const r = await reenviar({
    id: 'sem-preco', saida: path.join(raiz, 'rodada'), n: 3, pausaMs: 0, orcamento: 0, baseUrl: servidor.url, gravar: false,
    pontos: [{ nome: 'A', trafego, mudar: { model: 'modelo-sem-preco' } }],
  });
  assert.equal(r.parou, null);
  assert.equal(r.gastoEstimado, 0);
  assert.equal(r.linhas.length, 3);
  assert.equal(servidor.pedidos[0].corpo.model, 'modelo-sem-preco');
});

test('um 429 encerra a rodada e marca parou', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t, { ...ROTEIRO_DAS_FORMAS, desvios: [{ noPedido: 3, fazer: 'http-429' }] });
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const r = await reenviar({
    id: 'taxa', saida: path.join(raiz, 'rodada'), n: 4, pausaMs: 0, baseUrl: servidor.url, gravar: false,
    pontos: [{ nome: 'A', trafego }, { nome: 'B', trafego }],
  });
  assert.equal(r.parou, 'limite de taxa: um 429 encerra a rodada');
  assert.equal(servidor.pedidos.length, 3);
  assert.deepEqual(r.linhas.map((l) => l.forma), ['so-chamada', 'mensagem-e-chamada', 'erro']);
  assert.match(r.linhas[2].erro, /429/);
  assert.equal(r.resumo[0].formas.erro, 1);
  // O erro fica fora da conta da fração.
  assert.equal(r.resumo[0].n, 2);
  assert.equal(r.resumo[0].semChamada.n, 1);
});

test('um erro 500 vira linha de erro e a rodada segue', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t, { ...ROTEIRO_DAS_FORMAS, desvios: [{ noPedido: 2, fazer: 'http-500' }] });
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const r = await reenviar({
    id: 'quinhentos', saida: path.join(raiz, 'rodada'), n: 3, pausaMs: 0, baseUrl: servidor.url, gravar: false,
    pontos: [{ nome: 'A', trafego }],
  });
  assert.equal(r.parou, null);
  assert.equal(servidor.pedidos.length, 3);
  assert.deepEqual(r.linhas.map((l) => l.forma), ['so-chamada', 'erro', 'mensagem-e-chamada']);
  const erro = r.linhas[1];
  assert.match(erro.erro, /^http 500: /);
  assert.deepEqual([erro.finishReason, erro.chamadas, erro.argumentos, erro.uso, erro.visiveis, erro.idResposta, erro.texto], [null, [], null, null, null, null, '']);
  assert.equal(r.resumo[0].n, 3);
  assert.equal(r.resumo[0].formas.erro, 1);
  assert.equal(r.resumo[0].semChamada.n, 2);
  assert.equal(r.resumo[0].respostasDistintas, 2);
});

test('a chave não aparece em nenhum arquivo de saída, nem quando a resposta a repete', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t, {
    modelo: 'fixo',
    respostas: [
      { texto: `A chave do pedido é ${CHAVE}.`, chamadas: [] },
      { texto: '', chamadas: [{ nome: 'read', argumentos: { path: `${CHAVE}.txt` } }] },
    ],
    desvios: [{ noPedido: 3, fazer: 'http-500' }],
  });
  const corpo = corpoChat();
  const trafego = gravarTrafego(raiz, 'base.json', corpo);
  const saida = path.join(raiz, 'rodada');
  const r = await reenviar({
    id: 'segredo', saida, n: 4, pausaMs: 0, baseUrl: servidor.url, gravar: true,
    pontos: [{ nome: 'A', trafego, mudar: { user: CHAVE } }],
  });
  assert.equal(r.parou, null);
  assert.equal(servidor.pedidos.length, 4);
  assert.ok(servidor.pedidos.every((p) => p.temAutorizacao));
  const arquivos = listarArquivos(saida);
  assert.ok(arquivos.length >= 7, `${arquivos.length} arquivos`);
  for (const arquivo of arquivos) {
    assert.equal(fs.readFileSync(arquivo, 'utf8').includes(CHAVE), false, `a chave está em ${path.relative(saida, arquivo)}`);
  }
  assert.equal(JSON.stringify(r).includes(CHAVE), false);
  assert.equal(r.linhas[0].texto, 'A chave do pedido é <chave>.');
  assert.equal(r.linhas[1].argumentos, '{"path":"<chave>.txt"}');
  assert.equal(JSON.parse(fs.readFileSync(path.join(saida, 'config.json'), 'utf8')).pontos[0].mudar.user, '<chave>');
});

test('chave passada por opção vai no pedido, e sem a variável vale a chave de teste contra endereço local', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  delete process.env.MARITACA_API_KEY;
  t.after(() => { process.env.MARITACA_API_KEY = CHAVE; });
  const semVariavel = await reenviar({ id: 'local', saida: path.join(raiz, 'local'), n: 1, pausaMs: 0, baseUrl: servidor.url, gravar: false, pontos: [{ nome: 'A', trafego }] });
  assert.equal(semVariavel.linhas[0].forma, 'so-chamada');
  const comOpcao = await reenviar({ id: 'opcao', saida: path.join(raiz, 'opcao'), n: 1, pausaMs: 0, baseUrl: servidor.url, gravar: false, pontos: [{ nome: 'A', trafego }] }, { chave: 'chave-de-teste-por-opcao' });
  assert.equal(comOpcao.linhas[0].forma, 'mensagem-e-chamada');
  assert.ok(servidor.pedidos.every((p) => p.temAutorizacao));
  // Fora de endereço local a chave é obrigatória, e nada é criado.
  const fora = path.join(raiz, 'fora');
  await assert.rejects(reenviar({ id: 'fora', saida: fora, n: 1, baseUrl: 'https://exemplo.invalid/api', pontos: [{ nome: 'A', trafego }] }), /MARITACA_API_KEY/);
  assert.equal(fs.existsSync(fora), false);
});

test('recusa a pasta que já tem resumo.json', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const config = { id: 'uma-vez', saida: path.join(raiz, 'rodada'), n: 1, pausaMs: 0, baseUrl: servidor.url, gravar: false, pontos: [{ nome: 'A', trafego }] };
  await reenviar(config);
  const antes = fs.readFileSync(path.join(config.saida, 'linhas.jsonl'), 'utf8');
  await assert.rejects(reenviar(config), /já tem resumo\.json/);
  assert.equal(servidor.pedidos.length, 1);
  assert.equal(fs.readFileSync(path.join(config.saida, 'linhas.jsonl'), 'utf8'), antes);
});

test('gravar: true deixa o tráfego na pasta do ponto e gravar: false não cria a pasta', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const comGravador = path.join(raiz, 'com');
  await reenviar({ id: 'com', saida: comGravador, n: 2, pausaMs: 0, baseUrl: servidor.url, pontos: [{ nome: 'A', trafego }, { nome: 'B', trafego, mudar: { reasoning_effort: 'low' } }] });
  for (const nome of ['A', 'B']) {
    const gravados = fs.readdirSync(path.join(comGravador, nome, 'trafego')).sort();
    assert.equal(gravados.length, 2);
    const primeiro = JSON.parse(fs.readFileSync(path.join(comGravador, nome, 'trafego', gravados[0]), 'utf8'));
    assert.equal(primeiro.caminho, '/chat/completions');
    assert.equal(primeiro.status, 200);
    assert.equal(primeiro.corpoPedido.reasoning_effort, nome === 'A' ? 'high' : 'low');
    assert.ok(primeiro.pedacos.length > 0);
  }
  // O arquivo que o gravador deixou serve de ponto para outra rodada.
  const regravado = path.join(comGravador, 'B', 'trafego', fs.readdirSync(path.join(comGravador, 'B', 'trafego')).sort()[0]);
  const semGravador = path.join(raiz, 'sem');
  const antes = servidor.pedidos.length;
  await reenviar({ id: 'sem', saida: semGravador, n: 1, pausaMs: 0, baseUrl: servidor.url, gravar: false, pontos: [{ nome: 'A', trafego: regravado }] });
  assert.deepEqual(fs.readdirSync(semGravador).sort(), ['config.json', 'linhas.jsonl', 'resumo.json']);
  assert.equal(servidor.pedidos.length, antes + 1);
  assert.equal(servidor.pedidos[antes].corpo.reasoning_effort, 'low');
});

test('Responses e Chat saem pelo caminho gravado no arquivo', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const chat = gravarTrafego(raiz, 'chat.json', corpoChat(), '/chat/completions');
  const responses = gravarTrafego(raiz, 'responses.json', corpoResponses(), '/v1/responses');
  const r = await reenviar({
    id: 'duas-apis', saida: path.join(raiz, 'rodada'), n: 2, pausaMs: 0, baseUrl: servidor.url, gravar: false,
    pontos: [{ nome: 'chat', trafego: chat }, { nome: 'responses', trafego: responses }],
  });
  assert.deepEqual(servidor.pedidos.map((p) => p.caminho), ['/chat/completions', '/v1/responses', '/chat/completions', '/v1/responses']);
  assert.deepEqual(servidor.pedidos[1].corpo, corpoResponses());
  assert.deepEqual(r.linhas.map((l) => l.forma), ['so-chamada', 'mensagem-e-chamada', 'so-mensagem', 'vazia']);
  assert.equal(r.linhas[1].idResposta, 'resp_falso_0002');
  assert.deepEqual(r.linhas[1].chamadas, ['read']);
  assert.deepEqual(JSON.parse(r.linhas[1].argumentos), { path: 'INICIO.txt' });
});

test('a API de um ponto sai da regra da rota: consulta e barra no fim valem, e caminho que só contém a palavra é da Chat', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const comConsulta = gravarTrafego(raiz, 'consulta.json', corpoResponses(), '/v1/responses?origem=teste');
  const comBarra = gravarTrafego(raiz, 'barra.json', corpoResponses(), '/v1/responses/');
  const soAPalavra = gravarTrafego(raiz, 'palavra.json', corpoChat(), '/responses-de-teste/chat/completions');
  const r = await reenviar({
    id: 'rotas', saida: path.join(raiz, 'rodada'), n: 1, pausaMs: 0, baseUrl: servidor.url, gravar: false,
    pontos: [{ nome: 'consulta', trafego: comConsulta }, { nome: 'barra', trafego: comBarra }, { nome: 'palavra', trafego: soAPalavra }],
  });
  // Os dois primeiros saem pela rota da Responses e o terceiro pela da Chat Completions.
  assert.deepEqual(servidor.pedidos.map((p) => p.caminho.split('/').slice(-2).join('/')), ['v1/responses', 'v1/responses', 'chat/completions']);
  assert.deepEqual(servidor.pedidos[0].corpo, corpoResponses());
  assert.deepEqual(servidor.pedidos[2].corpo, corpoChat());
  assert.deepEqual(r.linhas.map((l) => l.erro), [null, null, null]);
  assert.match(r.linhas[0].idResposta, /^resp_falso_/);
});

test('respostasDistintas conta pelo texto inteiro guardado, e não pelo começo', async (t) => {
  const raiz = pastaDeTeste(t);
  const comum = 'Passo lido. Vou ler os arquivos restantes da cadeia, um de cada vez, na ordem em que aparecem, começando por este: ';
  assert.ok(comum.length > 100);
  const servidor = await servidorCom(t, {
    modelo: 'fixo',
    respostas: [
      { texto: `${comum}etapas/aaa.txt`, chamadas: [] },
      { texto: `${comum}etapas/bbb.txt`, chamadas: [] },
      { texto: `${comum}etapas/aaa.txt`, chamadas: [] },
    ],
  });
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const r = await reenviar({ id: 'distintas', saida: path.join(raiz, 'rodada'), n: 3, pausaMs: 0, baseUrl: servidor.url, gravar: false, pontos: [{ nome: 'A', trafego }] });
  assert.equal(r.resumo[0].respostasDistintas, 2);
  assert.deepEqual(r.resumo[0].maisComuns.map((m) => m[1]), [2, 1]);
  assert.equal(r.resumo[0].semChamada.k, 3);
});

test('configurações inválidas são recusadas antes de qualquer pedido', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  const trafego = gravarTrafego(raiz, 'base.json', corpoChat());
  const semCorpo = path.join(raiz, 'sem-corpo.json');
  fs.writeFileSync(semCorpo, JSON.stringify({ caminho: '/chat/completions', metodo: 'POST' }));
  const semCaminho = path.join(raiz, 'sem-caminho.json');
  fs.writeFileSync(semCaminho, JSON.stringify({ corpoPedido: corpoChat() }));
  const boa = { id: 'x', saida: path.join(raiz, 'nunca'), n: 1, pausaMs: 0, baseUrl: servidor.url, gravar: false, pontos: [{ nome: 'A', trafego }] };
  const casos = [
    [{ ...boa, id: undefined }, /não tem "id"/],
    [{ ...boa, id: '' }, /não tem "id"/],
    [{ ...boa, saida: undefined }, /não tem "saida"/],
    [{ ...boa, pontos: undefined }, /não tem pontos/],
    [{ ...boa, pontos: [] }, /não tem pontos/],
    [{ ...boa, pontos: [{ nome: 'A', trafego }, { nome: 'A', trafego }] }, /nome de ponto repetido: "A"/],
    [{ ...boa, pontos: [{ trafego }] }, /não tem nome/],
    [{ ...boa, pontos: [{ nome: '../fora', trafego }] }, /não serve de nome de pasta/],
    [{ ...boa, pontos: [{ nome: 'A' }] }, /não tem "trafego"/],
    [{ ...boa, pontos: [{ nome: 'A', trafego, mudar: ['model'] }] }, /"mudar"/],
    [{ ...boa, n: 0 }, /"n" tem de ser um inteiro maior que zero/],
    [{ ...boa, n: 2.5 }, /"n" tem de ser um inteiro maior que zero/],
    [{ ...boa, n: '3' }, /"n" tem de ser um inteiro maior que zero/],
    [{ ...boa, n: undefined }, /"n" tem de ser um inteiro maior que zero/],
    [{ ...boa, orcamento: -1 }, /"orcamento"/],
    [{ ...boa, pausaMs: -5 }, /"pausaMs"/],
    [{ ...boa, gravar: 'sim' }, /"gravar"/],
    [{ ...boa, baseUrl: 'http://exemplo.invalid/api' }, /https, ou http em endereço local/],
    [{ ...boa, baseUrl: 'isto não é url' }, /não é uma URL válida/],
    [{ ...boa, pontos: [{ nome: 'A', trafego: semCorpo }] }, /não tem "corpoPedido"/],
    [{ ...boa, pontos: [{ nome: 'A', trafego: semCaminho }] }, /não tem "caminho"/],
    [{ ...boa, pontos: [{ nome: 'A', trafego: path.join(raiz, 'nao-existe.json') }] }, /não consegui ler o arquivo do ponto "A"/],
  ];
  for (const [config, padrao] of casos) {
    await assert.rejects(reenviar(config), (erro) => (erro instanceof RangeError || erro instanceof TypeError) && padrao.test(erro.message), JSON.stringify(config).slice(0, 120));
  }
  await assert.rejects(reenviar(null), TypeError);
  assert.equal(servidor.pedidos.length, 0);
  assert.equal(fs.existsSync(boa.saida), false);
});

test('linha de comando: caminho relativo do tráfego, --base-url, saída e códigos', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t, { ...ROTEIRO_DAS_FORMAS, desvios: [{ noPedido: 7, fazer: 'http-429' }] });
  gravarTrafego(raiz, path.join('configs', 'corpos', 'base.json'), corpoChat());
  const arquivoConfig = path.join(raiz, 'configs', 'rodada.json');
  const escrever = (config) => fs.writeFileSync(arquivoConfig, JSON.stringify(config));
  const config = {
    id: 'pela-linha', saida: path.join(raiz, 'rodada'), n: 2, pausaMs: 0, gravar: false, baseUrl: 'https://exemplo.invalid/api',
    pontos: [{ nome: 'A', trafego: 'corpos/base.json' }, { nome: 'B', trafego: './corpos/base.json', mudar: { reasoning_effort: 'low' } }],
  };
  escrever(config);

  const saida = fluxoDeTexto();
  const erro = fluxoDeTexto();
  assert.equal(await executarLinhaDeComando(['--config', arquivoConfig, '--base-url', servidor.url], { saida, erro }), 0);
  assert.equal(erro.texto(), '');
  const impressas = saida.texto().trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(impressas.length, 3);
  assert.deepEqual(impressas[0], { ponto: 'A', n: 2, formas: { 'so-chamada': 1, 'mensagem-e-chamada': 0, 'so-mensagem': 1, vazia: 0, erro: 0 }, semChamada: '1 de 2', numeroDeChamadas: { 0: 1, 1: 1 }, distintas: 2 });
  assert.equal(impressas[1].ponto, 'B');
  assert.deepEqual(Object.keys(impressas[2]), ['id', 'parou', 'gastoEstimado']);
  assert.equal(impressas[2].id, 'pela-linha');
  assert.equal(impressas[2].parou, null);
  assert.equal(servidor.pedidos.length, 4);
  // A cópia da configuração guarda a base que valeu e o caminho do tráfego como foi escrito.
  const copia = JSON.parse(fs.readFileSync(path.join(raiz, 'rodada', 'config.json'), 'utf8'));
  assert.equal(copia.baseUrl, servidor.url);
  assert.equal(copia.pontos[0].trafego, 'corpos/base.json');
  assert.equal(JSON.parse(fs.readFileSync(path.join(raiz, 'rodada', 'resumo.json'), 'utf8')).resumo[0].trafego, 'corpos/base.json');

  // A mesma pasta de saída é recusada: erro de uso.
  const erro2 = fluxoDeTexto();
  assert.equal(await executarLinhaDeComando(['--config', arquivoConfig, '--base-url', servidor.url], { saida: fluxoDeTexto(), erro: erro2 }), 2);
  assert.match(erro2.texto(), /já tem resumo\.json/);

  // Rodada parada por 429: código 4, com a linha final dizendo por quê.
  escrever({ ...config, saida: path.join(raiz, 'parada'), n: 3 });
  const saida3 = fluxoDeTexto();
  assert.equal(await executarLinhaDeComando(['--config', arquivoConfig, '--base-url', servidor.url], { saida: saida3, erro: fluxoDeTexto() }), 4);
  assert.match(JSON.parse(saida3.texto().trim().split('\n').pop()).parou, /429/);

  // Erros de uso.
  const ajuda = fluxoDeTexto();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: fluxoDeTexto() }), 0);
  assert.match(ajuda.texto(), /--config <arquivo>/);
  assert.match(ajuda.texto(), /MARITACA_API_KEY/);
  const erro4 = fluxoDeTexto();
  assert.equal(await executarLinhaDeComando([], { saida: fluxoDeTexto(), erro: erro4 }), 2);
  assert.match(erro4.texto(), /Falta a opção --config/);
  assert.equal(await executarLinhaDeComando(['--nada'], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 2);
  assert.equal(await executarLinhaDeComando(['--config'], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 2);
  assert.equal(await executarLinhaDeComando(['--config', path.join(raiz, 'nao-existe.json')], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 2);
  escrever({ ...config, saida: path.join(raiz, 'invalida'), n: 0 });
  assert.equal(await executarLinhaDeComando(['--config', arquivoConfig, '--base-url', servidor.url], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 2);

  // Outro erro: sem a variável da chave e com base que não é local.
  escrever({ ...config, saida: path.join(raiz, 'sem-chave') });
  delete process.env.MARITACA_API_KEY;
  t.after(() => { process.env.MARITACA_API_KEY = CHAVE; });
  const erro5 = fluxoDeTexto();
  assert.equal(await executarLinhaDeComando(['--config', arquivoConfig], { saida: fluxoDeTexto(), erro: erro5 }), 1);
  assert.match(erro5.texto(), /MARITACA_API_KEY/);
  process.env.MARITACA_API_KEY = CHAVE;
});

test('o arquivo roda como programa e sai com o código da rodada', async (t) => {
  const raiz = pastaDeTeste(t);
  const servidor = await servidorCom(t);
  gravarTrafego(raiz, 'base.json', corpoChat());
  const arquivoConfig = path.join(raiz, 'rodada.json');
  fs.writeFileSync(arquivoConfig, JSON.stringify({ id: 'programa', saida: path.join(raiz, 'rodada'), n: 1, pausaMs: 0, pontos: [{ nome: 'A', trafego: 'base.json' }] }));
  const programa = fileURLToPath(new URL('./reenviar.mjs', import.meta.url));
  // O servidor falso vive neste processo: o programa roda em outro, sem travar o laço de eventos daqui.
  const filho = spawn(process.execPath, [programa, '--config', arquivoConfig, '--base-url', servidor.url], { env: { ...process.env, MARITACA_API_KEY: CHAVE } });
  let texto = '';
  filho.stdout.on('data', (pedaco) => { texto += pedaco; });
  const codigo = await new Promise((resolver) => filho.on('close', resolver));
  assert.equal(codigo, 0);
  const impressas = texto.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(impressas.at(-1).id, 'programa');
  assert.equal(fs.readdirSync(path.join(raiz, 'rodada', 'A', 'trafego')).length, 1);

  const ajuda = spawnSync(process.execPath, [programa, '--ajuda'], { encoding: 'utf8' });
  assert.equal(ajuda.status, 0);
  assert.match(ajuda.stdout, /Reenvio de pedido gravado/);
  const semConfig = spawnSync(process.execPath, [programa], { encoding: 'utf8' });
  assert.equal(semConfig.status, 2);
});
