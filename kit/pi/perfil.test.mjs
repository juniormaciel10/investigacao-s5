import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarPerfilPi, baseDoProvedor, COMPAT_DE_PARTIDA, MODELOS_PADRAO, PROVEDOR, REFERENCIA_DA_CHAVE } from './perfil.mjs';

function pastaNova() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'perfil-pi-'));
}

function ler(arquivo) {
  return JSON.parse(fs.readFileSync(arquivo, 'utf8'));
}

test('perfil chat: models.json com o provedor maritaca, a chave por variavel e os compat de partida', () => {
  const pasta = pastaNova();
  const perfil = criarPerfilPi({ pasta: path.join(pasta, 'perfil'), baseUrl: 'https://chat.maritaca.ai/api', api: 'chat' });
  assert.deepEqual(fs.readdirSync(perfil.pasta).sort(), ['models.json', 'settings.json']);
  const modelos = ler(perfil.arquivoModelos);
  assert.deepEqual(Object.keys(modelos.providers), [PROVEDOR]);
  const provedor = modelos.providers.maritaca;
  assert.equal(provedor.apiKey, '$MARITACA_API_KEY');
  assert.equal(provedor.apiKey, REFERENCIA_DA_CHAVE);
  assert.equal(provedor.api, 'openai-completions');
  assert.equal(provedor.baseUrl, 'https://chat.maritaca.ai/api');
  assert.deepEqual(provedor.compat, {
    supportsReasoningEffort: true,
    maxTokensField: 'max_completion_tokens',
    supportsDeveloperRole: false,
    supportsStore: false,
  });
  assert.deepEqual(provedor.models.map((m) => m.id), ['S5', 'S5-br-sp', 'S5-nano']);
  assert.deepEqual(perfil.modelos, MODELOS_PADRAO);
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('modelos: contexto, saida, raciocinio e mapa de niveis', () => {
  const pasta = pastaNova();
  const perfil = criarPerfilPi({ pasta, baseUrl: 'http://127.0.0.1:1', api: 'chat' });
  const porId = Object.fromEntries(ler(perfil.arquivoModelos).providers.maritaca.models.map((m) => [m.id, m]));
  assert.equal(porId.S5.contextWindow, 1000000);
  assert.equal(porId.S5.maxTokens, 65536);
  assert.equal(porId['S5-br-sp'].contextWindow, 1000000);
  assert.equal(porId['S5-br-sp'].maxTokens, 65536);
  assert.equal(porId['S5-nano'].contextWindow, 256000);
  assert.equal(porId['S5-nano'].maxTokens, 32768);
  for (const modelo of Object.values(porId)) {
    assert.equal(modelo.reasoning, true);
    assert.deepEqual(modelo.thinkingLevelMap, { off: 'none', minimal: 'minimal', low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh' });
    for (const campo of ['input', 'output', 'cacheRead', 'cacheWrite']) assert.equal(typeof modelo.cost[campo], 'number');
  }
  assert.deepEqual(porId.S5.cost, { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0 });
  assert.deepEqual(porId['S5-nano'].cost, { input: 0.1, output: 0.6, cacheRead: 0.01, cacheWrite: 0 });
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('perfil responses: api openai-responses e base terminando em /v1', () => {
  const pasta = pastaNova();
  const perfil = criarPerfilPi({ pasta, baseUrl: 'https://chat.maritaca.ai/api/', api: 'responses' });
  const provedor = ler(perfil.arquivoModelos).providers.maritaca;
  assert.equal(provedor.api, 'openai-responses');
  assert.equal(provedor.baseUrl, 'https://chat.maritaca.ai/api/v1');
  assert.equal(perfil.baseUrl, 'https://chat.maritaca.ai/api/v1');
  assert.deepEqual(provedor.compat, COMPAT_DE_PARTIDA.responses);
  assert.equal(provedor.compat.supportsDeveloperRole, false);
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('baseDoProvedor: chat fica como veio, responses ganha /v1 uma vez so', () => {
  assert.equal(baseDoProvedor('http://127.0.0.1:9/', 'chat'), 'http://127.0.0.1:9');
  assert.equal(baseDoProvedor('http://127.0.0.1:9', 'responses'), 'http://127.0.0.1:9/v1');
  assert.equal(baseDoProvedor('http://127.0.0.1:9/v1', 'responses'), 'http://127.0.0.1:9/v1');
  assert.equal(baseDoProvedor('http://127.0.0.1:9/v1/', 'responses'), 'http://127.0.0.1:9/v1');
});

test('compat por cima dos de partida: valor troca, null tira; baseExata deixa a base como veio', () => {
  const pasta = pastaNova();
  const perfil = criarPerfilPi({
    pasta,
    baseUrl: 'http://127.0.0.1:9',
    api: 'responses',
    compat: { supportsDeveloperRole: null, promptCacheKeyMode: 'enabled', supportsMaxOutputTokens: false },
    baseExata: true,
  });
  const provedor = ler(perfil.arquivoModelos).providers.maritaca;
  assert.equal(provedor.baseUrl, 'http://127.0.0.1:9');
  assert.deepEqual(provedor.compat, { supportsLongCacheRetention: false, promptCacheKeyMode: 'enabled', supportsMaxOutputTokens: false });
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('modelos escolhidos: lista de ids ou de objetos, e modelo desconhecido recebe os padroes do Pi', () => {
  const pasta = pastaNova();
  const perfil = criarPerfilPi({
    pasta,
    baseUrl: 'http://127.0.0.1:9',
    modelos: ['S5-nano', { id: 'outro', contextWindow: 32000, samplingParams: { presence_penalty: 1.5 }, samplingParamsByThinkingLevel: { high: { reasoning: { effort: 'high' } } } }],
  });
  const lista = ler(perfil.arquivoModelos).providers.maritaca.models;
  assert.deepEqual(lista.map((m) => m.id), ['S5-nano', 'outro']);
  assert.equal(lista[1].contextWindow, 32000);
  assert.equal(lista[1].maxTokens, 16384);
  assert.deepEqual(lista[1].samplingParams, { presence_penalty: 1.5 });
  assert.deepEqual(lista[1].samplingParamsByThinkingLevel, { high: { reasoning: { effort: 'high' } } });
  assert.equal(Object.hasOwn(lista[0], 'samplingParams'), false);
  assert.equal(Object.hasOwn(lista[0], 'samplingParamsByThinkingLevel'), false);
  assert.equal(ler(perfil.arquivoAjustes).defaultModel, 'S5-nano');
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('settings.json minimo: provedor e modelo padrao, sem recursos nem extensoes', () => {
  const pasta = pastaNova();
  const perfil = criarPerfilPi({ pasta, baseUrl: 'http://127.0.0.1:9' });
  const ajustes = ler(perfil.arquivoAjustes);
  assert.equal(ajustes.defaultProvider, 'maritaca');
  assert.equal(ajustes.defaultModel, 'S5');
  assert.equal(ajustes.defaultProjectTrust, 'never');
  for (const campo of ['extensions', 'skills', 'prompts', 'themes', 'packages']) assert.equal(campo in ajustes, false);
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('nenhum arquivo do perfil traz valor de chave', () => {
  const pasta = pastaNova();
  const antes = process.env.MARITACA_API_KEY;
  process.env.MARITACA_API_KEY = 'chave-de-teste-perfil-123';
  try {
    const perfil = criarPerfilPi({ pasta, baseUrl: 'http://127.0.0.1:9' });
    for (const arquivo of [perfil.arquivoModelos, perfil.arquivoAjustes]) {
      assert.equal(fs.readFileSync(arquivo, 'utf8').includes('chave-de-teste-perfil-123'), false);
    }
  } finally {
    if (antes === undefined) delete process.env.MARITACA_API_KEY;
    else process.env.MARITACA_API_KEY = antes;
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test('criarPerfilPi recusa parametros invalidos', () => {
  assert.throws(() => criarPerfilPi({ baseUrl: 'http://127.0.0.1:9' }), /pasta/);
  assert.throws(() => criarPerfilPi({ pasta: 'x' }), /baseUrl/);
  assert.throws(() => criarPerfilPi({ pasta: 'x', baseUrl: 'http://127.0.0.1:9', api: 'outra' }), /api desconhecida/);
  assert.throws(() => criarPerfilPi({ pasta: 'x', baseUrl: 'http://127.0.0.1:9', modelos: [] }), /modelos/);
  assert.throws(() => criarPerfilPi({ pasta: 'x', baseUrl: 'http://127.0.0.1:9', modelos: [{}] }), /id/);
});
