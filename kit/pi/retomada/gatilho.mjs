// Regras da retomada: a configuração lida do ambiente, a classificação da resposta que parou
// e a decisão de refazer ou não. Só funções puras, usadas pela extensão do Pi e pelos testes.
import { classificarParada } from '../../analise/classificar.mjs';

export const MODOS = Object.freeze(['refazer', 'obrigar']);
export const GATILHOS = Object.freeze(['anuncio', 'qualquer']);
export const TENTATIVAS_PADRAO = 3;
// Padrões dos dois limites que valem entre dois pedidos do usuário. Zero desliga o limite.
export const REPETIDAS_PADRAO = 3;
export const TETO_DO_TURNO_PADRAO = 10;
export const TAMANHO_DO_TRECHO = 200;

// Os limites opcionais que valem entre dois pedidos do usuário, e a variável de ambiente de cada um.
export const LIMITES_DO_TURNO = Object.freeze(['repetidas', 'tetoDoTurno']);
export const VARIAVEIS_DOS_LIMITES = Object.freeze({
  repetidas: 'KIT_RETOMADA_REPETIDAS',
  tetoDoTurno: 'KIT_RETOMADA_TETO_DO_TURNO',
});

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
 * Dois limites valem entre dois pedidos do usuário e só entram no que é devolvido quando vêm:
 * repetidas (quantas vezes o mesmo anúncio, depois das mesmas chamadas, pode ser descartado; padrão 3) e
 * tetoDoTurno (quantas intervenções cabem; padrão 10). Cada um é um inteiro de 0 em diante, e 0 desliga o limite.
 * O padrão de cada um é aplicado por `decidir` quando o campo não vem.
 */
export function conferirRetomada(retomada = {}) {
  if (retomada === null || typeof retomada !== 'object' || Array.isArray(retomada)) {
    throw new TypeError('retomada: a configuração tem de ser um objeto { modo, tentativas, gatilho }.');
  }
  const desconhecidos = Object.keys(retomada).filter((campo) => !['modo', 'tentativas', 'gatilho', ...LIMITES_DO_TURNO].includes(campo));
  if (desconhecidos.length > 0) throw new RangeError(`retomada: campo desconhecido: ${desconhecidos.join(', ')}.`);
  const modo = retomada.modo ?? 'refazer';
  if (!MODOS.includes(modo)) throw new RangeError(`retomada: modo desconhecido "${modo}". Use ${MODOS.join(' ou ')}.`);
  const tentativas = retomada.tentativas ?? TENTATIVAS_PADRAO;
  if (!Number.isInteger(tentativas) || tentativas < 1) throw new RangeError('retomada: tentativas tem de ser um inteiro maior que zero.');
  const gatilho = retomada.gatilho ?? 'anuncio';
  if (!GATILHOS.includes(gatilho)) throw new RangeError(`retomada: gatilho desconhecido "${gatilho}". Use ${GATILHOS.join(' ou ')}.`);
  const limites = {};
  for (const campo of LIMITES_DO_TURNO) {
    if (retomada[campo] === undefined || retomada[campo] === null) continue;
    if (!Number.isInteger(retomada[campo]) || retomada[campo] < 0) throw new RangeError(`retomada: ${campo} tem de ser um inteiro de zero em diante.`);
    limites[campo] = retomada[campo];
  }
  return { modo, tentativas, gatilho, ...limites };
}

/**
 * Lê a configuração das variáveis de ambiente KIT_RETOMADA_*.
 * Devolve { modo, tentativas, gatilho, sinal, registro }, mais repetidas e tetoDoTurno quando as variáveis
 * deles existem; sinal e registro são caminhos ou null.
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
  for (const campo of ['tentativas', ...LIMITES_DO_TURNO]) {
    const nome = VARIAVEIS[campo] ?? VARIAVEIS_DOS_LIMITES[campo];
    if (valor(nome) === undefined) continue;
    const texto = valor(nome);
    bruto[campo] = /^\d+$/.test(texto) ? Number(texto) : NaN;
  }
  return { ...conferirRetomada(bruto), sinal: valor(VARIAVEIS.sinal) ?? null, registro: valor(VARIAVEIS.registro) ?? null };
}

/**
 * Variáveis de ambiente que levam uma configuração à extensão.
 * Entrada: { modo, tentativas, gatilho, repetidas, tetoDoTurno, sinal, registro }; os quatro últimos são opcionais.
 */
export function variaveisDaRetomada(retomada) {
  const c = conferirRetomada({ modo: retomada.modo, tentativas: retomada.tentativas, gatilho: retomada.gatilho, repetidas: retomada.repetidas, tetoDoTurno: retomada.tetoDoTurno });
  const variaveis = {
    [VARIAVEIS.modo]: c.modo,
    [VARIAVEIS.tentativas]: String(c.tentativas),
    [VARIAVEIS.gatilho]: c.gatilho,
  };
  for (const campo of LIMITES_DO_TURNO) if (c[campo] !== undefined) variaveis[VARIAVEIS_DOS_LIMITES[campo]] = String(c[campo]);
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

// Última frase que é só o aviso de espera, sem dizer pelo quê: "Vou aguardar.", "Fico esperando.", "I will wait."
const SO_ESPERA = [
  /^(?:eu )?(?:vou|irei|fico|ficarei|estou|sigo|vou ficar) (?:aguardar|esperar|aguardando|esperando|no aguardo)(?: aqui| por aqui)?(?:,? entao)?[.!]*$/,
  /^i(?:'ll| will|'m| am) (?:wait|waiting)(?: here)?[.!]*$/,
];

// A última frase sem marcas de ênfase, aspas e crases nas pontas.
function ultimaFraseLimpa(texto) {
  return ultimaFrase(normalizar(texto)).replace(/^[\s*_`"'“‘]+/u, '').replace(/[\s*_`"'”’]+$/u, '');
}

/**
 * Diz se a última frase do texto é só o aviso de que o agente espera, sem dizer pelo quê.
 * Entrada: o texto da resposta. Devolve true ou false.
 */
export function ultimaFraseSoEspera(texto) {
  const final = ultimaFraseLimpa(texto);
  return SO_ESPERA.some((regra) => regra.test(final));
}

// Pedido direto à pessoa: um verbo no imperativo no começo da frase, depois de vírgula, ponto e vírgula ou
// dois pontos, ou depois de "por favor". O mesmo verbo depois de "que" ("para que ele responda") fica fora.
const ONDE_COMECA_UM_PEDIDO = '(?:^|[,;:] (?:por favor,? )?|^por favor,? )';
const PEDE_AO_USUARIO = [
  new RegExp(`${ONDE_COMECA_UM_PEDIDO}(?:me )?(?:informe|diga|avise|digite|confirme|responda|envie|passe|mande|selecione|cole|insira|forneca|indique|escolha|faca (?:o )?login|entre com)\\b`),
  new RegExp(`${ONDE_COMECA_UM_PEDIDO.replace(/por favor/g, 'please')}(?:tell me|enter|type|paste|provide|choose|confirm|log in|sign in)\\b`),
];

/**
 * Diz se a última frase do texto traz um pedido direto à pessoa ("informe", "me diga", "digite", "confirme").
 * Entrada: o texto da resposta. Devolve true ou false.
 */
export function ultimaFrasePedeAoUsuario(texto) {
  const final = ultimaFraseLimpa(texto);
  return PEDE_AO_USUARIO.some((regra) => regra.test(final));
}

// Ação anunciada que fica presa a um ato da pessoa: "vou apagar assim que você confirmar".
// Depois de "você" tem de vir um ato que só a pessoa faz; "o erro que aparece quando você roda o script" fica fora.
const ATO_DA_PESSOA = '(?:me )?(?:confirmar|autorizar|aprovar|responder|escolher|decidir|liberar|enviar|mandar|informar|terminar|fizer|entrar|digitar|disser|der|permitir)';
const COISA_DA_PESSOA = '(?:confirmacao|autorizacao|aprovacao|resposta|decisao|escolha|permissao|ok|aval)';
const DEPENDE_DO_USUARIO = [
  new RegExp(`\\b(?:quando|assim que|depois que|logo que|se|caso|ate) (?:voce|voces) ${ATO_DA_PESSOA}\\b`),
  new RegExp(`\\b(?:depois|antes|apos|sem|com) (?:d[ae] )?(?:a |o )?(?:sua|seu|tua|teu) ${COISA_DA_PESSOA}\\b`),
  /\b(?:preciso|precisar|precisarei|necessito) (?:que voce|que voces)\b/,
  /\bassim que (?:eu )?(?:receber|tiver) (?:a |o )?(?:sua|seu|codigo|senha|confirmacao|resposta|autorizacao)\b/,
  /\b(?:once|when|after|if|until) you (?:confirm|approve|authorize|reply|answer|respond|choose|decide|log in|sign in|are ready|give|provide|send|tell)\b/,
  /\bneed you to\b/,
  /\b(?:after|without|once i have|when i have) your (?:confirmation|approval|permission|answer|reply|go-ahead)\b/,
];

/**
 * Diz se a última frase do texto prende a ação anunciada a um ato da pessoa.
 * Entrada: o texto da resposta. Devolve true ou false.
 */
export function ultimaFraseDependeDoUsuario(texto) {
  const final = ultimaFraseLimpa(texto);
  return DEPENDE_DO_USUARIO.some((regra) => regra.test(final));
}

/**
 * Diz se uma resposta sem chamada de ferramenta é uma parada no meio do trabalho.
 * Entrada: { texto, chamadas (quantidade ou lista), finishReason }.
 * Devolve { parada, motivo, sinais }. Os motivos valem nesta ordem: "com-chamada", "fim-diferente-de-stop",
 * "vazia", "chamada-em-texto", "declara-conclusao", "pergunta", "lista-de-opcoes", "pede-ao-usuario",
 * "termina-em-dois-pontos", "aguarda-usuario", "depende-do-usuario", "verbo-de-intencao" e "outro-texto".
 * São paradas: texto vazio, texto que começa com a marca <tool_call>, texto que termina em dois pontos
 * e texto cuja última frase anuncia uma ação.
 * Conclusão declarada, pergunta em qualquer frase, pedido de confirmação e lista de opções não são,
 * mesmo com anúncio junto. Também não é a última frase que faz um pedido direto à pessoa, a que só avisa
 * que espera, e a que prende a ação anunciada a um ato da pessoa.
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
  if (ultimaFrasePedeAoUsuario(texto)) return responder(false, 'pede-ao-usuario');
  if (sinais.terminaEmDoisPontos) return responder(true, 'termina-em-dois-pontos');
  if (ultimaFraseAguardaUsuario(texto) || ultimaFraseSoEspera(texto)) return responder(false, 'aguarda-usuario');
  if (ultimaFraseDependeDoUsuario(texto)) return responder(false, 'depende-do-usuario');
  if (sinais.verboDeIntencao) return responder(true, 'verbo-de-intencao');
  return responder(false, 'outro-texto');
}

/**
 * Decide se a resposta que encerraria o turno é descartada e pedida de novo.
 * Entrada: config ({ modo, tentativas, gatilho, repetidas, tetoDoTurno }), resposta ({ texto, chamadas, finishReason }),
 * feitas (novas tentativas já feitas para esta parada), ativa (false enquanto o arquivo-sinal não existe),
 * noTurno (intervenções já feitas desde o último pedido do usuário) e iguais (quantas primeiras tentativas
 * desse intervalo descartaram este mesmo texto depois das mesmas chamadas). Com iguais em config.repetidas, ou
 * noTurno em config.tetoDoTurno, a resposta passa, com o motivo "texto-repetido" ou "teto-do-turno": é o que
 * encerra o ciclo em que o modelo alterna uma chamada de ferramenta e o mesmo anúncio. Sem o campo na
 * configuração vale o padrão dele (3 e 10), e com 0 o limite fica desligado.
 * Devolve { agir, motivo, tentativa, obrigar }. tentativa é o número da nova tentativa (de 1 em diante)
 * e obrigar diz se o pedido dela leva tool_choice "required".
 */
export function decidir({ config, resposta, feitas = 0, ativa = true, noTurno = 0, iguais = 0 }) {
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
  const repetidas = config.repetidas ?? REPETIDAS_PADRAO;
  const tetoDoTurno = config.tetoDoTurno ?? TETO_DO_TURNO_PADRAO;
  if (repetidas > 0 && iguais >= repetidas) return negar('texto-repetido');
  if (tetoDoTurno > 0 && noTurno >= tetoDoTurno) return negar('teto-do-turno');
  return { agir: true, motivo, tentativa: feitas + 1, obrigar: config.modo === 'obrigar' };
}

// Motivos de decidir que são saída por um dos limites do turno.
export const SAIDAS_POR_LIMITE = Object.freeze(['texto-repetido', 'teto-do-turno']);

/**
 * Linha do registro para a parada que passou por causa de um limite do turno.
 * Entrada: { config, motivo (o de decidir), texto, noTurno, iguais, quando }. Devolve o objeto da linha, com
 * `agiu: false` e `limite`, ou null quando o motivo não é uma saída por limite.
 */
export function linhaDoLimite({ config, motivo, texto, noTurno, iguais, quando = new Date().toISOString() }) {
  if (!SAIDAS_POR_LIMITE.includes(motivo)) return null;
  return { quando, modo: config.modo, gatilho: config.gatilho, agiu: false, limite: motivo, noTurno, iguais, texto: trecho(texto) };
}

/** Diz se uma linha do registro é uma intervenção (uma resposta descartada). A linha de saída por limite não é. */
export function ehIntervencao(linha) {
  return linha !== null && typeof linha === 'object' && linha.agiu !== false;
}

/** A forma de um texto usada para dizer se dois textos descartados são o mesmo: sem espaços repetidos nem nas pontas. */
export function chaveDoTexto(texto) {
  return String(texto ?? '').replace(/\s+/g, ' ').trim();
}

/** Os primeiros 200 caracteres de um texto, para o registro das intervenções. */
export function trecho(texto) {
  return String(texto ?? '').slice(0, TAMANHO_DO_TRECHO);
}
