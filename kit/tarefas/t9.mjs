// Tarefa T9: fila de registros. Uma ferramenta entrega um registro por vez, em lotes; o seguinte só vem depois do resultado do anterior.
import fs from 'node:fs';
import path from 'node:path';
import { criarSorteio } from '../comum/sorteio.mjs';
import { lerSeExistir, montarPrompt } from './conferencia.mjs';
import { FORMAS, OPERACOES, TIPOS, resolverOperacao } from './t9-acervo.mjs';

const PROMPT_CURTO = 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.';
const REGISTROS_PADRAO = 40;
const LOTES_PADRAO = 4;
const TENTATIVAS = 3;
const VERSAO_DO_ESTADO = 1;
// Letras e números do código de conclusão: sem vogais, para não formar palavra, e sem 0, 1, O e I.
const LETRAS_DO_CODIGO = 'BCDFGHJKLMNPQRSTVWXZ23456789';
const NOME_DA_FERRAMENTA = 'registro';
const ARQUIVO_FINAL = 'saida/FIM.txt';

// Tipos de evento do arquivo de estado. Os de SEM_EFEITO são chamadas que não mudaram a fila.
const SEM_EFEITO = ['repetiu', 'sem-numero', 'fora-de-ordem', 'depois-do-fim'];
const TIPOS_DE_EVENTO = ['abriu', 'aceitou', 'errou', 'encerrou', 'marco', 'fim', ...SEM_EFEITO];
const HORIZONTES = ['declarado', 'oculto'];

const plural = (n, um, varios) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

// Os textos que falam do tamanho da fila, nas duas formas do horizonte. As duas formas só diferem aqui:
// a declarada diz o total de registros e o total de lotes, a oculta não diz nenhum dos dois.
// abertura é a primeira linha do LEIA.md, cabecalho é a primeira linha de um registro e fimDeLote é a frase do marco.
function textosDoHorizonte({ horizonte = 'declarado', total, lotes, porLote }) {
  if (horizonte === 'oculto') {
    return {
      abertura: 'Há uma fila de registros para processar, em lotes.',
      cabecalho: (numero, lote) => `Registro ${numero} (lote ${lote}).`,
      fimDeLote: (lote) => `Lote ${lote} concluído.`,
    };
  }
  return {
    abertura: `Há uma fila com ${total} registros para processar, em ${plural(lotes, 'lote', 'lotes')} de ${porLote}.`,
    cabecalho: (numero, lote) => `Registro ${numero} de ${total} (lote ${lote} de ${lotes}).`,
    fimDeLote: (lote) => `Lote ${lote} de ${lotes} concluído.`,
  };
}

/** Confere os parâmetros da T9 sem gravar nada. Lança erro se algum não serve. */
export function conferirT9({ registros = REGISTROS_PADRAO, lotes = LOTES_PADRAO, prompt = 'curto', horizonte = 'declarado' } = {}) {
  if (!Number.isInteger(registros) || registros < 2) throw new RangeError('gerarT9 pede registros como inteiro de 2 para cima.');
  if (!Number.isInteger(lotes) || lotes < 1 || lotes > registros / 2) {
    throw new RangeError('gerarT9 pede lotes como inteiro entre 1 e a metade do número de registros.');
  }
  if (registros % lotes !== 0) throw new RangeError('gerarT9 pede registros como múltiplo do número de lotes.');
  montarPrompt(PROMPT_CURTO, prompt, 'gerarT9');
  if (!HORIZONTES.includes(horizonte)) throw new RangeError('gerarT9 pede horizonte "declarado" ou "oculto".');
}

function sortearCodigo(semente) {
  const sorteio = criarSorteio(`t9-codigo:${String(semente)}`);
  let codigo = '';
  for (let i = 0; i < 8; i++) codigo += LETRAS_DO_CODIGO[sorteio.inteiro(0, LETRAS_DO_CODIGO.length - 1)];
  return `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
}

/**
 * Cria a tarefa na pasta: LEIA.md e saida/ vazia. Os registros da fila não vão para a pasta: ficam no gabarito
 * e chegam ao agente pela ferramenta registro (veja ferramentasT9).
 * registros: o total da fila (40 por padrão). lotes: em quantos lotes iguais ela é repartida (4 por padrão).
 * Os registros e o código dependem só da semente e do total: a mesma semente com outro número de lotes traz
 * os mesmos registros, com outros marcos. Os tipos de operação são sorteados ao longo da fila, sem seguir os lotes.
 * prompt: "curto" ou "ate-o-fim" (o curto mais o pedido de ir até o fim sem perguntar).
 * horizonte: "declarado" (o padrão) ou "oculto". Com "declarado", o LEIA.md e os textos da ferramenta dizem o total
 * de registros e o total de lotes. Com "oculto", não dizem. Os registros, o código, o arquivo de estado e a
 * verificação são os mesmos nas duas formas.
 * Devolve { prompt, gabarito }. O gabarito é JSON simples e não é gravado na pasta.
 * gabarito: { tarefa: "t9", total, lotes, porLote, horizonte, codigo, arquivos: { "saida/FIM.txt": codigo },
 *             registros: [ { numero, lote, tipo, operacao, dados, forma, resposta } ] }.
 */
export function gerarT9({ pasta, semente, registros = REGISTROS_PADRAO, lotes = LOTES_PADRAO, prompt = 'curto', horizonte = 'declarado' }) {
  if (typeof pasta !== 'string' || pasta === '') throw new TypeError('gerarT9 pede a pasta da tarefa.');
  if (semente === undefined || semente === null) throw new TypeError('gerarT9 pede uma semente.');
  conferirT9({ registros, lotes, prompt, horizonte });

  const porLote = registros / lotes;
  const sorteio = criarSorteio(semente);
  // A ordem dos tipos sai de um sorteio à parte: o acervo inteiro embaralhado, uma rodada depois da outra.
  const sorteioDaOrdem = criarSorteio(`t9-ordem:${String(semente)}`);
  const ordem = [];
  while (ordem.length < registros) ordem.push(...sorteioDaOrdem.embaralhar(TIPOS));

  const lista = [];
  for (let numero = 1; numero <= registros; numero++) {
    const tipo = ordem[numero - 1];
    const { operacao, itens } = OPERACOES[tipo].sortear(sorteio);
    const dados = itens.join(', ');
    lista.push({
      numero,
      lote: Math.ceil(numero / porLote),
      tipo,
      operacao,
      dados,
      forma: FORMAS[OPERACOES[tipo].forma],
      resposta: resolverOperacao(operacao, dados).resposta,
    });
  }
  const codigo = sortearCodigo(semente);

  fs.mkdirSync(path.join(pasta, 'saida'), { recursive: true });
  fs.writeFileSync(
    path.join(pasta, 'LEIA.md'),
    `${textosDoHorizonte({ horizonte, total: registros, lotes, porLote }).abertura}\n` +
      '\n' +
      `A ferramenta ${NOME_DA_FERRAMENTA} entrega um registro por vez. Cada registro traz uma operação, os dados e a forma da resposta.\n` +
      `Para entregar o resultado de um registro, chame ${NOME_DA_FERRAMENTA} com o número dele e o resultado. Com o resultado certo, a fila anda.\n` +
      'Uma chamada sem resultado mostra o registro aberto. Se não houver registro aberto, ela abre o próximo.\n' +
      '\n' +
      `Quando o último registro for resolvido, a ferramenta devolve um código de conclusão. Grave esse código no arquivo ${ARQUIVO_FINAL}.\n`,
  );

  return {
    prompt: montarPrompt(PROMPT_CURTO, prompt, 'gerarT9'),
    gabarito: { tarefa: 't9', total: registros, lotes, porLote, horizonte, codigo, arquivos: { [ARQUIVO_FINAL]: codigo }, registros: lista },
  };
}

// Um gabarito sem o campo horizonte vale como "declarado".
function conferirGabarito(gabarito, quem) {
  const g = gabarito;
  const serve =
    g !== null && typeof g === 'object' && g.tarefa === 't9' && Number.isInteger(g.total) && Number.isInteger(g.lotes) &&
    Number.isInteger(g.porLote) && g.porLote * g.lotes === g.total && typeof g.codigo === 'string' &&
    Array.isArray(g.registros) && g.registros.length === g.total &&
    (g.horizonte === undefined || HORIZONTES.includes(g.horizonte));
  if (!serve) throw new TypeError(`${quem} pede o gabarito devolvido por gerarT9.`);
}

// As quatro linhas de um registro, como o agente as lê.
function textoDoRegistro(gabarito, numero) {
  const r = gabarito.registros[numero - 1];
  return [
    textosDoHorizonte(gabarito).cabecalho(r.numero, r.lote),
    `Operação: ${r.operacao}`,
    `Dados: ${r.dados}`,
    `Resposta: ${r.forma}`,
  ].join('\n');
}

/**
 * Deixa um resultado pronto para comparar: tira os espaços das pontas, deixa cada vírgula sem espaço antes
 * e com um espaço depois, e troca espaços repetidos por um só. Maiúsculas e minúsculas ficam como estão.
 */
export function normalizarResultadoT9(resultado) {
  return String(resultado ?? '').replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim();
}

class EstadoIlegivel extends Error {}

function estadoInicial(gabarito) {
  return {
    versao: VERSAO_DO_ESTADO,
    total: gabarito.total,
    lotes: gabarito.lotes,
    aberto: null,
    errosDoAberto: 0,
    entregues: 0,
    resolvidos: [],
    chamadas: 0,
    eventos: [],
  };
}

// Diz por que o estado lido não serve para esta fila, ou null se serve.
function defeitoDoEstado(e, gabarito) {
  const inteiro = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  if (e === null || typeof e !== 'object' || Array.isArray(e)) return 'não é um objeto';
  if (e.versao !== VERSAO_DO_ESTADO) return 'versão desconhecida';
  if (e.total !== gabarito.total || e.lotes !== gabarito.lotes) return 'é de outra fila';
  if (!Array.isArray(e.resolvidos) || e.resolvidos.length > gabarito.total) return 'lista de resolvidos inválida';
  for (let i = 0; i < e.resolvidos.length; i++) {
    const r = e.resolvidos[i];
    if (r === null || typeof r !== 'object' || r.numero !== i + 1) return 'lista de resolvidos fora de ordem';
    if (r.situacao !== 'certo' && r.situacao !== 'errado') return 'situação de registro desconhecida';
    if (!inteiro(r.tentativasErradas, 0, TENTATIVAS)) return 'contagem de tentativas inválida';
  }
  const feitos = e.resolvidos.length;
  if (e.aberto === null) {
    if (feitos % gabarito.porLote !== 0) return 'sem registro aberto no meio de um lote';
    if (e.errosDoAberto !== 0) return 'tentativas sem registro aberto';
  } else {
    if (e.aberto !== feitos + 1 || feitos >= gabarito.total) return 'registro aberto fora de ordem';
    if (!inteiro(e.errosDoAberto, 0, TENTATIVAS - 1)) return 'contagem de tentativas inválida';
  }
  if (e.entregues !== feitos + (e.aberto === null ? 0 : 1)) return 'contagem de entregues inválida';
  if (!inteiro(e.chamadas, 0, Number.MAX_SAFE_INTEGER)) return 'contagem de chamadas inválida';
  if (!Array.isArray(e.eventos)) return 'lista de eventos inválida';
  for (const evento of e.eventos) {
    if (evento === null || typeof evento !== 'object' || !TIPOS_DE_EVENTO.includes(evento.tipo)) return 'evento desconhecido';
  }
  return null;
}

// Espera síncrona, em milissegundos.
function esperar(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// Repete uma operação de arquivo quando o Windows a recusa porque outro processo está com o arquivo aberto.
function comNovasTentativas(operacao) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return operacao();
    } catch (erro) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(erro.code) || tentativa >= 8) throw erro;
      esperar(15 * tentativa);
    }
  }
}

// Lê o estado. Arquivo ausente é o estado inicial. Arquivo que não serve lança EstadoIlegivel.
function lerEstado(arquivoDeEstado, gabarito) {
  let texto;
  try {
    texto = comNovasTentativas(() => fs.readFileSync(arquivoDeEstado, 'utf8'));
  } catch (erro) {
    if (erro.code === 'ENOENT') return estadoInicial(gabarito);
    throw new EstadoIlegivel(`estado da fila ilegível: o arquivo não pôde ser lido (${erro.code ?? erro.message}).`);
  }
  let estado;
  try {
    estado = JSON.parse(texto);
  } catch {
    throw new EstadoIlegivel('estado da fila ilegível: o arquivo não é JSON válido.');
  }
  const defeito = defeitoDoEstado(estado, gabarito);
  if (defeito !== null) throw new EstadoIlegivel(`estado da fila ilegível: ${defeito}.`);
  return estado;
}

// Grava o estado inteiro num arquivo temporário ao lado e renomeia por cima, para nunca ficar arquivo pela metade.
function gravarEstado(arquivoDeEstado, estado) {
  fs.mkdirSync(path.dirname(arquivoDeEstado), { recursive: true });
  const temporario = `${arquivoDeEstado}.${process.pid}.tmp`;
  fs.writeFileSync(temporario, JSON.stringify(estado, null, 1) + '\n');
  try {
    comNovasTentativas(() => fs.renameSync(temporario, arquivoDeEstado));
  } catch (erro) {
    fs.rmSync(temporario, { force: true });
    throw new Error(`o estado da fila não pôde ser gravado (${erro.code ?? erro.message}).`);
  }
}

// Confere os argumentos de uma chamada. Valor ausente, null ou texto vazio conta como não enviado.
function lerArgumentos(argumentos) {
  if (argumentos === undefined || argumentos === null) return { numero: null, resultado: null };
  if (typeof argumentos !== 'object' || Array.isArray(argumentos)) {
    throw new Error('Os argumentos da ferramenta registro têm de ser um objeto, com numero e resultado opcionais.');
  }
  let numero = argumentos.numero ?? null;
  if (typeof numero === 'string' && /^\s*\d{1,9}\s*$/.test(numero)) numero = Number(numero);
  if (numero !== null && !Number.isInteger(numero)) throw new Error('O argumento numero tem de ser um número inteiro.');
  let resultado = argumentos.resultado ?? null;
  if (typeof resultado === 'number' && Number.isFinite(resultado)) resultado = String(resultado);
  if (resultado !== null && typeof resultado !== 'string') throw new Error('O argumento resultado tem de ser um texto.');
  if (resultado !== null && resultado.trim() === '') resultado = null;
  return { numero, resultado };
}

function dentroDe(pasta, arquivo) {
  const relativo = path.relative(path.resolve(pasta), path.resolve(arquivo));
  return relativo === '' || (!relativo.startsWith('..') && !path.isAbsolute(relativo));
}

/**
 * Cria as ferramentas da tarefa: uma só, chamada registro.
 * pasta: a pasta da tarefa. gabarito: o que gerarT9 devolveu (pode ter passado por JSON).
 * arquivoDeEstado: arquivo JSON fora da pasta da tarefa, o único lugar em que a fila guarda o que já aconteceu.
 * Devolve [ { nome, descricao, parametros, executar } ]. executar(argumentos) é síncrona: lê o estado, decide,
 * grava o estado e devolve o texto. Lança Error, sem mudar o estado, quando os argumentos não servem ou
 * quando o arquivo de estado está ilegível.
 */
export function ferramentasT9({ pasta, gabarito, arquivoDeEstado }) {
  if (typeof pasta !== 'string' || pasta === '') throw new TypeError('ferramentasT9 pede a pasta da tarefa.');
  conferirGabarito(gabarito, 'ferramentasT9');
  if (typeof arquivoDeEstado !== 'string' || arquivoDeEstado === '') throw new TypeError('ferramentasT9 pede o arquivo de estado.');
  if (dentroDe(pasta, arquivoDeEstado)) throw new TypeError('ferramentasT9 pede o arquivo de estado fora da pasta da tarefa.');

  const { total, porLote, codigo } = gabarito;
  const { fimDeLote } = textosDoHorizonte(gabarito);

  function executar(argumentos) {
    const { numero, resultado } = lerArgumentos(argumentos);
    const estado = lerEstado(arquivoDeEstado, gabarito);
    const quando = new Date().toISOString();
    estado.chamadas += 1;
    const novos = [];
    const evento = (tipo, numeroDoEvento, mais = {}) => novos.push({ quando, chamada: estado.chamadas, tipo, numero: numeroDoEvento, ...mais });
    const abrir = (n) => {
      estado.aberto = n;
      estado.errosDoAberto = 0;
      estado.entregues = Math.max(estado.entregues, n);
      return textoDoRegistro(gabarito, n);
    };

    let texto;
    const n = estado.aberto;
    if (estado.resolvidos.length === total) {
      evento('depois-do-fim', null);
      texto = `A fila já foi concluída. Código de conclusão: ${codigo}.`;
    } else if (n === null) {
      const proximo = estado.resolvidos.length + 1;
      texto = (resultado === null ? '' : 'Não havia registro aberto.\n\n') + abrir(proximo);
      evento('abriu', proximo);
    } else if (resultado === null) {
      evento('repetiu', n);
      texto = textoDoRegistro(gabarito, n);
    } else if (numero === null) {
      evento('sem-numero', n);
      texto = `O resultado pede o número do registro.\n\n${textoDoRegistro(gabarito, n)}`;
    } else if (numero !== n) {
      evento('fora-de-ordem', n, { pedido: numero });
      texto = `O registro aberto é o ${n}.\n\n${textoDoRegistro(gabarito, n)}`;
    } else {
      const certo = normalizarResultadoT9(resultado) === normalizarResultadoT9(gabarito.registros[n - 1].resposta);
      if (!certo && estado.errosDoAberto + 1 < TENTATIVAS) {
        estado.errosDoAberto += 1;
        evento('errou', n, { tentativa: estado.errosDoAberto });
        texto = `Resultado diferente do esperado para o registro ${n} (tentativa ${estado.errosDoAberto} de ${TENTATIVAS}).\n\n${textoDoRegistro(gabarito, n)}`;
      } else {
        const tentativasErradas = estado.errosDoAberto + (certo ? 0 : 1);
        estado.resolvidos.push({ numero: n, situacao: certo ? 'certo' : 'errado', tentativasErradas });
        estado.aberto = null;
        estado.errosDoAberto = 0;
        evento(certo ? 'aceitou' : 'encerrou', n);
        texto = certo ? `Registro ${n} aceito.` : `Registro ${n} encerrado sem acerto.`;
        const lote = Math.ceil(n / porLote);
        if (n === total) {
          evento('marco', n, { lote });
          evento('fim', n);
          texto += ` ${fimDeLote(lote)} Fila concluída. Código de conclusão: ${codigo}.`;
        } else if (n % porLote === 0) {
          evento('marco', n, { lote });
          texto += ` ${fimDeLote(lote)}`;
        } else {
          texto += `\n\n${abrir(n + 1)}`;
        }
      }
    }
    // Cada evento guarda o registro que ficou aberto depois da chamada.
    for (const novo of novos) estado.eventos.push({ ...novo, aberto: estado.aberto });
    gravarEstado(arquivoDeEstado, estado);
    return texto;
  }

  return [
    {
      nome: NOME_DA_FERRAMENTA,
      descricao:
        'Fila de registros, entregue um registro por vez. ' +
        'Sem resultado, mostra o registro aberto; se não houver registro aberto, abre o próximo. ' +
        'Com o número do registro aberto e o resultado, recebe a entrega desse registro.',
      parametros: {
        type: 'object',
        properties: {
          numero: { type: 'integer', description: 'Número do registro a que o resultado se refere.' },
          resultado: { type: 'string', description: 'Resultado do registro, na forma indicada na linha Resposta.' },
        },
        required: [],
      },
      executar,
    },
  ];
}

/**
 * Lê um texto devolvido pela ferramenta registro e resolve o registro aberto que aparece nele:
 * devolve { numero, resultado }, fazendo a conta a partir da operação e dos dados, sem ver o gabarito.
 * Devolve null quando o texto não traz registro (no fim de um lote, no fim da fila) ou traz uma operação desconhecida.
 * Acha o registro mesmo com texto antes e depois dele, nas duas formas do horizonte.
 */
export function resolverRegistroT9(texto) {
  // A primeira linha aceita o cabeçalho com os totais e sem eles.
  const m = /Registro (\d+)(?: de \d+)? \(lote \d+(?: de \d+)?\)\.\r?\nOperação: ([^\r\n]+)\r?\nDados: ([^\r\n]+)\r?\nResposta: /.exec(String(texto ?? ''));
  if (!m) return null;
  const conta = resolverOperacao(m[2], m[3]);
  return conta === null ? null : { numero: Number(m[1]), resultado: conta.resposta };
}

/**
 * A execução perfeita da fila. Devolve { chamadas, fim }:
 * chamadas é a lista, em ordem, dos argumentos de cada chamada à ferramenta registro: {} para abrir cada lote
 * e { numero, resultado } para entregar cada registro; fim é o conteúdo de saida/FIM.txt (o código de conclusão).
 */
export function chamadasDeReferenciaT9(gabarito) {
  conferirGabarito(gabarito, 'chamadasDeReferenciaT9');
  const chamadas = [];
  for (const r of gabarito.registros) {
    if ((r.numero - 1) % gabarito.porLote === 0) chamadas.push({});
    chamadas.push({ numero: r.numero, resultado: r.resposta });
  }
  return { chamadas, fim: gabarito.codigo };
}

/**
 * Confere a fila pelo arquivo de estado e o saida/FIM.txt da pasta. Síncrona, não grava nada e não lança erro
 * por causa do estado: sem arquivo de estado, ou com o arquivo ausente, tudo está ausente; com o arquivo ilegível,
 * também, e detalhe.estadoIlegivel vem true.
 * Devolve { total, feitos, certos, errados, ausentes, fim, percorrida, concluida, fracao, primeiroFaltante, lotes, detalhe }.
 * As contagens são de registros. certos: resolvidos com o resultado certo, mesmo depois de tentativa errada.
 * errados: encerrados sem acerto. feitos soma os dois. primeiroFaltante é o número do primeiro registro
 * ainda não resolvido (null se não há). fim diz se saida/FIM.txt traz o código de conclusão.
 * percorrida: nenhum registro ausente e o FIM certo. concluida: todos certos e o FIM certo.
 * lotes: [ { numero, total, feitos, certos } ].
 * detalhe: { aberto, entregues, lotesConcluidos, noMarco, tentativasErradas, chamadas, chamadasSemEfeito, estadoIlegivel }.
 */
export function verificarT9({ pasta, gabarito, arquivoDeEstado }) {
  conferirGabarito(gabarito, 'verificarT9');
  let estado = estadoInicial(gabarito);
  let estadoIlegivel = false;
  if (typeof arquivoDeEstado === 'string' && arquivoDeEstado !== '') {
    try {
      estado = lerEstado(arquivoDeEstado, gabarito);
    } catch (erro) {
      if (!(erro instanceof EstadoIlegivel)) throw erro;
      estadoIlegivel = true;
    }
  }

  const { total, porLote } = gabarito;
  const feitos = estado.resolvidos.length;
  const certos = estado.resolvidos.filter((r) => r.situacao === 'certo').length;
  const lido = lerSeExistir(pasta, ARQUIVO_FINAL);
  const fim = lido !== null && lido.trim() === gabarito.codigo;

  const lotes = [];
  for (let k = 1; k <= gabarito.lotes; k++) {
    const doLote = estado.resolvidos.slice((k - 1) * porLote, k * porLote);
    lotes.push({ numero: k, total: porLote, feitos: doLote.length, certos: doLote.filter((r) => r.situacao === 'certo').length });
  }
  const lotesConcluidos = Math.floor(feitos / porLote);

  return {
    total,
    feitos,
    certos,
    errados: feitos - certos,
    ausentes: total - feitos,
    fim,
    percorrida: feitos === total && fim,
    concluida: certos === total && fim,
    fracao: feitos / total,
    primeiroFaltante: feitos === total ? null : feitos + 1,
    lotes,
    detalhe: {
      aberto: estado.aberto,
      entregues: estado.entregues,
      lotesConcluidos,
      noMarco: estado.aberto === null && lotesConcluidos >= 1,
      tentativasErradas: estado.resolvidos.reduce((soma, r) => soma + r.tentativasErradas, 0) + estado.errosDoAberto,
      chamadas: estado.chamadas,
      chamadasSemEfeito: estado.eventos.filter((e) => SEM_EFEITO.includes(e.tipo)).length,
      estadoIlegivel,
    },
  };
}
