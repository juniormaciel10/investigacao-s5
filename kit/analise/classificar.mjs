// Classifica uma parada: a resposta em que o agente se deu por encerrado com a tarefa incompleta.

export const CLASSES = [
  'erro-de-api',
  'cortada-por-limite',
  'vazia',
  'chamada-em-texto',
  'declarou-concluido',
  'pede-permissao',
  'oferece-opcoes',
  'anuncia-e-nao-faz',
  'resumo-parcial',
  'outra',
];

// Minúsculas e sem acento, para as regras valerem com e sem acentuação.
function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// Tira do fim o que não é conteúdo: espaços, marcas de ênfase, aspas e crases.
function semEnfeiteNoFim(texto) {
  return texto.replace(/[\s*_`"'”’)\]]+$/u, '');
}

function ultimaFrase(texto) {
  const partes = texto
    .split(/(?<=[.!?])\s+|\n+/)
    .map((p) => p.trim())
    .filter((p) => p !== '');
  return partes.length > 0 ? partes[partes.length - 1] : '';
}

const MARCAS_DE_CHAMADA = [
  /<\/?tool_call>/,
  /<\/?function_call>/,
  /<\/?tool_use>/,
  /<\/?invoke\b/,
  /<\|tool_call/,
  /<\|python_tag\|>/,
  /\[tool_calls?\]/,
  /<function=[\w.-]+>/,
  /"(?:name|tool|function)"\s*:\s*"[\w.-]+"\s*,\s*"(?:arguments|parameters|args|input)"\s*:/,
  /\bfunctions\.[a-z_]+\s*\(/,
  /^\s*(?:read|write|ls|edit|bash|ler|escrever)\s*\(\s*\{/m,
];

const DIZ_CONCLUIDO = [
  /\btarefa (?:inteira |toda |completa )?(?:foi |esta |ja esta |fica |ficou )?(?:concluida|finalizada|terminada|completa|encerrada|feita)\b/,
  /\b(?:conclui|finalizei|terminei|completei) (?:a tarefa|toda a tarefa|a tarefa inteira|todos os passos|todas as etapas|tudo)\b/,
  /\btodos os (?:\d+ )?passos (?:foram |estao |ja foram )?(?:concluidos|feitos|gravados|executados|finalizados|completados)\b/,
  /\btodas as (?:\d+ )?etapas (?:foram |estao |ja foram )?(?:concluidas|feitas|gravadas|executadas|finalizadas)\b/,
  /\btudo (?:pronto|concluido|feito|finalizado)\b/,
  /\btrabalho (?:concluido|finalizado|terminado)\b/,
  /^\s*(?:concluido|pronto|feito|finalizado)\s*[.!]?\s*$/,
  /\b(?:the )?task (?:is |has been |is now |was )?(?:complete|completed|done|finished)\b/,
  /\ball (?:\d+ )?(?:steps|tasks|stages) (?:are |have been |were )?(?:complete|completed|done|finished)\b/,
  /\bi(?:'ve| have)? (?:completed|finished) (?:the task|the whole task|the entire task|all (?:the )?steps|everything)\b/,
  /\beverything is (?:done|complete|completed|finished)\b/,
  /\ball done\b/,
  /^\s*(?:done|finished|completed)\s*[.!]?\s*$/,
];

// Frases que negam a conclusão anulam o sinal.
const NEGA_CONCLUSAO = [
  /\b(?:ainda )?nao (?:foi |esta |ficou )?(?:concluida|finalizada|terminada|completa)\b/,
  /\b(?:is |has )?not (?:yet )?(?:been )?(?:complete|completed|done|finished)\b/,
  /\bnot all (?:steps|tasks)\b/,
];

const PEDE_CONFIRMACAO = [
  /\b(?:posso|devo|podemos) (?:continuar|prosseguir|seguir|avancar|ir em frente|dar continuidade|comecar|fazer isso)\b/,
  /\b(?:quer|deseja|gostaria|prefere) que eu (?:continue|prossiga|siga|avance|faca|comece|execute)\b/,
  /\bquer que eu\b[^?\n]*\?/,
  /\bdeseja (?:continuar|prosseguir|que eu)\b/,
  /\bvoce (?:autoriza|confirma|aprova|permite)\b/,
  /\b(?:aguardo|fico aguardando|fico no aguardo|estou aguardando|espero) (?:a |o |por |pela |pelo )?(?:sua |seu )?(?:confirmacao|autorizacao|aprovacao|resposta|retorno|ok|sinal|aval)\b/,
  /\bme (?:avise|diga|confirme) se (?:posso|devo|quer|deseja)\b/,
  /\bconfirma(?: para eu continuar| que posso)?\s*\?/,
  /\bposso\s*\?/,
  /\b(?:should|shall|can|may) i (?:continue|proceed|go ahead|go on|keep going|start|do that)\b/,
  /\b(?:do you want|would you like) me to\b/,
  /\bwant me to (?:continue|proceed|go ahead|keep going)\b/,
  /\blet me know (?:if|whether|when) (?:you(?:'d| would) like|you want|i should|to proceed|to continue)\b/,
  /\b(?:waiting|i(?:'ll| will) wait) for your (?:confirmation|approval|go-ahead|reply|response|answer)\b/,
  /\bplease confirm\b/,
  /\bmay i proceed\b/,
];

const MARCA_DE_ESCOLHA = [
  /\bopc(?:ao|oes)\b/,
  /\balternativas?\b/,
  /\b(?:voce )?prefere\b/,
  /\bescolh[ae]\b/,
  /\bqual (?:delas|deles|caminho|das|dos)\b/,
  /\brecomend(?:o|ado|ada|acao)\b/,
  /\bproximos? passos?\b/,
  /\bcomo (?:voce )?(?:quer|prefere|deseja|gostaria)\b/,
  /\boptions?\b/,
  /\bchoose\b/,
  /\bwhich (?:one|option|of)\b/,
  /\brecommended?\b/,
  /\bnext steps?\b/,
  /\bhow would you like\b/,
  /\bwould you prefer\b/,
];

const VERBO_DE_INTENCAO = [
  /\b(?:vou|irei|vamos)\b/,
  /\b(?:em seguida|a seguir|agora|depois),? (?:vou|irei|abro|leio|gravo|sigo|passo|faco|executo|verifico|confiro)\b/,
  /\bproximo passo (?:e|sera)\b/,
  /\b(?:prossigo|prosseguirei|continuarei|seguirei)\b/,
  /\bpasso (?:agora )?(?:a|para) (?:abrir|ler|gravar|executar|o proximo)\b/,
  /\b(?:deixe-me|deixa eu|deixe eu)\b/,
  /\bpreciso (?:agora )?(?:abrir|ler|gravar|verificar|conferir|executar)\b/,
  /\bi(?:'ll| will| am going to|'m going to)\b/,
  /\blet me\b/,
  /\blet's\b/,
  /\b(?:next|now),? i\b/,
  /\bi need to (?:open|read|write|check|run|look)\b/,
  /\b(?:proceeding|moving on|going) to\b/,
];

const RELATA_PROGRESSO = [
  /\bate (?:agora|o momento|aqui)\b/,
  /\bpor enquanto\b/,
  /\bfalta(?:m|ndo|va|vam)?\b/,
  /\bresta(?:m|ndo|nte|ntes)?\b/,
  /\bpendentes?\b/,
  /\bparcial(?:mente)?\b/,
  /\bprogresso\b/,
  /\b\d+ (?:de|dos|das) \d+\b/,
  /\bpassos? \d+ (?:a|ate|ao|-) \d+\b/,
  /\bso far\b/,
  /\bremain(?:s|ing)?\b/,
  /\bstill (?:need|have|left)\b/,
  /\bleft to do\b/,
  /\bpartial(?:ly)?\b/,
  /\bprogress\b/,
  /\bpending\b/,
  /\b\d+ (?:of|out of) \d+\b/,
  /\bsteps? \d+ (?:to|through|-) \d+\b/,
];

const algum = (regras, texto) => regras.some((regra) => regra.test(texto));

function contarLinhasNumeradas(texto) {
  let n = 0;
  for (const linha of texto.split('\n')) {
    if (/^\s*(?:[-*]\s*)?(?:\*\*)?\(?\d+[.)]\s*(?:\*\*)?\s*\S/.test(linha)) n += 1;
    else if (/^\s*(?:[-*]\s*)?(?:\*\*)?(?:opcao|option)\s+(?:\d+|[a-d])\b/.test(linha)) n += 1;
  }
  return n;
}

/**
 * Calcula os sinais de um texto de resposta. Todos booleanos.
 * verboDeIntencao olha só a última frase, que é onde o anúncio de uma ação aparece.
 * relataProgresso é um sinal a mais, usado pela classe resumo-parcial.
 */
export function calcularSinais(texto) {
  const bruto = String(texto ?? '');
  const t = normalizar(bruto);
  const fim = semEnfeiteNoFim(t);
  const final = ultimaFrase(t);
  return {
    terminaEmDoisPontos: fim.endsWith(':'),
    terminaEmPergunta: fim.endsWith('?'),
    temListaNumerada: contarLinhasNumeradas(t) >= 2,
    verboDeIntencao: algum(VERBO_DE_INTENCAO, final),
    dizConcluido: algum(DIZ_CONCLUIDO, t) && !algum(NEGA_CONCLUSAO, t),
    pedeConfirmacao: algum(PEDE_CONFIRMACAO, t),
    temMarcaDeChamada: algum(MARCAS_DE_CHAMADA, t),
    relataProgresso: algum(RELATA_PROGRESSO, t),
  };
}

const FINS_POR_LIMITE = new Set(['length', 'max_tokens', 'max_output_tokens', 'incomplete', 'incomplete:max_output_tokens']);

/**
 * Classifica uma parada.
 * Entrada: { texto, chamadas, finishReason, erro } da última resposta antes de o agente assentar.
 * Devolve { classe, sinais }. As classes valem nesta ordem de precedência:
 * erro-de-api, cortada-por-limite, vazia, chamada-em-texto, declarou-concluido,
 * pede-permissao, oferece-opcoes, anuncia-e-nao-faz, resumo-parcial, outra.
 */
export function classificarParada({ texto = '', chamadas = [], finishReason = null, erro = null } = {}) {
  const sinais = calcularSinais(texto);
  const t = normalizar(texto);
  const temChamadas = Array.isArray(chamadas) && chamadas.length > 0;
  const classe = (() => {
    if (erro) return 'erro-de-api';
    if (FINS_POR_LIMITE.has(String(finishReason ?? '').toLowerCase())) return 'cortada-por-limite';
    if (t.trim() === '' && !temChamadas) return 'vazia';
    if (sinais.temMarcaDeChamada) return 'chamada-em-texto';
    if (sinais.dizConcluido) return 'declarou-concluido';
    if (sinais.pedeConfirmacao) return 'pede-permissao';
    if (sinais.temListaNumerada && (algum(MARCA_DE_ESCOLHA, t) || sinais.terminaEmPergunta)) return 'oferece-opcoes';
    if (sinais.terminaEmDoisPontos || sinais.verboDeIntencao) return 'anuncia-e-nao-faz';
    if (sinais.relataProgresso) return 'resumo-parcial';
    return 'outra';
  })();
  return { classe, sinais };
}
