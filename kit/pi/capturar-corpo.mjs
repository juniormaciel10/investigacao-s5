// Roda o Pi contra gravador -> servidor falso e guarda o corpo exato dos pedidos que ele manda,
// nas variantes chat e responses. Também levanta o efeito de cada campo compat e escreve o LEIA-ME das capturas.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { iniciarGravador } from '../gravador/gravador.mjs';
import { gerarT1, verificarT1 } from '../tarefas/t1.mjs';
import { criarMotor } from './motor.mjs';
import { COMPAT_DE_PARTIDA } from './perfil.mjs';

const PASTA = path.dirname(fileURLToPath(import.meta.url));
export const PASTA_CAPTURAS = path.join(PASTA, 'capturas');
const CHAVE_DE_TESTE = 'chave-de-teste';
const CABECALHOS_SECRETOS = ['authorization', 'proxy-authorization', 'x-api-key', 'api-key', 'cookie', 'set-cookie'];

const AJUDA = `Uso: node pi/capturar-corpo.mjs [opções]

Roda o Pi contra o servidor falso, com o gravador no meio, e grava o corpo do primeiro e do
terceiro pedido das variantes chat e responses, mais um LEIA-ME.md com os campos, os cabeçalhos
e o efeito de cada campo compat. Não fala com a API real e não usa a chave de verdade.

Opções:
  --saida <pasta>        onde gravar (padrão: pi/capturas)
  --binario <pi>         comando ou caminho do Pi (padrão: pi)
  --sem-levantamento     grava só os quatro corpos e a lista de campos e cabeçalhos
  --ajuda                mostra este texto
`;

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formasDoCaminho(caminho) {
  const formas = new Set();
  for (const base of [caminho, (() => { try { return fs.realpathSync(caminho); } catch { return caminho; } })()]) {
    formas.add(base);
    formas.add(base.replace(/\\/g, '/'));
    formas.add(base.replace(/\//g, '\\'));
  }
  return [...formas].filter(Boolean);
}

function datasProximas(agora = new Date()) {
  const textos = new Set();
  for (const desvio of [-1, 0, 1]) {
    const d = new Date(agora.getTime() + desvio * 86400000);
    const dois = (n) => String(n).padStart(2, '0');
    for (const [ano, mes, dia] of [[d.getFullYear(), d.getMonth() + 1, d.getDate()], [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]]) {
      textos.add(`${ano}-${dois(mes)}-${dois(dia)}`);
      textos.add(`${dois(dia)}/${dois(mes)}/${ano}`);
      textos.add(`${dois(mes)}/${dois(dia)}/${ano}`);
    }
    textos.add(d.toDateString());
    for (const estilo of ['full', 'long', 'medium']) {
      for (const lingua of ['en-US', 'pt-BR']) textos.add(d.toLocaleDateString(lingua, { dateStyle: estilo }));
    }
  }
  return [...textos];
}

/**
 * Monta a lista de trocas que tiram de um corpo o que é da máquina e do dia:
 * a pasta de trabalho vira <pasta>, a pasta do pacote do Pi vira <pacote-do-pi>, outras pastas
 * temporárias viram <temporario>, a pasta do usuário vira <casa> e a data de hoje vira <data>.
 */
export function montarTrocas({ pastaTarefa, pastaPacote, pastasTemporarias = [], agora = new Date() }) {
  const trocas = [];
  const juntar = (caminho, marca) => {
    if (!caminho) return;
    for (const forma of formasDoCaminho(caminho)) trocas.push({ de: forma, para: marca });
  };
  juntar(pastaTarefa, '<pasta>');
  juntar(pastaPacote, '<pacote-do-pi>');
  for (const pasta of pastasTemporarias) juntar(pasta, '<temporario>');
  juntar(os.tmpdir(), '<temporario>');
  juntar(os.homedir(), '<casa>');
  trocas.sort((a, b) => b.de.length - a.de.length);
  return { caminhos: trocas, datas: datasProximas(agora) };
}

function limparTexto(texto, trocas) {
  let saida = texto;
  const semCaixa = process.platform === 'win32' ? 'gi' : 'g';
  for (const { de, para } of trocas.caminhos) saida = saida.replace(new RegExp(escaparRegex(de), semCaixa), para);
  for (const data of trocas.datas) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      saida = saida.replace(new RegExp(`${escaparRegex(data)}(T\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?(Z|[+-]\\d{2}:?\\d{2})?)?`, 'g'), '<data>');
    } else {
      saida = saida.replace(new RegExp(escaparRegex(data), 'g'), '<data>');
    }
  }
  return saida;
}

/**
 * Devolve uma cópia do valor com as trocas aplicadas em todos os textos, em qualquer profundidade.
 */
export function limparCorpo(valor, trocas) {
  if (typeof valor === 'string') return limparTexto(valor, trocas);
  if (Array.isArray(valor)) return valor.map((item) => limparCorpo(item, trocas));
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, limparCorpo(item, trocas)]));
  }
  return valor;
}

// Acha a pasta do pacote do Pi subindo a partir do arquivo de entrada.
function pastaDoPacote(entrada) {
  let pasta = path.dirname(entrada);
  for (let i = 0; i < 8; i += 1) {
    if (fs.existsSync(path.join(pasta, 'package.json'))) return pasta;
    const acima = path.dirname(pasta);
    if (acima === pasta) break;
    pasta = acima;
  }
  return null;
}

function valorDeCabecalho(nome, valor) {
  if (CABECALHOS_SECRETOS.includes(nome)) return null;
  let texto = String(valor);
  if (nome === 'host') texto = texto.replace(/:\d+$/, ':<porta>');
  if (nome === 'content-length') texto = '<tamanho>';
  return texto.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id da sessão>');
}

/**
 * Uma execução do Pi numa T1 curta contra gravador -> servidor falso.
 * Devolve os pedidos gravados (já sem caminhos de máquina), o resultado do motor e a verificação da tarefa.
 * `sufixoDaBase` é acrescentado à URL do gravador antes de ela ir ao motor.
 */
export async function rodarUma({ api, passos = 2, semente = 1, roteiro, opcoesMotor = {}, binario, sufixoDaBase = '' } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'captura-pi-'));
  const pastaTarefa = path.join(raiz, 'tarefa');
  fs.mkdirSync(pastaTarefa);
  const { prompt, gabarito } = gerarT1({ pasta: pastaTarefa, semente, passos });
  const chaveAntes = process.env.MARITACA_API_KEY;
  process.env.MARITACA_API_KEY = CHAVE_DE_TESTE;
  const servidor = await iniciarServidorFalso({ roteiro: roteiro ?? { modelo: 'cadeia', preambulo: true } });
  const gravador = await iniciarGravador({ destino: servidor.url, pasta: path.join(raiz, 'trafego') });
  let motor = null;
  try {
    motor = await criarMotor({
      pastaTarefa,
      baseUrl: `${gravador.url}${sufixoDaBase}`,
      api,
      modelo: 'S5',
      pastaRegistro: path.join(raiz, 'registro'),
      prazoMs: 120000,
      ...(binario ? { binario } : {}),
      ...opcoesMotor,
    });
    const resultado = await motor.enviar(prompt);
    const verificacao = verificarT1({ pasta: pastaTarefa, gabarito });
    const trocas = montarTrocas({ pastaTarefa, pastaPacote: pastaDoPacote(motor.comando.entrada), pastasTemporarias: [raiz] });
    const pastaTrafego = path.join(raiz, 'trafego');
    const pedidos = fs.existsSync(pastaTrafego)
      ? fs.readdirSync(pastaTrafego).filter((nome) => /^\d+\.json$/.test(nome)).sort().map((nome) => {
        const gravado = JSON.parse(fs.readFileSync(path.join(pastaTrafego, nome), 'utf8'));
        return {
          caminho: gravado.caminho,
          status: gravado.status,
          cabecalhos: gravado.cabecalhosPedido ?? {},
          corpo: limparCorpo(gravado.corpoPedido, trocas),
        };
      })
      : [];
    return { pedidos, resultado, verificacao };
  } finally {
    if (motor) await motor.fechar();
    await gravador.fechar();
    await servidor.fechar();
    if (chaveAntes === undefined) delete process.env.MARITACA_API_KEY;
    else process.env.MARITACA_API_KEY = chaveAntes;
    fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const SEM_COMPAT = {
  chat: Object.fromEntries(Object.keys(COMPAT_DE_PARTIDA.chat).map((campo) => [campo, null])),
  responses: Object.fromEntries(Object.keys(COMPAT_DE_PARTIDA.responses).map((campo) => [campo, null])),
};

function sonda(id, api, descricao, extra = {}) {
  const { compat, roteiro, ...resto } = extra;
  return { id, api, descricao, roteiro, opcoesMotor: { compat: { ...SEM_COMPAT[api], ...(compat ?? {}) }, ...resto } };
}

// O `reasoning` de cada nível sem o campo `summary`, para o campo samplingParamsByThinkingLevel do modelo.
const RACIOCINIO_POR_NIVEL = Object.fromEntries(['minimal', 'low', 'medium', 'high'].map((nivel) => [nivel, { reasoning: { effort: nivel } }]));
// O mesmo com a entrada `xhigh`, e com as entradas `xhigh` e `max`.
const RACIOCINIO_ATE_XHIGH = { ...RACIOCINIO_POR_NIVEL, xhigh: { reasoning: { effort: 'xhigh' } } };
const RACIOCINIO_ATE_MAX = { ...RACIOCINIO_ATE_XHIGH, max: { reasoning: { effort: 'max' } } };
// O `thinkingLevelMap` que o perfil grava, mais a entrada `max`, que faz o Pi usar esse nível no modelo.
const MAPA_COM_MAX = { off: 'none', minimal: 'minimal', low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' };

// Cada sonda muda uma coisa só em relação à primeira da sua API, que roda sem nenhum campo compat.
export const SONDAS = [
  sonda('R0', 'responses', 'sem nenhum campo `compat` (referência)'),
  sonda('R1', 'responses', '`supportsDeveloperRole: false`', { compat: { supportsDeveloperRole: false } }),
  sonda('R2', 'responses', '`promptCacheKeyMode: "disabled"`', { compat: { promptCacheKeyMode: 'disabled' } }),
  sonda('R3', 'responses', '`supportsLongCacheRetention: false`', { compat: { supportsLongCacheRetention: false } }),
  sonda('R4', 'responses', '`sessionAffinityFormat: "openai-nosession"`', { compat: { sessionAffinityFormat: 'openai-nosession' } }),
  sonda('R5', 'responses', '`sessionAffinityFormat: "openrouter"`', { compat: { sessionAffinityFormat: 'openrouter' } }),
  sonda('R6', 'responses', '`supportsMaxOutputTokens: false`', { compat: { supportsMaxOutputTokens: false } }),
  sonda('R7', 'responses', '`supportsStrictMode: true`', { compat: { supportsStrictMode: true } }),
  sonda('R8', 'responses', '`supportsStrictMode: false`', { compat: { supportsStrictMode: false } }),
  sonda('R9', 'responses', 'os campos de partida do kit juntos', { compat: COMPAT_DE_PARTIDA.responses }),
  sonda('R10', 'responses', 'nível `off`', { nivel: 'off' }),
  sonda('R11', 'responses', 'nível `minimal`', { nivel: 'minimal' }),
  sonda('R12', 'responses', 'nível `xhigh`', { nivel: 'xhigh' }),
  sonda('R13', 'responses', '`samplingParams: { reasoning: { effort: "high" } }` no modelo', { modelos: [{ id: 'S5', samplingParams: { reasoning: { effort: 'high' } } }] }),
  sonda('R14', 'responses', 'base sem `/v1` no fim', { baseExata: true }),
  sonda('R15', 'responses', 'servidor devolve raciocínio cifrado e `phase`', { roteiro: { modelo: 'cadeia', preambulo: true, raciocinio: 'cifrado', fase: true } }),
  sonda('R16', 'responses', 'servidor devolve raciocínio em texto', { roteiro: { modelo: 'cadeia', preambulo: true, raciocinio: 'texto' } }),
  sonda('R17', 'responses', '`samplingParamsByThinkingLevel` com `reasoning: { effort }` em `minimal`, `low`, `medium` e `high`, no nível `high`', { modelos: [{ id: 'S5', samplingParamsByThinkingLevel: RACIOCINIO_POR_NIVEL }] }),
  sonda('R18', 'responses', 'o mesmo `samplingParamsByThinkingLevel`, no nível `minimal`', { modelos: [{ id: 'S5', samplingParamsByThinkingLevel: RACIOCINIO_POR_NIVEL }], nivel: 'minimal' }),
  sonda('R19', 'responses', 'o mesmo `samplingParamsByThinkingLevel`, no nível `off`', { modelos: [{ id: 'S5', samplingParamsByThinkingLevel: RACIOCINIO_POR_NIVEL }], nivel: 'off' }),
  sonda('R20', 'responses', 'o `samplingParams` da R13, no nível `minimal`', { modelos: [{ id: 'S5', samplingParams: { reasoning: { effort: 'high' } } }], nivel: 'minimal' }),
  sonda('R21', 'responses', '`samplingParamsByThinkingLevel` com `reasoning: { effort }` em `minimal`, `low`, `medium`, `high` e `xhigh`, no nível `low`', { modelos: [{ id: 'S5', samplingParamsByThinkingLevel: RACIOCINIO_ATE_XHIGH }], nivel: 'low' }),
  sonda('R22', 'responses', 'o `samplingParamsByThinkingLevel` da R21, no nível `medium`', { modelos: [{ id: 'S5', samplingParamsByThinkingLevel: RACIOCINIO_ATE_XHIGH }], nivel: 'medium' }),
  sonda('R23', 'responses', 'o `samplingParamsByThinkingLevel` da R21, no nível `xhigh`', { modelos: [{ id: 'S5', samplingParamsByThinkingLevel: RACIOCINIO_ATE_XHIGH }], nivel: 'xhigh' }),
  sonda('R24', 'responses', 'o `samplingParamsByThinkingLevel` da R17 (sem a entrada `xhigh`), no nível `xhigh`', { modelos: [{ id: 'S5', samplingParamsByThinkingLevel: RACIOCINIO_POR_NIVEL }], nivel: 'xhigh' }),
  sonda('R25a', 'responses', 'nível `max`, com o `thinkingLevelMap` do perfil do kit (que vai até `xhigh`)', { nivel: 'max' }),
  sonda('R25b', 'responses', 'o `samplingParamsByThinkingLevel` da R21 mais uma entrada `max`, no nível `max`, com o `thinkingLevelMap` do perfil do kit', { modelos: [{ id: 'S5', samplingParamsByThinkingLevel: RACIOCINIO_ATE_MAX }], nivel: 'max' }),
  sonda('R25c', 'responses', '`thinkingLevelMap` com a entrada `max: "max"`, no nível `max`', { modelos: [{ id: 'S5', thinkingLevelMap: MAPA_COM_MAX }], nivel: 'max' }),
  sonda('R25d', 'responses', 'o `thinkingLevelMap` da R25c e o `samplingParamsByThinkingLevel` da R25b, no nível `max`', { modelos: [{ id: 'S5', thinkingLevelMap: MAPA_COM_MAX, samplingParamsByThinkingLevel: RACIOCINIO_ATE_MAX }], nivel: 'max' }),
  sonda('R25e', 'responses', 'o `thinkingLevelMap` da R25c e o `samplingParamsByThinkingLevel` da R21 (sem a entrada `max`), no nível `max`', { modelos: [{ id: 'S5', thinkingLevelMap: MAPA_COM_MAX, samplingParamsByThinkingLevel: RACIOCINIO_ATE_XHIGH }], nivel: 'max' }),
  sonda('C0', 'chat', 'sem nenhum campo `compat` (referência)'),
  sonda('C1', 'chat', '`supportsStore: false`', { compat: { supportsStore: false } }),
  sonda('C2', 'chat', '`supportsStore: true`', { compat: { supportsStore: true } }),
  sonda('C3', 'chat', '`supportsDeveloperRole: false`', { compat: { supportsDeveloperRole: false } }),
  sonda('C4', 'chat', '`supportsDeveloperRole: true`', { compat: { supportsDeveloperRole: true } }),
  sonda('C5', 'chat', '`supportsReasoningEffort: true`', { compat: { supportsReasoningEffort: true } }),
  sonda('C6', 'chat', '`supportsReasoningEffort: false`', { compat: { supportsReasoningEffort: false } }),
  sonda('C7', 'chat', '`maxTokensField: "max_completion_tokens"`', { compat: { maxTokensField: 'max_completion_tokens' } }),
  sonda('C8', 'chat', '`maxTokensField: "max_tokens"`', { compat: { maxTokensField: 'max_tokens' } }),
  sonda('C9', 'chat', '`supportsUsageInStreaming: false`', { compat: { supportsUsageInStreaming: false } }),
  sonda('C10', 'chat', 'os campos de partida do kit juntos', { compat: COMPAT_DE_PARTIDA.chat }),
  sonda('C11', 'chat', 'nível `off`', { nivel: 'off' }),
  sonda('C12', 'chat', 'nível `xhigh`', { nivel: 'xhigh' }),
  sonda('C13', 'chat', 'base com `/v1` no fim', { baseComV1: true }),
  sonda('C14', 'chat', 'servidor devolve raciocínio em texto (`reasoning_content`)', { roteiro: { modelo: 'cadeia', preambulo: true, raciocinio: 'texto' } }),
];

function semListas(corpo) {
  const saida = {};
  for (const [campo, valor] of Object.entries(corpo ?? {})) {
    if (campo === 'messages' || campo === 'input' || campo === 'tools') continue;
    saida[campo] = valor;
  }
  return saida;
}

function mascararIds(texto) {
  return texto.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id da sessão>');
}

function resumirItem(item) {
  if (item.type === 'reasoning') {
    const partes = [];
    if (typeof item.encrypted_content === 'string') partes.push('encrypted_content');
    if (Array.isArray(item.content) && item.content.length > 0) partes.push(`content[${item.content.map((c) => c.type).join(',')}]`);
    if (Array.isArray(item.summary)) partes.push(`summary[${item.summary.length}]`);
    return `reasoning(${partes.join(', ')})`;
  }
  if (item.type === 'message') return `message(${item.role}${item.phase ? `, phase=${item.phase}` : ''}${item.id ? ', id' : ''})`;
  if (item.type) return item.type;
  const campos = Object.keys(item).filter((c) => c !== 'role').sort();
  return `${item.role}(${campos.join(', ')})`;
}

function resumirPedido(execucao) {
  const primeiro = execucao.pedidos[0];
  const terceiro = execucao.pedidos[2];
  const corpo = primeiro?.corpo ?? {};
  const itens = corpo.input ?? corpo.messages ?? [];
  const ferramenta = corpo.tools?.[0] ?? null;
  const historico = terceiro ? (terceiro.corpo.input ?? terceiro.corpo.messages ?? []) : [];
  return {
    caminho: primeiro?.caminho ?? null,
    concluiu: execucao.verificacao.concluida,
    encerramento: execucao.resultado.encerramento,
    campos: Object.keys(corpo),
    valores: semListas(corpo),
    papelDoSistema: itens[0]?.role ?? null,
    camposDaFerramenta: ferramenta ? Object.keys(ferramenta) : [],
    cabecalhos: Object.keys(primeiro?.cabecalhos ?? {}),
    historico: historico.slice(1).map(resumirItem),
  };
}

function diferencas(resumo, referencia) {
  const linhas = [];
  if (resumo.caminho !== referencia.caminho) linhas.push(`rota \`${resumo.caminho}\` no lugar de \`${referencia.caminho}\``);
  const aMais = resumo.campos.filter((c) => !referencia.campos.includes(c));
  const aMenos = referencia.campos.filter((c) => !resumo.campos.includes(c));
  for (const campo of aMais) linhas.push(`entra \`${campo}: ${mascararIds(JSON.stringify(resumo.valores[campo]))}\``);
  for (const campo of aMenos) linhas.push(`sai \`${campo}\``);
  for (const campo of resumo.campos) {
    if (!referencia.campos.includes(campo) || !(campo in resumo.valores)) continue;
    const novo = mascararIds(JSON.stringify(resumo.valores[campo]));
    const velho = mascararIds(JSON.stringify(referencia.valores[campo]));
    if (novo !== velho) linhas.push(`\`${campo}\` passa de \`${velho}\` para \`${novo}\``);
  }
  if (resumo.papelDoSistema !== referencia.papelDoSistema) linhas.push(`o texto de sistema vai com papel \`${resumo.papelDoSistema}\` no lugar de \`${referencia.papelDoSistema}\``);
  const ferramentaAMais = resumo.camposDaFerramenta.filter((c) => !referencia.camposDaFerramenta.includes(c));
  const ferramentaAMenos = referencia.camposDaFerramenta.filter((c) => !resumo.camposDaFerramenta.includes(c));
  for (const campo of ferramentaAMais) linhas.push(`cada ferramenta ganha o campo \`${campo}\``);
  for (const campo of ferramentaAMenos) linhas.push(`cada ferramenta perde o campo \`${campo}\``);
  const cabAMais = resumo.cabecalhos.filter((c) => !referencia.cabecalhos.includes(c));
  const cabAMenos = referencia.cabecalhos.filter((c) => !resumo.cabecalhos.includes(c));
  for (const nome of cabAMais) linhas.push(`entra o cabeçalho \`${nome}\``);
  for (const nome of cabAMenos) linhas.push(`sai o cabeçalho \`${nome}\``);
  return linhas;
}

/**
 * Roda as sondas uma por vez e devolve, para cada uma, o resumo do primeiro pedido e as diferenças
 * em relação à sonda de referência da mesma API.
 */
export async function levantarCompat({ binario, sondas = SONDAS, aoRodar } = {}) {
  const resultados = [];
  const referencias = {};
  for (const item of sondas) {
    const { baseComV1, ...opcoesMotor } = item.opcoesMotor;
    const execucao = await rodarUma({ api: item.api, passos: 1, semente: 3, roteiro: item.roteiro, opcoesMotor, binario, sufixoDaBase: baseComV1 ? '/v1' : '' });
    const resumo = resumirPedido(execucao);
    if (!referencias[item.api]) referencias[item.api] = resumo;
    resultados.push({ id: item.id, api: item.api, descricao: item.descricao, resumo, diferencas: diferencas(resumo, referencias[item.api]) });
    if (aoRodar) aoRodar(item, resumo);
  }
  return resultados;
}

function tabela(cabecalho, linhas) {
  const saida = [`| ${cabecalho.join(' | ')} |`, `|${cabecalho.map(() => '---').join('|')}|`];
  for (const linha of linhas) saida.push(`| ${linha.map((celula) => String(celula).replace(/\|/g, '\\|')).join(' | ')} |`);
  return saida.join('\n');
}

function descreverValor(valor) {
  if (Array.isArray(valor)) {
    const simples = valor.every((v) => v === null || typeof v !== 'object');
    return simples && JSON.stringify(valor).length <= 80 ? `\`${JSON.stringify(valor)}\`` : `lista com ${valor.length} itens`;
  }
  if (valor && typeof valor === 'object') {
    const texto = JSON.stringify(valor);
    return texto.length <= 80 ? `\`${texto}\`` : `objeto com os campos ${Object.keys(valor).map((c) => `\`${c}\``).join(', ')}`;
  }
  return `\`${mascararIds(JSON.stringify(valor))}\``;
}

// Diz, a partir dos pedidos gravados, se os cabeçalhos de sessão repetem o mesmo valor ao longo da execução.
function fraseDaSessao(pedidos) {
  const nomes = ['session-id', 'x-client-request-id'].filter((nome) => nome in (pedidos[0]?.cabecalhos ?? {}));
  if (nomes.length === 0) return 'Nenhum cabeçalho de sessão foi enviado na variante `responses`.';
  const valores = new Set();
  for (const pedido of pedidos) for (const nome of nomes) valores.add(pedido.cabecalhos[nome]);
  const lista = nomes.map((nome) => `\`${nome}\``).join(' e ');
  return valores.size === 1
    ? `Na variante \`responses\`, ${lista} levaram o mesmo identificador nos ${pedidos.length} pedidos da execução.`
    : `Na variante \`responses\`, ${lista} levaram ${valores.size} valores diferentes nos ${pedidos.length} pedidos da execução.`;
}

function versaoDoPi(cabecalhos) {
  const achado = /pi\/([0-9][0-9A-Za-z.+-]*)/.exec(String(cabecalhos['user-agent'] ?? ''));
  return achado ? achado[1] : 'desconhecida';
}

/**
 * Monta o texto do LEIA-ME das capturas a partir das duas execuções principais e do levantamento.
 */
export function montarLeiaMe({ capturas, levantamento }) {
  const partes = [];
  const versao = versaoDoPi(capturas.chat.pedidos[0]?.cabecalhos ?? {});
  partes.push(`# Capturas do corpo dos pedidos do Pi

Esta pasta guarda o que o Pi ${versao} manda no fio quando fala com um serviço no padrão da OpenAI configurado como o provedor \`maritaca\` do kit. Tudo foi capturado contra o servidor falso, com o gravador no meio. Nenhum pedido foi à API real.

Este arquivo e os quatro corpos são gerados por \`capturar-corpo.mjs\`. Para refazer, a partir da pasta \`kit/\`:

\`\`\`
node pi/capturar-corpo.mjs
\`\`\`

O texto descreve o que o Pi envia. Ele não diz o que o serviço real aceita: isso se descobre com as sondas contra a API.

## Arquivos

| Arquivo | O que é |
|---|---|
| \`corpo-chat-1.json\` | primeiro pedido da variante \`chat\` (só o texto de sistema, a mensagem do usuário e as ferramentas) |
| \`corpo-chat-3.json\` | terceiro pedido da variante \`chat\` (já com duas respostas do modelo e dois resultados de ferramenta no histórico) |
| \`corpo-responses-1.json\` | primeiro pedido da variante \`responses\` |
| \`corpo-responses-3.json\` | terceiro pedido da variante \`responses\` |

Nos corpos, a pasta de trabalho aparece como \`<pasta>\`, a pasta onde o Pi está instalado como \`<pacote-do-pi>\` e a data do dia, quando o Pi a manda, como \`<data>\`. O resto está como saiu.

A tarefa usada é uma cadeia de 2 passos (\`tarefas/t1.mjs\`, semente 1), com o modelo \`cadeia\` do servidor falso escrevendo uma frase antes de cada chamada. O perfil é o que \`perfil.mjs\` grava, com os campos \`compat\` de partida, nível de raciocínio \`high\` e as ferramentas \`read\`, \`write\`, \`edit\`, \`ls\`, \`grep\` e \`find\`.`);

  const linhasDeRota = [];
  const achar = (id) => levantamento?.find((r) => r.id === id)?.resumo.caminho;
  linhasDeRota.push(['`chat`', '`openai-completions`', '`<base>`', `\`${capturas.chat.pedidos[0]?.caminho}\``]);
  if (achar('C13')) linhasDeRota.push(['`chat`', '`openai-completions`', '`<base>/v1`', `\`${achar('C13')}\``]);
  if (achar('R14')) linhasDeRota.push(['`responses`', '`openai-responses`', '`<base>`', `\`${achar('R14')}\``]);
  linhasDeRota.push(['`responses`', '`openai-responses`', '`<base>/v1`', `\`${capturas.responses.pedidos[0]?.caminho}\``]);
  partes.push(`## Que base faz o Pi chamar cada rota

O Pi junta o \`baseUrl\` do \`models.json\` com um final fixo: \`/chat/completions\` na API \`openai-completions\` e \`/responses\` na API \`openai-responses\`. Ele não acrescenta \`/v1\` por conta própria.

${tabela(['Variante do kit', '`api` no `models.json`', '`baseUrl` no `models.json`', 'Rota chamada'], linhasDeRota)}

Para o Pi chamar \`/v1/responses\`, o \`baseUrl\` tem de terminar em \`/v1\`. Com a base da Maritaca isso dá:

| Variante | \`baseUrl\` | Pedido que sai |
|---|---|---|
| \`chat\` | \`https://chat.maritaca.ai/api\` | \`POST https://chat.maritaca.ai/api/chat/completions\` |
| \`responses\` | \`https://chat.maritaca.ai/api/v1\` | \`POST https://chat.maritaca.ai/api/v1/responses\` |

\`criarPerfilPi\` recebe sempre a base que termina em \`/api\` (ou a URL do gravador) e acrescenta o \`/v1\` sozinho na variante \`responses\`.`);

  for (const api of ['chat', 'responses']) {
    const linhas = [];
    for (const n of [1, 3]) {
      const corpo = capturas[api].pedidos[n - 1]?.corpo ?? {};
      for (const [campo, valor] of Object.entries(corpo)) {
        const existente = linhas.find((l) => l[0] === `\`${campo}\``);
        if (existente) existente[n === 1 ? 1 : 2] = descreverValor(valor);
        else linhas.push([`\`${campo}\``, n === 1 ? descreverValor(valor) : 'ausente', n === 3 ? descreverValor(valor) : 'ausente']);
      }
    }
    partes.push(`## Campos de primeiro nível, variante \`${api}\`

Rota: \`POST ${capturas[api].pedidos[0]?.caminho}\`.

${tabela(['Campo', `\`corpo-${api}-1.json\``, `\`corpo-${api}-3.json\``], linhas)}`);
  }

  const nomes = [];
  for (const api of ['chat', 'responses']) {
    for (const nome of Object.keys(capturas[api].pedidos[0]?.cabecalhos ?? {})) if (!nomes.includes(nome)) nomes.push(nome);
  }
  const linhasDeCabecalho = nomes.map((nome) => {
    const celula = (api) => {
      const cabecalhos = capturas[api].pedidos[0]?.cabecalhos ?? {};
      if (!(nome in cabecalhos)) return 'não vai';
      const valor = valorDeCabecalho(nome, cabecalhos[nome]);
      return valor === null ? 'vai (segredo, valor não mostrado)' : `\`${valor}\``;
    };
    return [`\`${nome}\``, celula('chat'), celula('responses')];
  });
  partes.push(`## Cabeçalhos enviados

Cabeçalhos do primeiro pedido de cada variante, como chegaram ao gravador. O valor do \`authorization\` leva a chave e nunca é gravado. Os valores de sistema, versão e arquitetura são os da máquina que rodou a captura.

${tabela(['Cabeçalho', '`chat`', '`responses`'], linhasDeCabecalho)}

${fraseDaSessao(capturas.responses.pedidos)}`);

  if (levantamento) {
    const porApi = (api) => levantamento.filter((r) => r.api === api);
    const linhasDe = (api) => porApi(api).slice(1).map((r) => [
      r.id,
      r.descricao,
      r.diferencas.length > 0 ? r.diferencas.join('; ') : 'nenhuma diferença no primeiro pedido',
      r.resumo.concluiu ? 'sim' : `não (${r.resumo.encerramento})`,
    ]);
    const refR = porApi('responses')[0]?.resumo;
    const refC = porApi('chat')[0]?.resumo;
    const historico = (id) => levantamento.find((r) => r.id === id)?.resumo.historico ?? [];
    partes.push(`## Levantamento da variante \`responses\`

Cada linha abaixo é uma execução do Pi numa cadeia de 1 passo, mudando uma coisa só em relação à referência. A referência (R0) é o provedor sem nenhum campo \`compat\`, que mostra o que o Pi faz por padrão com um provedor próprio na API \`openai-responses\`.

Na referência o Pi manda para \`${refR?.caminho}\` um corpo com os campos ${refR?.campos.map((c) => `\`${c}\``).join(', ')}:

${tabela(['Campo', 'Valor na referência'], Object.entries(refR?.valores ?? {}).map(([campo, valor]) => [`\`${campo}\``, descreverValor(valor)]))}

Pontos que valem para todas as execuções da variante:

- O texto de sistema vai como primeiro item de \`input\`, com papel \`${refR?.papelDoSistema}\` na referência. O Pi não usa o campo \`instructions\`.
- \`stream\` é sempre \`true\` e \`store\` é sempre \`false\`.
- Com raciocínio ligado, vão \`reasoning: { effort, summary: "auto" }\` e \`include: ["reasoning.encrypted_content"]\`.
- As ferramentas vão no formato achatado da Responses, com os campos ${refR?.camposDaFerramenta.map((c) => `\`${c}\``).join(', ')}.
- Cabeçalhos além dos da variante \`chat\`: ${refR?.cabecalhos.filter((c) => !refC?.cabecalhos.includes(c)).map((c) => `\`${c}\``).join(', ') || 'nenhum'}.

### O que cada campo muda

${tabela(['Sonda', 'Mudança', 'Diferença no primeiro pedido, contra a referência', 'Tarefa concluída'], linhasDe('responses'))}

### O que nenhum campo \`compat\` desliga

- A lista de campos \`compat\` da documentação do Pi não tem chave para \`store: false\`, \`stream: true\` nem \`include\`. Nas sondas, \`include\` só saiu com o nível \`off\` (R10).
- \`summary: "auto"\` dentro de \`reasoning\` também não tem chave. A sonda R13 mostra um contorno: no nível \`high\`, o campo \`samplingParams\` do modelo troca o \`reasoning\` inteiro do corpo. A sonda R20 repete a R13 com outro nível escolhido no Pi. As sondas R17 a R19 e R21 a R23 fazem a troca por nível, com \`samplingParamsByThinkingLevel\`. A troca só acontece no nível que tem entrada no campo: num nível sem entrada, o Pi manda o \`reasoning\` de sempre, com \`summary: "auto"\` (R24, R25e). O campo não tira o \`include\` (R21 a R25e). A tabela mostra o que saiu em cada uma.
- O Pi aceita o nível \`max\` na linha de comando, mas só o usa num modelo cujo \`thinkingLevelMap\` tenha a entrada \`max\`. O perfil do kit vai até \`xhigh\`. Com ele, pedir \`max\` dá o mesmo corpo que pedir \`xhigh\`, e a entrada do \`samplingParamsByThinkingLevel\` que vale é a de \`xhigh\` (R25a, R25b). Com \`max: "max"\` no \`thinkingLevelMap\`, sai \`effort: "max"\`, e a entrada que vale é a de \`max\` (R25c, R25d).
- Nenhum dos valores testados de \`sessionAffinityFormat\` tira todos os cabeçalhos de sessão: \`openai-nosession\` tira \`session-id\` e deixa \`x-client-request-id\` (R4); \`openrouter\` troca os dois por \`x-session-id\` (R5).
- Os cabeçalhos \`x-stainless-*\` e o \`user-agent\` apareceram em todas as sondas, com os mesmos nomes.

### Devolução do raciocínio e da fase

Terceiro pedido, item a item depois do texto de sistema, quando o servidor devolve raciocínio:

- Raciocínio cifrado e \`phase\` (R15): ${historico('R15').map((i) => `\`${i}\``).join(', ')}.
- Raciocínio em texto (R16): ${historico('R16').map((i) => `\`${i}\``).join(', ')}.
- Sem raciocínio (R0): ${historico('R0').map((i) => `\`${i}\``).join(', ')}.

O Pi devolve cada item \`reasoning\` antes da mensagem e da chamada da mesma resposta, com o conteúdo cifrado ou o texto que recebeu, e devolve a mensagem com o \`id\` e a \`phase\` que o servidor mandou.

### Campos de partida do kit na variante \`responses\`

\`perfil.mjs\` grava \`${JSON.stringify(COMPAT_DE_PARTIDA.responses)}\`. O motivo de cada um:

- \`supportsDeveloperRole: false\`: o texto de sistema vai com papel \`system\`, igual à variante \`chat\`.
- \`promptCacheKeyMode: "disabled"\`: tira \`prompt_cache_key\`, um campo que a documentação da Maritaca não lista.
- \`supportsLongCacheRetention: false\`: não mudou o pedido nas sondas (R3). Pela documentação do Pi, ele desliga a retenção longa do cache, que só entraria com o cache longo ligado; esse caso não foi exercitado aqui.

A sonda R9 mostra o corpo com os três juntos. São pontos de partida: o que o serviço real aceita ou recusa sai das sondas contra a API, e a opção \`compat\` de \`criarPerfilPi\` e do motor troca qualquer um deles.

## Levantamento da variante \`chat\`

A referência (C0) é o provedor sem nenhum campo \`compat\`. Nela o Pi manda para \`${refC?.caminho}\` um corpo com os campos ${refC?.campos.map((c) => `\`${c}\``).join(', ')}:

${tabela(['Campo', 'Valor na referência'], Object.entries(refC?.valores ?? {}).map(([campo, valor]) => [`\`${campo}\``, descreverValor(valor)]))}

O texto de sistema vai como primeira mensagem, com papel \`${refC?.papelDoSistema}\` na referência. As ferramentas vão no formato da Chat Completions, com os campos ${refC?.camposDaFerramenta.map((c) => `\`${c}\``).join(', ')}.

${tabela(['Sonda', 'Mudança', 'Diferença no primeiro pedido, contra a referência', 'Tarefa concluída'], linhasDe('chat'))}

Terceiro pedido quando o servidor devolve raciocínio em texto (C14), mensagem a mensagem depois do texto de sistema: ${historico('C14').map((i) => `\`${i}\``).join(', ')}. Sem raciocínio (C0): ${historico('C0').map((i) => `\`${i}\``).join(', ')}.

## Limites deste levantamento

- O servidor falso aceita qualquer campo. Uma execução concluída aqui mostra que o Pi e o formato combinam, e mais nada.
- Cada sonda rodou uma vez. O corpo que o Pi monta não depende de sorteio, então uma vez basta para ver os campos.
- Só o primeiro e o terceiro pedidos foram olhados. Compactação, troca de modelo no meio da sessão e repetição depois de erro ficam fora.
- Vale para a versão do Pi indicada no topo. Em outra versão, rode de novo. As sondas R21 a R25e foram repetidas com o Pi 1.11.0 e deram o mesmo resultado.`);
  }
  return `${partes.join('\n\n')}\n`;
}

/**
 * Faz a captura inteira e grava os quatro corpos e o LEIA-ME em `pastaSaida`.
 * Devolve { arquivos, capturas, levantamento }.
 */
export async function capturarCorpos({ pastaSaida = PASTA_CAPTURAS, binario, comLevantamento = true, aoRodar } = {}) {
  const capturas = {};
  for (const api of ['chat', 'responses']) {
    capturas[api] = await rodarUma({ api, passos: 2, semente: 1, binario });
    if (capturas[api].pedidos.length < 3) {
      throw new Error(`A variante ${api} fez ${capturas[api].pedidos.length} pedidos; a captura precisa de 3. Encerramento: ${capturas[api].resultado.encerramento}. ${capturas[api].resultado.erro ?? ''}`);
    }
    if (aoRodar) aoRodar({ id: `captura-${api}`, api, descricao: 'captura dos corpos' }, null);
  }
  const levantamento = comLevantamento ? await levantarCompat({ binario, aoRodar }) : null;
  fs.mkdirSync(pastaSaida, { recursive: true });
  const arquivos = [];
  for (const api of ['chat', 'responses']) {
    for (const n of [1, 3]) {
      const arquivo = path.join(pastaSaida, `corpo-${api}-${n}.json`);
      fs.writeFileSync(arquivo, `${JSON.stringify(capturas[api].pedidos[n - 1].corpo, null, 2)}\n`);
      arquivos.push(arquivo);
    }
  }
  const leiaMe = path.join(pastaSaida, 'LEIA-ME.md');
  fs.writeFileSync(leiaMe, montarLeiaMe({ capturas, levantamento }));
  arquivos.push(leiaMe);
  return { arquivos, capturas, levantamento };
}

export async function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  const opcoes = { comLevantamento: true };
  for (let i = 0; i < argumentos.length; i += 1) {
    const argumento = argumentos[i];
    if (argumento === '--ajuda' || argumento === '-h') {
      saida.write(AJUDA);
      return 0;
    }
    if (argumento === '--sem-levantamento') {
      opcoes.comLevantamento = false;
    } else if (argumento === '--saida' || argumento === '--binario') {
      const valor = argumentos[i + 1];
      if (valor === undefined) {
        erro.write(`Falta o valor de ${argumento}.\n`);
        return 2;
      }
      opcoes[argumento === '--saida' ? 'pastaSaida' : 'binario'] = argumento === '--saida' ? path.resolve(valor) : valor;
      i += 1;
    } else {
      erro.write(`Opção desconhecida: ${argumento}\n${AJUDA}`);
      return 2;
    }
  }
  try {
    const { arquivos } = await capturarCorpos({
      ...opcoes,
      aoRodar: (item) => erro.write(`feito: ${item.id}\n`),
    });
    for (const arquivo of arquivos) saida.write(`${path.relative(process.cwd(), arquivo)}\n`);
    return 0;
  } catch (falha) {
    erro.write(`Erro: ${falha.message}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await executarLinhaDeComando(process.argv.slice(2));
}
