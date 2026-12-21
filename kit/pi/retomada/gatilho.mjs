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

/**
 * Diz se uma resposta sem chamada de ferramenta é uma parada no meio do trabalho.
 * Entrada: { texto, chamadas (quantidade ou lista), finishReason }.
 * Devolve { parada, motivo, sinais }. motivo: "com-chamada", "fim-diferente-de-stop", "vazia",
 * "declara-conclusao", "pergunta", "lista-de-opcoes", "termina-em-dois-pontos", "verbo-de-intencao" ou "outro-texto".
 * São paradas: texto vazio, texto que termina em dois pontos e texto cuja última frase anuncia uma ação.
 * Conclusão declarada, pergunta e lista de opções não são, mesmo com anúncio junto.
 */
export function classificarGatilho({ texto = '', chamadas = 0, finishReason = 'stop' } = {}) {
  const { classe, sinais } = classificarParada({ texto, chamadas: [], finishReason: 'stop' });
  const quantas = Array.isArray(chamadas) ? chamadas.length : Number(chamadas) || 0;
  const responder = (parada, motivo) => ({ parada, motivo, sinais });
  if (quantas > 0) return responder(false, 'com-chamada');
  if (finishReason !== 'stop') return responder(false, 'fim-diferente-de-stop');
  if (String(texto ?? '').trim() === '') return responder(true, 'vazia');
  if (sinais.dizConcluido) return responder(false, 'declara-conclusao');
  if (sinais.pedeConfirmacao || sinais.terminaEmPergunta) return responder(false, 'pergunta');
  if (classe === 'oferece-opcoes') return responder(false, 'lista-de-opcoes');
  if (sinais.terminaEmDoisPontos) return responder(true, 'termina-em-dois-pontos');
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
