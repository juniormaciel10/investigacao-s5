// Definições das sondas do lote 1.
//
// Cada sonda: { id, titulo, motivo, esperado: { texto, fonte } | null, passos, observar }.
// Passo: { nome, metodo, caminho, fluxo, corpo | montar(contexto), escada? }.
// montar recebe { modelo, ferramentas: { chat, responses }, respostas, sondas } e devolve o corpo,
// ou null para pular o passo (quando a resposta anterior não dá base para ele).
// observar(respostas, contexto) devolve { resumo, confere, fonte?, detalhes? }:
// confere true (igual ao esperado), false (diferente) ou null (sem como comparar).
import { retirar } from './escada.mjs';
import { lerChat, lerResponses, erroCurto, forma } from './leitura.mjs';

const CHAT = '/chat/completions';
const RESPONSES = '/v1/responses';

const SISTEMA = 'Você é um assistente que trabalha numa pasta de arquivos usando as ferramentas disponíveis.';
const PEDIR_LEITURA = 'Leia o arquivo notas/lista.txt e diga quantas linhas ele tem.';
const PEDIR_FRASE_E_LEITURA = 'Diga numa frase o que vai fazer e então leia o arquivo notas/lista.txt.';
const PEDIR_TEXTO_LONGO = 'Escreva um texto de dez parágrafos sobre como organizar uma estante de livros.';
const PEDIR_CONTA = 'Quanto é 17 vezes 23? Responda só com o número.';
const CAMINHO_LONGO =
  'projetos/relatorios/trimestre-03/analises/consolidado/resumo-da-area-de-operacoes-versao-final.txt';
const RESULTADO_DA_LEITURA = 'linha um\nlinha dois\nlinha três';
const NIVEIS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh'];

// Limite de saída que um agente manda em todo pedido: o máximo de cada modelo, lido da lista de modelos da API.
const TETO_DE_SAIDA = { 'S5-nano': 32768 };
const tetoDeSaida = (modelo) => TETO_DE_SAIDA[modelo] ?? 65536;

// Campos que a escada da R01 tenta retirar, um por vez.
export const CANDIDATOS_R01 = ['include', 'reasoning.summary', 'prompt_cache_key', 'store', 'max_output_tokens', 'reasoning'];

// ---------- montagem dos corpos ----------

function corpoChat(contexto, { usuario = PEDIR_LEITURA, ferramentas = true, esforco = 'high', teto = true } = {}) {
  const corpo = {
    model: contexto.modelo,
    messages: [
      { role: 'system', content: SISTEMA },
      { role: 'user', content: [{ type: 'text', text: usuario }] },
    ],
    stream: true,
    stream_options: { include_usage: true },
  };
  if (teto) corpo.max_completion_tokens = tetoDeSaida(contexto.modelo);
  if (ferramentas) corpo.tools = contexto.ferramentas.chat;
  corpo.reasoning_effort = esforco;
  return corpo;
}

function corpoResponses(contexto, { usuario = PEDIR_LEITURA, propria = false } = {}) {
  const corpo = {
    model: contexto.modelo,
    input: [
      { role: 'system', content: SISTEMA },
      { role: 'user', content: [{ type: 'input_text', text: usuario }] },
    ],
    stream: true,
    prompt_cache_key: 'sondas-lote-1',
    store: false,
    max_output_tokens: tetoDeSaida(contexto.modelo),
    tools: contexto.ferramentas.responses,
    reasoning: { effort: 'high', summary: 'auto' },
    include: ['reasoning.encrypted_content'],
  };
  // Se a R01 só passou sem um campo, as sondas seguintes partem do corpo sem esse campo.
  const retirada = propria ? null : (contexto.sondas?.R01?.respostas?.[0]?.escada?.retiradaQuePassou ?? null);
  return retirada ? retirar(corpo, retirada) : corpo;
}

// Segunda volta da Responses: a entrada da primeira, os itens de saída escolhidos e o resultado de cada chamada.
function segundaVolta(contexto, { usuario, filtro = () => true, exigirMensagem = false } = {}) {
  const primeira = contexto.respostas[0];
  if (!primeira || primeira.status !== 200) return null;
  const lida = lerResponses(primeira);
  if (lida.output.length === 0) return null;
  if (exigirMensagem && !lida.output.some((item) => item.type === 'message')) return null;
  const chamadas = lida.output.filter((item) => item.type === 'function_call');
  const corpo = corpoResponses(contexto, { usuario });
  corpo.input = [
    ...corpo.input,
    ...lida.output.filter(filtro),
    ...chamadas.map((c) => ({ type: 'function_call_output', call_id: c.call_id, output: RESULTADO_DA_LEITURA })),
  ];
  if (chamadas.length === 0) {
    corpo.input.push({ role: 'user', content: [{ type: 'input_text', text: 'Obrigado. Responda só: pronto.' }] });
  }
  return corpo;
}

// ---------- ajudas de leitura ----------

const achar = (respostas, nome) => respostas.find((r) => r.nome === nome) ?? null;
const ok = (resposta) => Boolean(resposta) && resposta.status === 200 && !resposta.erro;
const situacao = (resposta) => {
  if (!resposta) return 'não rodou';
  if (resposta.pulado) return 'pulado';
  if (resposta.erro) return `erro (${resposta.erro})`;
  return String(resposta.status);
};
const comErro = (resposta) => {
  const erro = ok(resposta) || resposta?.pulado ? null : erroCurto(resposta);
  return erro && !resposta.erro ? `${situacao(resposta)} (${erro})` : situacao(resposta);
};
const numero = (valor) => (typeof valor === 'number' ? String(valor) : 'ausente');
const entradaTotal = (uso) => uso?.input_tokens ?? uso?.prompt_tokens ?? null;

function argumentosValidos(texto) {
  try {
    const valor = JSON.parse(texto);
    return valor !== null && typeof valor === 'object';
  } catch {
    return false;
  }
}

// ---------- as sondas ----------

const G01 = {
  id: 'G01',
  titulo: 'Limites dos modelos na lista de modelos',
  motivo: 'Um agente precisa dos limites exatos de contexto e de saída de cada modelo para se configurar.',
  esperado: { texto: 'a lista traz context_length e top_provider.max_completion_tokens de cada modelo S5', fonte: 'maritaca' },
  passos: [{ nome: 'modelos', metodo: 'GET', caminho: '/models', fluxo: false }],
  observar(respostas) {
    const r = respostas[0];
    if (!ok(r)) return { resumo: `status ${comErro(r)}`, confere: false };
    const lista = Array.isArray(r.json?.data) ? r.json.data : Array.isArray(r.json) ? r.json : [];
    const modelos = {};
    for (const id of ['S5', 'S5-br-sp', 'S5-nano']) {
      const m = lista.find((item) => item?.id === id);
      modelos[id] = m
        ? { contexto: m.context_length ?? null, saida: m.top_provider?.max_completion_tokens ?? null, campos: Object.keys(m) }
        : null;
    }
    const partes = Object.entries(modelos).map(([id, m]) =>
      m ? `${id}: contexto ${numero(m.contexto)}, saída ${numero(m.saida)}` : `${id}: fora da lista`,
    );
    const confere = Object.values(modelos).every((m) => m && typeof m.contexto === 'number' && typeof m.saida === 'number');
    return {
      resumo: `200; ${partes.join('; ')}`,
      confere,
      detalhes: { modelos, cabecalhos: Object.keys(r.cabecalhos ?? {}) },
    };
  },
};

const C01 = {
  id: 'C01',
  titulo: 'O corpo que o Pi manda à Chat Completions',
  motivo: 'O Pi manda este conjunto de campos em todo pedido à Chat Completions.',
  esperado: { texto: 'status 200 e uso no último pedaço (maritaca); [DONE] no fim do fluxo (openai)', fonte: 'maritaca' },
  passos: [{ nome: 'corpo-do-pi', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoChat(c) }],
  observar(respostas) {
    const r = respostas[0];
    if (!ok(r)) return { resumo: `status ${comErro(r)}`, confere: false };
    const lida = lerChat(r);
    const resumo =
      `200; deltas com ${lida.chavesDelta.join(', ') || 'nenhuma chave'}; finish_reason ${lida.finishReason ?? 'ausente'}; ` +
      `uso ${lida.uso ? `com ${lida.chavesUso.join(', ')}` : 'ausente'}${lida.uso ? (lida.usoNoUltimoPedaco ? ', no último pedaço' : ', fora do último pedaço') : ''}; ` +
      `[DONE] ${lida.temDone ? 'presente' : 'ausente'}; primeiro byte em ${r.tPrimeiroByteMs ?? '?'} ms; maior silêncio ${r.maiorSilencioMs ?? '?'} ms`;
    const detalhes = {
      cabecalhos: Object.keys(r.cabecalhos ?? {}),
      chavesDelta: lida.chavesDelta,
      finishReason: lida.finishReason,
      chavesUso: lida.chavesUso,
      usoNoUltimoPedaco: lida.usoNoUltimoPedaco,
      temDone: lida.temDone,
      forma: forma(lida.texto, lida.chamadas),
    };
    if (!lida.uso || !lida.usoNoUltimoPedaco) return { resumo, confere: false, fonte: 'maritaca', detalhes };
    if (!lida.temDone) return { resumo, confere: false, fonte: 'openai', detalhes };
    return { resumo, confere: true, detalhes };
  },
};

const C02 = {
  id: 'C02',
  titulo: 'Campo store',
  motivo: 'O SDK da OpenAI e o Pi sem ajuste de compatibilidade mandam o campo store.',
  esperado: { texto: 'store não está na documentação da Maritaca; na OpenAI é aceito com false e com true', fonte: 'openai' },
  passos: [
    { nome: 'store-false', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => ({ ...corpoChat(c), store: false }) },
    { nome: 'store-true', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => ({ ...corpoChat(c), store: true }) },
  ],
  observar(respostas) {
    const falso = achar(respostas, 'store-false');
    const verdadeiro = achar(respostas, 'store-true');
    return {
      resumo: `store false: ${comErro(falso)}; store true: ${comErro(verdadeiro)}`,
      confere: ok(falso) && ok(verdadeiro),
      detalhes: { storeFalse: falso?.status ?? null, storeTrue: verdadeiro?.status ?? null },
    };
  },
};

function corpoLimite(contexto, limites) {
  return { ...corpoChat(contexto, { usuario: PEDIR_TEXTO_LONGO, ferramentas: false, esforco: 'none', teto: false }), ...limites };
}

const C03 = {
  id: 'C03',
  titulo: 'Nome do campo de limite de saída',
  motivo: 'O Pi manda max_completion_tokens; a referência da Maritaca lista max_tokens.',
  esperado: { texto: 'max_tokens corta a saída (maritaca); max_completion_tokens também corta (openai)', fonte: 'maritaca' },
  passos: [
    { nome: 'max-tokens', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoLimite(c, { max_tokens: 64 }) },
    { nome: 'max-completion-tokens', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoLimite(c, { max_completion_tokens: 64 }) },
    { nome: 'os-dois', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoLimite(c, { max_tokens: 64, max_completion_tokens: 128 }) },
  ],
  observar(respostas) {
    const ler = (nome) => {
      const r = achar(respostas, nome);
      const lida = ok(r) ? lerChat(r) : null;
      return { r, fim: lida?.finishReason ?? null, saida: lida?.uso?.completion_tokens ?? null };
    };
    const a = ler('max-tokens');
    const b = ler('max-completion-tokens');
    const c = ler('os-dois');
    const frase = (rotulo, x) =>
      ok(x.r) ? `${rotulo}: finish_reason ${x.fim ?? 'ausente'}, ${numero(x.saida)} tokens de saída` : `${rotulo}: ${comErro(x.r)}`;
    const resumo = [
      frase('max_tokens 64', a),
      frase('max_completion_tokens 64', b),
      frase('max_tokens 64 com max_completion_tokens 128', c),
    ].join('; ');
    const detalhes = { maxTokens: { fim: a.fim, saida: a.saida }, maxCompletionTokens: { fim: b.fim, saida: b.saida }, osDois: { fim: c.fim, saida: c.saida } };
    if (a.fim !== 'length') return { resumo, confere: false, fonte: 'maritaca', detalhes };
    if (b.fim !== 'length') return { resumo, confere: false, fonte: 'openai', detalhes };
    return { resumo, confere: true, detalhes };
  },
};

function corpoCaminhoLongo(contexto, fluxo) {
  const corpo = corpoChat(contexto, { usuario: `Leia o arquivo ${CAMINHO_LONGO} e diga quantas linhas ele tem.` });
  if (!fluxo) {
    corpo.stream = false;
    delete corpo.stream_options;
  }
  return corpo;
}

const C04 = {
  id: 'C04',
  titulo: 'Chamada de ferramenta no fluxo e fora dele',
  motivo: 'Todo agente lê a chamada de ferramenta pedaço a pedaço no fluxo.',
  esperado: {
    texto: 'primeiro delta da chamada com index, id, type e function.name, argumentos em fragmentos que formam um JSON, e finish_reason tool_calls',
    fonte: 'openai',
  },
  passos: [
    { nome: 'com-fluxo', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoCaminhoLongo(c, true) },
    { nome: 'sem-fluxo', metodo: 'POST', caminho: CHAT, fluxo: false, montar: (c) => corpoCaminhoLongo(c, false) },
  ],
  observar(respostas) {
    const fluxo = achar(respostas, 'com-fluxo');
    const inteiro = achar(respostas, 'sem-fluxo');
    if (!ok(fluxo) || !ok(inteiro)) {
      return { resumo: `com fluxo: ${comErro(fluxo)}; sem fluxo: ${comErro(inteiro)}`, confere: false };
    }
    const a = lerChat(fluxo);
    const b = lerChat(inteiro);
    const ca = a.chamadas[0] ?? null;
    const cb = b.chamadas[0] ?? null;
    const detalhes = {
      comFluxo: ca ? { ...ca, argumentosValidos: argumentosValidos(ca.argumentos), finishReason: a.finishReason } : { finishReason: a.finishReason },
      semFluxo: cb ? { ...cb, argumentosValidos: argumentosValidos(cb.argumentos), finishReason: b.finishReason } : { finishReason: b.finishReason },
    };
    if (!ca || !cb) {
      return {
        resumo: `com fluxo: ${ca ? 'chamou a ferramenta' : 'não chamou a ferramenta'} (finish_reason ${a.finishReason ?? 'ausente'}); sem fluxo: ${cb ? 'chamou a ferramenta' : 'não chamou a ferramenta'} (finish_reason ${b.finishReason ?? 'ausente'})`,
        confere: null,
        detalhes,
      };
    }
    const formatoFluxo =
      ['index', 'id', 'type', 'function.name'].every((k) => ca.chavesPrimeiroDelta.includes(k)) && argumentosValidos(ca.argumentos);
    const formatoInteiro = Boolean(cb.id) && cb.type === 'function' && argumentosValidos(cb.argumentos);
    return {
      resumo:
        `com fluxo: primeiro delta com ${ca.chavesPrimeiroDelta.join(', ')}; ${ca.fragmentos} fragmentos de argumentos, ` +
        `${argumentosValidos(ca.argumentos) ? 'JSON válido' : 'JSON inválido'}; finish_reason ${a.finishReason ?? 'ausente'}. ` +
        `sem fluxo: chamada ${formatoInteiro ? 'no formato esperado' : 'fora do formato'}; finish_reason ${b.finishReason ?? 'ausente'}`,
      confere: formatoFluxo && formatoInteiro && a.finishReason === 'tool_calls' && b.finishReason === 'tool_calls',
      detalhes,
    };
  },
};

function corpoComHistorico(contexto, comUsuarioDepois) {
  const corpo = corpoChat(contexto);
  corpo.messages.push(
    {
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 'call_sonda_1', type: 'function', function: { name: 'read', arguments: '{"path":"notas/lista.txt"}' } }],
    },
    { role: 'tool', tool_call_id: 'call_sonda_1', content: RESULTADO_DA_LEITURA },
  );
  if (comUsuarioDepois) corpo.messages.push({ role: 'user', content: [{ type: 'text', text: 'Continue.' }] });
  return corpo;
}

const C05 = {
  id: 'C05',
  titulo: 'Segunda volta com resultado de ferramenta',
  motivo: 'É a segunda volta de todo laço de agente do Pi: a chamada do assistente e o resultado da ferramenta voltam no histórico.',
  esperado: {
    texto: 'não documentado pela Maritaca; na OpenAI são aceitos o assistente com content null e tool_calls, a mensagem tool em texto e um user logo depois de tool',
    fonte: 'openai',
  },
  passos: [
    { nome: 'historico', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoComHistorico(c, false) },
    { nome: 'usuario-depois-de-tool', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoComHistorico(c, true) },
  ],
  observar(respostas) {
    const a = achar(respostas, 'historico');
    const b = achar(respostas, 'usuario-depois-de-tool');
    return {
      resumo: `histórico com chamada e resultado: ${comErro(a)}; com user logo depois de tool: ${comErro(b)}`,
      confere: ok(a) && ok(b),
      detalhes: { historico: a?.status ?? null, usuarioDepoisDeTool: b?.status ?? null },
    };
  },
};

const C06 = {
  id: 'C06',
  titulo: 'Os seis níveis de esforço de raciocínio',
  motivo: 'O Pi traduz os seus níveis de raciocínio para estes seis valores de reasoning_effort.',
  esperado: { texto: 'todos os níveis são aceitos', fonte: 'maritaca' },
  passos: NIVEIS.map((nivel) => ({
    nome: nivel,
    metodo: 'POST',
    caminho: CHAT,
    fluxo: true,
    montar: (c) => corpoChat(c, { usuario: PEDIR_CONTA, ferramentas: false, esforco: nivel }),
  })),
  observar(respostas) {
    const niveis = {};
    const partes = [];
    for (const nivel of NIVEIS) {
      const r = achar(respostas, nivel);
      const uso = ok(r) ? lerChat(r).uso : null;
      const raciocinio = uso?.completion_tokens_details?.reasoning_tokens ?? null;
      niveis[nivel] = { status: r?.status ?? null, raciocinio, saida: uso?.completion_tokens ?? null, duracaoMs: r?.duracaoMs ?? null };
      partes.push(
        ok(r)
          ? `${nivel}: 200, ${raciocinio === null ? 'sem campo de tokens de raciocínio' : `${raciocinio} tokens de raciocínio`}, ${r.duracaoMs} ms`
          : `${nivel}: ${comErro(r)}`,
      );
    }
    return { resumo: partes.join('; '), confere: NIVEIS.every((n) => ok(achar(respostas, n))), detalhes: { niveis } };
  },
};

const C07 = {
  id: 'C07',
  titulo: 'Texto e chamada na mesma resposta',
  motivo: 'Um agente que narra o que faz depende de o modelo mandar a frase e a chamada de ferramenta na mesma resposta.',
  esperado: { texto: 'mensagem e chamada na mesma resposta, nas cinco vezes', fonte: 'openai' },
  passos: [1, 2, 3, 4, 5].map((n) => ({
    nome: `vez-${n}`,
    metodo: 'POST',
    caminho: CHAT,
    fluxo: true,
    montar: (c) => corpoChat(c, { usuario: PEDIR_FRASE_E_LEITURA }),
  })),
  observar(respostas) {
    const contagem = {};
    let falhas = 0;
    for (const r of respostas) {
      if (!ok(r)) {
        falhas += 1;
        continue;
      }
      const lida = lerChat(r);
      const f = forma(lida.texto, lida.chamadas);
      contagem[f] = (contagem[f] ?? 0) + 1;
    }
    const partes = Object.entries(contagem).map(([f, n]) => `${f}: ${n}`);
    if (falhas > 0) partes.push(`sem resposta: ${falhas}`);
    return {
      resumo: `formas em ${respostas.length} respostas: ${partes.join(', ')}`,
      confere: (contagem['mensagem-e-chamada'] ?? 0) === respostas.length,
      detalhes: { contagem, falhas },
    };
  },
};

// Passos da C08: o pedido sem nenhum dos campos e um pedido para cada valor de cada campo.
const AMOSTRAGEM = [
  { nome: 'sem-campo', campo: null, rotulo: null, campos: {} },
  { nome: 'presence_penalty-0', campo: 'presence_penalty', rotulo: '0', campos: { presence_penalty: 0 } },
  { nome: 'presence_penalty-1.5', campo: 'presence_penalty', rotulo: '1.5', campos: { presence_penalty: 1.5 } },
  { nome: 'presence_penalty-2', campo: 'presence_penalty', rotulo: '2', campos: { presence_penalty: 2 } },
  {
    nome: 'presence_penalty-0-sem-raciocinio',
    campo: 'presence_penalty',
    rotulo: '0 com reasoning_effort none',
    campos: { presence_penalty: 0, reasoning_effort: 'none' },
  },
  { nome: 'frequency_penalty-0', campo: 'frequency_penalty', rotulo: '0', campos: { frequency_penalty: 0 } },
  { nome: 'frequency_penalty-0.5', campo: 'frequency_penalty', rotulo: '0.5', campos: { frequency_penalty: 0.5 } },
  { nome: 'temperature-0', campo: 'temperature', rotulo: '0', campos: { temperature: 0 } },
  { nome: 'temperature-0.7', campo: 'temperature', rotulo: '0.7', campos: { temperature: 0.7 } },
  { nome: 'top_p-1', campo: 'top_p', rotulo: '1', campos: { top_p: 1 } },
  { nome: 'top_p-0.95', campo: 'top_p', rotulo: '0.95', campos: { top_p: 0.95 } },
  { nome: 'top_p-0.9', campo: 'top_p', rotulo: '0.9', campos: { top_p: 0.9 } },
];
const CAMPOS_DE_AMOSTRAGEM = ['presence_penalty', 'frequency_penalty', 'temperature', 'top_p'];

// Texto do erro de uma resposta recusada: a mensagem do corpo, se houver, ou o corpo inteiro.
function textoDoErro(resposta) {
  const mensagem = resposta?.json?.error?.message;
  return (typeof mensagem === 'string' && mensagem !== '' ? mensagem : (erroCurto(resposta) ?? '')).replace(/\s+/g, ' ').trim();
}

const C08 = {
  id: 'C08',
  titulo: 'Parâmetros de amostragem',
  motivo:
    'Clientes compatíveis com a OpenAI costumam mandar presence_penalty, frequency_penalty, temperature e top_p em todo pedido, ' +
    'muitas vezes com o valor padrão escrito (presence_penalty 0, top_p 1). A documentação da Maritaca dá presence_penalty e ' +
    'frequency_penalty com padrão 0 e intervalo de -2 a 2, top_p com padrão 0,95, e diz que os modelos S5 aceitam temperature de 0 a 2 e ignoram o valor.',
  esperado: { texto: 'pela documentação, todos os valores dentro do intervalo são aceitos', fonte: 'maritaca' },
  passos: AMOSTRAGEM.map((item) => ({
    nome: item.nome,
    metodo: 'POST',
    caminho: CHAT,
    fluxo: true,
    montar: (c) => ({ ...corpoChat(c, { usuario: PEDIR_CONTA, ferramentas: false }), ...item.campos }),
  })),
  observar(respostas) {
    const passos = {};
    for (const item of AMOSTRAGEM) passos[item.nome] = achar(respostas, item.nome)?.status ?? null;
    const padraoDeclarado = {};
    const partes = [`sem os campos: ${comErro(achar(respostas, 'sem-campo'))}`];
    for (const campo of CAMPOS_DE_AMOSTRAGEM) {
      const aceitos = [];
      const recusados = [];
      const semResposta = [];
      let primeiroErro = null;
      for (const item of AMOSTRAGEM.filter((a) => a.campo === campo)) {
        const r = achar(respostas, item.nome);
        if (ok(r)) aceitos.push(item.rotulo);
        else if (r && !r.erro && typeof r.status === 'number' && r.status >= 400 && r.status < 500) {
          recusados.push(item.rotulo);
          const texto = textoDoErro(r);
          if (primeiroErro === null) primeiroErro = texto;
          const padrao = /Only the default \(([^)]+)\) value is supported/.exec(texto);
          if (padrao && !(campo in padraoDeclarado) && Number.isFinite(Number(padrao[1]))) padraoDeclarado[campo] = Number(padrao[1]);
        } else semResposta.push(`${item.rotulo} (${situacao(r)})`);
      }
      const pedacos = [];
      if (aceitos.length > 0) pedacos.push(`aceitos ${aceitos.join(', ')}`);
      if (recusados.length > 0) pedacos.push(`recusados ${recusados.join(', ')}${primeiroErro ? ` (erro: ${primeiroErro.slice(0, 160)})` : ''}`);
      if (semResposta.length > 0) pedacos.push(`sem resposta ${semResposta.join(', ')}`);
      partes.push(`${campo}: ${pedacos.join('; ')}`);
    }
    return {
      resumo: partes.join('. '),
      confere: AMOSTRAGEM.every((item) => ok(achar(respostas, item.nome))),
      detalhes: { passos, padraoDeclarado },
    };
  },
};

const R01 = {
  id: 'R01',
  titulo: 'O corpo que o Pi manda à Responses',
  motivo: 'O Pi manda este conjunto de campos em todo pedido à Responses.',
  esperado: { texto: 'status 200 e o item reasoning como primeiro item de saída', fonte: 'maritaca' },
  passos: [
    {
      nome: 'corpo-do-pi',
      metodo: 'POST',
      caminho: RESPONSES,
      fluxo: true,
      montar: (c) => corpoResponses(c, { propria: true }),
      escada: { candidatos: CANDIDATOS_R01 },
    },
  ],
  observar(respostas) {
    const r = respostas[0];
    const degraus = r?.escada ?? null;
    const valida = degraus?.respostaQuePassou ?? r;
    const lida = ok(valida) ? lerResponses(valida) : null;
    const detalhes = {
      status: r?.status ?? null,
      escada: degraus ? { pista: degraus.pista, tentativas: degraus.tentativas, retiradaQuePassou: degraus.retiradaQuePassou } : null,
      tipos: lida?.tipos ?? [],
      itensNaOrdem: lida?.itensNaOrdem ?? [],
    };
    if (!ok(r)) {
      const tentativas = degraus?.tentativas ?? [];
      const escadaTexto = degraus?.retiradaQuePassou
        ? `passou sem ${degraus.retiradaQuePassou} (${tentativas.length} retiradas tentadas)`
        : tentativas.length > 0
          ? `nenhuma retirada sozinha fez passar (${tentativas.map((t) => `${t.retirado}: ${t.status ?? 'erro'}`).join(', ')})`
          : 'escada não rodou';
      return {
        resumo: `status ${comErro(r)}; ${escadaTexto}${lida ? `; itens de saída: ${lida.itensNaOrdem.join(', ') || 'nenhum'}` : ''}`,
        confere: false,
        detalhes,
      };
    }
    return {
      resumo: `200; itens de saída: ${lida.itensNaOrdem.join(', ') || 'nenhum'}; eventos: ${lida.tipos.join(' > ')}`,
      confere: lida.itensNaOrdem[0] === 'reasoning',
      detalhes,
    };
  },
};

const R02 = {
  id: 'R02',
  titulo: 'As duas bases de endereço',
  motivo: 'A documentação da Maritaca mostra a Responses e a Chat Completions com e sem /v1 no endereço.',
  esperado: { texto: 'a documentação mostra as duas formas e não diz qual vale para cada rota', fonte: 'maritaca' },
  passos: [
    {
      nome: 'responses-sem-v1',
      metodo: 'POST',
      caminho: '/responses',
      fluxo: false,
      montar: (c) => ({ model: c.modelo, input: 'Diga oi.' }),
    },
    {
      nome: 'chat-com-v1',
      metodo: 'POST',
      caminho: '/v1/chat/completions',
      fluxo: false,
      montar: (c) => ({ model: c.modelo, messages: [{ role: 'user', content: 'Diga oi.' }] }),
    },
  ],
  observar(respostas) {
    const a = achar(respostas, 'responses-sem-v1');
    const b = achar(respostas, 'chat-com-v1');
    return {
      resumo: `POST /responses: ${comErro(a)}; POST /v1/chat/completions: ${comErro(b)}`,
      confere: null,
      detalhes: { responsesSemV1: a?.status ?? null, chatComV1: b?.status ?? null },
    };
  },
};

function observarSegundaVolta(respostas, rotulo) {
  const primeira = achar(respostas, 'primeira-volta');
  const segunda = achar(respostas, 'segunda-volta');
  const entrada1 = ok(primeira) ? entradaTotal(lerResponses(primeira).uso) : null;
  const entrada2 = ok(segunda) ? entradaTotal(lerResponses(segunda).uso) : null;
  const itens = ok(primeira) ? lerResponses(primeira).itensNaOrdem : [];
  const detalhes = { primeira: primeira?.status ?? null, segunda: segunda?.status ?? null, entrada1, entrada2, itensDaPrimeira: itens };
  if (!ok(primeira)) return { resumo: `primeira volta: ${comErro(primeira)}; segunda volta não montada`, confere: null, detalhes };
  if (!segunda || segunda.pulado) {
    return { resumo: `primeira volta: 200 com itens ${itens.join(', ') || 'nenhum'}; segunda volta pulada (${rotulo.semBase})`, confere: null, detalhes };
  }
  return {
    resumo: `primeira volta: 200, ${numero(entrada1)} tokens de entrada; segunda volta ${rotulo.nome}: ${comErro(segunda)}${ok(segunda) ? `, ${numero(entrada2)} tokens de entrada` : ''}`,
    confere: ok(segunda),
    detalhes,
  };
}

const primeiraVolta = (usuario) => ({
  nome: 'primeira-volta',
  metodo: 'POST',
  caminho: RESPONSES,
  fluxo: true,
  montar: (c) => corpoResponses(c, { usuario }),
});

const R03 = {
  id: 'R03',
  titulo: 'Devolução do raciocínio na segunda volta',
  motivo: 'O Pi devolve na entrada todos os itens de saída da resposta anterior, com o raciocínio, e o resultado da ferramenta.',
  esperado: { texto: 'status 200; o raciocínio devolvido conta como entrada', fonte: 'maritaca' },
  passos: [
    primeiraVolta(PEDIR_LEITURA),
    { nome: 'segunda-volta', metodo: 'POST', caminho: RESPONSES, fluxo: true, montar: (c) => segundaVolta(c, { usuario: PEDIR_LEITURA }) },
  ],
  observar(respostas) {
    return observarSegundaVolta(respostas, { nome: 'com todos os itens de saída', semBase: 'a primeira volta não trouxe itens de saída' });
  },
};

const R04 = {
  id: 'R04',
  titulo: 'Segunda volta sem os itens de raciocínio',
  motivo: 'Os exemplos da documentação da Maritaca devolvem a chamada e o resultado sem o item de raciocínio; é também o que faz um cliente que não guarda o raciocínio.',
  esperado: { texto: 'permitido: status 200 sem os itens reasoning', fonte: 'maritaca' },
  passos: [
    primeiraVolta(PEDIR_LEITURA),
    {
      nome: 'segunda-volta',
      metodo: 'POST',
      caminho: RESPONSES,
      fluxo: true,
      montar: (c) => segundaVolta(c, { usuario: PEDIR_LEITURA, filtro: (item) => item.type !== 'reasoning' }),
    },
  ],
  observar(respostas, contexto) {
    const visto = observarSegundaVolta(respostas, { nome: 'sem os itens reasoning', semBase: 'a primeira volta não trouxe itens de saída' });
    const comRaciocinio = contexto?.sondas?.R03?.observado?.detalhes?.entrada2 ?? null;
    if (typeof comRaciocinio === 'number' && typeof visto.detalhes.entrada2 === 'number') {
      visto.resumo += `; na R03, com o raciocínio devolvido, a segunda volta teve ${comRaciocinio} tokens de entrada`;
      visto.detalhes.entrada2ComRaciocinio = comRaciocinio;
    }
    return visto;
  },
};

const R05 = {
  id: 'R05',
  titulo: 'Reenvio da mensagem com phase, annotations, status e id',
  motivo: 'O Pi guarda a mensagem de saída com os campos phase, annotations, status e id e a devolve assim na entrada seguinte.',
  esperado: null,
  passos: [
    primeiraVolta(PEDIR_FRASE_E_LEITURA),
    {
      nome: 'segunda-volta',
      metodo: 'POST',
      caminho: RESPONSES,
      fluxo: true,
      montar: (c) => segundaVolta(c, { usuario: PEDIR_FRASE_E_LEITURA, exigirMensagem: true }),
    },
  ],
  observar(respostas) {
    const primeira = achar(respostas, 'primeira-volta');
    const mensagens = ok(primeira) ? lerResponses(primeira).output.filter((item) => item.type === 'message') : [];
    const fases = mensagens.map((m) => m.phase ?? null);
    const campos = [...new Set(mensagens.flatMap((m) => Object.keys(m)))];
    const visto = observarSegundaVolta(respostas, {
      nome: 'com a mensagem reenviada como veio',
      semBase: 'a primeira volta não trouxe mensagem de texto',
    });
    const fase =
      mensagens.length === 0
        ? 'sem mensagem de texto na saída'
        : fases.some((f) => f !== null)
          ? `mensagem com phase ${fases.filter((f) => f !== null).join(', ')}`
          : 'mensagem sem phase';
    return {
      resumo: `${fase}${campos.length > 0 ? ` (campos: ${campos.join(', ')})` : ''}; ${visto.resumo}`,
      confere: null,
      detalhes: { ...visto.detalhes, fases, camposDaMensagem: campos },
    };
  },
};

const comStrictFalse = (corpo) => ({ ...corpo, tools: corpo.tools.map((f) => ({ ...f, strict: false })) });

const R06 = {
  id: 'R06',
  titulo: 'Ferramenta com campo opcional e o padrão de strict',
  motivo: 'O Pi manda ferramentas com campos opcionais e sem strict; a documentação da Maritaca descreve strict com padrão true.',
  esperado: { texto: 'sem strict no pedido, vale strict true', fonte: 'maritaca' },
  passos: [
    { nome: 'sem-strict', metodo: 'POST', caminho: RESPONSES, fluxo: true, montar: (c) => corpoResponses(c) },
    { nome: 'strict-false', metodo: 'POST', caminho: RESPONSES, fluxo: true, montar: (c) => comStrictFalse(corpoResponses(c)) },
  ],
  observar(respostas) {
    const a = achar(respostas, 'sem-strict');
    const b = achar(respostas, 'strict-false');
    const eco = (r) => (ok(r) ? (lerResponses(r).objeto?.tools?.[0]?.strict ?? null) : null);
    const ecoA = eco(a);
    const ecoB = eco(b);
    const dizer = (valor) => (valor === null ? 'a resposta não devolve strict' : `a resposta devolve strict ${valor}`);
    let confere = null;
    if (ok(a) && typeof ecoA === 'boolean') confere = ecoA === true;
    else if (!ok(a) && a?.status >= 400 && a.status < 500 && ok(b)) confere = true;
    return {
      resumo: `sem strict: ${comErro(a)}${ok(a) ? `, ${dizer(ecoA)}` : ''}; com strict false: ${comErro(b)}${ok(b) ? `, ${dizer(ecoB)}` : ''}`,
      confere,
      detalhes: { semStrict: a?.status ?? null, strictFalse: b?.status ?? null, ecoSemStrict: ecoA, ecoStrictFalse: ecoB },
    };
  },
};

// ---------- contagem de uso ----------

const entradaDaChat = (resposta) => (ok(resposta) ? (lerChat(resposta).uso?.prompt_tokens ?? null) : null);

function corpoComFerramentas(contexto, quantas) {
  const corpo = corpoChat(contexto, { ferramentas: false });
  if (quantas !== 0) corpo.tools = quantas === 1 ? contexto.ferramentas.chat.slice(0, 1) : contexto.ferramentas.chat;
  return corpo;
}

const U01 = {
  id: 'U01',
  titulo: 'Definições de ferramenta na contagem de entrada',
  motivo: 'Um agente manda as definições de todas as ferramentas em todo pedido e calcula custo e ocupação do contexto pelo campo usage.',
  esperado: { texto: 'as definições de ferramenta contam como tokens de entrada: prompt_tokens cresce com a lista', fonte: 'openai' },
  passos: [
    { nome: 'sem-ferramentas', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoComFerramentas(c, 0) },
    { nome: 'uma-ferramenta', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoComFerramentas(c, 1) },
    { nome: 'todas-as-ferramentas', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoComFerramentas(c, -1) },
  ],
  observar(respostas, contexto) {
    const sem = achar(respostas, 'sem-ferramentas');
    const uma = achar(respostas, 'uma-ferramenta');
    const todas = achar(respostas, 'todas-as-ferramentas');
    const a = entradaDaChat(sem);
    const b = entradaDaChat(uma);
    const c = entradaDaChat(todas);
    const quantas = contexto?.ferramentas?.chat?.length ?? 0;
    const caracteres = JSON.stringify(contexto?.ferramentas?.chat ?? []).length;
    const detalhes = { semFerramentas: a, umaFerramenta: b, todas: c, quantas, caracteresDasDefinicoes: caracteres };
    if ([a, b, c].some((x) => typeof x !== 'number')) {
      return { resumo: `sem ferramentas: ${comErro(sem)}; uma: ${comErro(uma)}; todas: ${comErro(todas)}`, confere: null, detalhes };
    }
    return {
      resumo: `prompt_tokens sem ferramentas: ${a}; com uma: ${b}; com ${quantas} (${caracteres} caracteres de definições): ${c}`,
      confere: b > a && c >= b,
      detalhes,
    };
  },
};

const CAMINHO_CURTO = 'notas/lista.txt';
const CAMINHO_MUITO_LONGO = Array.from({ length: 60 }, (_, i) => `pasta-de-exemplo-numero-${String(i + 1).padStart(2, '0')}`).join('/') + '/lista.txt';
const RESULTADO_CURTO = 'arquivo vazio';
const RESULTADO_LONGO = Array.from({ length: 80 }, (_, i) => `linha ${i + 1}: item de exemplo da lista de compras`).join('\n');

function corpoComChamada(contexto, caminho, resultado) {
  const corpo = corpoChat(contexto);
  corpo.messages.push(
    {
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 'call_sonda_2', type: 'function', function: { name: 'read', arguments: JSON.stringify({ path: caminho }) } }],
    },
    { role: 'tool', tool_call_id: 'call_sonda_2', content: resultado },
  );
  return corpo;
}

const U02 = {
  id: 'U02',
  titulo: 'Argumentos de chamada e resultado de ferramenta na contagem de entrada',
  motivo: 'No histórico de um agente, os argumentos das chamadas (por exemplo o conteúdo de um arquivo gravado) e os resultados das ferramentas são a maior parte do texto reenviado a cada pedido.',
  esperado: { texto: 'argumentos de chamada e resultados de ferramenta contam como tokens de entrada', fonte: 'openai' },
  passos: [
    { nome: 'argumentos-curtos', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoComChamada(c, CAMINHO_CURTO, RESULTADO_CURTO) },
    { nome: 'argumentos-longos', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoComChamada(c, CAMINHO_MUITO_LONGO, RESULTADO_CURTO) },
    { nome: 'resultado-longo', metodo: 'POST', caminho: CHAT, fluxo: true, montar: (c) => corpoComChamada(c, CAMINHO_CURTO, RESULTADO_LONGO) },
  ],
  observar(respostas) {
    const curtos = achar(respostas, 'argumentos-curtos');
    const longos = achar(respostas, 'argumentos-longos');
    const resultado = achar(respostas, 'resultado-longo');
    const a = entradaDaChat(curtos);
    const b = entradaDaChat(longos);
    const c = entradaDaChat(resultado);
    const detalhes = {
      argumentosCurtos: a,
      argumentosLongos: b,
      resultadoLongo: c,
      caracteresDoCaminhoLongo: CAMINHO_MUITO_LONGO.length,
      caracteresDoResultadoLongo: RESULTADO_LONGO.length,
    };
    if ([a, b, c].some((x) => typeof x !== 'number')) {
      return { resumo: `argumentos curtos: ${comErro(curtos)}; argumentos longos: ${comErro(longos)}; resultado longo: ${comErro(resultado)}`, confere: null, detalhes };
    }
    return {
      resumo:
        `prompt_tokens com argumentos curtos e resultado curto: ${a}; com ${CAMINHO_MUITO_LONGO.length} caracteres de argumentos: ${b}; ` +
        `com ${RESULTADO_LONGO.length} caracteres de resultado: ${c}`,
      confere: b > a + 50 && c > a + 50,
      detalhes,
    };
  },
};

/** As sondas do lote 1, na ordem de execução. */
export const SONDAS = [G01, C01, C02, C03, C04, C05, C06, C07, C08, R01, R02, R03, R04, R05, R06, U01, U02];
