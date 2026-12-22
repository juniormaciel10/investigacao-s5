// Motor da bancada sobre o Pi de verdade: um processo `pi --mode json` por mensagem do usuário,
// com perfil, sessões e pasta de usuário isolados.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import { lerChave } from '../comum/chave.mjs';
import { fileURLToPath } from 'node:url';
import { criarPerfilPi, PROVEDOR } from './perfil.mjs';
import { conferirRetomada, variaveisDaRetomada } from './retomada/gatilho.mjs';
import { variaveisDaCerca } from './cerca/decidir.mjs';

// Extensão da retomada: refaz o pedido quando o modelo encerra o turno com um anúncio. Não registra ferramenta.
export const EXTENSAO_RETOMADA = fileURLToPath(new URL('./retomada/retomada.ts', import.meta.url));

// Extensão da cerca: barra as chamadas das ferramentas nativas de arquivo que saem da pasta da tarefa. Não registra ferramenta.
export const EXTENSAO_CERCA = fileURLToPath(new URL('./cerca/cerca.ts', import.meta.url));

// Extensão das ferramentas da tarefa: registra as ferramentas que a tarefa da bancada traz.
export const EXTENSAO_TAREFA = fileURLToPath(new URL('./tarefa/ferramentas-da-tarefa.ts', import.meta.url));

export const FERRAMENTAS_PADRAO = ['read', 'write', 'edit', 'ls', 'grep', 'find'];

// Com extensões, uma lista de nomes em --tools deixaria de fora as ferramentas que elas registram.
// Esta forma parte da seleção padrão do Pi (read, bash, edit, write e as ferramentas das extensões),
// tira o shell e acrescenta as outras nativas.
export const FERRAMENTAS_COM_EXTENSOES = ['-bash', '-powershell', '+ls', '+grep', '+find'];

/**
 * Escolhe a lista de --tools.
 * pedidas: a opção `ferramentas` do motor, ou undefined. comFerramenta: quantas extensões que registram
 * ferramenta vão ser carregadas, fora a das ferramentas da tarefa. nomesDaTarefa: os nomes das ferramentas da tarefa.
 * Sem `pedidas` e sem extensão que registra ferramenta, vale a lista de nomes do Pi limpo, com os nomes da
 * tarefa no fim: o pedido sai com as nativas na mesma ordem e as ferramentas da tarefa depois delas.
 * Com extensão que registra ferramenta, vale a forma que parte da seleção padrão do Pi, que já deixa entrar
 * as ferramentas de todas as extensões. Uma lista de nomes em `pedidas` ganha os nomes da tarefa que faltarem;
 * uma lista só de entradas +nome e -nome fica como veio, porque não tira as ferramentas das extensões.
 */
export function escolherFerramentas({ pedidas, comFerramenta = 0, nomesDaTarefa = [] } = {}) {
  if (pedidas !== undefined && pedidas !== null) {
    if (!Array.isArray(pedidas) || pedidas.length === 0) return pedidas;
    if (pedidas.every((nome) => typeof nome === 'string' && /^[+-]/.test(nome))) return pedidas;
    return [...pedidas, ...nomesDaTarefa.filter((nome) => !pedidas.includes(nome))];
  }
  if (comFerramenta > 0) return FERRAMENTAS_COM_EXTENSOES;
  return nomesDaTarefa.length > 0 ? [...FERRAMENTAS_PADRAO, ...nomesDaTarefa] : FERRAMENTAS_PADRAO;
}

const NIVEIS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const NOME_DO_PACOTE = ['@earendil-works', 'pi-coding-agent'];

// Variável de ambiente que escolhe o Pi quando a opção `binario` não vem.
export const VARIAVEL_DO_BINARIO = 'KIT_BINARIO_DO_PI';

/**
 * Escolhe o binário do Pi: a opção `binario`, senão a variável KIT_BINARIO_DO_PI, senão o comando `pi` do PATH.
 * Opção ou variável vazia não conta.
 */
export function escolherBinario(binario, ambiente = process.env) {
  if (binario !== undefined && binario !== null && binario !== '') return binario;
  const doAmbiente = ambiente[VARIAVEL_DO_BINARIO];
  return typeof doAmbiente === 'string' && doAmbiente.trim() !== '' ? doAmbiente.trim() : 'pi';
}

/**
 * Lê a versão do Pi no package.json do pacote em que está o arquivo de entrada (o campo `entrada` de
 * resolverBinarioPi). Devolve o texto da versão, ou null quando o arquivo não está dentro do pacote do Pi.
 */
export function lerVersaoDoPi(entrada) {
  let pasta = path.dirname(path.resolve(entrada));
  for (;;) {
    try {
      const dados = JSON.parse(fs.readFileSync(path.join(pasta, 'package.json'), 'utf8'));
      if (dados.name === NOME_DO_PACOTE.join('/')) return typeof dados.version === 'string' ? dados.version : null;
    } catch {
      // sem package.json legível nesta pasta: sobe um nível
    }
    const pai = path.dirname(pasta);
    if (pai === pasta) return null;
    pasta = pai;
  }
}

// Variáveis do sistema que o processo do Pi recebe além de PATH e da chave.
const VARIAVEIS_DE_SISTEMA = [
  'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'PATHEXT', 'OS',
  'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)',
  'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', 'SHELL',
];

function ehWindows() {
  return process.platform === 'win32';
}

function arquivoExiste(caminho) {
  try {
    return fs.statSync(caminho).isFile();
  } catch {
    return false;
  }
}

function acharNoPath(nome, ambiente) {
  const chavePath = Object.keys(ambiente).find((k) => k.toUpperCase() === 'PATH');
  const pastas = String(chavePath ? ambiente[chavePath] : '').split(path.delimiter).filter(Boolean);
  const extensoes = ehWindows() ? ['.exe', '.cmd', '.bat', '.js'] : [''];
  for (const pasta of pastas) {
    for (const extensao of extensoes) {
      const candidato = path.join(pasta, nome + extensao);
      if (arquivoExiste(candidato)) return candidato;
    }
  }
  return null;
}

// Acha, dentro de um atalho de texto (.cmd ou script de shell), o arquivo JavaScript que ele manda o node rodar.
function javascriptDoAtalho(arquivo) {
  let texto;
  try {
    texto = fs.readFileSync(arquivo, 'utf8').slice(0, 65536);
  } catch {
    return null;
  }
  if (texto.includes('\u0000')) return null;
  const pasta = path.dirname(arquivo);
  const achados = texto.match(/[^\s"'=]+\.[cm]?js\b/g) ?? [];
  for (const achado of achados) {
    const relativo = achado
      .replace(/^%~dp0\\?/i, '')
      .replace(/^%dp0%\\?/i, '')
      .replace(/^\$\{?basedir\}?\//, '')
      .replace(/^\$\(dirname[^)]*\)\//, '');
    for (const forma of [relativo, relativo.replace(/\\/g, '/')]) {
      const candidato = path.resolve(pasta, forma);
      if (arquivoExiste(candidato)) return candidato;
    }
  }
  return null;
}

// O instalador do Pi põe no PATH um lançador que abre a versão instalada em outro processo.
// Quando é esse o caso, devolve a entrada da própria versão, para sobrar um processo só.
function entradaAtrasDoLancador(arquivoJs) {
  if (path.basename(arquivoJs) !== 'pi-launcher.js') return null;
  try {
    const raiz = path.join(path.dirname(path.dirname(arquivoJs)), 'install');
    const versao = fs.readFileSync(path.join(raiz, 'current-version'), 'utf8').trim();
    if (!/^[0-9A-Za-z._+-]+$/.test(versao) || versao === '.' || versao === '..') return null;
    const pacote = path.join(raiz, 'releases', versao, 'node_modules', ...NOME_DO_PACOTE);
    const dados = JSON.parse(fs.readFileSync(path.join(pacote, 'package.json'), 'utf8'));
    const bin = typeof dados.bin === 'string' ? dados.bin : dados.bin?.pi;
    if (!bin) return null;
    const entrada = path.resolve(pacote, bin);
    return arquivoExiste(entrada) ? entrada : null;
  } catch {
    return null;
  }
}

/**
 * Descobre como abrir o Pi sem passar por shell.
 * `binario` pode ser o nome de um comando no PATH, o caminho de um atalho ou de um executável,
 * ou o caminho do arquivo JavaScript de entrada do Pi.
 * Devolve { comando, argumentos, entrada }: `comando` e `argumentos` vão direto para spawn.
 * Quando a entrada é um arquivo JavaScript, `comando` é o próprio node deste processo.
 */
export function resolverBinarioPi(binario = 'pi', ambiente = process.env) {
  if (!binario || typeof binario !== 'string') throw new Error('`binario` precisa ser um texto.');
  let arquivo = null;
  if (binario.includes('/') || binario.includes('\\') || arquivoExiste(binario)) {
    arquivo = path.resolve(binario);
    if (!arquivoExiste(arquivo)) throw new Error(`Binário do Pi não encontrado: ${binario}`);
  } else {
    arquivo = acharNoPath(binario, ambiente);
    if (!arquivo) throw new Error(`Comando "${binario}" não encontrado no PATH. Instale o Pi ou passe a opção \`binario\`.`);
  }
  try {
    arquivo = fs.realpathSync(arquivo);
  } catch {
    // fica o caminho como veio
  }
  let js = null;
  if (/\.[cm]?js$/i.test(arquivo)) {
    js = arquivo;
  } else if (!/\.exe$/i.test(arquivo)) {
    const inicio = fs.readFileSync(arquivo).subarray(0, 200).toString('utf8');
    if (/^#!.*\bnode\b/.test(inicio)) js = arquivo;
    else js = javascriptDoAtalho(arquivo);
  }
  if (js) {
    const entrada = entradaAtrasDoLancador(js) ?? js;
    return { comando: process.execPath, argumentos: [entrada], entrada };
  }
  if (ehWindows() && /\.(cmd|bat)$/i.test(arquivo)) {
    throw new Error(`Não achei o arquivo JavaScript de entrada dentro de ${path.basename(arquivo)}. Passe em \`binario\` o caminho do arquivo de entrada do Pi.`);
  }
  return { comando: arquivo, argumentos: [], entrada: arquivo };
}

/**
 * Ambiente mínimo para o processo do Pi: PATH, variáveis de sistema, a chave e uma pasta de usuário vazia.
 * NODE_DISABLE_COMPILE_CACHE vai ligada, e com ela o Node não grava cache de compilação na pasta temporária.
 * Nenhuma variável PI_* do processo atual passa. `extras` são variáveis que o próprio motor escolhe
 * (as KIT_RETOMADA_* da extensão de retomada, as KIT_TAREFA_* da extensão das ferramentas da tarefa e as
 * KIT_CERCA_* da extensão da cerca)
 * e entram por último.
 */
export function montarAmbiente({ pastaCasa, chave, ambiente = process.env, extras = {} }) {
  const novo = {};
  for (const [nome, valor] of Object.entries(ambiente)) {
    const maiusculo = nome.toUpperCase();
    if (maiusculo === 'PATH' || VARIAVEIS_DE_SISTEMA.includes(maiusculo)) novo[nome] = valor;
  }
  const temp = path.join(pastaCasa, 'temp');
  fs.mkdirSync(temp, { recursive: true });
  novo.HOME = pastaCasa;
  novo.USERPROFILE = pastaCasa;
  novo.APPDATA = path.join(pastaCasa, 'AppData', 'Roaming');
  novo.LOCALAPPDATA = path.join(pastaCasa, 'AppData', 'Local');
  novo.XDG_CONFIG_HOME = path.join(pastaCasa, '.config');
  novo.XDG_DATA_HOME = path.join(pastaCasa, '.local', 'share');
  novo.XDG_CACHE_HOME = path.join(pastaCasa, '.cache');
  novo.TEMP = temp;
  novo.TMP = temp;
  novo.TMPDIR = temp;
  novo.NO_COLOR = '1';
  novo.NODE_DISABLE_COMPILE_CACHE = '1';
  novo.MARITACA_API_KEY = chave;
  for (const [nome, valor] of Object.entries(extras)) novo[nome] = String(valor);
  return novo;
}

// Acima deste tamanho a mensagem vai pela entrada padrão, para não bater no limite da linha de comando.
const LIMITE_DA_MENSAGEM_EM_ARGUMENTO = 8000;

/**
 * Diz se a mensagem tem de ir pela entrada padrão em vez de ir como argumento.
 * O Pi lê um argumento que começa com "@" como nome de arquivo, mesmo depois de "--".
 */
export function mensagemVaiPelaEntrada(mensagem) {
  return mensagem.startsWith('@') || mensagem.length > LIMITE_DA_MENSAGEM_EM_ARGUMENTO;
}

/**
 * Argumentos do Pi para uma mensagem. `continuar` acrescenta --continue (mensagens depois da primeira).
 * Sem `mensagem`, a lista sai sem o texto, para ele ser escrito na entrada padrão do processo.
 */
export function montarArgumentos({ pastaPerfil, pastaSessoes, modelo, nivel, ferramentas, instrucoes, extensoes = [], continuar, mensagem }) {
  const args = [
    '--mode', 'json',
    '--agent-dir', pastaPerfil,
    '--session-dir', pastaSessoes,
    '--no-extensions', '--no-skills', '--no-context-files', '--no-mcp',
    '--no-prompt-templates', '--no-themes', '--offline', '--no-approve',
    '--model', `${PROVEDOR}/${modelo}`,
    '--thinking', nivel,
    '--tools', ferramentas.join(','),
  ];
  if (instrucoes) args.push('--append-system-prompt', instrucoes);
  for (const extensao of extensoes) args.push('-e', extensao);
  if (continuar) args.push('--continue');
  if (mensagem !== undefined && mensagem !== null) args.push('--', mensagem);
  return args;
}

const FIM_NORMALIZADO = { stop: 'stop', toolUse: 'tool_calls', length: 'length', error: 'error', aborted: 'aborted' };

/**
 * Transforma a mensagem de assistente de um `message_end` do Pi numa resposta da interface de motor.
 * `argumentos` de cada chamada sai como texto JSON.
 */
export function respostaDeMensagem(mensagem, duracaoMs = null) {
  const blocos = Array.isArray(mensagem?.content) ? mensagem.content : [];
  const texto = blocos.filter((b) => b?.type === 'text').map((b) => b.text ?? '').join('');
  const chamadas = blocos
    .filter((b) => b?.type === 'toolCall')
    .map((b) => ({ id: b.id ?? null, nome: b.name ?? null, argumentos: typeof b.arguments === 'string' ? b.arguments : JSON.stringify(b.arguments ?? {}) }));
  const uso = mensagem?.usage ?? {};
  const bruto = mensagem?.stopReason ?? null;
  const falhou = bruto === 'error' || bruto === 'aborted';
  return {
    texto,
    chamadas,
    finishReason: bruto === null ? null : (FIM_NORMALIZADO[bruto] ?? bruto),
    finishReasonBruto: bruto,
    uso: {
      entrada: uso.input ?? 0,
      cache: uso.cacheRead ?? 0,
      saida: uso.output ?? 0,
      raciocinio: uso.reasoning ?? uso.reasoningTokens ?? 0,
    },
    duracaoMs,
    idResposta: mensagem?.responseId ?? null,
    erro: falhou ? (mensagem?.errorMessage ?? bruto) : null,
  };
}

/**
 * Separa registros JSONL só por "\n", como a documentação do Pi manda, e aceita bytes cortados em qualquer ponto.
 * Devolve { alimentar(bytes) -> objetos[], finalizar() -> objetos[] }. Linha que não é JSON é ignorada.
 */
export function criarLeitorJSONL() {
  const decodificador = new StringDecoder('utf8');
  let resto = '';
  function separar(final) {
    const saida = [];
    let fim;
    while ((fim = resto.indexOf('\n')) !== -1) {
      const linha = resto.slice(0, fim);
      resto = resto.slice(fim + 1);
      interpretar(linha, saida);
    }
    if (final && resto.length > 0) {
      interpretar(resto, saida);
      resto = '';
    }
    return saida;
  }
  function interpretar(linha, saida) {
    const limpa = linha.endsWith('\r') ? linha.slice(0, -1) : linha;
    if (limpa.trim() === '') return;
    try {
      saida.push(JSON.parse(limpa));
    } catch {
      // linha que não é JSON não é registro
    }
  }
  return {
    alimentar(bytes) {
      resto += typeof bytes === 'string' ? bytes : decodificador.write(bytes);
      return separar(false);
    },
    finalizar() {
      resto += decodificador.end();
      return separar(true);
    },
  };
}

// Encerra o processo e os filhos dele.
function matarArvore(filho) {
  if (!filho || filho.pid === undefined) return;
  if (ehWindows()) {
    const raiz = process.env.SystemRoot ?? process.env.SYSTEMROOT;
    const comando = raiz ? path.join(raiz, 'System32', 'taskkill.exe') : 'taskkill.exe';
    spawnSync(comando, ['/PID', String(filho.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  } else {
    try {
      process.kill(-filho.pid, 'SIGKILL');
    } catch {
      // o grupo já acabou
    }
  }
  try {
    filho.kill('SIGKILL');
  } catch {
    // já acabou
  }
}

function normalizarNivel(valor) {
  if (valor === undefined || valor === null || valor === '') return 'high';
  const nivel = valor === 'none' ? 'off' : String(valor);
  if (!NIVEIS.includes(nivel)) throw new Error(`Nível de raciocínio desconhecido: ${valor}. Use um de: ${NIVEIS.join(', ')}.`);
  return nivel;
}

// Confere a opção `retomada` do motor: os campos da extensão mais os dois caminhos opcionais.
function conferirOpcaoRetomada(retomada) {
  if (typeof retomada !== 'object' || Array.isArray(retomada)) throw new TypeError('`retomada` precisa ser um objeto { modo, tentativas, gatilho }.');
  const { sinal = null, registro = null, ...resto } = retomada;
  for (const [nome, valor] of [['sinal', sinal], ['registro', registro]]) {
    if (valor !== null && (typeof valor !== 'string' || valor === '')) throw new TypeError(`\`retomada.${nome}\` precisa ser um caminho.`);
  }
  return { ...conferirRetomada(resto), sinal, registro };
}

/**
 * Cria o motor. Opções comuns: { pastaTarefa, baseUrl, api, modelo, esforco, tetoPedidos, prazoMs, pastaRegistro }.
 * Opções deste motor: nivel (padrão "high"; `esforco` vale quando `nivel` não vem), instrucoes (arquivo),
 * extensoes (caminhos), ferramentas (lista para --tools), binario (padrão: a variável KIT_BINARIO_DO_PI e, sem ela, "pi"), compat (campos por cima
 * dos de partida do perfil), modelos (lista para o perfil), baseExata (a base vai ao perfil como veio),
 * retomada ({ modo, tentativas, gatilho, sinal, registro }: carrega a extensão de retomada e passa a
 * configuração dela por variáveis KIT_RETOMADA_*; sem `registro`, as intervenções vão para
 * retomada.jsonl em pastaRegistro). A extensão de retomada não registra ferramenta e por isso não
 * entra na escolha da lista de --tools: quem decide são só as extensões de `extensoes`.
 * extensoesSemFerramenta (caminhos): extensões que não registram ferramenta. Entram com -e, depois das de
 * `extensoes`, e também ficam fora da escolha da lista de --tools.
 * tarefa ({ nome, gabarito, estado, registro }, os três últimos caminhos de arquivo): liga as ferramentas próprias
 * da tarefa `nome` de tarefas/registro.mjs. O motor lê os nomes delas, carrega a extensão das ferramentas da tarefa,
 * passa a configuração por variáveis KIT_TAREFA_* e acrescenta os nomes à lista de --tools (ver escolherFerramentas).
 * Sem `registro`, as chamadas são anotadas em ferramentas-da-tarefa.jsonl, em pastaRegistro. Se a tarefa não
 * traz ferramentas, nada muda: a extensão não é carregada e as variáveis não são passadas.
 * cerca (booleano, padrão true): carrega a extensão da cerca, que barra as chamadas de read, write, edit, ls,
 * grep e find que saem de pastaTarefa. Ela entra com -e por último, depois da de retomada, fica fora da
 * escolha da lista de --tools e recebe KIT_CERCA_PASTA (pastaTarefa em caminho absoluto) e KIT_CERCA_REGISTRO
 * (cerca.jsonl em pastaRegistro). Com false, as ferramentas de arquivo alcançam o disco inteiro.
 * prazoMs vale para cada chamada de `enviar`. tetoPedidos vale para a vida do motor.
 */
export async function criarMotor(opcoes = {}) {
  const { pastaTarefa, baseUrl, api = 'chat', modelo = 'S5', tetoPedidos = 200, prazoMs = 20 * 60 * 1000 } = opcoes;
  if (!pastaTarefa) throw new Error('criarMotor precisa de `pastaTarefa`.');
  if (!baseUrl) throw new Error('criarMotor precisa de `baseUrl`.');
  if (!fs.existsSync(pastaTarefa) || !fs.statSync(pastaTarefa).isDirectory()) throw new Error(`pastaTarefa não existe: ${pastaTarefa}`);
  const nivel = normalizarNivel(opcoes.nivel ?? opcoes.esforco);
  const extensoesPedidas = (opcoes.extensoes ?? []).map((e) => (e.startsWith('builtin:') ? e : path.resolve(e)));
  if (opcoes.extensoesSemFerramenta !== undefined && !Array.isArray(opcoes.extensoesSemFerramenta)) {
    throw new TypeError('`extensoesSemFerramenta` precisa ser uma lista de caminhos.');
  }
  const semFerramenta = (opcoes.extensoesSemFerramenta ?? []).map((e) => (e.startsWith('builtin:') ? e : path.resolve(e)));
  if (opcoes.cerca !== undefined && typeof opcoes.cerca !== 'boolean') throw new TypeError('`cerca` precisa ser true ou false.');
  const comCerca = opcoes.cerca ?? true;
  const retomada = opcoes.retomada === undefined || opcoes.retomada === null ? null : conferirOpcaoRetomada(opcoes.retomada);
  // Ferramentas da tarefa: o motor lê os nomes aqui, sem gravar nada, para a lista de --tools.
  let tarefa = null;
  if (opcoes.tarefa !== undefined && opcoes.tarefa !== null) {
    const ligar = await import('./tarefa/ligar.mjs');
    const pedida = ligar.conferirTarefa(opcoes.tarefa);
    const dados = { nome: pedida.nome, pasta: path.resolve(pastaTarefa), gabarito: path.resolve(pedida.gabarito), estado: path.resolve(pedida.estado) };
    const nomes = ligar.nomesDasFerramentas(dados);
    if (nomes.length > 0) tarefa = { ...dados, registro: pedida.registro, nomes, variaveis: ligar.variaveisDaTarefa };
  }
  const ferramentas = escolherFerramentas({ pedidas: opcoes.ferramentas, comFerramenta: extensoesPedidas.length, nomesDaTarefa: tarefa ? tarefa.nomes : [] });
  // As extensões que não registram ferramenta vão depois das de `extensoes`; depois vêm a da tarefa e a de
  // retomada, e a da cerca por último, para ela ver os argumentos como as outras os deixaram.
  // Com a cerca ligada, a extensão dela entra uma vez só, mesmo que venha também numa das listas.
  const antesDaCerca = [...extensoesPedidas, ...semFerramenta, ...(tarefa ? [EXTENSAO_TAREFA] : []), ...(retomada ? [EXTENSAO_RETOMADA] : [])];
  const extensoes = comCerca ? [...antesDaCerca.filter((e) => e !== EXTENSAO_CERCA), EXTENSAO_CERCA] : antesDaCerca;
  if (!Array.isArray(ferramentas) || ferramentas.length === 0) throw new Error('`ferramentas` precisa ser uma lista com pelo menos um nome.');
  for (const extensao of extensoes) {
    if (!extensao.startsWith('builtin:') && !fs.existsSync(extensao)) throw new Error(`Extensão não encontrada: ${extensao}`);
  }
  const instrucoes = opcoes.instrucoes ? path.resolve(opcoes.instrucoes) : null;
  if (instrucoes && !arquivoExiste(instrucoes)) throw new Error(`Arquivo de instruções não encontrado: ${instrucoes}`);

  const chave = lerChave();
  const binario = resolverBinarioPi(escolherBinario(opcoes.binario));
  const pastaRegistro = opcoes.pastaRegistro
    ? path.resolve(opcoes.pastaRegistro)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'motor-pi-'));
  fs.mkdirSync(pastaRegistro, { recursive: true });
  const pastaPerfil = path.join(pastaRegistro, 'pi-perfil');
  const pastaSessoes = path.join(pastaRegistro, 'pi-sessoes');
  const pastaCasa = path.join(pastaRegistro, 'pi-casa');
  fs.mkdirSync(pastaSessoes, { recursive: true });
  fs.mkdirSync(pastaCasa, { recursive: true });
  const modelos = opcoes.modelos ?? (['S5', 'S5-br-sp', 'S5-nano'].includes(modelo) ? undefined : [modelo]);
  criarPerfilPi({ pasta: pastaPerfil, baseUrl, api, compat: opcoes.compat, baseExata: opcoes.baseExata === true, ...(modelos ? { modelos } : {}) });
  const arquivoRetomada = retomada ? path.resolve(retomada.registro ?? path.join(pastaRegistro, 'retomada.jsonl')) : null;
  const arquivoDasFerramentasDaTarefa = tarefa ? path.resolve(tarefa.registro ?? path.join(pastaRegistro, 'ferramentas-da-tarefa.jsonl')) : null;
  const arquivoDaCerca = comCerca ? path.join(pastaRegistro, 'cerca.jsonl') : null;
  const extras = {
    ...(retomada ? variaveisDaRetomada({ ...retomada, sinal: retomada.sinal ? path.resolve(retomada.sinal) : null, registro: arquivoRetomada }) : {}),
    ...(tarefa ? tarefa.variaveis({ ...tarefa, registro: arquivoDasFerramentasDaTarefa }) : {}),
    ...(comCerca ? variaveisDaCerca({ pasta: path.resolve(pastaTarefa), registro: arquivoDaCerca }) : {}),
  };
  const ambiente = montarAmbiente({ pastaCasa, chave, extras });

  let envios = 0;
  let pedidos = 0;
  let fechado = false;
  let emCurso = null;

  async function enviar(mensagem) {
    if (fechado) throw new Error('Motor fechado.');
    if (emCurso) throw new Error('Já há uma mensagem em curso neste motor.');
    if (typeof mensagem !== 'string' || mensagem.length === 0) throw new Error('A mensagem precisa ser um texto não vazio.');
    envios += 1;
    const n = envios;
    const pelaEntrada = mensagemVaiPelaEntrada(mensagem);
    const argumentos = [
      ...binario.argumentos,
      ...montarArgumentos({
        pastaPerfil, pastaSessoes, modelo, nivel, ferramentas, instrucoes, extensoes,
        continuar: n > 1,
        mensagem: pelaEntrada ? null : mensagem,
      }),
    ];
    const arquivoEventos = path.join(pastaRegistro, `pi-eventos-${n}.jsonl`);
    const arquivoErros = path.join(pastaRegistro, `pi-stderr-${n}.txt`);
    const saidaEventos = fs.createWriteStream(arquivoEventos);

    const respostas = [];
    let inicioDaMensagem = null;
    let assentou = false;
    let abortado = false;
    let motivo = null;
    let errosTexto = '';

    const promessa = new Promise((resolver) => {
      const filho = spawn(binario.comando, argumentos, {
        cwd: pastaTarefa,
        env: ambiente,
        stdio: [pelaEntrada ? 'pipe' : 'ignore', 'pipe', 'pipe'],
        windowsHide: true,
        detached: !ehWindows(),
      });
      if (pelaEntrada) {
        filho.stdin.on('error', () => {});
        filho.stdin.end(mensagem);
      }
      const leitor = criarLeitorJSONL();
      let terminou = false;

      const relogio = setTimeout(() => {
        if (terminou || motivo) return;
        motivo = 'prazo';
        matarArvore(filho);
      }, prazoMs);

      function tratar(evento) {
        if (!evento || typeof evento !== 'object') return;
        if (evento.type === 'message_start' && evento.message?.role === 'assistant') {
          inicioDaMensagem = Date.now();
        } else if (evento.type === 'message_end' && evento.message?.role === 'assistant') {
          const duracao = inicioDaMensagem === null ? null : Date.now() - inicioDaMensagem;
          inicioDaMensagem = null;
          respostas.push(respostaDeMensagem(evento.message, duracao));
          pedidos += 1;
          if (pedidos >= tetoPedidos && !motivo && evento.message.stopReason === 'toolUse') {
            motivo = 'teto';
            matarArvore(filho);
          }
        } else if (evento.type === 'agent_settled') {
          assentou = true;
          abortado = evento.aborted === true;
        }
      }

      filho.stdout.on('data', (bytes) => {
        saidaEventos.write(bytes);
        if (motivo) return;
        for (const evento of leitor.alimentar(bytes)) tratar(evento);
      });
      filho.stderr.on('data', (bytes) => {
        if (errosTexto.length < 200000) errosTexto += bytes.toString('utf8');
      });

      function concluir(codigo, erroDeAbertura) {
        if (terminou) return;
        terminou = true;
        clearTimeout(relogio);
        if (!motivo) for (const evento of leitor.finalizar()) tratar(evento);
        saidaEventos.end(() => {
          if (errosTexto) fs.writeFileSync(arquivoErros, errosTexto.split(chave).join('<chave>'));
          resolver({ codigo, erroDeAbertura, filho });
        });
      }
      filho.on('error', (erro) => concluir(null, erro));
      filho.on('close', (codigo) => concluir(codigo, null));
      emCurso = { filho };
    });

    const { codigo, erroDeAbertura } = await promessa;
    emCurso = null;

    const ultima = respostas[respostas.length - 1] ?? null;
    let encerramento;
    let erro = null;
    if (motivo === 'prazo') {
      encerramento = 'prazo';
      erro = `Prazo de ${prazoMs} ms esgotado; o processo do Pi foi encerrado.`;
    } else if (motivo === 'teto') {
      encerramento = 'teto';
      erro = `Teto de ${tetoPedidos} pedidos atingido; o processo do Pi foi encerrado.`;
    } else if (erroDeAbertura) {
      encerramento = 'erro';
      erro = `Não foi possível abrir o Pi: ${erroDeAbertura.message}`;
    } else if (ultima?.erro) {
      encerramento = 'erro';
      erro = ultima.erro;
    } else if (!assentou || abortado || ultima === null) {
      encerramento = 'erro';
      const fimDoErro = errosTexto.split(chave).join('<chave>').trim().slice(-600);
      erro = `O Pi saiu com código ${codigo} sem assentar.${fimDoErro ? ` Saída de erro: ${fimDoErro}` : ''}`;
    } else {
      encerramento = 'assentou';
    }
    return { respostas, ultimoTexto: ultima?.texto ?? '', encerramento, erro };
  }

  async function fechar() {
    fechado = true;
    if (emCurso) matarArvore(emCurso.filho);
  }

  return {
    enviar,
    fechar,
    pastaRegistro,
    pastaPerfil,
    pastaSessoes,
    arquivoRetomada,
    arquivoDasFerramentasDaTarefa,
    cerca: comCerca,
    arquivoDaCerca,
    ferramentasDaTarefa: tarefa ? [...tarefa.nomes] : [],
    comando: { comando: binario.comando, entrada: binario.entrada, versao: lerVersaoDoPi(binario.entrada) },
    get pedidos() {
      return pedidos;
    },
  };
}
