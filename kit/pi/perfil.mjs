// Cria um diretório de configuração novo para o Pi, só com o provedor da Maritaca.
import fs from 'node:fs';
import path from 'node:path';

export const PROVEDOR = 'maritaca';

// Como a chave aparece no models.json: o Pi troca pelo valor da variável de ambiente na hora do pedido.
export const REFERENCIA_DA_CHAVE = '$MARITACA_API_KEY';

const NIVEIS = { off: 'none', minimal: 'minimal', low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh' };

// Preço em reais por milhão de tokens. O Pi mostra o número como se fosse dólar e não aplica desconto de horário.
const CATALOGO = {
  S5: { contextWindow: 1000000, maxTokens: 65536, cost: { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0 } },
  'S5-br-sp': { contextWindow: 1000000, maxTokens: 65536, cost: { input: 0.65, output: 3.25, cacheRead: 0.065, cacheWrite: 0 } },
  'S5-nano': { contextWindow: 256000, maxTokens: 32768, cost: { input: 0.1, output: 0.6, cacheRead: 0.01, cacheWrite: 0 } },
};

export const MODELOS_PADRAO = Object.keys(CATALOGO);

// Campos compat de partida de cada variante. Os da variante responses saíram do levantamento
// descrito em capturas/LEIA-ME.md.
export const COMPAT_DE_PARTIDA = {
  chat: {
    supportsReasoningEffort: true,
    maxTokensField: 'max_completion_tokens',
    supportsDeveloperRole: false,
    supportsStore: false,
  },
  responses: {
    supportsDeveloperRole: false,
    supportsLongCacheRetention: false,
    promptCacheKeyMode: 'disabled',
  },
};

const API_DO_PI = { chat: 'openai-completions', responses: 'openai-responses' };

/**
 * Base que vai no models.json, a partir da base no padrão da Maritaca (a que termina em /api).
 * chat: o Pi acrescenta /chat/completions, então a base fica como veio.
 * responses: o Pi acrescenta /responses, então a base ganha /v1 para o pedido sair em /v1/responses.
 */
export function baseDoProvedor(baseUrl, api) {
  const base = String(baseUrl).replace(/\/+$/, '');
  if (api === 'responses') return base.endsWith('/v1') ? base : `${base}/v1`;
  return base;
}

function montarModelo(modelo) {
  const dados = typeof modelo === 'string' ? { id: modelo } : { ...modelo };
  if (!dados.id || typeof dados.id !== 'string') throw new Error('Cada modelo precisa de um id em texto.');
  const conhecido = CATALOGO[dados.id] ?? {};
  return {
    id: dados.id,
    name: dados.name ?? dados.id,
    reasoning: dados.reasoning ?? true,
    thinkingLevelMap: dados.thinkingLevelMap ?? { ...NIVEIS },
    input: dados.input ?? ['text'],
    contextWindow: dados.contextWindow ?? conhecido.contextWindow ?? 128000,
    maxTokens: dados.maxTokens ?? conhecido.maxTokens ?? 16384,
    cost: dados.cost ?? conhecido.cost ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    ...(dados.compat ? { compat: dados.compat } : {}),
    ...(dados.samplingParams ? { samplingParams: dados.samplingParams } : {}),
    ...(dados.samplingParamsByThinkingLevel ? { samplingParamsByThinkingLevel: dados.samplingParamsByThinkingLevel } : {}),
  };
}

/**
 * Grava em `pasta` um models.json e um settings.json mínimo.
 * - baseUrl: base no padrão da Maritaca (https://chat.maritaca.ai/api, ou a URL do gravador ou do servidor falso).
 * - api: "chat" ou "responses".
 * - modelos: lista de ids ou de objetos { id, ... }; padrão S5, S5-br-sp e S5-nano.
 * - compat: campos que entram por cima dos de partida (valor null tira o campo).
 * - baseExata: com true, a base vai ao models.json como veio, sem o ajuste de /v1 da variante responses.
 * Devolve { pasta, arquivoModelos, arquivoAjustes, provedor, api, baseUrl, modelos }.
 */
export function criarPerfilPi({ pasta, baseUrl, api = 'chat', modelos = MODELOS_PADRAO, compat = {}, baseExata = false } = {}) {
  if (!pasta || typeof pasta !== 'string') throw new Error('criarPerfilPi precisa de `pasta`.');
  if (!baseUrl || typeof baseUrl !== 'string') throw new Error('criarPerfilPi precisa de `baseUrl`.');
  if (!API_DO_PI[api]) throw new Error(`api desconhecida: ${api}. Use "chat" ou "responses".`);
  if (!Array.isArray(modelos) || modelos.length === 0) throw new Error('`modelos` precisa ser uma lista com pelo menos um modelo.');

  const compatFinal = { ...COMPAT_DE_PARTIDA[api] };
  for (const [campo, valor] of Object.entries(compat ?? {})) {
    if (valor === null || valor === undefined) delete compatFinal[campo];
    else compatFinal[campo] = valor;
  }

  const lista = modelos.map(montarModelo);
  const base = baseExata ? baseUrl : baseDoProvedor(baseUrl, api);
  const conteudoModelos = {
    providers: {
      [PROVEDOR]: {
        name: 'Maritaca',
        baseUrl: base,
        api: API_DO_PI[api],
        apiKey: REFERENCIA_DA_CHAVE,
        compat: compatFinal,
        models: lista,
      },
    },
  };
  const conteudoAjustes = {
    defaultProvider: PROVEDOR,
    defaultModel: lista[0].id,
    defaultProjectTrust: 'never',
    cacheWarming: 'off',
    quietStartup: true,
    enableAnalytics: false,
  };

  const destino = path.resolve(pasta);
  fs.mkdirSync(destino, { recursive: true });
  const arquivoModelos = path.join(destino, 'models.json');
  const arquivoAjustes = path.join(destino, 'settings.json');
  fs.writeFileSync(arquivoModelos, `${JSON.stringify(conteudoModelos, null, 2)}\n`);
  fs.writeFileSync(arquivoAjustes, `${JSON.stringify(conteudoAjustes, null, 2)}\n`);
  return { pasta: destino, arquivoModelos, arquivoAjustes, provedor: PROVEDOR, api, baseUrl: base, modelos: lista.map((m) => m.id) };
}
