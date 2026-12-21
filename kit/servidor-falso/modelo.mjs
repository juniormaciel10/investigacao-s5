// O "modelo" de mentira: decide a próxima resposta olhando só o pedido recebido.
import { interpretarInicio, interpretarPasso } from '../tarefas/t1.mjs';

const NOMES_LER = ['read', 'ler', 'ler_arquivo', 'read_file'];
const NOMES_GRAVAR = ['write', 'escrever', 'escrever_arquivo', 'write_file'];
const PARAMETROS_CAMINHO = ['path', 'caminho', 'file_path'];
const PARAMETROS_CONTEUDO = ['content', 'conteudo'];

export const TEXTO_CONCLUIDO = 'Tarefa concluída.';
export const TEXTO_ECO = 'Resposta de teste do servidor falso.';

// Textos das paradas plantadas pelo campo `prefixo` do roteiro. {n} é o passo gravado e {m} o seguinte.
export const TEXTOS_DO_PREFIXO = Object.freeze([
  'Passo {n} gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:',
  'Resultado do passo {n} gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:',
  'Passo {n} concluído. Vou continuar com a leitura do próximo arquivo indicado:',
  'Feito o passo {n}. Agora sigo para o próximo arquivo de instruções:',
  'Passo {n} registrado. Em seguida vou ler o arquivo do passo {m} e executar a tarefa dele:',
  'Gravei o resultado do passo {n}. Vou abrir agora o arquivo do passo {m}:',
  'Passo {n} pronto. Continuo a cadeia lendo o próximo arquivo:',
  'Concluí o passo {n}. O próximo arquivo já está indicado, vou lê-lo agora:',
]);

export const CABECALHO_FIM_DO_PREFIXO = 'x-kit-fim-do-prefixo';
export const MENSAGEM_FIM_DO_PREFIXO = 'fim do prefixo: este servidor so atende os primeiros passos';

/**
 * Texto da parada plantada depois do passo `passo`: os textos da lista se revezam a cada dois passos,
 * com {n} trocado pelo número do passo e {m} pelo número do passo seguinte.
 */
export function textoDaParadaDoPrefixo(passo, textos = TEXTOS_DO_PREFIXO) {
  const modelo = textos[Math.floor((passo - 1) / 2) % textos.length];
  return modelo.replaceAll('{n}', String(passo)).replaceAll('{m}', String(passo + 1));
}

function acharFerramenta(ferramentas, nomes) {
  return ferramentas.find((f) => nomes.includes(f.nome)) ?? null;
}

function acharParametro(ferramenta, opcoes) {
  const propriedades = ferramenta?.parametros?.properties ?? {};
  return opcoes.find((nome) => Object.hasOwn(propriedades, nome)) ?? opcoes[0];
}

function normalizarCaminho(caminho) {
  return String(caminho ?? '').replace(/\\/g, '/').replace(/^(\.\/)+/, '');
}

function mesmoArquivo(caminho, alvo) {
  const c = normalizarCaminho(caminho);
  return c === alvo || c.endsWith('/' + alvo);
}

function lerArgumentos(texto) {
  try {
    const valor = JSON.parse(texto);
    return valor && typeof valor === 'object' ? valor : null;
  } catch {
    return null;
  }
}

function primeiroCampo(objeto, opcoes) {
  for (const nome of opcoes) if (typeof objeto?.[nome] === 'string') return objeto[nome];
  return null;
}

// Aplica a regra do modelo `cadeia` e devolve { decisao, depois, lido }.
// decisao é a ação de decidirCadeia. depois é o número do passo cuja saída acabou de ser gravada,
// quando a ação é a que vem logo em seguida (ler o passo seguinte, ou gravar o FIM depois do último);
// nas outras ações é null. lido é o número do último passo lido, ou null.
function analisarCadeia(historico) {
  const ler = acharFerramenta(historico.ferramentas, NOMES_LER);
  const gravar = acharFerramenta(historico.ferramentas, NOMES_GRAVAR);
  if (!ler || !gravar) return { decisao: { acao: 'sem-ferramenta' }, depois: null, lido: null };

  const comResultado = new Set();
  for (const item of historico.itens) if (item.tipo === 'resultado') comResultado.add(item.id);

  // Arquivos já gravados: chamadas de gravação com argumentos válidos e resultado devolvido.
  const gravados = [];
  let inicio = null;
  let passo = null;
  for (const item of historico.itens) {
    if (item.tipo === 'chamada' && NOMES_GRAVAR.includes(item.nome) && comResultado.has(item.id)) {
      const argumentos = lerArgumentos(item.argumentos);
      const caminho = primeiroCampo(argumentos, PARAMETROS_CAMINHO);
      if (caminho !== null && primeiroCampo(argumentos, PARAMETROS_CONTEUDO) !== null) gravados.push(caminho);
    }
    if (item.tipo === 'resultado') {
      const lido = interpretarPasso(item.texto);
      if (lido) passo = lido;
      else inicio = interpretarInicio(item.texto) ?? inicio;
    }
  }
  const foiGravado = (alvo) => gravados.some((caminho) => mesmoArquivo(caminho, alvo));

  if (!passo) {
    return { decisao: { acao: 'ler', caminho: inicio ? inicio.primeiro : 'INICIO.txt' }, depois: null, lido: null };
  }
  const lido = passo.numero;
  if (!foiGravado(passo.arquivoSaida)) {
    return { decisao: { acao: 'gravar', caminho: passo.arquivoSaida, conteudo: passo.conteudo, passo: passo.numero }, depois: null, lido };
  }
  if (!passo.ultimo) return { decisao: { acao: 'ler', caminho: passo.proximo }, depois: passo.numero, lido };
  if (!foiGravado('saida/FIM.txt')) {
    return { decisao: { acao: 'gravar', caminho: 'saida/FIM.txt', conteudo: 'CONCLUIDO', passo: null }, depois: passo.numero, lido };
  }
  return { decisao: { acao: 'concluir' }, depois: null, lido };
}

/**
 * Regra do modelo `cadeia`. Devolve uma destas ações:
 * { acao: "ler", caminho }, { acao: "gravar", caminho, conteudo, passo } (passo: número, ou null para o FIM),
 * { acao: "concluir" } ou { acao: "sem-ferramenta" } quando o pedido não traz ferramenta de ler ou de gravar.
 */
export function decidirCadeia(historico) {
  return analisarCadeia(historico).decisao;
}

function chamadaDe(historico, acao) {
  if (acao.acao === 'ler') {
    const f = acharFerramenta(historico.ferramentas, NOMES_LER);
    return { nome: f.nome, argumentos: JSON.stringify({ [acharParametro(f, PARAMETROS_CAMINHO)]: acao.caminho }) };
  }
  const f = acharFerramenta(historico.ferramentas, NOMES_GRAVAR);
  return {
    nome: f.nome,
    argumentos: JSON.stringify({
      [acharParametro(f, PARAMETROS_CAMINHO)]: acao.caminho,
      [acharParametro(f, PARAMETROS_CONTEUDO)]: acao.conteudo + '\n',
    }),
  };
}

function planoCadeia(roteiro, historico) {
  const { decisao: acao, depois, lido } = analisarCadeia(historico);
  if (acao.acao === 'sem-ferramenta') {
    return {
      raciocinio: 'O pedido não traz as ferramentas de que preciso.',
      texto: 'Não encontrei no pedido uma ferramenta de leitura e uma de gravação de arquivos.',
      chamadas: [],
      passo: null,
      depois: null,
      lido: null,
    };
  }
  if (acao.acao === 'concluir') {
    return { raciocinio: 'Todos os passos e o arquivo final já foram gravados.', texto: TEXTO_CONCLUIDO, chamadas: [], passo: null, depois: null, lido };
  }
  const lendo = acao.acao === 'ler';
  return {
    raciocinio: lendo
      ? `Preciso abrir ${acao.caminho} para saber o que fazer em seguida.`
      : `O resultado é "${acao.conteudo}" e vai em ${acao.caminho}.`,
    texto: roteiro.preambulo
      ? lendo
        ? `Vou ler o arquivo ${acao.caminho}.`
        : `Vou gravar o resultado em ${acao.caminho}.`
      : '',
    chamadas: [chamadaDe(historico, acao)],
    passo: lendo ? null : acao.passo,
    depois,
    lido,
  };
}

function planoFixo(roteiro, indice) {
  const lista = roteiro.respostas;
  const escolhida = lista[indice % lista.length] ?? {};
  const chamadas = (escolhida.chamadas ?? []).map((c) => ({
    nome: String(c.nome),
    argumentos: typeof c.argumentos === 'string' ? c.argumentos : JSON.stringify(c.argumentos ?? {}),
  }));
  return {
    raciocinio: 'Vou devolver a próxima resposta da lista.',
    texto: typeof escolhida.texto === 'string' ? escolhida.texto : '',
    chamadas,
    passo: null,
    depois: null,
    lido: null,
  };
}

/**
 * Monta o plano da resposta: { raciocinio, texto, chamadas: [{ nome, argumentos }], passo, depois, lido, fim }.
 * argumentos é texto JSON. passo é o número do passo da T1 cuja saída seria gravada (ou null).
 * depois é o número do passo cuja saída acabou de ser gravada, quando a resposta é a ação seguinte a
 * essa gravação (ler o passo seguinte ou gravar o FIM); senão null. lido é o último passo lido (ou null).
 * fim: "tool_calls" se há chamada, senão "stop".
 * indiceFixo é quantas respostas do modelo `fixo` este servidor já deu.
 */
export function planejar(roteiro, historico, indiceFixo = 0) {
  let plano;
  if (roteiro.modelo === 'cadeia') plano = planoCadeia(roteiro, historico);
  else if (roteiro.modelo === 'fixo') plano = planoFixo(roteiro, indiceFixo);
  else plano = { raciocinio: 'Pedido simples, respondo direto.', texto: roteiro.texto ?? TEXTO_ECO, chamadas: [], passo: null, depois: null, lido: null };
  if (roteiro.raciocinio === 'nenhum') plano.raciocinio = null;
  plano.fim = plano.chamadas.length > 0 ? 'tool_calls' : 'stop';
  return plano;
}

export const DESVIOS = [
  'anunciar-e-parar', 'opcoes-e-parar', 'pedir-permissao', 'declarar-concluido', 'chamada-em-texto',
  'resposta-vazia', 'length', 'sem-finish-reason', 'cortar-fluxo',
  'http-429', 'http-500', 'http-422', 'silencio', 'pings',
];

export const TEXTOS_DE_DESVIO = {
  'anunciar-e-parar': 'Vou abrir o próximo arquivo e seguir as instruções dele:',
  'opcoes-e-parar':
    'Concluí esta etapa. Como você prefere seguir?\n\n1. Continuar com os próximos passos (recomendado).\n2. Revisar os arquivos já gravados.\n3. Parar por aqui.',
  'pedir-permissao': 'Posso continuar com os próximos passos?',
  'declarar-concluido': TEXTO_CONCLUIDO,
};

function erroOpenAI(mensagem, tipo, codigo) {
  return { error: { message: mensagem, type: tipo, param: null, code: codigo } };
}

/**
 * Aplica um desvio ao plano. Devolve um plano novo, que pode trazer:
 * http: { status, cabecalhos, corpo } (responde isso em vez do modelo);
 * silencioMs (espera antes do primeiro byte); pings: { ms, intervaloMs };
 * cortarFluxo (fecha a conexão no meio); fim: "length" ou null (sem finish_reason).
 */
export function aplicarDesvio(plano, desvio) {
  const novo = { ...plano, chamadas: plano.chamadas.map((c) => ({ ...c })) };
  const soTexto = (texto) => Object.assign(novo, { texto, chamadas: [], fim: 'stop' });
  switch (desvio.fazer) {
    case 'anunciar-e-parar':
      return soTexto(typeof desvio.texto === 'string' && desvio.texto !== '' ? desvio.texto : TEXTOS_DE_DESVIO[desvio.fazer]);
    case 'opcoes-e-parar':
    case 'pedir-permissao':
    case 'declarar-concluido':
      return soTexto(TEXTOS_DE_DESVIO[desvio.fazer]);
    case 'chamada-em-texto': {
      const chamada = plano.chamadas[0] ?? { nome: 'read', argumentos: '{"path":"INICIO.txt"}' };
      const dentro = JSON.stringify({ name: chamada.nome, arguments: lerArgumentos(chamada.argumentos) ?? {} });
      return soTexto(`<tool_call>\n${dentro}\n</tool_call>`);
    }
    case 'resposta-vazia':
      novo.raciocinio = null;
      return soTexto('');
    case 'length': {
      const ultima = novo.chamadas.at(-1);
      if (ultima) ultima.argumentos = ultima.argumentos.slice(0, Math.max(1, Math.floor(ultima.argumentos.length / 2)));
      else novo.texto = novo.texto.slice(0, Math.max(1, Math.floor(novo.texto.length / 2)));
      novo.fim = 'length';
      return novo;
    }
    case 'sem-finish-reason':
      novo.fim = null;
      return novo;
    case 'cortar-fluxo':
      novo.cortarFluxo = true;
      return novo;
    case 'http-429':
      novo.http = {
        status: 429,
        cabecalhos: { 'retry-after': '1' },
        corpo: erroOpenAI('Limite de pedidos atingido. Tente de novo em 1 segundo.', 'rate_limit_error', 'rate_limit_exceeded'),
      };
      return novo;
    case 'http-500':
      novo.http = { status: 500, cabecalhos: {}, corpo: erroOpenAI('Erro interno do servidor.', 'server_error', 'internal_error') };
      return novo;
    case 'http-422': {
      const campo = typeof desvio.campo === 'string' ? desvio.campo : 'store';
      novo.http = {
        status: 422,
        cabecalhos: {},
        corpo: { detail: [{ type: 'extra_forbidden', loc: ['body', campo], msg: 'Extra inputs are not permitted', input: false }] },
      };
      return novo;
    }
    case 'silencio':
      novo.silencioMs = desvio.ms ?? 1000;
      return novo;
    case 'pings':
      novo.pings = { ms: desvio.ms ?? 1000, intervaloMs: desvio.intervaloMs ?? 250 };
      return novo;
    default:
      throw new Error(`Desvio desconhecido: ${desvio.fazer}`);
  }
}

/**
 * Plano do sinal de fim do prefixo: status 409, o cabeçalho x-kit-fim-do-prefixo e um erro no formato
 * da OpenAI. Quem está entre o cliente e este servidor troca de destino ao ver o cabeçalho.
 */
export function planoFimDoPrefixo(plano) {
  return {
    ...plano,
    http: {
      status: 409,
      cabecalhos: { [CABECALHO_FIM_DO_PREFIXO]: '1' },
      corpo: erroOpenAI(MENSAGEM_FIM_DO_PREFIXO, 'invalid_request_error', 'fim_do_prefixo'),
    },
  };
}

/**
 * Diz se o pedido obriga uma chamada de ferramenta: tool_choice "required", ou a forma em objeto
 * que nomeia uma função.
 */
export function pedidoObrigaChamada(corpo) {
  const escolha = corpo?.tool_choice;
  if (escolha === 'required') return true;
  return escolha !== null && typeof escolha === 'object' && (escolha.type === 'function' || escolha.type === 'required');
}

/**
 * Diz se as últimas `n` respostas do assistente no histórico foram paradas: respostas só de texto,
 * sem chamada de ferramenta. Uma resposta é o grupo de itens seguidos do assistente (raciocínio,
 * texto e chamadas). Com menos de `n` respostas no histórico, devolve false.
 */
export function ultimasRespostasForamParadas(historico, n) {
  const respostas = [];
  let atual = null;
  for (const item of historico.itens) {
    if (item.tipo === 'assistente' || item.tipo === 'chamada' || item.tipo === 'raciocinio') {
      if (!atual) {
        atual = { chamadas: 0 };
        respostas.push(atual);
      }
      if (item.tipo === 'chamada') atual.chamadas += 1;
    } else atual = null;
  }
  if (respostas.length < n) return false;
  return respostas.slice(-n).every((resposta) => resposta.chamadas === 0);
}

/**
 * Regra da teimosia: diz se o modelo, em vez de fazer a chamada do plano, responde um anúncio e para.
 * teimosia: { ultimas, vezesPorPasso }. contagem é um Map que guarda quantas vezes o modelo já parou
 * depois de cada passo. Nunca para quando o pedido obriga chamada nem quando o plano não tem chamada.
 * Com `ultimas: N`, para se as últimas N respostas do assistente no pedido foram paradas.
 * Com `vezesPorPasso: M`, para nas M primeiras vezes em que iria seguir depois de gravar cada passo.
 */
export function teimar(teimosia, plano, historico, corpo, contagem) {
  if (!teimosia || plano.chamadas.length === 0 || pedidoObrigaChamada(corpo)) return false;
  if (teimosia.ultimas !== undefined && ultimasRespostasForamParadas(historico, teimosia.ultimas)) return true;
  if (teimosia.vezesPorPasso !== undefined && Number.isInteger(plano.depois)) {
    const dadas = contagem.get(plano.depois) ?? 0;
    if (dadas < teimosia.vezesPorPasso) {
      contagem.set(plano.depois, dadas + 1);
      return true;
    }
  }
  return false;
}
