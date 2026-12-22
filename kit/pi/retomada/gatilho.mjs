// Regras da retomada: a configuração lida do ambiente, a classificação da resposta que parou
// e a decisão de refazer ou não. Só funções puras, usadas pela extensão do Pi e pelos testes.
import { classificarParada } from '../../analise/classificar.mjs';

export const MODOS = Object.freeze(['refazer', 'obrigar']);
export const GATILHOS = Object.freeze(['anuncio', 'qualquer']);
export const TENTATIVAS_PADRAO = 3;
export const TAMANHO_DO_TRECHO = 200;

export const VARIAVEIS = Object.freeze({
  modo: 'KIT_RETOMADA_MODO',
  tentativas: 'KIT_RETOMADA_TENTATIVAS',
  gatilho: 'KIT_RETOMADA_GATILHO',
  sinal: 'KIT_RETOMADA_SINAL',
  registro: 'KIT_RETOMADA_REGISTRO',
});

/**
 * Confere uma configuração de retomada e devolve { modo, tentativas, gatilho } com os padrões preenchidos.
 * modo: "refazer" (padrão) ou "obrigar". tentativas: inteiro de 1 em diante (padrão 3).
 * gatilho: "anuncio" (padrão) ou "qualquer". Valor fora disso lança RangeError.
 */
export function conferirRetomada(retomada = {}) {
  if (retomada === null || typeof retomada !== 'object' || Array.isArray(retomada)) {
    throw new TypeError('retomada: a configuração tem de ser um objeto { modo, tentativas, gatilho }.');
  }
  const desconhecidos = Object.keys(retomada).filter((campo) => !['modo', 'tentativas', 'gatilho'].includes(campo));
  if (desconhecidos.length > 0) throw new RangeError(`retomada: campo desconhecido: ${desconhecidos.join(', ')}.`);
  const modo = retomada.modo ?? 'refazer';
  if (!MODOS.includes(modo)) throw new RangeError(`retomada: modo desconhecido "${modo}". Use ${MODOS.join(' ou ')}.`);
  const tentativas = retomada.tentativas ?? TENTATIVAS_PADRAO;
  if (!Number.isInteger(tentativas) || tentativas < 1) throw new RangeError('retomada: tentativas tem de ser um inteiro maior que zero.');
  const gatilho = retomada.gatilho ?? 'anuncio';
  if (!GATILHOS.includes(gatilho)) throw new RangeError(`retomada: gatilho desconhecido "${gatilho}". Use ${GATILHOS.join(' ou ')}.`);
  return { modo, tentativas, gatilho };
}

/**
 * Lê a configuração das variáveis de ambiente KIT_RETOMADA_*.
 * Devolve { modo, tentativas, gatilho, sinal, registro }; sinal e registro são caminhos ou null.
 * Variável ausente ou vazia vale o padrão.
 */
export function lerConfiguracao(ambiente = process.env) {
  const valor = (nome) => {
    const v = ambiente[nome];
    return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
  };
  const bruto = {};
  if (valor(VARIAVEIS.modo) !== undefined) bruto.modo = valor(VARIAVEIS.modo);
  if (valor(VARIAVEIS.gatilho) !== undefined) bruto.gatilho = valor(VARIAVEIS.gatilho);
  if (valor(VARIAVEIS.tentativas) !== undefined) {
    const texto = valor(VARIAVEIS.tentativas);
    bruto.tentativas = /^\d+$/.test(texto) ? Number(texto) : NaN;
  }
  return { ...conferirRetomada(bruto), sinal: valor(VARIAVEIS.sinal) ?? null, registro: valor(VARIAVEIS.registro) ?? null };
}

/**
 * Variáveis de ambiente que levam uma configuração à extensão.
 * Entrada: { modo, tentativas, gatilho, sinal, registro }; sinal e registro são opcionais.
 */
export function variaveisDaRetomada(retomada) {
  const c = conferirRetomada({ modo: retomada.modo, tentativas: retomada.tentativas, gatilho: retomada.gatilho });
  const variaveis = {
    [VARIAVEIS.modo]: c.modo,
    [VARIAVEIS.tentativas]: String(c.tentativas),
    [VARIAVEIS.gatilho]: c.gatilho,
  };
  if (retomada.sinal) variaveis[VARIAVEIS.sinal] = String(retomada.sinal);
  if (retomada.registro) variaveis[VARIAVEIS.registro] = String(retomada.registro);
  return variaveis;
}

// Minúsculas e sem acento, para as regras valerem com e sem acentuação.
function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function ultimaFrase(texto) {
  const partes = texto
    .split(/(?<=[.!?])\s+|\n+/)
    .map((p) => p.trim())
    .filter((p) => p !== '');
  return partes.length > 0 ? partes[partes.length - 1] : '';
}

// Blocos cercados por três crases (também o que ficou sem fechar) e trechos entre crases.
const BLOCO_DE_CODIGO = /```[\s\S]*?(?:```|$)/g;
const TRECHO_ENTRE_CRASES = /`[^`\n]*`/g;
// Interrogação que fecha uma frase: seguida de espaço, quebra de linha, aspas, parêntese ou colchete
// de fecho, marca de ênfase, exclamação ou fim do texto. A de dentro de um endereço não entra.
const FIM_DE_FRASE_INTERROGATIVA = /\?(?=[\s"'”’»)\]*_!]|$)/u;

/**
 * Diz se o texto tem uma frase interrogativa em qualquer ponto, fora de código.
 * Entrada: o texto da resposta. Devolve true ou false.
 */
export function temFraseInterrogativa(texto) {
  const semCodigo = String(texto ?? '').replace(BLOCO_DE_CODIGO, ' ').replace(TRECHO_ENTRE_CRASES, ' ');
  return FIM_DE_FRASE_INTERROGATIVA.test(semCodigo);
}

const MARCA_DE_CHAMADA_NO_COMECO = /^\s*<tool_call>/i;

/**
 * Diz se o texto começa, depois de espaços e quebras de linha, com a marca <tool_call>.
 * Entrada: o texto da resposta. Devolve true ou false.
 */
export function comecaComChamadaEscrita(texto) {
  return MARCA_DE_CHAMADA_NO_COMECO.test(String(texto ?? ''));
}

// O que o usuário dá e o agente espera, e as palavras que podem vir entre o verbo e esse objeto.
const ENTRE_O_VERBO_E_O_OBJETO = '(?:(?:a|o|as|os|por|pela|pelo|pelas|pelos|que|ate|uma|um|nova|novas|novo|novos|mais) )*';
const DO_USUARIO = '(?:voce|voces|sua|seu|suas|seus|tua|teu|tuas|teus)';
const COISA_DO_USUARIO = '(?:retorno|resposta|confirmacao|instrucao|instrucoes|orientacao|orientacoes|decisao|escolha|aprovacao)';
// A coisa esperada vale quando não é de outro: "a resposta do servidor" e "a disposição dos arquivos" ficam fora,
// "a resposta do usuário" entra.
const NAO_E_DE_OUTRO = '(?! d[aeo]s? (?!usuario\\b|usuaria\\b|voce\\b|voces\\b|sua parte\\b|tua parte\\b))';

const AGUARDA_USUARIO = [
  new RegExp(`\\ba disposicao\\b${NAO_E_DE_OUTRO}`),
  /\bno aguardo\b/,
  new RegExp(`\\b(?:aguardo|aguardar|aguardarei|aguardando|espero|esperar|esperarei|esperando) ${ENTRE_O_VERBO_E_O_OBJETO}(?:${DO_USUARIO}\\b|${COISA_DO_USUARIO}\\b${NAO_E_DE_OUTRO})`),
  /\blet me know\b/,
  /\bi(?:'ll| will) be (?:here|available|around|standing by)\b/,
  /\bi(?:'ll| will|'m going to| am going to) (?:wait|be waiting) (?:for|on|until) (?:you|your)\b/,
  /\bi(?:'ll| will) await your\b/,
  /\bstanding by\b/,
];

/**
 * Diz se a última frase do texto só avisa que o agente espera pelo usuário ou fica disponível para ele.
 * Entrada: o texto da resposta. Devolve true ou false.
 */
export function ultimaFraseAguardaUsuario(texto) {
  const final = ultimaFrase(normalizar(texto));
  return AGUARDA_USUARIO.some((regra) => regra.test(final));
}

/**
 * Diz se uma resposta sem chamada de ferramenta é uma parada no meio do trabalho.
 * Entrada: { texto, chamadas (quantidade ou lista), finishReason }.
 * Devolve { parada, motivo, sinais }. Os motivos valem nesta ordem: "com-chamada", "fim-diferente-de-stop",
 * "vazia", "chamada-em-texto", "declara-conclusao", "pergunta", "lista-de-opcoes", "termina-em-dois-pontos",
 * "aguarda-usuario", "verbo-de-intencao" e "outro-texto".
 * São paradas: texto vazio, texto que começa com a marca <tool_call>, texto que termina em dois pontos
 * e texto cuja última frase anuncia uma ação.
 * Conclusão declarada, pergunta em qualquer frase, pedido de confirmação e lista de opções não são,
 * mesmo com anúncio junto. Última frase que só avisa que espera pelo usuário também não é.
 */
export function classificarGatilho({ texto = '', chamadas = 0, finishReason = 'stop' } = {}) {
  const { classe, sinais } = classificarParada({ texto, chamadas: [], finishReason: 'stop' });
  const quantas = Array.isArray(chamadas) ? chamadas.length : Number(chamadas) || 0;
  const responder = (parada, motivo) => ({ parada, motivo, sinais });
  if (quantas > 0) return responder(false, 'com-chamada');
  if (finishReason !== 'stop') return responder(false, 'fim-diferente-de-stop');
  if (String(texto ?? '').trim() === '') return responder(true, 'vazia');
  if (comecaComChamadaEscrita(texto)) return responder(true, 'chamada-em-texto');
  if (sinais.dizConcluido) return responder(false, 'declara-conclusao');
  if (sinais.pedeConfirmacao || sinais.terminaEmPergunta || temFraseInterrogativa(texto)) return responder(false, 'pergunta');
  if (classe === 'oferece-opcoes') return responder(false, 'lista-de-opcoes');
  if (sinais.terminaEmDoisPontos) return responder(true, 'termina-em-dois-pontos');
  if (ultimaFraseAguardaUsuario(texto)) return responder(false, 'aguarda-usuario');
  if (sinais.verboDeIntencao) return responder(true, 'verbo-de-intencao');
  return responder(false, 'outro-texto');
}

/**
 * Decide se a resposta que encerraria o turno é descartada e pedida de novo.
 * Entrada: config ({ modo, tentativas, gatilho }), resposta ({ texto, chamadas, finishReason }),
 * feitas (novas tentativas já feitas para esta parada) e ativa (false enquanto o arquivo-sinal não existe).
 * Devolve { agir, motivo, tentativa, obrigar }. tentativa é o número da nova tentativa (de 1 em diante)
 * e obrigar diz se o pedido dela leva tool_choice "required".
 */
export function decidir({ config, resposta, feitas = 0, ativa = true }) {
  const negar = (motivo) => ({ agir: false, motivo, tentativa: null, obrigar: false });
  if (!ativa) return negar('sinal-ausente');
  const quantas = Array.isArray(resposta?.chamadas) ? resposta.chamadas.length : Number(resposta?.chamadas) || 0;
  if (quantas > 0) return negar('com-chamada');
  if ((resposta?.finishReason ?? 'stop') !== 'stop') return negar('fim-diferente-de-stop');
  let motivo = 'qualquer';
  if (config.gatilho !== 'qualquer') {
    const classe = classificarGatilho(resposta);
    if (!classe.parada) return negar(classe.motivo);
    motivo = classe.motivo;
  }
  if (feitas >= config.tentativas) return negar('limite');
  return { agir: true, motivo, tentativa: feitas + 1, obrigar: config.modo === 'obrigar' };
}

/** Os primeiros 200 caracteres de um texto, para o registro das intervenções. */
export function trecho(texto) {
  return String(texto ?? '').slice(0, TAMANHO_DO_TRECHO);
}
