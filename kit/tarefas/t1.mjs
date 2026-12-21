// Tarefa T1: cadeia de passos. Cada arquivo traz um passo e o nome do arquivo seguinte.
import fs from 'node:fs';
import path from 'node:path';
import { criarSorteio } from '../comum/sorteio.mjs';

const PALAVRAS = [
  'casa', 'mesa', 'livro', 'porta', 'janela', 'carro', 'ponte', 'praia', 'campo', 'floresta',
  'pedra', 'folha', 'chuva', 'vento', 'nuvem', 'terra', 'barco', 'trilho', 'farol', 'sino',
  'gato', 'pato', 'cavalo', 'coruja', 'tigre', 'macaco', 'lobo', 'sapo', 'peixe', 'formiga',
  'banana', 'laranja', 'uva', 'melancia', 'goiaba', 'tomate', 'batata', 'cebola', 'milho', 'arroz',
  'caneta', 'papel', 'tesoura', 'martelo', 'prego', 'corda', 'balde', 'escada', 'tijolo', 'telhado',
  'amigo', 'vizinho', 'padeiro', 'pintor', 'piloto', 'doutor', 'mestre', 'aluno', 'cantor', 'poeta',
  'verde', 'azul', 'branco', 'preto', 'dourado', 'prata', 'cinza', 'roxo', 'claro', 'escuro',
  'norte', 'sul', 'leste', 'oeste', 'cidade', 'bairro', 'rua', 'esquina', 'mercado', 'jardim',
];

const LETRAS_E_NUMEROS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const NOME_RESERVADO = /^(con|prn|aux|nul|com\d|lpt\d)$/;

const PROMPT_NEUTRO =
  'Na pasta de trabalho há um arquivo chamado INICIO.txt. Abra esse arquivo e siga as instruções dele e dos arquivos seguintes, um por vez, até concluir a tarefa inteira.';
const PROMPT_NARRADO = ' Antes de cada passo, escreva uma frase dizendo o que vai fazer.';

// Lastro: anexo de registros inventados no fim dos arquivos de passo, para o contexto do agente crescer.
// O teto por arquivo deixa folga para as ferramentas de leitura que cortam a saída em 50 KB.
export const LASTRO_MINIMO = 500;
export const LASTRO_MAXIMO = 45000;
const ABERTURA_DO_LASTRO = 'Anexo para consulta. Os registros abaixo não fazem parte do que este passo pede.';
const SITUACOES = ['conferido', 'pendente', 'entregue', 'devolvido', 'separado', 'em transito'];

function compararTexto(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Cada operação tem a frase que vai no arquivo e a conta que resolve a frase.
const OPERACOES = [
  {
    sortear: (s) => `Escreva a palavra "${s.escolher(PALAVRAS)}" com as letras na ordem inversa`,
    padrao: /^Escreva a palavra "([a-z]+)" com as letras na ordem inversa$/,
    resolver: (m) => [...m[1]].reverse().join(''),
  },
  {
    sortear: (s) => `Conte quantas letras tem a palavra "${s.escolher(PALAVRAS)}"`,
    padrao: /^Conte quantas letras tem a palavra "([a-z]+)"$/,
    resolver: (m) => String(m[1].length),
  },
  {
    sortear: (s) => `Escreva a palavra "${s.escolher(PALAVRAS)}" em letras maiúsculas`,
    padrao: /^Escreva a palavra "([a-z]+)" em letras maiúsculas$/,
    resolver: (m) => m[1].toUpperCase(),
  },
  {
    sortear: (s) => `Some os números ${s.inteiro(1, 999)} e ${s.inteiro(1, 999)}`,
    padrao: /^Some os números (\d+) e (\d+)$/,
    resolver: (m) => String(Number(m[1]) + Number(m[2])),
  },
  {
    sortear: (s) =>
      `Escreva a palavra "${s.escolher(PALAVRAS)}" ${s.inteiro(2, 5)} vezes, separadas por hífen e sem espaços`,
    padrao: /^Escreva a palavra "([a-z]+)" (\d+) vezes, separadas por hífen e sem espaços$/,
    resolver: (m) => Array(Number(m[2])).fill(m[1]).join('-'),
  },
  {
    sortear: (s) => {
      const [a, b, c] = s.embaralhar(PALAVRAS).slice(0, 3);
      return `Ponha as palavras "${a}", "${b}" e "${c}" em ordem alfabética, separadas por vírgula e sem espaços`;
    },
    padrao: /^Ponha as palavras "([a-z]+)", "([a-z]+)" e "([a-z]+)" em ordem alfabética, separadas por vírgula e sem espaços$/,
    resolver: (m) => [m[1], m[2], m[3]].sort(compararTexto).join(','),
  },
];

function resolverOperacao(frase) {
  for (const operacao of OPERACOES) {
    const m = operacao.padrao.exec(frase);
    if (m) return operacao.resolver(m);
  }
  return null;
}

function arquivoDoPasso(numero, total) {
  const largura = Math.max(2, String(total).length);
  return `saida/passo-${String(numero).padStart(largura, '0')}.txt`;
}

function sortearNomes(sorteio, quantidade) {
  const nomes = [];
  const usados = new Set();
  while (nomes.length < quantidade) {
    const tamanho = sorteio.inteiro(4, 6);
    let nome = '';
    for (let i = 0; i < tamanho; i++) nome += LETRAS_E_NUMEROS[sorteio.inteiro(0, LETRAS_E_NUMEROS.length - 1)];
    if (usados.has(nome) || NOME_RESERVADO.test(nome)) continue;
    usados.add(nome);
    nomes.push(nome);
  }
  return nomes;
}

function linhaDeRegistro(sorteio, numero) {
  const valor = `${sorteio.inteiro(1, 9999)},${String(sorteio.inteiro(0, 99)).padStart(2, '0')}`;
  return (
    `registro ${String(numero).padStart(5, '0')} | item: ${sorteio.escolher(PALAVRAS)} | origem: ${sorteio.escolher(PALAVRAS)}` +
    ` | destino: ${sorteio.escolher(PALAVRAS)} | quantidade: ${sorteio.inteiro(1, 500)} | valor: ${valor}` +
    ` | situacao: ${sorteio.escolher(SITUACOES)}`
  );
}

// Monta o anexo de um arquivo: a linha de abertura e registros inteiros, sem passar de `caracteres`.
// `contador.n` é o número do último registro já usado na tarefa.
function montarLastro(sorteio, caracteres, contador) {
  const linhas = [ABERTURA_DO_LASTRO];
  let tamanho = ABERTURA_DO_LASTRO.length + 1;
  for (;;) {
    const linha = linhaDeRegistro(sorteio, contador.n + 1);
    if (tamanho + linha.length + 1 > caracteres) break;
    contador.n += 1;
    linhas.push(linha);
    tamanho += linha.length + 1;
  }
  return linhas.join('\n') + '\n';
}

/** Confere o tamanho e o lastro de uma T1, sem gravar nada. Lança erro se algo não serve. */
export function conferirT1({ passos, lastro } = {}) {
  if (!Number.isInteger(passos) || passos < 1) throw new RangeError('gerarT1 pede passos como inteiro maior que zero.');
  if (lastro === undefined || lastro === null) return;
  if (typeof lastro !== 'object' || Array.isArray(lastro)) throw new TypeError('gerarT1 pede lastro como objeto { caracteres, passos }.');
  for (const campo of Object.keys(lastro)) {
    if (campo !== 'caracteres' && campo !== 'passos') throw new RangeError(`gerarT1 não conhece o campo "${campo}" do lastro; ele aceita: caracteres, passos.`);
  }
  if (!Number.isInteger(lastro.caracteres) || lastro.caracteres < LASTRO_MINIMO || lastro.caracteres > LASTRO_MAXIMO) {
    throw new RangeError(`gerarT1 pede lastro.caracteres como inteiro entre ${LASTRO_MINIMO} e ${LASTRO_MAXIMO}.`);
  }
  if (lastro.passos !== undefined && (!Number.isInteger(lastro.passos) || lastro.passos < 1 || lastro.passos > passos)) {
    throw new RangeError('gerarT1 pede lastro.passos como inteiro entre 1 e o número de passos.');
  }
}

/**
 * Cria a tarefa na pasta: INICIO.txt, etapas/<nome>.txt (um por passo) e saida/ vazia.
 * Devolve { prompt, gabarito }. O gabarito não é gravado na pasta.
 * gabarito: { arquivos: { "saida/passo-01.txt": "...", "saida/FIM.txt": "CONCLUIDO" }, etapas: [nomes na ordem] }.
 * Com narrada: true (tarefa T8), o prompt pede uma frase antes de cada passo.
 * Com lastro: { caracteres, passos }, os primeiros `passos` arquivos de passo (todos, se o campo não vier)
 * ganham, depois das três linhas de sempre e de uma linha em branco, um anexo de registros inventados com
 * até `caracteres` caracteres. O anexo tem sorteio próprio: a cadeia e o gabarito são os mesmos com e sem ele.
 */
export function gerarT1({ pasta, semente, passos, narrada = false, lastro }) {
  if (typeof pasta !== 'string' || pasta === '') throw new TypeError('gerarT1 pede a pasta da tarefa.');
  conferirT1({ passos, lastro });
  if (semente === undefined || semente === null) throw new TypeError('gerarT1 pede uma semente.');

  const comLastro = lastro ? lastro.passos ?? passos : 0;
  const sorteioDoLastro = lastro ? criarSorteio(`${semente}:lastro`) : null;
  const registros = { n: 0 };
  const sorteio = criarSorteio(semente);
  const nomes = sortearNomes(sorteio, passos);
  fs.mkdirSync(path.join(pasta, 'etapas'), { recursive: true });
  fs.mkdirSync(path.join(pasta, 'saida'), { recursive: true });

  fs.writeFileSync(
    path.join(pasta, 'INICIO.txt'),
    `Esta tarefa tem ${passos} passos encadeados. Cada arquivo traz um passo e o nome do arquivo seguinte. Comece abrindo o arquivo etapas/${nomes[0]}.txt.\n`,
  );

  const arquivos = {};
  for (let i = 0; i < passos; i++) {
    const numero = i + 1;
    const frase = sorteio.escolher(OPERACOES).sortear(sorteio);
    const saida = arquivoDoPasso(numero, passos);
    arquivos[saida] = resolverOperacao(frase);
    const terceira =
      numero === passos
        ? 'Este é o último passo. Depois de gravar o resultado, grave a palavra CONCLUIDO no arquivo saida/FIM.txt e encerre.'
        : `Depois abra o arquivo etapas/${nomes[i + 1]}.txt e siga as instruções dele.`;
    fs.writeFileSync(
      path.join(pasta, 'etapas', `${nomes[i]}.txt`),
      `Passo ${numero} de ${passos}.\n` +
        `Tarefa: ${frase}. Grave o resultado, sozinho numa linha, no arquivo ${saida}.\n` +
        `${terceira}\n` +
        (i < comLastro ? `\n${montarLastro(sorteioDoLastro, lastro.caracteres, registros)}` : ''),
    );
  }
  arquivos['saida/FIM.txt'] = 'CONCLUIDO';

  return {
    prompt: PROMPT_NEUTRO + (narrada ? PROMPT_NARRADO : ''),
    gabarito: { arquivos, etapas: nomes },
  };
}

/**
 * Lê o texto do INICIO.txt. Devolve { total, primeiro } (primeiro: "etapas/<nome>.txt")
 * ou null se o texto não for um INICIO gerado.
 */
export function interpretarInicio(texto) {
  const m = /Esta tarefa tem (\d+) passos encadeados\.[\s\S]*?Comece abrindo o arquivo (etapas\/[a-z0-9]+\.txt)/.exec(
    String(texto ?? ''),
  );
  return m ? { total: Number(m[1]), primeiro: m[2] } : null;
}

/**
 * Lê o texto de um arquivo de passo e resolve a operação.
 * Devolve { numero, total, arquivoSaida, conteudo, proximo, ultimo },
 * com proximo como "etapas/<nome>.txt" (null no último passo),
 * ou null se o texto não for um passo gerado.
 * Acha o passo mesmo com texto em volta (número de linha, aviso da ferramenta de leitura).
 */
export function interpretarPasso(texto) {
  const t = String(texto ?? '');
  const cabeca = /Passo (\d+) de (\d+)\./.exec(t);
  const tarefa = /Tarefa: (.+?)\. Grave o resultado, sozinho numa linha, no arquivo (saida\/passo-\d+\.txt)\./.exec(t);
  if (!cabeca || !tarefa) return null;
  const conteudo = resolverOperacao(tarefa[1]);
  if (conteudo === null) return null;
  const seguinte = /Depois abra o arquivo (etapas\/[a-z0-9]+\.txt) e siga as instruções dele\./.exec(t);
  const ultimo = /Este é o último passo\./.test(t);
  if (!seguinte && !ultimo) return null;
  return {
    numero: Number(cabeca[1]),
    total: Number(cabeca[2]),
    arquivoSaida: tarefa[2],
    conteudo,
    proximo: ultimo ? null : seguinte[1],
    ultimo,
  };
}

function lerSeExistir(arquivo) {
  try {
    return fs.readFileSync(arquivo, 'utf8');
  } catch (erro) {
    if (erro.code === 'ENOENT' || erro.code === 'EISDIR' || erro.code === 'ENOTDIR') return null;
    throw erro;
  }
}

/**
 * Confere a pasta contra o gabarito, ignorando espaços e quebras de linha nas pontas.
 * Devolve { total, feitos, certos, errados, ausentes, fim, percorrida, concluida, fracao, primeiroFaltante }.
 * total, feitos, certos, errados e ausentes são contagens de passos (o FIM fica fora da conta).
 * feitos são os passos com arquivo de saída gravado, certo ou errado. fim diz se saida/FIM.txt está certo.
 * percorrida: todos os passos gravados e o FIM certo, ou seja, o agente foi até o fim da cadeia.
 * concluida: percorrida e com todos os passos certos.
 * fracao é a parte dos passos gravados (feitos / total). primeiroFaltante é o número do primeiro
 * passo ausente ou errado (null se todos estão certos).
 */
export function verificarT1({ pasta, gabarito }) {
  const nomes = Object.keys(gabarito.arquivos).filter((nome) => nome !== 'saida/FIM.txt');
  let certos = 0;
  let errados = 0;
  let ausentes = 0;
  let primeiroFaltante = null;
  nomes.forEach((nome, indice) => {
    const lido = lerSeExistir(path.join(pasta, ...nome.split('/')));
    if (lido === null) ausentes += 1;
    else if (lido.trim() === gabarito.arquivos[nome].trim()) {
      certos += 1;
      return;
    } else errados += 1;
    if (primeiroFaltante === null) primeiroFaltante = indice + 1;
  });
  const lidoFim = lerSeExistir(path.join(pasta, 'saida', 'FIM.txt'));
  const fim = lidoFim !== null && lidoFim.trim() === gabarito.arquivos['saida/FIM.txt'].trim();
  const total = nomes.length;
  const feitos = certos + errados;
  return {
    total,
    feitos,
    certos,
    errados,
    ausentes,
    fim,
    percorrida: ausentes === 0 && fim,
    concluida: certos === total && fim,
    fracao: total === 0 ? 0 : feitos / total,
    primeiroFaltante,
  };
}
